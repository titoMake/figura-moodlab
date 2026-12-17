#!/usr/bin/env node
/**
 * Sync renderer-agnostic Markdown from apps/docs/docs into the Astro
 * Starlight content collection (apps/docs/src/content/docs).
 *
 * - the sources in docs/ stay plain Markdown (no frontmatter needed)
 * - this script injects title/description frontmatter derived from each page
 * - internal `foo.md` links are rewritten to root-absolute site URLs so they
 *   resolve regardless of trailing-slash/URL layout
 * - the one out-of-tree link (developer/architecture.md -> repo docs/
 *   ARCHITECTURE.md) becomes a generated reference page so that navigation
 *   never dead-ends
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, '..'); // apps/docs
const repoRoot = path.resolve(pkgRoot, '..', '..');
const srcRoot = path.join(pkgRoot, 'docs');
const outRoot = path.join(pkgRoot, 'src', 'content', 'docs');

async function walk(dir) {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

function titleOf(body) {
  const m = body.match(/^#\s+(.+)$/m);
  return m ? m[1].replace(/\s+#+\s*$/, '').trim() : 'Dokumentation';
}

function descriptionOf(body) {
  const lines = body.split('\n');
  let start = 0;
  for (let i = 0; i < lines.length; i++) {
    if (/^#\s+/.test(lines[i])) {
      start = i + 1;
      break;
    }
  }
  const para = [];
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    if (/^#{1,6}\s/.test(line)) break;
    if (line.trim() === '') {
      if (para.length) break;
      continue;
    }
    para.push(line.trim());
  }
  const text = para
    .join(' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*`_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > 155 ? text.slice(0, 152).trimEnd() + '…' : text;
}

const yaml = (s) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';

/* map: source file (relative to docs/) -> site slug without whitespace */
const slugOf = (rel) => rel.replace(/\.md$/, '');

/**
 * Rewrite markdown links pointing at *.md files to site-absolute URLs.
 */
function rewriteLinks(body, relFrom) {
  const dirOf = path.posix.dirname(relFrom);
  return body.replace(
    /(!?)\[((?:[^\]]|\\\])*)\]\(([^)\s]+\.md)(#[^)\s]*)?\)/g,
    (whole, bang, label, target, anchor = '') => {
      if (bang === '!') return whole; // images: leave alone
      // resolve target relative to the source file inside docs/
      const resolved = path.posix.normalize(path.posix.join(dirOf, target));
      if (!resolved.startsWith('..')) {
        const slug = slugOf(resolved);
        return `[${label}](/${slug === 'index' ? '' : slug}/${anchor})`;
      }
      // out-of-tree: the single case is ../../../../docs/ARCHITECTURE.md
      if (target.endsWith('docs/ARCHITECTURE.md')) {
        return `[${label}](/reference/repo-architecture/${anchor})`;
      }
      return whole;
    },
  );
}

async function emit(sourceAbs, rel) {
  const raw = await fs.readFile(sourceAbs, 'utf8');
  const title = titleOf(raw);
  const description = descriptionOf(raw);
  const body = rewriteLinks(raw, rel.split(path.sep).join('/'));
  const front = [
    '---',
    `title: ${yaml(title)}`,
    `description: ${yaml(description)}`,
    '---',
    '',
  ].join('\n');
  const outFile = path.join(outRoot, rel.split(path.sep).join('/'));
  await fs.mkdir(path.dirname(outFile), { recursive: true });
  await fs.writeFile(outFile, front + body, 'utf8');
  return { rel, title };
}

async function main() {
  await fs.rm(outRoot, { recursive: true, force: true });
  await fs.mkdir(outRoot, { recursive: true });

  const files = await walk(srcRoot);
  const written = [];
  for (const abs of files.sort()) {
    const rel = path.relative(srcRoot, abs);
    written.push(await emit(abs, rel));
  }

  // generated reference page for the one out-of-tree link in
  // docs/developer/architecture.md (read-only import of the repo document)
  const repoArch = path.join(repoRoot, 'docs', 'ARCHITECTURE.md');
  try {
    const raw = await fs.readFile(repoArch, 'utf8');
    const title = titleOf(raw) === 'Dokumentation'
      ? 'Repo-Architektur (docs/ARCHITECTURE.md)'
      : titleOf(raw) + ' — Repo-Dokument';
    const front = [
      '---',
      `title: ${yaml(title)}`,
      `description: ${yaml(descriptionOf(raw))}`,
      '---',
      '',
      '<!-- generated build input: repo-root docs/ARCHITECTURE.md (read-only) -->',
      '',
    ].join('\n');
    await fs.mkdir(path.join(outRoot, 'reference'), { recursive: true });
    await fs.writeFile(
      path.join(outRoot, 'reference', 'repo-architecture.md'),
      front + raw,
      'utf8',
    );
    written.push({ rel: 'reference/repo-architecture.md', title });
  } catch {
    console.warn('sync-content: repo docs/ARCHITECTURE.md not found, skipping');
  }

  console.log(`sync-content: ${written.length} pages -> src/content/docs`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
