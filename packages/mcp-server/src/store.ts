/**
 * Projektspeicher (.moodlab.json): Laden/Schreiben, atomar, ausschliesslich
 * innerhalb der erlaubten Projektwurzeln (via `security.ts`).
 *
 * Die Dokumentstruktur kommt IMMER ueber das gemeinsame, versionierte
 * Schema aus `@moodlab/animation-core` (schemaVersion 1). Ein fehlendes
 * oder inkompatibles Schema ist ein klarer Lesefehler — kein stiller
 * Weiterlauf mit Ersatzdaten.
 *
 * Zusaetzlich laeuft VOR jedem Schreiben (und als Defense-in-depth auch beim
 * Laden) die tiefe Verschachtelungs-Validierung `validateProjectDeep`:
 *   - vollstaendiger endlich-Zahlen-Scan ueber den ganzen Baum inkl.
 *     modelRef.raw (iterativ, keine Rekursionsrisiken),
 *   - Keyframes: Zeitfenster [0, Laenge], endliche Werte, Datenpunkt-Anzahl,
 *     strenge Absolute-Grenzen, Farbmarker,
 *   - Animator-Daten: Typ/Flags/Bezeichner,
 *   - IDs: Format, Laenge und Eindeutigkeit (Clip-UUIDs + Animationsnamen
 *     projektweit, Keyframe-UUIDs pro Clip),
 *   - Referenzen: Animator-Schluessel -> Bones, bone.parent -> Bones,
 *   - strenge Maxima (Anzahl Clips/Animatoren/Keyframes/Bones/Elemente,
 *     Feldlaengen, Dokument-/Zeilen-Groessen).
 *
 * Validierungsniveau aus realen Daten abgeleitet (packages/figura-format/
 * data/source-model.json, 36 Animationen/1042 Keyframes/164 Bones): diese
 * realen Daten muessen fehlerfrei durchlaufen, harte Regeln, die echte
 * Modelle unnoetig blockieren wuerden, sind dokumentierte Warnungen
 * (Details in docs/REVIEW_FINDINGS.md, Abschnitt MCP-Security).
 *
 * Schreibvorgaenge sind ATOMAR (unvorhersehbarer tmp-Name mit O_EXCL,
 * fsync, realpath/Lstat-Guard direkt vor rename) und schuetzen vor blindem
 * Ueberschreiben (Option `overwrite`, strukturierter Fehler `[FILE_EXISTS]`).
 * Fehler sind strukturiert: `ProjectError` traegt `code`, die Message
 * beginnt mit `[CODE]`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  parseMoodLabProject,
  validateClip,
  type MoodLabProjectDocument,
  ProjectSchemaError,
} from '@moodlab/animation-core';
import { guardWriteTarget, resolveWithinRoots, PathSecurityError } from './security.js';

// ---------------------------------------------------------------------------
// Strukturierte Fehler
// ---------------------------------------------------------------------------

export type ProjectErrorCode =
  | 'JSON_PARSE'
  | 'SCHEMA_INVALID'
  | 'NON_FINITE_NUMBER'
  | 'NON_JSON_VALUE'
  | 'OVER_LIMIT'
  | 'BAD_ID'
  | 'DUPLICATE_ID'
  | 'BAD_REFERENCE'
  | 'BAD_KEYFRAME'
  | 'TOO_LARGE'
  | 'LINE_TOO_LONG'
  | 'FILE_EXISTS'
  | 'WRITE_FAILED'
  | 'READ_FAILED';

export class ProjectError extends Error {
  readonly code: ProjectErrorCode;

  constructor(code: ProjectErrorCode, message: string) {
    super(`[${code}] ${message}`);
    this.name = 'ProjectError';
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Strenge Maxima (Eingabegrenzen gegen uebermaessig grosse Eingaben)
// ---------------------------------------------------------------------------

export const PROJECT_LIMITS = {
  /** Gesamtgroesse einer Projektdatei (Lesen + Schreiben). */
  MAX_PROJECT_BYTES: 32 * 1024 * 1024,
  /** Maximal eine Zeile der serialisierten JSON-Ausgabe (deckt eingebettete base64-Texturen ab). */
  MAX_LINE_BYTES: 16 * 1024 * 1024,
  /** Maximale Verschachtelungstiefe des Dokumentbaums (iterativer Scan). */
  MAX_RAW_DEPTH: 256,
  MAX_NAME_LEN: 128,
  MAX_ID_LEN: 128,
  MAX_DESCRIPTION_LEN: 4096,
  MAX_CATEGORY_LEN: 64,
  MAX_TAG_LEN: 64,
  MAX_TAGS: 64,
  MAX_TIMESTAMP_LEN: 64,
  MAX_SOURCE_LEN: 1024,
  MAX_ANIMATIONS: 500,
  MAX_ANIMATORS_PER_CLIP: 2000,
  MAX_KEYFRAMES_PER_ANIMATOR: 5000,
  MAX_KEYFRAMES_PER_CLIP: 20000,
  MAX_TOTAL_KEYFRAMES: 200_000,
  MAX_BONES: 10_000,
  MAX_ELEMENTS: 50_000,
  MAX_DATA_POINTS: 4,
  /** Absolutwert fuer Positions-/Rotations-/Scale-Werte. */
  MAX_ABS_VALUE: 1e6,
  /** Absolutwert fuer den Blockbench-Farbmarker. */
  MAX_ABS_COLOR: 1e9,
  /** Maximale Animationsdauer in Sekunden. */
  MAX_DURATION: 86_400,
} as const;

// ---------------------------------------------------------------------------
// Tiefe Verschachtelungs-Validierung
// ---------------------------------------------------------------------------

export interface DeepValidationIssue {
  path: string;
  code: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface DeepValidationResult {
  ok: boolean;
  errors: DeepValidationIssue[];
  warnings: DeepValidationIssue[];
}

/**
 * validateClip-Meldungen aus @moodlab/animation-core: Codes, die auch beim
 * Speichern hart blockieren. `length` (Clip-Dauer 0) wird dokumentiert auf
 * Warnung herabgestuft, weil das reale Quellmodell einen Clip mit Laenge 0
 * enthaelt und das gemeinsame Schema 0 zulaesst — Zeitfenster-Verstoesse
 * bleiben ueber 'time'/'time-out-of-range' harte Fehler.
 */
const CLIP_ERROR_CODES = new Set(['unknown-bone', 'time', 'time-out-of-range', 'value']);

function issueOf(
  pathStr: string,
  code: string,
  severity: 'error' | 'warning',
  message: string,
): DeepValidationIssue {
  return { path: pathStr, code, severity, message };
}

function checkString(
  out: DeepValidationIssue[],
  value: unknown,
  pathStr: string,
  maxLen: number,
  { allowEmpty = true, code = 'OVER_LIMIT' }: { allowEmpty?: boolean; code?: ProjectErrorCode | string } = {},
): void {
  if (typeof value !== 'string') {
    out.push(issueOf(pathStr, 'BAD_ID', 'error', `erwartet String, erhalten ${typeof value}.`));
    return;
  }
  if (!allowEmpty && value.length === 0) {
    out.push(issueOf(pathStr, 'BAD_ID', 'error', 'darf nicht leer sein.'));
    return;
  }
  if (value.length > maxLen) {
    out.push(issueOf(pathStr, code, 'error', `Laenge ${value.length} > Maximum ${maxLen}.`));
    return;
  }
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) {
    out.push(issueOf(pathStr, 'BAD_ID', 'error', 'enth\u00e4lt Steuerzeichen.'));
  }
}

function checkFiniteNumber(
  out: DeepValidationIssue[],
  value: unknown,
  pathStr: string,
  maxAbs: number,
  { min = -maxAbs }: { min?: number } = {},
): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    out.push(issueOf(pathStr, 'NON_FINITE_NUMBER', 'error', `keine endliche Zahl: ${JSON.stringify(value)}.`));
    return;
  }
  if (value < min || value > maxAbs) {
    out.push(issueOf(pathStr, 'OVER_LIMIT', 'error', `Wert ${value} ausserhalb [${min}, ${maxAbs}].`));
  }
}

/**
 * Endlich-Zahlen- und JSON-Wert-Scan ueber den GESAMTEN Baum (inklusive
 * modelRef.raw). Iterativ mit explizitem Stack (kein Rekursionslimit),
 * Verschachtelung wird bis MAX_RAW_DEPTH geprueft.
 */
function scanFiniteValues(root: unknown, out: DeepValidationIssue[]): void {
  const stack: Array<{ value: unknown; path: string; depth: number }> = [
    { value: root, path: '', depth: 0 },
  ];
  while (stack.length > 0) {
    const { value, path: p, depth } = stack.pop()!;
    if (depth > PROJECT_LIMITS.MAX_RAW_DEPTH) {
      out.push(issueOf(p, 'OVER_LIMIT', 'error', `Verschachtelung tiefer als ${PROJECT_LIMITS.MAX_RAW_DEPTH}.`));
      continue;
    }
    if (value === null) continue;
    const t = typeof value;
    if (t === 'number') {
      if (!Number.isFinite(value as number)) {
        out.push(issueOf(p, 'NON_FINITE_NUMBER', 'error', `nicht endliche Zahl: ${String(value)}.`));
      }
      continue;
    }
    if (t === 'string' || t === 'boolean') continue;
    if (t !== 'object') {
      out.push(issueOf(p, 'NON_JSON_VALUE', 'error', `unerlaubter Werttyp ${t}.`));
      continue;
    }
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i += 1) {
        stack.push({ value: value[i], path: `${p}[${i}]`, depth: depth + 1 });
      }
      continue;
    }
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (entry === undefined) {
        out.push(issueOf(`${p}.${key}`, 'NON_JSON_VALUE', 'error', 'undefined ist kein JSON-Wert.'));
        continue;
      }
      stack.push({ value: entry, path: p ? `${p}.${key}` : key, depth: depth + 1 });
    }
  }
}

function checkIdList(
  out: DeepValidationIssue[],
  entries: Array<{ uuid: unknown; name?: unknown }>,
  pathStr: string,
  maxCount: number,
  { requireUniqueUuid = true }: { requireUniqueUuid?: boolean } = {},
): Set<string> {
  const seen = new Set<string>();
  if (entries.length > maxCount) {
    out.push(issueOf(pathStr, 'OVER_LIMIT', 'error', `${entries.length} Eintraege > Maximum ${maxCount}.`));
    return seen;
  }
  entries.forEach((entry, i) => {
    checkString(out, entry.uuid, `${pathStr}[${i}].uuid`, PROJECT_LIMITS.MAX_ID_LEN, { allowEmpty: false });
    if (entry.name !== undefined) {
      checkString(out, entry.name, `${pathStr}[${i}].name`, PROJECT_LIMITS.MAX_NAME_LEN);
    }
    if (typeof entry.uuid === 'string') {
      if (requireUniqueUuid && seen.has(entry.uuid)) {
        out.push(issueOf(`${pathStr}[${i}].uuid`, 'DUPLICATE_ID', 'error', `UUID '${entry.uuid}' doppelt.`));
      }
      seen.add(entry.uuid);
    }
  });
  return seen;
}

/**
 * Vollstaendige, verschachtelte Validierung eines Projekt-Dokuments. Liefert
 * Fehler (blockieren jeden Schreib-/Lesevorgang) und dokumentierte Warnungen.
 */
export function validateProjectDeep(doc: MoodLabProjectDocument): DeepValidationResult {
  const issues: DeepValidationIssue[] = [];

  // 1. Endliche Zahlen / JSON-Werte ueber den gesamten Baum (inkl. raw).
  scanFiniteValues(doc, issues);

  // 2. Meta-Felder: strenge Laengenbegrenzungen.
  checkString(issues, doc.meta.name, 'meta.name', PROJECT_LIMITS.MAX_NAME_LEN);
  checkString(issues, doc.meta.description, 'meta.description', PROJECT_LIMITS.MAX_DESCRIPTION_LEN);
  checkString(issues, doc.meta.category, 'meta.category', PROJECT_LIMITS.MAX_CATEGORY_LEN);
  checkString(issues, doc.meta.createdAt, 'meta.createdAt', PROJECT_LIMITS.MAX_TIMESTAMP_LEN);
  checkString(issues, doc.meta.updatedAt, 'meta.updatedAt', PROJECT_LIMITS.MAX_TIMESTAMP_LEN);
  if (!Array.isArray(doc.meta.tags) || doc.meta.tags.length > PROJECT_LIMITS.MAX_TAGS) {
    issues.push(issueOf('meta.tags', 'OVER_LIMIT', 'error', `maximal ${PROJECT_LIMITS.MAX_TAGS} Tags.`));
  } else {
    doc.meta.tags.forEach((tag, i) =>
      checkString(issues, tag, `meta.tags[${i}]`, PROJECT_LIMITS.MAX_TAG_LEN),
    );
  }

  // 3. modelRef: Referenzen und strenge Maxima.
  const boneIds = new Set<string>();
  if (doc.modelRef) {
    const ref = doc.modelRef;
    checkString(issues, ref.source, 'modelRef.source', PROJECT_LIMITS.MAX_SOURCE_LEN);
    const elemIds = checkIdList(issues, ref.elements, 'modelRef.elements', PROJECT_LIMITS.MAX_ELEMENTS);
    // Duplikate sind bereits von checkIdList als DUPLICATE_ID gemeldet.
    void elemIds;
    ref.bones.forEach((bone, i) => {
      checkString(issues, bone.uuid, `modelRef.bones[${i}].uuid`, PROJECT_LIMITS.MAX_ID_LEN, { allowEmpty: false });
      checkString(issues, bone.name, `modelRef.bones[${i}].name`, PROJECT_LIMITS.MAX_NAME_LEN);
      if (bone.parent !== null) {
        checkString(issues, bone.parent, `modelRef.bones[${i}].parent`, PROJECT_LIMITS.MAX_ID_LEN);
      }
      if (typeof bone.uuid === 'string') {
        if (boneIds.has(bone.uuid)) {
          issues.push(issueOf(`modelRef.bones[${i}].uuid`, 'DUPLICATE_ID', 'error', `Bone-UUID '${bone.uuid}' doppelt.`));
        }
        boneIds.add(bone.uuid);
      }
    });
    if (ref.bones.length > PROJECT_LIMITS.MAX_BONES) {
      issues.push(issueOf('modelRef.bones', 'OVER_LIMIT', 'error', `${ref.bones.length} Bones > ${PROJECT_LIMITS.MAX_BONES}.`));
    }
    // Referenz-Integritaet: parent muss auf einen existierenden Bone verweisen
    // (UUID oder Name; real belegt: parser lieferter parent ist die Bone-UUID).
    const boneNames = new Set(ref.bones.map((b) => b.name));
    ref.bones.forEach((bone, i) => {
      if (bone.parent !== null && !boneIds.has(bone.parent) && !boneNames.has(bone.parent)) {
        issues.push(
          issueOf(
            `modelRef.bones[${i}].parent`,
            'BAD_REFERENCE',
            'error',
            `parent '${bone.parent}' verweist auf keinen existierenden Bone.`,
          ),
        );
      }
    });
  }

  // 4. Animationen: Clip-Ebene, Animator-Daten, Keyframes, IDs, Referenzen.
  if (doc.animations.length > PROJECT_LIMITS.MAX_ANIMATIONS) {
    issues.push(issueOf('animations', 'OVER_LIMIT', 'error', `${doc.animations.length} Animationen > ${PROJECT_LIMITS.MAX_ANIMATIONS}.`));
  }
  const clipIds = new Set<string>();
  const clipNames = new Set<string>();
  let totalKeyframes = 0;

  doc.animations.forEach((clip, ci) => {
    const base = `animations[${ci}]`;
    checkString(issues, clip.uuid, `${base}.uuid`, PROJECT_LIMITS.MAX_ID_LEN, { allowEmpty: false });
    checkString(issues, clip.name, `${base}.name`, PROJECT_LIMITS.MAX_NAME_LEN, { allowEmpty: false });
    checkFiniteNumber(issues, clip.length, `${base}.length`, PROJECT_LIMITS.MAX_DURATION, { min: 0 });
    checkFiniteNumber(issues, clip.snapping, `${base}.snapping`, 10_000, { min: 0 });
    if (typeof clip.uuid === 'string') {
      if (clipIds.has(clip.uuid)) {
        issues.push(issueOf(`${base}.uuid`, 'DUPLICATE_ID', 'error', `Clip-UUID '${clip.uuid}' doppelt.`));
      }
      clipIds.add(clip.uuid);
    }
    if (typeof clip.name === 'string') {
      if (clipNames.has(clip.name)) {
        issues.push(issueOf(`${base}.name`, 'DUPLICATE_ID', 'error', `Animationsname '${clip.name}' doppelt.`));
      }
      clipNames.add(clip.name);
    }

    const animatorEntries = Object.entries(clip.animators);
    if (animatorEntries.length > PROJECT_LIMITS.MAX_ANIMATORS_PER_CLIP) {
      issues.push(issueOf(`${base}.animators`, 'OVER_LIMIT', 'error', `${animatorEntries.length} Animatoren > ${PROJECT_LIMITS.MAX_ANIMATORS_PER_CLIP}.`));
    }

    // Referenz: Animator-Schluessel sind Bone-UUIDs und muessen (bei Modell)
    // im Modell existieren.
    if (doc.modelRef) {
      for (const [boneKey] of animatorEntries) {
        if (!boneIds.has(boneKey)) {
          issues.push(
            issueOf(
              `${base}.animators.${boneKey}`,
              'BAD_REFERENCE',
              'error',
              `Animator-Schluessel '${boneKey}' ist keine Bone-UUID des Modells.`,
            ),
          );
        }
      }
    }

    // Keyframe-UUIDs pro Clip eindeutig (real belegt: 42 Kollisionen NUR
    // ueber Clips hinweg im Quellmodell — projektweite Eindeutigkeit wuerde
    // echte Daten blockieren; findKeyframe/updateKeyframe arbeiten clip-lokal).
    const clipKfIds = new Set<string>();
    let clipKeyframes = 0;

    animatorEntries.forEach(([boneKey, animator]) => {
      const abase = `${base}.animators.${boneKey}`;
      checkString(issues, animator.name, `${abase}.name`, PROJECT_LIMITS.MAX_NAME_LEN);
      if (animator.type !== 'bone') {
        issues.push(issueOf(`${abase}.type`, 'BAD_REFERENCE', 'error', `unerlaubter Animator-Typ '${animator.type}'.`));
      }
      if (typeof animator.rotation_global !== 'boolean' || typeof animator.quaternion_interpolation !== 'boolean') {
        issues.push(issueOf(abase, 'SCHEMA_INVALID', 'error', 'Flags muessen boolesch sein.'));
      }
      if (animator.keyframes.length > PROJECT_LIMITS.MAX_KEYFRAMES_PER_ANIMATOR) {
        issues.push(issueOf(`${abase}.keyframes`, 'OVER_LIMIT', 'error', `${animator.keyframes.length} Keyframes > ${PROJECT_LIMITS.MAX_KEYFRAMES_PER_ANIMATOR}.`));
      }
      clipKeyframes += animator.keyframes.length;
      totalKeyframes += animator.keyframes.length;

      animator.keyframes.forEach((kf, ki) => {
        const kbase = `${abase}.keyframes[${ki}]`;
        checkString(issues, kf.uuid, `${kbase}.uuid`, PROJECT_LIMITS.MAX_ID_LEN, { allowEmpty: false });
        if (typeof kf.uuid === 'string') {
          if (clipKfIds.has(kf.uuid)) {
            issues.push(issueOf(`${kbase}.uuid`, 'DUPLICATE_ID', 'error', `Keyframe-UUID '${kf.uuid}' im Clip doppelt.`));
          }
          clipKfIds.add(kf.uuid);
        }
        // Zeitfenster: [0, Clip-Laenge] — haerte Identitaet zu clip-ops/addKeyframe.
        if (typeof kf.time !== 'number' || !Number.isFinite(kf.time)) {
          issues.push(issueOf(`${kbase}.time`, 'NON_FINITE_NUMBER', 'error', `Zeit nicht endlich: ${JSON.stringify(kf.time)}.`));
        } else if (kf.time < 0 || kf.time > clip.length + 1e-9) {
          issues.push(
            issueOf(
              `${kbase}.time`,
              'BAD_KEYFRAME',
              'error',
              `Zeit ${kf.time}s ausserhalb [0, ${clip.length}s].`,
            ),
          );
        }
        if (!Array.isArray(kf.data_points) || kf.data_points.length === 0) {
          issues.push(issueOf(`${kbase}.data_points`, 'BAD_KEYFRAME', 'error', 'data_points darf nicht leer sein.'));
        } else {
          if (kf.data_points.length > PROJECT_LIMITS.MAX_DATA_POINTS) {
            issues.push(issueOf(`${kbase}.data_points`, 'OVER_LIMIT', 'error', `${kf.data_points.length} Datenpunkte > ${PROJECT_LIMITS.MAX_DATA_POINTS}.`));
          }
          kf.data_points.forEach((point, pi) => {
            checkFiniteNumber(issues, point.x, `${kbase}.data_points[${pi}].x`, PROJECT_LIMITS.MAX_ABS_VALUE);
            checkFiniteNumber(issues, point.y, `${kbase}.data_points[${pi}].y`, PROJECT_LIMITS.MAX_ABS_VALUE);
            checkFiniteNumber(issues, point.z, `${kbase}.data_points[${pi}].z`, PROJECT_LIMITS.MAX_ABS_VALUE);
          });
        }
        checkFiniteNumber(issues, kf.color, `${kbase}.color`, PROJECT_LIMITS.MAX_ABS_COLOR);
        if (typeof kf.interpolation !== 'string') {
          issues.push(issueOf(`${kbase}.interpolation`, 'SCHEMA_INVALID', 'error', 'interpolation muss ein Enum-Wert sein.'));
        }
        if (typeof kf.channel !== 'string') {
          issues.push(issueOf(`${kbase}.channel`, 'SCHEMA_INVALID', 'error', 'channel muss ein Enum-Wert sein.'));
        }
      });
    });

    if (clipKeyframes > PROJECT_LIMITS.MAX_KEYFRAMES_PER_CLIP) {
      issues.push(issueOf(`${base}`, 'OVER_LIMIT', 'error', `${clipKeyframes} Keyframes > ${PROJECT_LIMITS.MAX_KEYFRAMES_PER_CLIP}.`));
    }

    // Semantik-Validierung des Shared Core (@moodlab/animation-core):
    // Zeitfenster, Werte, Bone-Zuordnung, Slot-Duplikate. Harte Fehler-Codes
    // blockieren; 'length'/Warnungen sind dokumentierte Warnungen.
    try {
      const report = validateClip(clip, doc.modelRef?.bones ?? []);
      for (const item of report.issues) {
        const severity: 'error' | 'warning' = CLIP_ERROR_CODES.has(item.code) ? 'error' : 'warning';
        issues.push(
          issueOf(
            `${base}.validateClip.${item.code}`,
            severity === 'error' ? 'BAD_KEYFRAME' : `warn:${item.code}`,
            severity,
            item.message,
          ),
        );
      }
    } catch (e) {
      issues.push(issueOf(`${base}`, 'SCHEMA_INVALID', 'error', `validateClip fehlgeschlagen: ${(e as Error).message}`));
    }
  });

  if (totalKeyframes > PROJECT_LIMITS.MAX_TOTAL_KEYFRAMES) {
    issues.push(issueOf('animations', 'OVER_LIMIT', 'error', `${totalKeyframes} Keyframes gesamt > ${PROJECT_LIMITS.MAX_TOTAL_KEYFRAMES}.`));
  }

  const errors = issues.filter((i) => i.severity === 'error');
  return { ok: errors.length === 0, errors, warnings: issues.filter((i) => i.severity === 'warning') };
}

function assertDeepValid(doc: MoodLabProjectDocument): void {
  const result = validateProjectDeep(doc);
  if (!result.ok) {
    const detail = result.errors
      .slice(0, 20)
      .map((i) => `${i.path || '(root)'} [${i.code}]: ${i.message}`)
      .join('; ');
    throw new ProjectError(
      'SCHEMA_INVALID',
      `Tiefe Validierung fehlgeschlagen (${result.errors.length} Fehler): ${detail}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Laden und atomares Schreiben
// ---------------------------------------------------------------------------

function toProjectError(e: unknown, fallback: ProjectErrorCode): ProjectError {
  if (e instanceof ProjectError) return e;
  if (e instanceof ProjectSchemaError) {
    return new ProjectError('SCHEMA_INVALID', e.message.replace(/^\[[A-Z_]+\]\s*/, ''));
  }
  return new ProjectError(fallback, (e as Error).message);
}

export function loadProject(projectPath: string, roots?: string[]): { path: string; doc: MoodLabProjectDocument } {
  const abs = resolveWithinRoots(projectPath, { mustExist: true, roots });
  const stat = fs.statSync(abs);
  if (!stat.isFile()) {
    throw new ProjectError('READ_FAILED', `Projektpfad ist keine Datei: '${projectPath}'.`);
  }
  if (stat.size > PROJECT_LIMITS.MAX_PROJECT_BYTES) {
    throw new ProjectError(
      'TOO_LARGE',
      `Projektdatei ${stat.size} Bytes > Limit ${PROJECT_LIMITS.MAX_PROJECT_BYTES} Bytes.`,
    );
  }
  const text = fs.readFileSync(abs, 'utf8');
  assertTextLimits(text);
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch (e) {
    throw new ProjectError('JSON_PARSE', `Projektdatei ist kein gueltiges JSON: ${(e as Error).message}`);
  }
  try {
    const parsed = parseMoodLabProject(doc);
    assertDeepValid(parsed);
    return { path: abs, doc: parsed };
  } catch (e) {
    throw toProjectError(e, 'SCHEMA_INVALID');
  }
}

function assertTextLimits(text: string): void {
  if (Buffer.byteLength(text, 'utf8') > PROJECT_LIMITS.MAX_PROJECT_BYTES) {
    throw new ProjectError(
      'TOO_LARGE',
      `Text ${Buffer.byteLength(text, 'utf8')} Bytes > Limit ${PROJECT_LIMITS.MAX_PROJECT_BYTES} Bytes.`,
    );
  }
  let lineStart = 0;
  for (let i = 0; i <= text.length; i += 1) {
    if (i === text.length || text.charCodeAt(i) === 10) {
      if (i - lineStart > PROJECT_LIMITS.MAX_LINE_BYTES) {
        throw new ProjectError(
          'LINE_TOO_LONG',
          `Zeile bei Offset ${lineStart} ist ${i - lineStart} Bytes > Limit ${PROJECT_LIMITS.MAX_LINE_BYTES} Bytes.`,
        );
      }
      lineStart = i + 1;
    }
  }
}

export interface AtomicWriteOptions {
  roots?: string[];
  /** true: vorhandenes Ziel darf ersetzt werden (bewusster Akt). Default: verweigert. */
  overwrite?: boolean;
}

/**
 * Atomarer Schreibvorgang (unvorhersehbarer tmp-Name mit O_EXCL + fsync +
 * rename) innerhalb der erlaubten Wurzeln.
 *   - Blindes Ueberschreiben existierender Dateien wird verweigert, sofern
 *     `overwrite` nicht gesetzt ist (strukturierter Fehler `[FILE_EXISTS]`).
 *   - Sofort vor dem Rename laeuft `guardWriteTarget` (Symlink-/
 *     realpath-Einschluss-Erneutpruefung gegen Schreib-Races).
 */
export function atomicWrite(filePath: string, text: string, opts: AtomicWriteOptions = {}): string {
  assertTextLimits(text);
  const abs = resolveWithinRoots(filePath, { roots: opts.roots });
  const dir = path.dirname(abs);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    throw new ProjectError('WRITE_FAILED', `Zielverzeichnis existiert nicht: '${dir}'.`);
  }
  if (fs.existsSync(abs) && opts.overwrite !== true) {
    throw new ProjectError(
      'FILE_EXISTS',
      `Zieldatei existiert bereits (kein blindes Ueberschreiben): '${abs}'. ` +
        'Anderen Pfad waehlen, Datei loeschen oder explizites Ueberschreiben erlauben.',
    );
  }

  const tmp = `${abs}.tmp-${process.pid}-${randomBytes(6).toString('hex')}`;
  let fd: number | null = null;
  try {
    fd = fs.openSync(tmp, 'wx', 0o600);
    fs.writeFileSync(fd, text, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;

    // Race-Schutz: erneute Ziel-/Wurzelpruefung direkt vor dem Rename.
    guardWriteTarget(abs, opts.roots);
    if (fs.existsSync(abs) && fs.lstatSync(abs).isSymbolicLink()) {
      throw new ProjectError('WRITE_FAILED', `Schreibziel ist inzwischen ein Symlink: '${abs}'.`);
    }
    fs.renameSync(tmp, abs);

    // Best effort: Verzeichnis-Eintrag persistent machen.
    try {
      const dfd = fs.openSync(dir, 'r');
      fs.fsyncSync(dfd);
      fs.closeSync(dfd);
    } catch {
      // Nicht ueberall unterstuetzt (z.B. Windows) — Fehler hier sind unkritisch.
    }
    return abs;
  } catch (e) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // egal
      }
    }
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // egal
    }
    if (e instanceof ProjectError || e instanceof PathSecurityError) throw e;
    throw toProjectError(e, 'WRITE_FAILED');
  }
}

export function saveProject(
  projectPath: string,
  doc: MoodLabProjectDocument | Record<string, unknown>,
  opts: AtomicWriteOptions = {},
): string {
  let valid: MoodLabProjectDocument;
  try {
    valid = parseMoodLabProject(doc);
    // Tiefe Validierung VOR dem Schreiben (Keyframes, Animator-Daten, IDs,
    // Referenzen, endliche Zahlen, strenge Maxima).
    assertDeepValid(valid);
  } catch (e) {
    throw toProjectError(e, 'SCHEMA_INVALID');
  }
  const stamped: MoodLabProjectDocument = {
    ...valid,
    meta: { ...valid.meta, updatedAt: new Date().toISOString() },
  };
  return atomicWrite(projectPath, `${JSON.stringify(stamped, null, 2)}\n`, {
    ...opts,
    overwrite: true,
  });
}

export function projectDir(projectAbsPath: string): string {
  return path.dirname(projectAbsPath);
}
