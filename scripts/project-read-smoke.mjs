#!/usr/bin/env node
/**
 * project-read-smoke.mjs — kleines Node-Skript, das die echten Handler laedt:
 *  1. den gebauten gemeinsamen Kern (`packages/animation-core/dist` — dieselben
 *     parse/validate-Handler wie `@moodlab/mcp-server`),
 *  2. den echten Web-Handler (`apps/web/src/lib/projectStore.ts`, via
 *     Node-Type-Stripping),
 * und ein exportiertes `.moodlab.json`-Projekt mit benannten
 * Schluessel-Selektoren liest. Der Web-Test vergleicht diese Ausgabe mit
 * seinem web-lokalen Lesepfad — beide muessen identisch sein.
 *
 * Nutzung: node scripts/project-read-smoke.mjs <pfad/zur/export.moodlab.json>
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

const root = new URL('..', import.meta.url).pathname;
const coreUrl = pathToFileURL(join(root, 'packages/animation-core/dist/index.js')).href;
const webStoreUrl = pathToFileURL(join(root, 'apps/web/src/lib/projectStore.ts')).href;

const core = await import(coreUrl); // gemeinsame Handler (animation-core)
const web = await import(webStoreUrl); // Web-Handler (describeProjectSelectors)

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/project-read-smoke.mjs <export.moodlab.json>');
  process.exit(2);
}

const raw = JSON.parse(readFileSync(file, 'utf8'));

// Handler 1: Validierung gegen das versionierte Schema
const validation = core.validateMoodLabProject(raw);
// Handler 2: Parsen in das gemeinsame Dokument
const doc = core.parseMoodLabProject(raw);

/**
 * UNABHAENGIGE Selektor-Extraktion (bewusst zweiter Pfad — dieselben
 * benannten Schluessel wie im Web-Pfad, gleiche Lesbarkeit).
 */
function selectorsOf(document) {
  const out = [];
  out.push({ key: 'schemaVersion', value: document.schemaVersion });
  out.push({ key: 'meta.name', value: document.meta.name });
  out.push({ key: 'meta.category', value: document.meta.category });
  out.push({ key: 'meta.tags', value: document.meta.tags.join(', ') });
  out.push({ key: 'meta.createdAt', value: document.meta.createdAt });
  out.push({ key: 'meta.updatedAt', value: document.meta.updatedAt });
  if (document.modelRef) {
    out.push({ key: 'modelRef.source', value: document.modelRef.source });
    out.push({ key: 'modelRef.bones', value: document.modelRef.bones.length });
    out.push({ key: 'modelRef.elements', value: document.modelRef.elements.length });
    out.push({ key: 'modelRef.raw', value: document.modelRef.raw !== null && document.modelRef.raw !== undefined });
    for (const [i, bone] of document.modelRef.bones.slice(0, 5).entries()) {
      out.push({ key: `modelRef.bones[${i}].name:parent`, value: `${bone.name} -> ${bone.parent ?? '(root)'}` });
    }
  } else {
    out.push({ key: 'modelRef', value: null });
  }
  out.push({ key: 'animations', value: document.animations.length });
  for (const [i, clip] of document.animations.entries()) {
    out.push({ key: `animations[${i}].name`, value: clip.name });
    const frames = Object.values(clip.animators).reduce((sum, a) => sum + a.keyframes.length, 0);
    out.push({ key: `animations[${i}].animators:keyframes`, value: `${Object.keys(clip.animators).length}:${frames}` });
  }
  return out;
}

const result = {
  file,
  valid: validation.ok,
  errors: validation.errors,
  schemaVersion: doc.schemaVersion,
  selectors: selectorsOf(doc), // zweiter, unabhaengiger Lesepfad (Node + Kern-Handler)
  webSelectors: web.describeProjectSelectors(doc), // Web-Handler
};

console.log(JSON.stringify(result, null, 2));
