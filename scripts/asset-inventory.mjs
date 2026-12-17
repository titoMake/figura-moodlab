#!/usr/bin/env node
/**
 * asset-inventory.mjs — ehrlicher Asset-Scan des Repositories (Mission 4).
 *
 * Trennt real gemessene Dateibestaende in:
 *   - eigene, neu erzeugte Inhalte (Mission 4, MIT, siehe docs/LICENSE_ASSETS.md)
 *   - Anwendungscode / eigene Testdaten / Buildartefakte / Dokumentation
 *   - Dateien, die weiterhin Daten des privaten Avatar-Modells buendeln
 *     (bzw. aus ihm abgeleitete Darstellungen)
 *
 * Der Scan misst zur Laufzeit (keine Hardcoded-Trefferlisten):
 *   - Treffer privater Bone-/Element-/Texture-/Clip-UUIDs aus
 *     `packages/figura-format/data/source-model.json` und
 *     `apps/web/src/data/mood-animations.json`
 *   - Treffer privater Clip-Namen
 *   - eingebettete Base64-PNG-Texturen (data:image/png;base64,...)
 * Fuer Binaer-Bild-Assets (PNG/WebP) gibt es keine Textprobe; dort stehen
 * die Ergebnisse der manuellen Sichtpruefung (visuell geprueft) mit
 * Begründung — inkl. Lueckenbenennung, wo nicht geprueft wurde.
 *
 * Ausgabe: TAB-separiert auf stdout
 *   status <TAB> class <TAB> bytes <TAB> path <TAB> evidence
 * danach die exakte uncleared-Liste und nicht-destruktive
 * Remediation-Vorschlaege als Kommentarzeilen.
 *
 * NICHT-Regeln dieses Skripts (bewusst): keine Loeschungen, kein
 * git-history-rewrite, kein Deploy, keine Rechtsbehauptungen.
 *
 * Nutzung: node scripts/asset-inventory.mjs
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, extname } from 'node:path';
import process from 'node:process';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..');

const SKIP_DIRS = new Set(['.git', 'node_modules', '.astro', 'test-results']);

/* ---------------------------------------------------------------- */
/* Marker real aus den vorhandenen Dateien ableiten                  */
/* ---------------------------------------------------------------- */

function collectPrivateMarkers() {
  const uuids = new Set();
  const names = new Set();
  const sources = [
    join(repoRoot, 'packages/figura-format/data/source-model.json'),
    join(repoRoot, 'apps/web/src/data/mood-animations.json'),
  ];
  for (const p of sources) {
    if (!existsSync(p)) continue;
    const data = JSON.parse(readFileSync(p, 'utf8'));
    for (const anim of data.animations ?? []) {
      if (anim.name && String(anim.name).length >= 5) names.add(String(anim.name));
      for (const uuid of Object.keys(anim.animators ?? {})) uuids.add(String(uuid));
    }
    for (const key of ['groups', 'elements', 'textures']) {
      for (const entry of data[key] ?? []) {
        if (entry.uuid) uuids.add(String(entry.uuid));
      }
    }
    for (const grp of data.groups ?? []) {
      // Bone-Namen nur ab 6 Zeichen als Evidenz-Zaehler — kuerzere Namen
      // ("Head", "Body") sind zu generisch fuer echte Treffer.
      if (grp.name && String(grp.name).length >= 6) names.add(String(grp.name));
    }
  }
  return { uuids: [...uuids].filter((u) => u.length >= 8), names };
}

/* ---------------------------------------------------------------- */
/* Eigene, neu erzeugte Bestandteile (Mission 4, exakt)              */
/* ---------------------------------------------------------------- */

const OWN_PATHS = new Set([
  'packages/figura-format/data/demo.bbmodel.json',
  'scripts/demo-library.mjs',
  'scripts/asset-inventory.mjs',
  'packages/figura-format/src/demo-model.test.ts',
  'docs/LICENSE_ASSETS.md',
]);
const OWN_PREFIXES = ['tests/own-animation-fixtures/'];

/* ---------------------------------------------------------------- */
/* Manuelle Sichtpruefung Binaer-Assets (nicht textpruefbar)         */
/* ---------------------------------------------------------------- */

const VISUAL_VERDICTS = {
  'assets/preview-loop.webp': {
    status: 'UNCLEARED',
    class: 'DERIVED_PRIVATE_VISUAL',
    evidence: 'visuell geprueft: Rendering des konkreten privaten Avatars (eigene Textur/Gesicht/Accessoires)',
  },
  'docs/screenshots/moodlab-editor-viewport.png': {
    status: 'UNCLEARED',
    class: 'DERIVED_PRIVATE_VISUAL',
    evidence: 'visuell geprueft: zeigt private Clip-Namen (Fearbase, glarefear1, Tensebase) und Bone-Tracks',
  },
  'docs/screenshots/moodlab-editor-timeline.png': {
    status: 'UNCLEARED',
    class: 'DERIVED_PRIVATE_VISUAL',
    evidence: 'visuell geprueft: zeigt private Clip-Namen (Fearbase, glarefear1, Tensebase, Happybase) und Bone-Track-Namen',
  },
  'docs/screenshots/moodlab-editor-pose-preview.png': {
    status: 'UNCLEARED',
    class: 'DERIVED_PRIVATE_VISUAL',
    evidence: 'visuell geprueft: zeigt Bone-Namen + rot/pos/scale-Werte des privaten Rig',
  },
  'docs/screenshots/moodlab-library.png': {
    status: 'UNCLEARED',
    class: 'DERIVED_PRIVATE_VISUAL',
    evidence: 'visuell geprueft: zeigt Quellpfad source-model.json, abgeleitete Metadaten (21 Animationen/724 Keyframes) und Clip-Platzhalter glareenergy2',
  },
  'docs/screenshots/docs-home.png': {
    status: 'CLEARED',
    class: 'REFERENCE_VISUAL',
    evidence: 'visuell geprueft: nur Doku-Oberflaeche, keine Modelldaten',
  },
  'docs/screenshots/moodlab-home.png': {
    status: 'CLEARED',
    class: 'REFERENCE_VISUAL',
    evidence: 'visuell geprueft: nur Aggregatzahlen (21 Animationen, 7 Kategorien), keine Modelldaten',
  },
  'docs/screenshots/moodlab-assistant.png': {
    status: 'CLEARED',
    class: 'REFERENCE_VISUAL',
    evidence: 'visuell geprueft: nur Workflow-UI, keine Modelldaten',
  },
  'docs/screenshots/moodlab-editor-export.png': {
    status: 'CLEARED',
    class: 'REFERENCE_VISUAL',
    evidence: 'visuell geprueft: nur UI + Pfad/Anzahl-Metadaten, keine Modelldaten',
  },
  'docs/screenshots/moodlab-editor-project-22.png': {
    status: 'CLEARED',
    class: 'REFERENCE_VISUAL',
    evidence: 'visuell geprueft: zeigt eigene Szenario-D-Testclips (2 kf), keine privaten Modelldaten',
  },
};

/* ---------------------------------------------------------------- */
/* Scan                                                              */
/* ---------------------------------------------------------------- */

function walk(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(join(dir, entry.name), out);
    } else if (entry.isFile()) {
      out.push(join(dir, entry.name));
    }
  }
}

function classify(relPath, absPath, markers) {
  if (OWN_PATHS.has(relPath) || OWN_PREFIXES.some((p) => relPath.startsWith(p))) {
    return {
      status: 'CLEARED_OWN',
      class: 'OWN_NEW_CONTENT',
      evidence: 'Mission 4: vollstaendig neu erzeugt (scripts/demo-library.mjs bzw. eigener Code), MIT, docs/LICENSE_ASSETS.md',
    };
  }

  const ext = extname(relPath).toLowerCase();
  const binaryExt = ['.png', '.webp', '.jpg', '.jpeg', '.gif'];
  if (binaryExt.includes(ext)) {
    const verdict = VISUAL_VERDICTS[relPath];
    return (
      verdict ?? {
        status: 'REVIEW',
        class: 'BINARY_UNREVIEWED',
        evidence: 'Binaer, nicht textpruefbar und nicht sichtgeprueft — manuelle Sichtpruefung ausstehend',
      }
    );
  }

  const size = statSync(absPath).size;
  let text = '';
  try {
    text = readFileSync(absPath, 'utf8');
  } catch {
    return { status: 'REVIEW', class: 'UNREADABLE', evidence: 'Datei nicht als Text lesbar' };
  }

  let uuidHits = 0;
  for (const u of markers.uuids) if (text.includes(u)) uuidHits += 1;
  let nameHits = 0;
  for (const n of markers.names) if (text.includes(n)) nameHits += 1;
  const base64Png = (text.match(/data:image\/png;base64,/g) ?? []).length;
  const evidence = `private-uuid-treffer=${uuidHits}, private-namen-treffer=${nameHits}, base64-png-einbettungen=${base64Png}`;

  // Klare Signatur: private UUIDs (Rig-/Modell-Identifikatoren) eingebettet.
  if (uuidHits > 0) {
    return { status: 'UNCLEARED', class: 'DERIVED_PRIVATE_DATA', evidence };
  }
  // Mehrere eingettete PNGs + Namens-Treffer = eingebetteter Modellbestand.
  if (base64Png >= 5 && nameHits > 0) {
    return { status: 'UNCLEARED', class: 'DERIVED_PRIVATE_DATA', evidence };
  }

  if (relPath.startsWith('apps/') || relPath.startsWith('packages/') || relPath.startsWith('tests/') || relPath.startsWith('scripts/') || relPath.startsWith('benchmarks/')) {
    const codeLike = ['.ts', '.tsx', '.js', '.mjs', '.json', '.css', '.html'].includes(ext);
    if (codeLike && nameHits > 0) {
      return { status: 'CLEARED', class: 'CODE_REFERENCE', evidence: `${evidence} — nur Text-/Pfadenzen im Code, keine eingebetteten Modelldaten` };
    }
    return { status: 'CLEARED', class: codeLike ? 'APP_OR_TEST_DATA' : 'BUILD_SUPPORT', evidence };
  }
  if (ext === '.md') {
    return { status: 'CLEARED', class: 'DOC_REFERENCE', evidence: `${evidence} — Dokumentation, nur Nennungen` };
  }
  return { status: 'CLEARED', class: 'REPO_SUPPORT', evidence };
}

const REMEDIATION = [
  '## Remediation (Vorschlaege, nicht ausgefuehrt — keine Rechtsaussagen, keine Destruktion)',
  '# 1. Verteilung stoppen ohne Datenverlust: GitHub Pages stellt derzeit index.html mit dem',
  '#    vollstaendig eingebetteten Modell (52 Base64-PNG-Texturen) aus. Vorschlag: den',
  '#    Pages-Deploy vorlaeufig deaktivieren oder durch einen sauberen Build OHNE eingebettetes',
  '#    source-model.json ersetzen, bis die Rechteinhaberin freigibt. (Deployment-Entscheidung',
  '#    der Maintainer; in diesem Work-Order bewusst nicht ausgefuehrt.)',
  '# 2. Git-Historie bleibt unangetastet (ausdrueckliche Nutzer-Vorgabe): fruehere Commits',
  '#    bleiben damit abrufbar. Das ist ein offener Punkt, der nicht technisch loesbar ist,',
  '#    solange kein History-Rewrite gewollt ist. Moegliche Wege liegen bei der Rechteinhaberin',
  '#    (z. B. GitHub-eigene Prozesse fuer nicht freigegebene Inhalte); hier wird nichts',
  '#    beantragt und nichts behauptet.',
  '# 3. Abgeleitete Testartefakte (tests/e2e/artifacts/scenario-*.json, Export-Fixtures) bei',
  '#    naechster Gelegenheit durch eigene, neu generierte Fixtures ersetzen (auf Basis von',
  '#    packages/figura-format/data/demo.bbmodel.json + tests/own-animation-fixtures/); bis',
  '#    dahin im Bericht als UNCLEARED gefuehrt, weil sie private Rig-Identifikatoren tragen.',
  '# 4. Neue Builds duerfen die Daten nicht erneut einfliessen lassen (dist-Bundles, Pages-',
  '#    Artefakte). apps/web/dist/assets/index-*.js enthaelt heute den vollen Clip-Bestand;',
  '#    eine Bereinigung wuerde Code in apps/web erfordern und ist in diesem Work-Order',
  '#    ausdruecklich ausgeschlossen.',
  '# 5. Fuer die Assets aus der Sichtpruefung (Bilder) gilt: sie zeigen das private Modell',
  '#    bzw. dessen Clip-/Bone-Namen; auch hier gilt Freigabe durch die Rechteinhaberin als',
  '#    Voraussetzung, nicht technische Manipulation.',
];

function main() {
  const markers = collectPrivateMarkers();
  const files = [];
  walk(repoRoot, files);

  const rows = [];
  for (const absPath of files) {
    const relPath = relative(repoRoot, absPath).split('\\').join('/');
    const cls = classify(relPath, absPath, markers);
    rows.push({ relPath, size: statSync(absPath).size, ...cls });
  }

  console.log('status\tclass\tbytes\tpath\tevidence');
  for (const row of rows) {
    console.log(`${row.status}\t${row.class}\t${row.size}\t${row.relPath}\t${row.evidence}`);
  }

  const uncleared = rows.filter((r) => r.status === 'UNCLEARED').map((r) => r.relPath);
  console.log('');
  console.log(`# scan-summary: dateien=${rows.length}, cleared=${rows.filter((r) => r.status === 'CLEARED' || r.status === 'CLEARED_OWN').length}, uncleared=${uncleared.length}, review=${rows.filter((r) => r.status === 'REVIEW').length}`);
  console.log(`# private-marker: uuids=${markers.uuids.length}, namen=${markers.names.size} (abgeleitet aus source-model.json + mood-animations.json)`);
  console.log('');
  console.log('# uncleared:');
  for (const p of uncleared) console.log(`#   ${p}`);
  console.log('');
  for (const line of REMEDIATION) console.log(line);

  if (process.argv.includes('--fail-on-uncleared') && uncleared.length > 0) process.exit(1);
}

main();
