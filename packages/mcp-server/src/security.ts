/**
 * Pfad-Sicherheitsschicht: jeder Dateizugriff des MCP-Servers laeuft ueber
 * `resolveWithinRoots` und ist damit auf die erlaubten Projektwurzeln
 * (env MOODLAB_PROJECT_ROOTS, sonst ./moodlab-projects) beschnitten.
 * Verhindert: '..', absolute Pfade ausserhalb, Nullbytes, Symlink-Escape.
 */

import fs from 'node:fs';
import path from 'node:path';

export class PathSecurityError extends Error {}

const SEP = path.delimiter;

function real(p: string): string {
  try {
    return fs.realpathSync(p);
  } catch {
    return p;
  }
}

function isInRoot(candidate: string, root: string): boolean {
  const rel = path.relative(root, candidate);
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}

/** Erlaubte Wurzeln: env MOODLAB_PROJECT_ROOTS (mit path.delimiter getrennt),
 *  sonst `<cwd>/moodlab-projects` (wird angelegt). Wurzeln werden realpath'd. */
export function configuredRoots(env: NodeJS.ProcessEnv = process.env, cwd = process.cwd()): string[] {
  const raw = env.MOODLAB_PROJECT_ROOTS;
  const list = raw
    ? raw.split(SEP).map((p) => p.trim()).filter(Boolean)
    : [path.join(cwd, 'moodlab-projects')];
  return list.map((p) => {
    const abs = path.resolve(cwd, p);
    fs.mkdirSync(abs, { recursive: true });
    return real(abs);
  });
}

/**
 * Loest `p` innerhalb der erlaubten Wurzeln auf und gibt den realen Absolutpfad
 * zurueck. Wirft `PathSecurityError`, wenn der Zugriff ausserhalb liegt.
 *   - `mustExist: true`  -> Ziel muss existieren (Datei ODER Verzeichnis).
 *   - Default            -> der letzte Pfadteil darf noch fehlen (fuer Writes).
 */
export function resolveWithinRoots(
  p: string,
  opts: { mustExist?: boolean; roots?: string[] } = {},
): string {
  if (typeof p !== 'string' || p.length === 0) {
    throw new PathSecurityError('Pfad darf nicht leer sein.');
  }
  if (p.includes('\0')) {
    throw new PathSecurityError('Pfad enth\u00e4lt Nullbyte.');
  }
  // '..'-Segmente im Roh-Input sind prinzipiell verboten (keine Traversierung,
  // auch nicht ueber symlizierte Zwischenpfade).
  if (p.split(/[/\\]/).includes('..')) {
    throw new PathSecurityError(`Zugriff verweigert: '..'-Segmente sind nicht erlaubt ('${p}').`);
  }
  const roots = (opts.roots ?? configuredRoots()).map(real);
  const abs = path.resolve(p);

  // Symlink-Escape verhindern: realer Pfad des naechstliegenden existierenden
  // Vorfahren + Restsegmente; erst dieser reale Pfad muss in einer Wurzel
  // liegen (gegen /var -> /private/var-Aliase und Link-Escapes).
  let existing = abs;
  const rest: string[] = [];
  while (!fs.existsSync(existing)) {
    const parent = path.dirname(existing);
    if (parent === existing) {
      throw new PathSecurityError(`Pfad nicht aufl\u00f6sbar: '${p}'.`);
    }
    rest.unshift(path.basename(existing));
    existing = parent;
  }
  const realPath = path.resolve(real(existing), ...rest);
  if (!roots.some((root) => isInRoot(realPath, root))) {
    throw new PathSecurityError(
      `Zugriff verweigert: '${p}' liegt ausserhalb der erlaubten Projektwurzeln.`,
    );
  }

  if (opts.mustExist && !fs.existsSync(realPath)) {
    throw new PathSecurityError(`Pfad existiert nicht: '${p}'.`);
  }
  return realPath;
}
