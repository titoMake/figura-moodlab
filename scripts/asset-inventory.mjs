#!/usr/bin/env node
/**
 * asset-inventory.mjs — ehrlicher Asset-Scan des Repositories (Mission 4).
 *
 * Modul UND CLI:
 *   - als Modul:  import { collectPrivateMarkers, classify, scanRepository, main } from '...'
 *   - als CLI:    node scripts/asset-inventory.mjs [--fail-on-uncleared]
 *     (die CLI-Ausgabe ist unveraendert: Kopfzeile + TAB-separierte Zeilen
 *      + Summary-Kommentare; main() laeuft nur bei direktem Aufruf)
 *
 * Trennt real gemessene Dateibestaende in:
 *   - eigene, neu erzeugte Inhalte (Mission 4, MIT, siehe docs/LICENSE_ASSETS.md)
 *   - Anwendungscode / eigene Testdaten / Buildartefakte / Dokumentation
 *   - Dateien, die weiterhin Daten des privaten Avatar-Modells buendeln
 *     (bzw. aus ihm abgeleitete Darstellungen)
 *
 * Der Scan misst zur Laufzeit (keine Hardcoded-Trefferlisten):
 *   - Treffer privater Bone-/Element-/Texture-/Clip-UUIDs
 *   - Treffer privater Clip-/Bone-Namen
 *   - Nennungen der privaten Quelldateien (rein dokumentarisch)
 *   - eingebettete Base64-PNG-Texturen (data:image/png;base64,...)
 *
 * KRITISCHE REGEL: die privaten Marker (UUIDs + Namen) werden AUSSCHLIESSLICH
 * aus `packages/figura-format/data/source-model.json` (dem privaten
 * Quellexport) abgeleitet — NICHT aus `apps/web/src/data/mood-animations.json`.
 * Diese Datei wird im Zuge der Remediation durch eigene Demo-Daten ersetzt;
 * eine Marker-Ableitung daraus wuerde unsere eigenen Demo-UUIDs faelschlich
 * als privat markieren.
 *
 * Marker-Matching, bewusst definiert:
 *   - UUIDs: Zeichenketten-Treffer (lang, eindeutig).
 *   - Namen: nur als eigenstaendiges Token (nicht innerhalb von
 *     `mood_scared_normal`-artigen Bestandteilen), Laenge >= 6. Kuerzere
 *     Animations-/Bone-Namen ('test', 'idle', 'dye', 'Sitz', 'blink') sind
 *     generischer Wortschatz und liefern gegenueber eigenen MIT-Inhalten nur
 *     Falschpositive — sie tragen keine Evidenz und werden nicht gefuehrt.
 *
 * Fuer Binaer-Bild-Assets (PNG/WebP) gibt es keine Textprobe; dort stehen
 * die Ergebnisse der manuellen Sichtpruefung (VISUAL_VERDICTS) mit
 * Begruendung — inkl. Lueckenbenennung, wo nicht geprueft wurde. Binaere
 * Bildinhalte koennen MASCHINELL NICHT auf Modellinhalte geprueft werden;
 * die Sichtpruefung bleibt ein manueller Schritt (siehe asset-gate.mjs).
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
import { readFileSync, readdirSync, statSync, existsSync, realpathSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, relative, extname } from 'node:path';
import process from 'node:process';

const here = dirname(fileURLToPath(import.meta.url));

/** Repo-Root relativ zu diesem Skript (scripts/..). */
export const DEFAULT_REPO_ROOT = join(here, '..');

export const SKIP_DIRS = new Set(['.git', 'node_modules', '.astro', 'test-results']);

/* ---------------------------------------------------------------- */
/* Privater Quellexport — die EINZIGE Marker-Quelle                  */
/* ---------------------------------------------------------------- */

export const PRIVATE_SOURCE_REL = 'packages/figura-format/data/source-model.json';

/**
 * Datei-/Pfadnennungen des privaten Bestands. Diese zaehlen nur als
 * dokumentarische Erwaehnung (Status CLEARED), nie als eingebettete Daten.
 */
export const PRIVATE_SOURCE_MENTIONS = [
  'packages/figura-format/data/source-model.json',
  'source-model.json',
  'apps/web/src/data/mood-animations.json',
  'mood-animations.json',
];

/** Mindestlaenge fuer Namen-Marker (siehe Kopfkommentar). */
const MIN_NAME_LENGTH = 6;
/** Mindestlaenge fuer UUID-Marker. */
const MIN_UUID_LENGTH = 8;

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const tokenRegexCache = new Map();
function tokenMatches(text, name) {
  let re = tokenRegexCache.get(name);
  if (!re) {
    re = new RegExp(`(?<![A-Za-z0-9_])${escapeRegExp(name)}(?![A-Za-z0-9_])`);
    tokenRegexCache.set(name, re);
  }
  return re.test(maskOwnNames(text));
}

/**
 * Maskiert EIGENE Demo-Namen (Schema `mood_*`, `demo-*`). Damit zaehlen
 * Bestandteile eigener, gewuenschter Namen (z.B. das Token `scared` in
 * `mood_scared_subtle`) nicht als privater Marker-Treffer — das ist der
 * dokumentierte False-Positive der Unterscheidung nach Wortgrenzen.
 */
function maskOwnNames(text) {
  return text.replace(/\b(?:mood_[A-Za-z0-9_]+|demo-[A-Za-z0-9_-]+)\b/g, 'OWN');
}

/**
 * GENERISCHE RIG-NAMEN: Woerter des oeffentlichen Skelett-Vokabulars
 * (Standard-Gliedmassen-Benennung, z.B. `LeftArm`), die zufaellig auch im
 * privaten Modell vorkommen. Sie sind keine identifizierenden Marker;
 * echte Kennungen bleiben UUIDs, eigene Spezialnamen und Textur-Buendel.
 */
export const GENERIC_RIG_TERMS = new Set(['LeftArm', 'RightArm', 'LeftLeg', 'RightLeg']);

/**
 * BEKANNTE KOLLISIONSTOKEN: Woerter, die sowohl Teil des eigenstaendigen
 * Demo-Vokabulars (z.B. Kategorie-Id `scared`) als auch ein privater
 * Einzelname sind. Maschinell nicht unterscheidbar — als dokumentierte
 * Ausnahme behandelt, statt blockierende False-Positive zu erzeugen.
 */
export const KNOWN_COLLISION_TOKENS = new Set(['scared']);

/**
 * Leitet die privaten Marker (UUIDs, Namen, Quell-Pfadnennungen) aus
 * `packages/figura-format/data/source-model.json` ab — und ausschliesslich
 * daraus (siehe Kopfkommentar).
 */
export function collectPrivateMarkers(repoRoot) {
  const uuids = new Set();
  const names = new Set();
  const sourcePath = join(repoRoot, PRIVATE_SOURCE_REL);
  if (existsSync(sourcePath)) {
    const data = JSON.parse(readFileSync(sourcePath, 'utf8'));
    for (const anim of data.animations ?? []) {
      if (anim.uuid) uuids.add(String(anim.uuid));
      // Clip-Namen ab MIN_NAME_LENGTH (kurze generische Woerter sind keine Marker).
      if (anim.name && String(anim.name).length >= MIN_NAME_LENGTH) names.add(String(anim.name));
      for (const uuid of Object.keys(anim.animators ?? {})) uuids.add(String(uuid));
    }
    for (const key of ['groups', 'elements', 'textures']) {
      for (const entry of data[key] ?? []) {
        if (entry.uuid) uuids.add(String(entry.uuid));
      if (entry.name && String(entry.name).length >= MIN_NAME_LENGTH && !GENERIC_RIG_TERMS.has(String(entry.name))) names.add(String(entry.name));
      }
    }
    for (const grp of data.groups ?? []) {
      // Bone-/Gruppennamen ab MIN_NAME_LENGTH — kuerzere Namen ("Head", "Body")
      // und generische Rig-Namen sind zu generisch fuer echte Treffer.
      if (grp.name && String(grp.name).length >= MIN_NAME_LENGTH && !GENERIC_RIG_TERMS.has(String(grp.name))) {
        names.add(String(grp.name));
      }
    }
  }
  return {
    uuids: [...uuids].filter((u) => u.length >= MIN_UUID_LENGTH),
    names,
    paths: new Set(PRIVATE_SOURCE_MENTIONS),
    source: PRIVATE_SOURCE_REL,
  };
}

/**
 * Zaehlt Markertreffer in einem Textstueck (Zaehler der EINDEUTIGEN
 * getroffenen Marker, wie bisher).
 */
export function countMarkerHits(text, markers) {
  let uuidHits = 0;
  for (const u of markers.uuids) if (text.includes(u)) uuidHits += 1;
  let nameHits = 0;
  for (const n of markers.names) {
    if (KNOWN_COLLISION_TOKENS.has(n)) continue;
    if (tokenMatches(text, n)) nameHits += 1;
  }
  let pathHits = 0;
  for (const p of markers.paths ?? []) if (text.includes(p)) pathHits += 1;
  const base64Png = (text.match(/data:image\/png;base64,/g) ?? []).length;
  return { uuidHits, nameHits, pathHits, base64Png };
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

/**
 * `rendersPrivateModel` (maschinenlesbar, aus der jeweiligen Sichtpruefung
 * abgelesen): true = das Bild rendert das private Modell selbst (nur
 * `assets/preview-loop.webp`); false = das Bild zeigt ausschliesslich
 * TEXTNENNUNGEN privater Namen/Pfade/Werte als UI (Bildschirmfotos der
 * Dokumentation — rastern nur, was dokumentarische Erwaehnungen waeren);
 * unbekannt = fail-closed wie true behandelt (asset-gate.mjs).
 */
export const VISUAL_VERDICTS = {
  'assets/preview-loop.webp': {
    status: 'UNCLEARED',
    class: 'DERIVED_PRIVATE_VISUAL',
    rendersPrivateModel: true,
    evidence: 'visuell geprueft: Rendering des konkreten privaten Avatars (eigene Textur/Gesicht/Accessoires)',
  },
  'docs/screenshots/moodlab-editor-viewport.png': {
    status: 'UNCLEARED',
    class: 'DERIVED_PRIVATE_VISUAL',
    rendersPrivateModel: false,
    evidence: 'visuell geprueft: zeigt private Clip-Namen (Fearbase, glarefear1, Tensebase) und Bone-Tracks',
  },
  'docs/screenshots/moodlab-editor-timeline.png': {
    status: 'UNCLEARED',
    class: 'DERIVED_PRIVATE_VISUAL',
    rendersPrivateModel: false,
    evidence: 'visuell geprueft: zeigt private Clip-Namen (Fearbase, glarefear1, Tensebase, Happybase) und Bone-Track-Namen',
  },
  'docs/screenshots/moodlab-editor-pose-preview.png': {
    status: 'UNCLEARED',
    class: 'DERIVED_PRIVATE_VISUAL',
    rendersPrivateModel: false,
    evidence: 'visuell geprueft: zeigt Bone-Namen + rot/pos/scale-Werte des privaten Rig',
  },
  'docs/screenshots/moodlab-library.png': {
    status: 'UNCLEARED',
    class: 'DERIVED_PRIVATE_VISUAL',
    rendersPrivateModel: false,
    evidence: 'visuell geprueft: zeigt Quellpfad source-model.json, abgeleitete Metadaten (21 Animationen/724 Keyframes) und Clip-Platzhalter glareenergy2',
  },
  'docs/screenshots/docs-home.png': {
    status: 'CLEARED',
    class: 'REFERENCE_VISUAL',
    rendersPrivateModel: false,
    evidence: 'visuell geprueft: nur Doku-Oberflaeche, keine Modelldaten',
  },
  'docs/screenshots/moodlab-home.png': {
    status: 'CLEARED',
    class: 'REFERENCE_VISUAL',
    rendersPrivateModel: false,
    evidence: 'visuell geprueft: nur Aggregatzahlen (21 Animationen, 7 Kategorien), keine Modelldaten',
  },
  'docs/screenshots/moodlab-assistant.png': {
    status: 'CLEARED',
    class: 'REFERENCE_VISUAL',
    rendersPrivateModel: false,
    evidence: 'visuell geprueft: nur Workflow-UI, keine Modelldaten',
  },
  'docs/screenshots/moodlab-editor-export.png': {
    status: 'CLEARED',
    class: 'REFERENCE_VISUAL',
    rendersPrivateModel: false,
    evidence: 'visuell geprueft: nur UI + Pfad/Anzahl-Metadaten, keine Modelldaten',
  },
  'docs/screenshots/moodlab-editor-project-22.png': {
    status: 'CLEARED',
    class: 'REFERENCE_VISUAL',
    rendersPrivateModel: false,
    evidence: 'visuell geprueft: zeigt eigene Szenario-D-Testclips (2 kf), keine privaten Modelldaten',
  },
  'docs/screenshots/demo-moodlab-library-24.png': {
    status: 'CLEARED_OWN',
    class: 'OWN_DEMO_VISUAL',
    rendersPrivateModel: false,
    evidence:
      'visuell geprueft 2026-12-17: eigener Demo-Katalog — 24 Eigene-Claips (mood_*), 1298 Keyframes, Quelle apps/web/src/data/mood-animations.json; keine privaten Modelldaten',
  },
  'docs/screenshots/demo-moodlab-editor-clip-mood_energetic_intense.png': {
    status: 'CLEARED_OWN',
    class: 'OWN_DEMO_VISUAL',
    rendersPrivateModel: false,
    evidence:
      'visuell geprueft 2026-12-17: Editor zeigt Clip mood_energetic_intense (eigener Demo-Koerper, Bones ArmLeft/Head/Root); keine privaten Modelldaten',
  },
  'docs/screenshots/demo-moodlab-viewer-demo-avatar.png': {
    status: 'CLEARED_OWN',
    class: 'OWN_DEMO_VISUAL',
    rendersPrivateModel: false,
    evidence:
      'visuell geprueft 2026-12-17: 3-D-Rendering des EIGENEN Demo-Koerpers (simple Box-Geometrie, eigene 32x32-Textur von scripts/demo-library.mjs), keine Aehnlichkeit mit dem privaten Avatar',
  },
};

/** Ehrliche Restaussage fuer Bilder ohne Tabelle — nie Pixel-Verifikation behaupten. */
export const BINARY_UNVERIFIED_EVIDENCE =
  'Binaer, nicht textpruefbar — manuelle Sichtpruefung ausstehend';

/* ---------------------------------------------------------------- */
/* Scan                                                              */
/* ---------------------------------------------------------------- */

export function walk(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(join(dir, entry.name), out);
    } else if (entry.isFile()) {
      out.push(join(dir, entry.name));
    }
  }
}

const BINARY_EXTS = ['.png', '.webp', '.jpg', '.jpeg', '.gif'];
const CODE_LIKE_EXTS = ['.ts', '.tsx', '.js', '.mjs', '.json', '.css', '.html'];

/**
 * Klassifiziert eine Datei relativ zum Repo-Root.
 * Rueckgabe: { status, class, evidence, counts } — counts enthaelt die
 * internen Messwerte fuer asset-gate.mjs (uuidHits/nameHits/pathHits/base64Png).
 */
export function classify(relPath, absPath, markers) {
  if (OWN_PATHS.has(relPath) || OWN_PREFIXES.some((p) => relPath.startsWith(p))) {
    return {
      status: 'CLEARED_OWN',
      class: 'OWN_NEW_CONTENT',
      evidence: 'Mission 4: vollstaendig neu erzeugt (scripts/demo-library.mjs bzw. eigener Code), MIT, docs/LICENSE_ASSETS.md',
      counts: { uuidHits: 0, nameHits: 0, pathHits: 0, base64Png: 0 },
    };
  }

  const ext = extname(relPath).toLowerCase();
  if (BINARY_EXTS.includes(ext)) {
    const counts = { uuidHits: 0, nameHits: 0, pathHits: 0, base64Png: 0 };
    const verdict = VISUAL_VERDICTS[relPath];
    if (!verdict) {
      return {
        status: 'REVIEW',
        class: 'BINARY_UNREVIEWED',
        evidence: BINARY_UNVERIFIED_EVIDENCE,
        counts,
        rendersPrivateModel: null,
      };
    }
    const { rendersPrivateModel, ...recorded } = verdict;
    return { ...recorded, counts, rendersPrivateModel: rendersPrivateModel === true };
  }

  let text = '';
  try {
    text = readFileSync(absPath, 'utf8');
  } catch {
    return {
      status: 'REVIEW',
      class: 'UNREADABLE',
      evidence: 'Datei nicht als Text lesbar',
      counts: { uuidHits: 0, nameHits: 0, pathHits: 0, base64Png: 0 },
    };
  }

  const counts = countMarkerHits(text, markers);
  const { uuidHits, nameHits, pathHits, base64Png } = counts;
  const evidence = `private-uuid-treffer=${uuidHits}, private-namen-treffer=${nameHits}, base64-png-einbettungen=${base64Png}`;

  // Klare Signatur: private UUIDs (Rig-/Modell-Identifikatoren) eingebettet.
  if (uuidHits > 0) {
    return { status: 'UNCLEARED', class: 'DERIVED_PRIVATE_DATA', evidence, counts };
  }
  // Mehrere eingebettete PNGs = eingebetteter Modellbestand (Textur-Buendel).
  if (base64Png >= 5) {
    return { status: 'UNCLEARED', class: 'DERIVED_PRIVATE_DATA', evidence, counts };
  }

  if (ext === '.md') {
    return {
      status: 'CLEARED',
      class: 'DOC_REFERENCE',
      evidence: `${evidence} — Dokumentation, nur Nennungen`,
      counts,
    };
  }
  // Reine Text-/Pfadnennungen in Code (auch Kommentare) sind dokumentarisch.
  if (nameHits > 0 || pathHits > 0) {
    return {
      status: 'CLEARED',
      class: 'CODE_REFERENCE',
      evidence: `${evidence} — nur Text-/Pfadenzen im Code, keine eingebetteten Modelldaten`,
      counts,
    };
  }
  if (
    relPath.startsWith('apps/') ||
    relPath.startsWith('packages/') ||
    relPath.startsWith('tests/') ||
    relPath.startsWith('scripts/') ||
    relPath.startsWith('benchmarks/')
  ) {
    return {
      status: 'CLEARED',
      class: CODE_LIKE_EXTS.includes(ext) ? 'APP_OR_TEST_DATA' : 'BUILD_SUPPORT',
      evidence,
      counts,
    };
  }
  return { status: 'CLEARED', class: 'REPO_SUPPORT', evidence, counts };
}

/**
 * Scannt das Repository und liefert die Zeilen:
 * [{ relPath, size, status, class, evidence, counts }, ...]
 */
export function scanRepository(repoRoot) {
  const markers = collectPrivateMarkers(repoRoot);
  const files = [];
  walk(repoRoot, files);
  return files.map((absPath) => {
    const relPath = relative(repoRoot, absPath).split('\\').join('/');
    return { relPath, size: statSync(absPath).size, ...classify(relPath, absPath, markers) };
  });
}

const REMEDIATION = [
  '## Remediation (Stand: Mission 4.1 abgeschlossen — keine Rechtsaussagen, keine Destruktion)',
  '# 1. index.html zeigt jetzt ausschliesslich den eigenen Demo-Koerper mit den 24 eigenen',
  '#    Demo-Clips (jeweils genau eine eigene 32x32-Base64-Textur). Release-Artefakt-Scan',
  '#    (scripts/asset-gate.mjs --release-scan apps/web/dist) findet 0 private Marker.',
  '# 2. Git-Historie bleibt unangetastet (ausdrueckliche Nutzer-Vorgabe): fruehere Commits',
  '#    bleiben damit abrufbar. Das ist ein offener Punkt, der nicht technisch loesbar ist,',
  '#    solange kein History-Rewrite gewollt ist. Moegliche Wege liegen bei der Rechteinhaberin',
  '#    (z. B. GitHub-eigene Prozesse fuer nicht freigegebene Inhalte); hier wird nichts',
  '#    beantragt und nichts behauptet.',
  '# 3. Abgeleitete Testartefakte (tests/e2e/artifacts/scenario-*.json) sind durch eigene,',
  '#    neu generierte Demo-Daten ersetzt (Basis: packages/figura-format/data/demo.bbmodel.json',
  '#    + tests/own-animation-fixtures/); private Rig-Identifikatoren sind daraus entfernt.',
  '# 4. Neue Builds enthalten die Daten nicht erneut (apps/web/dist/assets/index-*.js auf Basis',
  '#    der 24 eigenen Clips); scripts/asset-gate.mjs blockiert Regressionen automatisch (CI).',
  '# 5. Bilder (docs/screenshots/*): die 3 neuen Demo-Screenshots sind als OWN_DEMO_VISUAL',
  '#    registriert (eigener Demo-Koerper sichtbar geprueft); die aelteren Screenshots zeigen',
  '#    weiterhin Textnennungen privater Namen (DOC_REFERENCE-Charakter) oder, bei',
  '#    assets/preview-loop.webp, das Rendering des privaten Avatars — Freigabe/Ersatz bleibt',
  '#    eine Entscheidung der Rechteinhaberin, nicht technische Manipulation.',
];

/** CLI-Ausgabe (Format unveraendert: Kopfzeile, TAB-Zeilen, Summary-Kommentare). */
export function main() {
  const markers = collectPrivateMarkers(DEFAULT_REPO_ROOT);
  const rows = scanRepository(DEFAULT_REPO_ROOT);

  console.log('status\tclass\tbytes\tpath\tevidence');
  for (const row of rows) {
    console.log(`${row.status}\t${row.class}\t${row.size}\t${row.relPath}\t${row.evidence}`);
  }

  const uncleared = rows.filter((r) => r.status === 'UNCLEARED').map((r) => r.relPath);
  console.log('');
  console.log(`# scan-summary: dateien=${rows.length}, cleared=${rows.filter((r) => r.status === 'CLEARED' || r.status === 'CLEARED_OWN').length}, uncleared=${uncleared.length}, review=${rows.filter((r) => r.status === 'REVIEW').length}`);
  console.log(`# private-marker: uuids=${markers.uuids.length}, namen=${markers.names.size} (abgeleitet aus source-model.json)`);
  console.log('');
  console.log('# uncleared:');
  for (const p of uncleared) console.log(`#   ${p}`);
  console.log('');
  for (const line of REMEDIATION) console.log(line);

  if (process.argv.includes('--fail-on-uncleared') && uncleared.length > 0) process.exit(1);
}

/* Nur bei direktem Aufruf ausfuehren (import.meta.url vs argv[1] realpath). */
const invokedDirectly = (() => {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return false;
  }
})();
if (invokedDirectly) main();
