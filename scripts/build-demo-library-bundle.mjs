#!/usr/bin/env node
/**
 * build-demo-library-bundle.mjs — buendelt die EIGENEN Demo-Animationen
 * (tests/own-animation-fixtures, erzeugt von scripts/demo-library.mjs) fuer
 * die Web-App nach `apps/web/src/data/mood-animations.json`.
 *
 * Mission 4.1: `apps/web/src/data/mood-animations.json` war bisher der
 * private Clip-Bestand des Avatar-Exports. Der Dateiname bleibt aus
 * Dokumentations-/Historiengruenden erhalten; der INHALT wird hier durch
 * eigene, neu generierte Demo-Daten ersetzt (keine Loeschung, kein
 * History-Rewrite — siehe docs/LICENSE_ASSETS.md).
 *
 * Deterministisch: gleiche Fixtures => byte-identische Bundle-Datei
 * (keine Zeitstempel, keine IDs zur Laufzeit).
 *
 * Nutzung: node scripts/build-demo-library-bundle.mjs
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..');
const fixturesDir = join(repoRoot, 'tests/own-animation-fixtures');
const outFile = join(repoRoot, 'apps/web/src/data/mood-animations.json');

const CATEGORIES = ['neutral', 'happy', 'scared', 'tense', 'annoyed', 'exhausted', 'energetic', 'angry'];
const INTENSITIES = ['subtle', 'normal', 'intense'];

const index = JSON.parse(readFileSync(join(fixturesDir, 'index.json'), 'utf8'));
if (index.format !== 'moodlab-demo-animation-library') {
  throw new Error(`Unerwartetes Index-Format: ${index.format}`);
}

const expectedNames = [];
for (const category of CATEGORIES) {
  for (const intensity of INTENSITIES) expectedNames.push(`mood_${category}_${intensity}`);
}

const byName = new Map(index.clips.map((clip) => [clip.name, clip]));
const clips = [];
for (const name of expectedNames) {
  const meta = byName.get(name);
  if (!meta) throw new Error(`Clip ${name} fehlt im Bibliotheks-Index`);
  const fixture = JSON.parse(readFileSync(join(fixturesDir, meta.file), 'utf8'));
  if (fixture.animation?.name !== name) {
    throw new Error(`Fixture ${meta.file} enthaelt "${fixture.animation?.name}" statt "${name}"`);
  }
  const keyframes = Object.values(fixture.animation.animators ?? {}).reduce(
    (sum, animator) => sum + (animator.keyframes?.length ?? 0),
    0,
  );
  const bones = Object.values(fixture.animation.animators ?? {}).filter(
    (animator) => (animator.keyframes?.length ?? 0) > 0,
  ).length;
  clips.push({
    file: meta.file,
    name,
    category: meta.category,
    intensity: meta.intensity,
    length: fixture.animation.length,
    keyframes,
    bones,
    animation: fixture.animation,
  });
}

const bundle = {
  format: 'moodlab-demo-animation-library',
  format_version: 1,
  generator: 'scripts/build-demo-library-bundle.mjs',
  generator_version: 'moodlab-demo-library-v1',
  source: 'tests/own-animation-fixtures',
  target_model: 'packages/figura-format/data/demo.bbmodel.json',
  license: 'MIT (see docs/LICENSE_ASSETS.md) — own generated content',
  categories: CATEGORIES,
  intensities: INTENSITIES,
  clips,
};

writeFileSync(outFile, `${JSON.stringify(bundle, null, 1)}\n`);
const totals = clips.reduce(
  (acc, clip) => ({ keyframes: acc.keyframes + clip.keyframes, bones: acc.bones + clip.bones }),
  { keyframes: 0, bones: 0 },
);
console.log(
  `bundle: ${clips.length} clips, ${totals.keyframes} keyframes -> ${outFile.replace(`${repoRoot}/`, '')}`,
);
