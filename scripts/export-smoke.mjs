#!/usr/bin/env node
/**
 * export-smoke.mjs — echter Export-Smoke ohne Browser:
 *  laedt die echten Web-Export-Handler (`apps/web/src/lib/download.ts`, via
 *  Node-Type-Stripping) und die gebauten Kernpakete
 *  (`@moodlab/figura-format`: parseBbmodel/serializeBbmodel/validateExport),
 *  exportiert eine echte `avatar.bbmodel` mit integrierten Animationen,
 *  SCHRIEBT sie auf Disk, LIEST sie wieder ein und validiert den Roundtrip
 *  mit dem vorhandenen validateExport-Validator. Zusaetzlich: echtes
 *  Figura-Avatar-ZIP mit CRC32-Nachpruefung und Lua-Steuerung.
 *
 * Nutzung: node scripts/export-smoke.mjs [ausgabe-ordner]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

const root = new URL('..', import.meta.url).pathname;
const dl = await import(pathToFileURL(join(root, 'apps/web/src/lib/download.ts')).href);
const fmt = await import(pathToFileURL(join(root, 'packages/figura-format/dist/index.js')).href);

const modelRaw = JSON.parse(readFileSync(join(root, 'packages/figura-format/data/demo.bbmodel.json'), 'utf8'));
// Mission 4.1: eigener Demo-Koerper + eigene 24-Clip-Demo-Bibliothek.
const bundle = JSON.parse(readFileSync(join(root, 'apps/web/src/data/mood-animations.json'), 'utf8'));
const chosenNames = ['mood_energetic_intense', 'mood_angry_normal', 'mood_scared_subtle'];
const sources = chosenNames.map((name) => {
  const clip = bundle.clips.find((c) => c.animation.name === name || c.animation.uuid === name);
  const byName = bundle.clips.find((c) => c.name === name);
  const anim = clip?.animation ?? byName?.animation;
  if (!anim) throw new Error(`Animation ${name} nicht in der eigenen Demo-Bibliothek`);
  return { kind: 'raw', raw: anim };
});

const outDir = process.argv[2] ?? join(tmpdir(), 'figura-moodlab-smoke');
mkdirSync(outDir, { recursive: true });

// 1) echte .bbmodel mit integrierten Animationen exportieren
const bb = dl.buildBbmodelExport({ fileName: 'avatar.bbmodel', modelRaw, animations: sources });
const bbPath = join(outDir, 'avatar.bbmodel');
writeFileSync(bbPath, bb.text);

// 2) echtes Wiedereinlesen von Disk + unhaengige validateExport-Roundtrip-Pruefung
const bytesIn = JSON.parse(readFileSync(bbPath, 'utf8'));
const reparsed = fmt.parseBbmodel(bytesIn);
const validation = fmt.validateExport(reparsed.document, reparsed.model, { raw: bytesIn });

// 3) Figura-Avatar-Paket (echtes ZIP) + CRC32-Nachpruefung durch erneutes Einlesen
const pkg = dl.buildFiguraAvatarPackage({
  name: 'MoodLab Smoke',
  description: 'Smoke-Export (Wave 3)',
  modelRaw,
  animations: sources,
});
const zipPath = join(outDir, pkg.fileName);
writeFileSync(zipPath, pkg.bytes);
const zipEntries = dl.readZipEntries(pkg.bytes);
const crcOk = zipEntries.every((e) => e.crc32 === dl.crc32(e.data));

// 4) Lua-Steuerung separat auf Disk (lineare Interpolation, sichtbar dokumentiert)
const lua = dl.buildFiguraLuaControl({ modelPath: 'avatar', animations: sources });
const luaPath = join(outDir, 'moodlab_control.lua');
writeFileSync(luaPath, lua);

const summary = {
  bbmodel: bbPath,
  bbmodelBytes: bb.text.length,
  integratedAnimations: bb.animationNames,
  textures: validation.summary.textures,
  bones: validation.summary.bones,
  elements: validation.summary.elements,
  roundtrip: {
    reparseClips: reparsed.document.clips.length,
    validationOk: validation.ok,
    errors: validation.errors.map((e) => e.code),
    warnings: validation.warnings.map((w) => w.code),
  },
  notes: bb.notes.map((n) => n.code),
  zip: { path: zipPath, bytes: pkg.bytes.length, entries: zipEntries.map((e) => e.name), crc32Verified: crcOk },
  lua: { path: luaPath, linearOnly: lua.includes('INTERPOLATION: NUR LINEAR') },
};

console.log(JSON.stringify(summary, null, 2));
if (!validation.ok || !crcOk) {
  console.error('SMOKE-FAILED');
  process.exit(1);
}
console.log('SMOKE-OK');
