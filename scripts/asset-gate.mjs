#!/usr/bin/env node
/**
 * asset-gate.mjs — automatisierter Release-Check (Asset-Lizenz-Gate).
 *
 * Baut auf scripts/asset-inventory.mjs auf (gemeinsame Marker-Ableitung:
 * AUSSCHLIESSLICH packages/figura-format/data/source-model.json) und wertet
 * dessen Messzeilen nach Policy aus:
 *
 * - DOKUMENTARISCH (nicht blockierend): Textnennungen privater Namen/Pfade in
 *   *.md-Dokumentation oder Code-Kommentaren -> DOC_REFERENCE / CODE_REFERENCE.
 *   Nennungen sind keine Datenverteilung. Gleiches gilt fuer Bildschirmfotos,
 *   die nur TEXTNENNUNGEN privater Namen/Pfade als UI zeigen (rastern nur,
 *   was dokumentarische Erwaehnungen waeren) — sie werden berichtet
 *   (VISUAL_VERDICTS, Klasse DERIVED_PRIVATE_VISUAL), blockieren aber nicht:
 *   die Policy unterscheidet bewusst NENNUNGEN von EINGEBETTETEN DATEN.
 *
 * - EINGEBETTETE DATEN (blockierend, sofern nicht registriert):
 *   * private UUID-Treffer in JSON/JS/HTML/etc (DERIVED_PRIVATE_DATA)
 *   * eingebettete Multi-PNG-Modellbuendel (>= 5 Base64-PNGs,
 *     "Modell-Signatur" aus Textur-Buendeln) (DERIVED_PRIVATE_DATA)
 *   * Binaerbilder, die nach massgeblicher manueller Sichtpruefung DAS MODELL
 *     SELBST rendern (DERIVED_PRIVATE_VISUAL mit rendersPrivateModel) — nur
 *     `assets/preview-loop.webp`; fehlt die Einordnung, wird fail-closed wie
 *     Modell-Rendering behandelt (blocking).
 *
 * - REGISTER (EXPECTED_UNCLEARED): nach der laufenden Remediation bleiben
 *   genau diese Dateien als dokumentierte, akzeptierte Restbestaende uebrig
 *   (Rechteinhaber-Entscheidung bzw. Ersatz steht aus, siehe
 *   docs/LICENSE_ASSETS.md):
 *     packages/figura-format/data/source-model.json
 *     assets/preview-loop.webp
 *
 * - TEMPORAER (REMEDIATION_IN_FLIGHT): Dateien, die gerade parallel ersetzt
 *   werden und deshalb voruebergehend noch private Daten enthalten duerfen.
 *   Blockierende Treffer daraus werden als `in-flight` (nicht blockierend)
 *   berichtet. ENDUNG '/' bedeutet Praefix-Match auf das Verzeichnis.
 *
 * Alle uebrigen blockierenden Treffer blockieren.
 *
 * EHR-LICHE GRENZE (permanent): binaere BILDINHALTE koennen maschinell NICHT
 * auf Modellinhalte geprueft werden (kein Pixel-Verifikationsverfahren hier).
 * Bilder ohne VISUAL_VERDICTS-Eintrag bleiben REVIEW mit der Evidenz
 * "Binaer, nicht textpruefbar — manuelle Sichtpruefung ausstehend".
 * Die manuelle Sichtpruefung bleibt ein eigener, menschlicher Schritt.
 *
 * CLI:
 *   node scripts/asset-gate.mjs [--root DIR] [--release-scan DIR] [--json] [--fail-on-blocking]
 *   (Default: Scan des Repo-Roots; --json druckt
 *    {summary, blocking:[], register:[], in_flight:[], review:[]} je Eintrag
 *    {path, class, evidence}; --fail-on-blocking beendet mit Exit 1 falls
 *    blocking nicht leer ist. --release-scan DIR scannt NUR dieses Verzeichnis
 *    (fuer den gebauten Public-Web-Output) und beendet mit Exit 2, sobald dort
 *    private UUIDs, private Clip-/Bone-Namen oder eingebettete
 *    Base64-PNG-Modellsignaturen vorkommen.)
 *
 * Keine Loeschungen, kein Deploy, keine Rechtsbehauptungen.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, relative } from 'node:path';
import process from 'node:process';
import {
  BINARY_UNVERIFIED_EVIDENCE,
  collectPrivateMarkers,
  countMarkerHits,
  scanRepository,
  walk,
} from './asset-inventory.mjs';

const here = dirname(fileURLToPath(import.meta.url));

/** Repo-Root relativ zu diesem Skript (scripts/..). */
export const DEFAULT_REPO_ROOT = join(here, '..');

/**
 * Der getrackte, akzeptierte Restbestand (docs/LICENSE_ASSETS.md):
 * historischer privater Quellexport (Dokumentation der Rechteinhaber-
 * Entscheidung + Realmodell-Testbasis) und ein visuell abgeleitetes
 * Rendering des privaten Avatars (Ersatz steht aus).
 */
export const EXPECTED_UNCLEARED = [
  'packages/figura-format/data/source-model.json',
  'assets/preview-loop.webp',
];

/**
 * TEMPORAER waehrend der parallelen Remediation tolerierte Dateien.
 * Remediation ABGESCHLOSSEN (Stand: Abschlussbericht Mission 4.1): alle
 * Ersatzdateien (index.html, mood-animations.json, tests/e2e/artifacts,
 * apps/web/dist) sind sauber gescannt. Regressionsfuerungen blockieren
 * deshalb wieder sofort. Waehrend der Umsetzung wurden die Dateien ueber
 * diese Liste befristet toleriert (Dokumentation der Massnahme:
 * docs/LICENSE_ASSETS.md).
 */
export const REMEDIATION_IN_FLIGHT = [];

/**
 * Wertet Inventory-Zeilen nach Policy aus.
 * Rueckgabe: { blocking, register, in_flight, review, documentary }
 * (JSON-kompatible Eintraege {path, class, evidence}).
 */
export function gateRows(rows) {
  const buckets = { blocking: [], register: [], in_flight: [], review: [], documentary: [] };

  const handleEmbedded = (row) => {
    if (matchesExpectedUncleared(row.relPath)) buckets.register.push(item(row));
    else if (matchesRemediationInFlight(row.relPath)) buckets.in_flight.push(item(row));
    else buckets.blocking.push(item(row));
  };

  for (const row of rows) {
    if (row.class === 'DERIVED_PRIVATE_DATA') {
      handleEmbedded(row);
      continue;
    }
    if (row.class === 'DERIVED_PRIVATE_VISUAL') {
      // Blocking sind nur Bilder, die nach Sichtpruefung DAS MODELL rendern.
      // Fehlt die Einordnung (rendersPrivateModel), fail-closed wie Rendering.
      if (row.rendersPrivateModel === false) buckets.documentary.push(item(row));
      else handleEmbedded(row);
      continue;
    }
    if (row.status === 'REVIEW') {
      buckets.review.push(item(row));
      continue;
    }
    const counts = row.counts ?? { uuidHits: 0, nameHits: 0, pathHits: 0, base64Png: 0 };
    if (counts.nameHits > 0 || counts.pathHits > 0) {
      buckets.documentary.push(item(row));
    }
  }
  return buckets;
}

/** Ehrliche Dauerhinweis-Aussage (maschinell nicht pruefbar). */
export const MANUAL_IMAGE_REVIEW_NOTE =
  'HINWEIS (ehrlich): Binaere Bildinhalte koennen maschinell NICHT auf Modellinhalte geprueft werden — die Sichtpruefung bleibt ein manueller Schritt.';

// User explicitly approved this one uploaded model for public distribution.
const APPROVED_AVATAR_PATH = 'models/COPYBaseModel.bbmodel';
const APPROVED_AVATAR_SHA256 = '70de2212afdf2c0957c9990d36de1f64d2393c7330710920d03e25788be58990';
function isApprovedAvatarPath(path) {
  return path === APPROVED_AVATAR_PATH ||
    path === 'apps/web/public/' + APPROVED_AVATAR_PATH ||
    path === 'apps/web/dist/' + APPROVED_AVATAR_PATH;
}
function isApprovedAvatarFile(absPath) {
  try {
    return createHash('sha256').update(readFileSync(absPath)).digest('hex') === APPROVED_AVATAR_SHA256;
  } catch {
    return false;
  }
}

/** Modell-Signatur: ab dieser Zahl eingebetteter Base64-PNGs spricht man von einem Textur-Buendel. */
const MODEL_BUNDLE_PNG_THRESHOLD = 5;

export function matchesExpectedUncleared(relPath) {
  return EXPECTED_UNCLEARED.includes(relPath);
}

export function matchesRemediationInFlight(relPath) {
  return REMEDIATION_IN_FLIGHT.some((entry) =>
    entry.endsWith('/') ? relPath.startsWith(entry) : relPath === entry,
  );
}

function item(row) {
  return { path: row.relPath, class: row.class, evidence: row.evidence };
}

/**
 * Release-Scan: scannt NUR `dir` (gebauter Public-Web-Output) gegen die
 * Marker aus `root` und listet jede Datei mit privaten UUIDs, privaten
 * Clip-/Bone-Namen oder eingebetteten Base64-PNG-Modellsignaturen.
 */
export function runReleaseScan(root, dir) {
  const markers = collectPrivateMarkers(root);
  const files = [];
  walk(dir, files);
  const findings = [];
  for (const absPath of files) {
    const relPath = relative(dir, absPath).split('\\').join('/');
    let text = '';
    try {
      text = readFileSync(absPath, 'utf8');
    } catch {
      continue;
    }
    if (relPath === APPROVED_AVATAR_PATH) {
      if (!isApprovedAvatarFile(absPath)) findings.push({path: relPath, class: 'APPROVED_ASSET_HASH_MISMATCH', evidence: 'Modell weicht von freigegebener Datei ab'});
      continue;
    }
    const { uuidHits, nameHits, base64Png } = countMarkerHits(text, markers);
    const kinds = [];
    if (uuidHits > 0) kinds.push('PRIVATE_UUID');
    if (nameHits > 0) kinds.push('PRIVATE_NAME');
    if (base64Png >= MODEL_BUNDLE_PNG_THRESHOLD) kinds.push('EMBEDDED_PNG_MODEL_BUNDLE');
    if (kinds.length > 0) {
      findings.push({
        path: relPath,
        class: kinds.join('+'),
        evidence: `private-uuid-treffer=${uuidHits}, private-namen-treffer=${nameHits}, base64-png-einbettungen=${base64Png}`,
      });
    }
  }
  return findings;
}

function printHumanRepoReport(summaryObj, buckets) {
  console.log('# Asset-Gate (automatisierter Release-Check)');
  console.log(`# ${MANUAL_IMAGE_REVIEW_NOTE}`);
  console.log(
    `# scan-summary: dateien=${summaryObj.files}, blocking=${summaryObj.blocking}, register=${summaryObj.register}, in-flight=${summaryObj.in_flight}, dokumentarisch=${summaryObj.documentary}, review=${summaryObj.review}`,
  );
  console.log('');
  console.log('# blocking (blockiert den Release):');
  for (const it of buckets.blocking) console.log(`BLOCKING\t${it.class}\t${it.path}\t${it.evidence}`);
  if (buckets.blocking.length === 0) console.log('#   (keine)');
  console.log('');
  console.log('# register (EXPECTED_UNCLEARED, dokumentiert in docs/LICENSE_ASSETS.md):');
  for (const it of buckets.register) console.log(`REGISTER\t${it.class}\t${it.path}\t${it.evidence}`);
  if (buckets.register.length === 0) console.log('#   (keine)');
  console.log('');
  console.log('# in-flight (REMEDIATION_IN_FLIGHT, wird parallel ersetzt):');
  for (const it of buckets.in_flight) console.log(`IN-FLIGHT\t${it.class}\t${it.path}\t${it.evidence}`);
  if (buckets.in_flight.length === 0) console.log('#   (keine)');
  console.log('');
  console.log('# dokumentarisch (Textnennungen, nicht blockierend):');
  for (const it of buckets.documentary) console.log(`DOC\t${it.class}\t${it.path}\t${it.evidence}`);
  if (buckets.documentary.length === 0) console.log('#   (keine)');
  console.log('');
  console.log(`# review (manuelle Sichtpruefung ausstehend — nicht maschinell pruefbar): ${MANUAL_IMAGE_REVIEW_NOTE}`);
  for (const it of buckets.review) console.log(`REVIEW\t${it.class}\t${it.path}\t${it.evidence}`);
  if (buckets.review.length === 0) console.log('#   (keine)');
}

function parseArgs(argv) {
  const opts = { root: null, releaseScan: null, json: false, failOnBlocking: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--root') opts.root = argv[(i += 1)];
    else if (a === '--release-scan') opts.releaseScan = argv[(i += 1)];
    else if (a === '--json') opts.json = true;
    else if (a === '--fail-on-blocking') opts.failOnBlocking = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else {
      console.error(`Unbekanntes Argument: ${a}`);
      console.error('Nutze: node scripts/asset-gate.mjs [--root DIR] [--release-scan DIR] [--json] [--fail-on-blocking]');
      process.exit(64);
    }
  }
  return opts;
}

/** CLI-Einstieg (direkter Aufruf oder Import). */
export function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('Nutze: node scripts/asset-gate.mjs [--root DIR] [--release-scan DIR] [--json] [--fail-on-blocking]');
    return;
  }
  const root = opts.root ? realpathSync(opts.root) : DEFAULT_REPO_ROOT;

  if (opts.releaseScan) {
    const dir = realpathSync(opts.releaseScan);
    const findings = runReleaseScan(root, dir);
    if (opts.json) {
      console.log(
        JSON.stringify(
          {
            summary: {
              scanned: dir,
              findings: findings.length,
              note: MANUAL_IMAGE_REVIEW_NOTE,
            },
            findings,
          },
          null,
          2,
        ),
      );
    } else {
      console.log('# Release-Artefakt-Scan (blockt private Modelldaten)');
      console.log(`# ${MANUAL_IMAGE_REVIEW_NOTE}`);
      for (const f of findings) console.log(`BLOCKING\t${f.class}\t${f.path}\t${f.evidence}`);
      console.log(
        `# scan-summary: befunde=${findings.length} ${findings.length > 0 ? '-> Exit 2 (blockiert)' : '-> Exit 0 (kein privater Marker im Artefakt)'}`,
      );
    }
    if (findings.length > 0) process.exit(2);
    return;
  }

  const rows = scanRepository(root);
  const approved = rows.filter((row) => isApprovedAvatarPath(row.relPath));
  const buckets = gateRows(rows.filter((row) => !isApprovedAvatarPath(row.relPath)));
  for (const row of approved) {
    if (!isApprovedAvatarFile(join(root, row.relPath))) {
      buckets.blocking.push({path: row.relPath, class: 'APPROVED_ASSET_HASH_MISMATCH', evidence: 'Modell weicht von freigegebener Datei ab'});
    } else {
      if (!opts.json) console.log('# APPROVED_USER_ASSET ' + row.relPath);
    }
  }
  const summary = {
    files: rows.length,
    blocking: buckets.blocking.length,
    register: buckets.register.length,
    in_flight: buckets.in_flight.length,
    documentary: buckets.documentary.length,
    review: buckets.review.length,
    note: MANUAL_IMAGE_REVIEW_NOTE,
    manual_image_review: BINARY_UNVERIFIED_EVIDENCE,
  };

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          summary,
          blocking: buckets.blocking,
          register: buckets.register,
          in_flight: buckets.in_flight,
          review: buckets.review,
          documentary: buckets.documentary,
        },
        null,
        2,
      ),
    );
  } else {
    printHumanRepoReport(summary, buckets);
  }

  if (opts.failOnBlocking && buckets.blocking.length > 0) process.exit(1);
}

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
