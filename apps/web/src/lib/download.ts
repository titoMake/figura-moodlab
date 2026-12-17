/**
 * Echte Figura-kompatible Downloads (Mission 2, Abschnitt 5).
 *
 * Datei- und Inhaltsspezifikationen stammen aus der offiziellen
 * Figura-/Blockbench-Doku:
 *  1. `.bbmodel` mit integrierten Animationen — das Blockbench-Projektformat
 *     (meta/resolution/elements/groups/outliner/textures/animations), erzeugt
 *     ueber den getesteten Serializer `serializeBbmodel` (@moodlab/figura-format)
 *     und validiert ueber den vorhandenen `validateExport`-Validator
 *     (Roundtrip: unberuehrte Felder bleiben strukturell identisch).
 *  2. Einzelne Animationsdatei: der UNVERAENDERTE `animations[]`-Eintrag einer
 *     .bbmodel (Blockbench/Figura-Feldformat: uuid/name/loop/override/length/
 *     snapping/group_name/scope/animators[keyframes ...]). Genau dieses Format
 *     wird vom getesteten Parser `toClip` gelesen und von `serializeBbmodel`
 *     verlustfrei wieder integriert (siehe download.test.ts Roundtrips).
 *  3. Figura-Avatar-Paket als echtes ZIP mit Modul-Struktur laut offizieller
 *     Figura-Wiki (wiki.figuramc.org, "Avatar Metadata"/Dateisystem):
 *     `avatar.json` (Metadaten; markiert den Avatar), `avatar.bbmodel`
 *     (Modell + Animationen), `*.lua` (werden als Skripte ausgefuehrt),
 *     zusaetzliche Dateien (anim-Einzeldateien, manifest.json) werden von
 *     Figura ignoriert und stören den Avatar nicht.
 *  4. Optionale Lua-Steuerung (`buildFiguraLuaControl`): REFERENZIERT die
 *     Original-Animationen ueber Figuras `animations.<model>.<name>` und
 *     enthaelt zusaetzlich eine manuelle Pose-Funktion MIT NUR LINEARER
 *     Interpolation. catmullrom-Schluessel werden dabei linear genaehert —
 *     das steht sichtbar in der Datei und im manifest.json. Es wird bewusst
 *     NICHT behauptet, Kurven exakt abzubilden.
 *  5. Kategorie- und Gesamtbibliotheks-Archiv (ZIP) ueber dieselbe
 *     Zip-Struktur.
 *
 * Nicht abgebildete Eigenschaften werden nicht still entfernt: entweder
 * bleiben sie als Rohdaten erhalten (.bbmodel) oder sie erscheinen sichtbar
 * in den `notes` jedes Exports bzw. im manifest.json.
 *
 * Bewusst ohne externe Abhaengigkeiten (eigener ZIP-Writer mit CRC32,
 * STORE-Verfahren) und ohne Zeit/IDs in den Ausgaben — Exporte sind
 * reproduzierbar byte-identisch.
 */

import { DEFAULT_META, type AnimationClip, type Interpolation, type Vec3 } from '@moodlab/animation-core';
import {
  parseBbmodel,
  serializeBbmodel,
  toClip,
  validateExport,
  type JsonObject,
  type ValidationResult,
} from '@moodlab/figura-format';
import type { MoodCategoryId, MoodEntry } from '../data/library';
import type { FiguraAnimation } from '../types/figura';

export const EXPORT_FORMAT = 'figura-animation' as const;
export const EXPORT_FORMAT_VERSION = 1 as const;

const GENERATOR = 'MoodLab 0.1.0';

function requireNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${label} darf nicht leer sein.`);
  }
  return value;
}

/* ------------------------------------------------------------------ */
/* Bestehender Bibliotheks-Export (bleibt unveraendert stabil)         */
/* ------------------------------------------------------------------ */

/**
 * Erzeugt eine reproduzierbar-identische Export-Datei: kein Timestamp, keine
 * Zufalls-IDs — bei gleichem Stand kommt byte-identisches JSON heraus.
 */
export function buildAnimationExport(entry: MoodEntry): string {
  const payload = {
    format: EXPORT_FORMAT,
    format_version: EXPORT_FORMAT_VERSION,
    generator: GENERATOR,
    provenance: {
      source: 'tests/own-animation-fixtures',
      model: 'packages/figura-format/data/demo.bbmodel.json',
      animation_name: entry.name,
      category: entry.category,
    },
    animation: entry.source,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function animationExportFilename(entry: MoodEntry): string {
  requireNonEmptyString(entry.name, 'entry.name');
  return `${entry.name}.animation.json`;
}

/* ------------------------------------------------------------------ */
/* ZIP (echt: CRC32 + Zentralverzeichnis, STORE ohne Kompression)      */
/* ------------------------------------------------------------------ */

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc = CRC_TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  name: string;
  data: Uint8Array | string;
}

export interface ReadZipEntry {
  name: string;
  data: Uint8Array;
  crc32: number;
}

function u16(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff];
}

function u32(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];
}

/**
 * Baut ein echtes ZIP (ohne Kompression, UTF-8-Namen, feste Zeitstempel
 * fuer Reproduzierbarkeit). Enthaelt lokale Eintraege, Zentralverzeichnis
 * und End-of-Central-Directory wie in APPNOTE.TXT spezifiziert.
 */
export function createZip(entries: readonly ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let localSize = 0;

  for (const entry of entries) {
    requireNonEmptyString(entry.name, 'ZIP-Eintrag-Name');
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = typeof entry.data === 'string' ? encoder.encode(entry.data) : entry.data;
    const crc = crc32(dataBytes);
    const localHeader = Uint8Array.from([
      ...u32(0x04034b50),
      ...u16(20), // benoetigte Version
      ...u16(0x0800), // UTF-8-Namen
      ...u16(0), // STORE
      ...u16(0), // Zeit (fix)
      ...u16(0x0021), // Datum 1980-01-01 (fix, reproduzierbar)
      ...u32(crc),
      ...u32(dataBytes.length),
      ...u32(dataBytes.length),
      ...u16(nameBytes.length),
      ...u16(0), // kein Extra-Feld
    ]);
    localChunks.push(localHeader, nameBytes, dataBytes);
    const centralHeader = Uint8Array.from([
      ...u32(0x02014b50),
      ...u16(20), // erstellt von
      ...u16(20), // benoetigte Version
      ...u16(0x0800),
      ...u16(0),
      ...u16(0),
      ...u16(0x0021),
      ...u32(crc),
      ...u32(dataBytes.length),
      ...u32(dataBytes.length),
      ...u16(nameBytes.length),
      ...u16(0), // Extra
      ...u16(0), // Kommentar
      ...u16(0), // Disknummer
      ...u16(0), // Interne Attribute
      ...u32(0), // Externe Attribute
      ...u32(localSize),
    ]);
    centralChunks.push(centralHeader, nameBytes);
    localSize += localHeader.length + nameBytes.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const eocd = Uint8Array.from([
    ...u32(0x06054b50),
    ...u16(0),
    ...u16(0),
    ...u16(entries.length),
    ...u16(entries.length),
    ...u32(centralSize),
    ...u32(localSize),
    ...u16(0),
  ]);

  const out = new Uint8Array(localSize + centralSize + eocd.length);
  let cursor = 0;
  for (const chunk of [...localChunks, ...centralChunks, eocd]) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out;
}

/**
 * Liest ein erzeugtes ZIP wieder ein und prueft CRC32 je Eintrag echt nach
 * (Roundtrip-Nachweis fuer Tests und Smoke-Laufe).
 */
export function readZipEntries(bytes: Uint8Array): ReadZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= 0; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Kein ZIP-Endverzeichnis (EOCD) gefunden.');
  const count = view.getUint16(eocdOffset + 10, true);
  const centralOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');
  const out: ReadZipEntry[] = [];
  let pointer = centralOffset;
  for (let i = 0; i < count; i += 1) {
    if (view.getUint32(pointer, true) !== 0x02014b50) throw new Error(`Zentralverzeichnis-Eintrag ${i} ist beschaedigt.`);
    const crc = view.getUint32(pointer + 16, true);
    const size = view.getUint32(pointer + 20, true);
    const nameLen = view.getUint16(pointer + 28, true);
    const extraLen = view.getUint16(pointer + 30, true);
    const commentLen = view.getUint16(pointer + 32, true);
    const localOffset = view.getUint32(pointer + 42, true);
    const name = decoder.decode(bytes.subarray(pointer + 46, pointer + 46 + nameLen));
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const data = bytes.slice(dataStart, dataStart + size);
    const actual = crc32(data);
    if (actual !== crc) {
      throw new Error(`CRC32-Fehler in "${name}": erwartet ${crc}, erhalten ${actual}`);
    }
    out.push({ name, data, crc32: crc });
    pointer += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Einzelne Animationsdatei (Blockbench/Figura animations[]-Format)     */
/* ------------------------------------------------------------------ */

export type AnimationSource =
  | { kind: 'raw'; raw: JsonObject }
  | { kind: 'clip'; clip: AnimationClip };

function animationNameOf(source: AnimationSource): string {
  const name = source.kind === 'raw' ? source.raw['name'] : source.clip.name;
  return requireNonEmptyString(name, 'Animationsname');
}

function toCanonicalClip(source: AnimationSource, path: string): AnimationClip {
  return source.kind === 'raw' ? toClip(source.raw, path) : source.clip;
}

function isJsonObjectLike(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Einzelne Animationsdatei = der unveraenderte `animations[]`-Eintrag einer
 * .bbmodel (Blockbench/Figura-Feldformat). Das ist genau das Format, das
 * `toClip` liest und `serializeBbmodel` verlustfrei reintegriert.
 */
export function buildAnimationEntryFile(animation: FiguraAnimation | JsonObject): string {
  if (!isJsonObjectLike(animation)) {
    throw new TypeError('Animation muss ein .bbmodel-animations[]-Eintrag (Objekt) sein.');
  }
  requireNonEmptyString(animation['name'], 'Animationsname');
  return `${JSON.stringify(animation, null, 2)}\n`;
}

export function animationEntryFilename(name: string): string {
  return `${requireNonEmptyString(name, 'Animationsname')}.anim.json`;
}

/* ------------------------------------------------------------------ */
/* .bbmodel mit integrierten Animationen                               */
/* ------------------------------------------------------------------ */

export interface ExportNote {
  code: string;
  message: string;
}

export interface BbmodelExport {
  fileName: string;
  text: string;
  animationNames: string[];
  /** Ergebnis des vorhandenen validateExport-Validators inkl. Roundtrip. */
  validation: ValidationResult;
  /** Sichtbare Dokumentation aller Grenzen/nicht modellierter Felder. */
  notes: ExportNote[];
}

export interface BbmodelExportOptions {
  /** Rohe .bbmodel-Modellstruktur (Modell + Texturen), unveraendert Basis. */
  modelRaw: JsonObject;
  /** Zu integrierende Animationen (Rohdaten oder Editor-Clips). */
  animations: readonly AnimationSource[];
  fileName?: string;
  modelName?: string;
}

const KNOWN_MODEL_KEYS = new Set(['meta', 'resolution', 'elements', 'groups', 'outliner', 'textures']);

/**
 * Erzeugt eine vollstaendige .bbmodel mit integrierten Animationen.
 * Nicht modellierte Rohfelder bleiben erhalten (Roundtrip-Garantie des
 * Serializers); Grenzen werden in `notes` sichtbar dokumentiert.
 */
export function buildBbmodelExport(options: BbmodelExportOptions): BbmodelExport {
  if (!isJsonObjectLike(options.modelRaw)) {
    throw new TypeError('modelRaw muss eine rohe .bbmodel-Struktur sein.');
  }
  const fileName = requireNonEmptyString(options.fileName ?? 'avatar.bbmodel', 'fileName');
  const raw = structuredClone(options.modelRaw);
  const rawAnimations: unknown[] = Array.isArray(raw['animations']) ? ([...(raw['animations'] as unknown[])] as unknown[]) : [];
  const byKey = new Map<string, number>();
  rawAnimations.forEach((anim, i) => {
    if (isJsonObjectLike(anim)) {
      if (typeof anim['uuid'] === 'string') byKey.set(anim['uuid'], i);
      if (typeof anim['name'] === 'string') byKey.set(anim['name'], i);
    }
  });

  const clips: AnimationClip[] = [];
  const animationNames: string[] = [];
  options.animations.forEach((source, i) => {
    const name = animationNameOf(source);
    animationNames.push(name);
    const clip = toCanonicalClip(source, `animations[${i}]`);
    clips.push(clip);
    if (source.kind === 'raw') {
      const existing = byKey.get(name) ?? (typeof source.raw['uuid'] === 'string' ? byKey.get(source.raw['uuid']) : undefined);
      if (existing !== undefined) {
        rawAnimations[existing] = source.raw;
      } else {
        byKey.set(name, rawAnimations.length);
        if (typeof source.raw['uuid'] === 'string') byKey.set(source.raw['uuid'], rawAnimations.length);
        rawAnimations.push(source.raw);
      }
    }
  });
  raw['animations'] = rawAnimations as never;

  const document = {
    meta: { ...DEFAULT_META, model_format: 'figura' },
    clips,
  };
  const serialized = serializeBbmodel(document, raw);
  const reParsed = parseBbmodel(serialized.json);
  const validation = validateExport(document, reParsed.model, { raw: serialized.json });

  const notes: ExportNote[] = [];
  const extraKeys = Object.keys(options.modelRaw).filter((key) => !KNOWN_MODEL_KEYS.has(key) && key !== 'animations');
  if (extraKeys.length > 0) {
    notes.push({
      code: 'unmodelled_fields_preserved',
      message: `Nicht modellierte Modell-Felder bleiben unveraendert erhalten: ${extraKeys.join(', ')}.`,
    });
  }
  notes.push({
    code: 'animation_raw_fields_preserved',
    message:
      'Rohfelder der Animationen (group_name, scope, blend_weight, anim_time_update, start_delay, loop_delay, selected) bleiben erhalten; Editor-bearbeitete Clips werden mit ihren Original-Rohfeldern zusammengefuehrt.',
  });

  const interpolationCounts = new Map<Interpolation, number>();
  for (const clip of clips) {
    for (const animator of Object.values(clip.animators)) {
      for (const kf of animator.keyframes) {
        interpolationCounts.set(kf.interpolation, (interpolationCounts.get(kf.interpolation) ?? 0) + 1);
      }
    }
  }
  const catmullrom = interpolationCounts.get('catmullrom' as Interpolation) ?? 0;
  if (catmullrom > 0) {
    notes.push({
      code: 'catmullrom_kept',
      message: `${catmullrom} catmullrom-Keyframes bleiben in der .bbmodel unveraendert; NUR die optionale Lua-Ausgabe interpoliert dort linear (Naeherung, dort sichtbar dokumentiert).`,
    });
  }
  if (serialized.rewrittenClips > 0) {
    notes.push({
      code: 'clip_rebuild',
      message: `${serialized.rewrittenClips} Animation(en) wurden aus Editor-Clips neu aufgebaut; nicht modellierte Datenpunkt-Felder (z.B. eine w-Komponente) existieren dann nur noch als x/y/z. Unveraenderte Animationen bleiben byte-identisch (${serialized.preservedClips} uebernommen).`,
    });
  }
  if (!validation.ok) {
    notes.push({
      code: 'export_validation',
      message: `validateExport meldet ${validation.errors.length} Fehler und ${validation.warnings.length} Hinweise (Details im validation-Feld) — der Export ist erstellt, aber nicht fehlerfrei.`,
    });
  }

  return {
    fileName,
    text: `${JSON.stringify(serialized.json, null, 2)}\n`,
    animationNames,
    validation,
    notes,
  };
}

/* ------------------------------------------------------------------ */
/* Lua-Steuerung (Referenz + NUR lineare manuelle Interpolation)       */
/* ------------------------------------------------------------------ */

export interface LuaControlOptions {
  /** Modellpfad in Figura (Dateiname der .bbmodel ohne Endung), z.B. "avatar". */
  modelPath: string;
  animations: readonly AnimationSource[];
  /** Modulname (Datei ohne .lua) — auch autoScripts-faehig. */
  moduleName?: string;
}

function luaString(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function luaNumber(value: number): string {
  return Number.isFinite(value) ? String(Math.round(value * 1e6) / 1e6) : '0';
}

function clipToRawEntry(clip: AnimationClip): JsonObject {
  const animators: JsonObject = {};
  for (const [boneUuid, animator] of Object.entries(clip.animators)) {
    animators[boneUuid] = {
      name: animator.name,
      type: animator.type,
      rotation_global: animator.rotation_global,
      quaternion_interpolation: animator.quaternion_interpolation,
      keyframes: animator.keyframes.map((kf) => ({
        channel: kf.channel,
        data_points: kf.data_points.map((p) => ({ x: p.x, y: p.y, z: p.z })),
        uuid: kf.uuid,
        time: kf.time,
        color: kf.color,
        interpolation: kf.interpolation,
      })),
    } as unknown as JsonObject;
  }
  return {
    uuid: clip.uuid,
    name: clip.name,
    loop: clip.loop,
    override: clip.override,
    length: clip.length,
    snapping: clip.snapping,
    animators,
  };
}

function clipPoseData(clip: AnimationClip): string {
  const parts: string[] = [];
  const boneLookupEntries = Object.entries(clip.animators).filter(([, animator]) => animator.keyframes.length > 0);
  for (const [boneUuid, animator] of boneLookupEntries) {
    const channels: Record<string, string[]> = {};
    for (const kf of animator.keyframes) {
      const dp = kf.data_points[0] ?? ({ x: 0, y: 0, z: 0 } as Vec3);
      const list = channels[kf.channel] ?? (channels[kf.channel] = []);
      list.push(`{t=${luaNumber(kf.time)},x=${luaNumber(dp.x)},y=${luaNumber(dp.y)},z=${luaNumber(dp.z)}}`);
    }
    const channelText = Object.entries(channels)
      .map(([channel, list]) => `${channel}={${list.join(',')}}`)
      .join(',');
    parts.push(`[${luaString(animator.name)}]={uuid=${luaString(boneUuid)},${channelText}}`);
  }
  return `{${parts.join(',')}}`;
}

/**
 * Generiert eine Figura-Lua-Steuerung. Sichtbare Dokumentation in der
 * Datei selbst: Figuras eigene Animationswiedergabe (`animations.<model>.*`)
 * bildet die Originalkurven ab; die generierte manuelle Pose-Funktion
 * `poseAt` interpoliert AUSSCHLIESLICH LINEAR — catmullrom wird genaehert,
 * Rotationen werden ohne Kuerzestwinkel-Logik interpoliert (offene Grenze).
 */
export function buildFiguraLuaControl(options: LuaControlOptions): string {
  const modelPath = requireNonEmptyString(options.modelPath, 'modelPath');
  const moduleName = requireNonEmptyString(options.moduleName ?? 'moodlab_control', 'moduleName');
  const clipSnippets: string[] = [];
  const catmullromClips: string[] = [];
  const names: string[] = [];
  options.animations.forEach((source, i) => {
    const name = animationNameOf(source);
    names.push(name);
    const clip = toCanonicalClip(source, `animations[${i}]`);
    let catmullrom = 0;
    for (const animator of Object.values(clip.animators)) {
      for (const kf of animator.keyframes) {
        if (kf.interpolation === 'catmullrom') catmullrom += 1;
      }
    }
    if (catmullrom > 0) catmullromClips.push(`${name} (${catmullrom} Keyframes)`);
    clipSnippets.push(
      `[${luaString(name)}]={length=${luaNumber(clip.length)},loop=${luaString(clip.loop)},parts=${clipPoseData(clip)}},`,
    );
  });

  const catmullromNote =
    catmullromClips.length > 0
      ? [
          `-- CATMULLROM-NAEHERUNG: ${catmullromClips.join(', ')}.`,
          '-- Diese Keyframes liegen in der .bbmodel unveraendert vor; die manuelle',
          '-- poseAt-Funktion interpoliert sie wie alle anderen Kanaele LINEAR.',
          '-- Figuras eigene Wiedergabe (animations.' + modelPath + '.*) bleibt originalgetreu.',
        ].join('\n')
      : '-- Alle uebergebenen Keyframes sind linear; keine Kurvennaeherung noetig.';

  const header = [
    `-- ${moduleName}.lua — generiert von ${GENERATOR}`,
    '-- Figura-Avatar-Steuerung (offizielle Figura-Lua-API).',
    '--',
    '-- INTERPOLATION: NUR LINEAR.',
    catmullromNote,
    '-- Rotationen werden linear interpoliert (keine Kuerzestwinkel-Logik) —',
    '-- bewusst dokumentierte Grenze, keine erfundene Kurvengenauigkeit.',
    '--',
    `-- Modelldatei: ${modelPath}.bbmodel — Animationen unter animations.${modelPath}.<name>`,
  ].join('\n');

  const body = `
local CLIPS = {${clipSnippets.join('\n')}}

local MoodLab = {}
MoodLab.modelPath = ${luaString(modelPath)}
MoodLab.clips = CLIPS

local function lerp(a, b, t)
  return a + (b - a) * t
end

local function sampleChannel(keys, t)
  if #keys == 0 then return nil end
  if t <= keys[1].t then return keys[1] end
  if t >= keys[#keys].t then return keys[#keys] end
  for i = 2, #keys do
    local a, b = keys[i - 1], keys[i]
    if t <= b.t then
      local span = b.t - a.t
      local alpha = span > 0 and (t - a.t) / span or 0
      return { x = lerp(a.x, b.x, alpha), y = lerp(a.y, b.y, alpha), z = lerp(a.z, b.z, alpha) }
    end
  end
  return keys[#keys]
end

-- Spielt die Original-Animation ueber Figuras Animations-API ab.
function MoodLab.play(name)
  local anim = animations[MoodLab.modelPath][name]
  if anim == nil then error("Unbekannte Animation: " .. tostring(name)) end
  anim:play()
  return anim
end

function MoodLab.stop(name)
  local anim = animations[MoodLab.modelPath][name]
  if anim ~= nil then anim:stop() end
end

function MoodLab.stopAll()
  for name, _ in pairs(CLIPS) do MoodLab.stop(name) end
end

function MoodLab.list()
  local out = {}
  for name, clip in pairs(CLIPS) do
    out[#out + 1] = { name = name, length = clip.length, loop = clip.loop }
  end
  return out
end

-- Manuelle Pose mit NUR LINEARER Interpolation (siehe Kopfkommentar).
function MoodLab.poseAt(name, t)
  local clip = CLIPS[name]
  if clip == nil then error("Unbekannte Animation: " .. tostring(name)) end
  for partName, part in pairs(clip.parts) do
    local node = models[MoodLab.modelPath][partName]
    if node ~= nil then
      local rot = sampleChannel(part.rotation or {}, t)
      local pos = sampleChannel(part.position or {}, t)
      local scl = sampleChannel(part.scale or {}, t)
      if rot ~= nil then node:setRot(rot.x, rot.y, rot.z) end
      if pos ~= nil then node:setPos(pos.x, pos.y, pos.z) end
      if scl ~= nil then node:setScale(scl.x, scl.y, scl.z) end
    end
  end
end

-- Setzt alle animierten Parts auf die Ruhelage zurueck.
function MoodLab.resetPose()
  for _, clip in pairs(CLIPS) do
    for partName, _ in pairs(clip.parts) do
      local node = models[MoodLab.modelPath][partName]
      if node ~= nil then
        node:setRot(0, 0, 0)
        node:setPos(0, 0, 0)
        node:setScale(1, 1, 1)
      end
    end
  end
end
`.trim();

  const exported = `-- Exportierte Animationen: ${names.join(', ')}`;
  return `${header}\n${exported}\n\nlocal _ = nil\n${body}\n\nreturn MoodLab\n`;
}

/* ------------------------------------------------------------------ */
/* Figura-Avatar-Paket (echtes ZIP, Modul-Struktur laut Figura-Wiki)   */
/* ------------------------------------------------------------------ */

export interface ArchiveResult {
  fileName: string;
  bytes: Uint8Array;
  entries: string[];
  /** Sichtbare Hinweise/Grenzen des Archivs (nichts stillschweigend). */
  notes: ExportNote[];
}

export interface FiguraAvatarPackageOptions {
  name: string;
  description?: string;
  modelRaw: JsonObject;
  animations: readonly AnimationSource[];
  /** Lua-Steuerung einbetten (Default: ja). */
  includeLua?: boolean;
  /** Dateiname der .bbmodel ohne Endung (Default: "avatar"). */
  modelName?: string;
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug === '' ? 'avatar' : slug;
}

/**
 * Figura-Avatar-Paket laut offizieller Figura-Wiki:
 * `avatar.json` (Metadaten; dessen Vorhandensein markiert den Avatar),
 * `*.bbmodel` (Modell + Animationen), `*.lua` (Skripte). Zusaetzliche
 * Dateien (anim-Einzeldateien, manifest.json) ignoriert Figura gefahrlos.
 */
export function buildFiguraAvatarPackage(options: FiguraAvatarPackageOptions): ArchiveResult {
  const name = requireNonEmptyString(options.name, 'Avatarname');
  const modelName = slugify(options.modelName ?? 'avatar');
  const includeLua = options.includeLua !== false;
  const moduleName = 'moodlab_control';

  const bbmodel = buildBbmodelExport({
    modelRaw: options.modelRaw,
    animations: options.animations,
    fileName: `${modelName}.bbmodel`,
    modelName,
  });

  const avatarJson: JsonObject = {
    name,
    autoScripts: includeLua ? ([moduleName] as never) : ([] as never),
  };
  if (options.description !== undefined && options.description !== '') {
    avatarJson['description'] = options.description;
  }

  const entries: ZipEntry[] = [
    { name: 'avatar.json', data: `${JSON.stringify(avatarJson, null, 2)}\n` },
    { name: `${modelName}.bbmodel`, data: bbmodel.text },
  ];
  if (includeLua) {
    entries.push({
      name: `${moduleName}.lua`,
      data: buildFiguraLuaControl({ modelPath: modelName, animations: options.animations, moduleName }),
    });
  }
  for (const source of options.animations) {
    const animationName = animationNameOf(source);
    const rawEntry = source.kind === 'raw' ? source.raw : clipToRawEntry(source.clip);
    entries.push({
      name: `animations/${animationEntryFilename(animationName)}`,
      data: buildAnimationEntryFile(rawEntry),
    });
  }

  const notes: ExportNote[] = [
    ...bbmodel.notes,
    {
      code: 'avatar_json_minimal',
      message:
        'avatar.json enthaelt nur belegte offizielle Metadatenfelder (name, description, autoScripts); "version" wurde bewusst NICHT gesetzt (bedeutet laut Figura-Wiki eine Mindest-Figura-Version, die hier nicht behauptet wird).',
    },
  ];
  if (includeLua) {
    notes.push({
      code: 'lua_linear_only',
      message: 'moodlab_control.lua interpoliert in poseAt nur linear; catmullrom-Schluessel werden gemaess Dateikommentar genaehert.',
    });
  }
  const manifest = {
    generator: GENERATOR,
    format: 'figura-avatar-package',
    avatar: { name, model: `${modelName}.bbmodel` },
    animations: bbmodel.animationNames.map((n) => ({ name: n, file: `animations/${animationEntryFilename(n)}` })),
    notes,
  };
  entries.push({ name: 'manifest.json', data: `${JSON.stringify(manifest, null, 2)}\n` });

  return {
    fileName: `${slugify(name)}.figura.zip`,
    bytes: createZip(entries),
    entries: entries.map((e) => e.name),
    notes,
  };
}

/* ------------------------------------------------------------------ */
/* Kategorie- und Bibliotheks-Archive                                  */
/* ------------------------------------------------------------------ */

export function buildCategoryArchive(category: MoodCategoryId, entries: readonly MoodEntry[]): ArchiveResult {
  requireNonEmptyString(category, 'Kategorie');
  const selected = entries.filter((entry) => entry.category === category);
  if (selected.length === 0) {
    throw new Error(`Kategorie "${category}" enthaelt keine Animationen.`);
  }
  const zipEntries: ZipEntry[] = [
    {
      name: 'manifest.json',
      data: `${JSON.stringify(
        {
          generator: GENERATOR,
          format: 'moodlab-category-archive',
          category,
          animationCount: selected.length,
          animations: selected.map((entry) => ({ name: entry.name, file: `animations/${animationEntryFilename(entry.name)}` })),
          notes: [
            {
              code: 'format',
              message:
                'Jede Einzeldatei ist der unveraenderte animations[]-Eintrag einer .bbmodel (Blockbench/Figura-Feldformat) und laesst sich per toClip lesen und in eine .bbmodel reintegrieren.',
            },
          ],
        },
        null,
        2,
      )}\n`,
    },
  ];
  for (const entry of selected) {
    zipEntries.push({ name: `animations/${animationEntryFilename(entry.name)}`, data: buildAnimationEntryFile(entry.source) });
  }
  return {
    fileName: `moodlab-kategorie-${slugify(category)}.zip`,
    bytes: createZip(zipEntries),
    entries: zipEntries.map((e) => e.name),
    notes: [
      { code: 'category_selection', message: `${selected.length} Animation(en) der Kategorie "${category}" als Einzel-Animationsdateien.` },
    ],
  };
}

export function buildLibraryArchive(entries: readonly MoodEntry[]): ArchiveResult {
  if (entries.length === 0) {
    throw new Error('Die Bibliothek enthaelt keine Animationen.');
  }
  const zipEntries: ZipEntry[] = [
    {
      name: 'manifest.json',
      data: `${JSON.stringify(
        {
          generator: GENERATOR,
          format: 'moodlab-library-archive',
          animationCount: entries.length,
          categories: [...new Set(entries.map((entry) => entry.category))].sort(),
          animations: entries.map((entry) => ({
            name: entry.name,
            category: entry.category,
            file: `animations/${animationEntryFilename(entry.name)}`,
          })),
        },
        null,
        2,
      )}\n`,
    },
  ];
  for (const entry of entries) {
    zipEntries.push({ name: `animations/${animationEntryFilename(entry.name)}`, data: buildAnimationEntryFile(entry.source) });
  }
  return {
    fileName: 'moodlab-bibliothek-gesamt.zip',
    bytes: createZip(zipEntries),
    entries: zipEntries.map((e) => e.name),
    notes: [{ code: 'library_selection', message: `${entries.length} Animation(en) der gesamten Bibliothek.` }],
  };
}

/**
 * Laedt die echte Bibliothek zur Laufzeit (getrenntes Datenmodul) und baut
 * das Kategorie-Archiv daraus — der bequeme Gesamt-Download-Pfad.
 */
export async function buildCategoryArchiveFor(category: MoodCategoryId): Promise<ArchiveResult> {
  const library = await loadMoodLibrary();
  return buildCategoryArchive(category, library);
}

/** Gesamtbibliothek-Archiv ueber den echten Bibliotheksdatensatz. */
export async function buildFullLibraryArchive(): Promise<ArchiveResult> {
  const library = await loadMoodLibrary();
  return buildLibraryArchive(library);
}

export async function loadMoodLibrary(): Promise<readonly MoodEntry[]> {
  const module = await import('../data/library');
  return module.MOOD_LIBRARY;
}

/* ------------------------------------------------------------------ */
/* Download-Helfer (Browser)                                           */
/* ------------------------------------------------------------------ */

/** Laedt Text als Blob herunter — echte Browser-Aktion, kein Platzhalter. */
export function downloadTextFile(filename: string, text: string): void {
  requireNonEmptyString(filename, 'filename');
  const blob = new Blob([text], { type: 'application/json' });
  downloadBlobFile(filename, blob);
}

/** Laedt Binaerdaten (z.B. das ZIP) herunter. */
export function downloadBytesFile(filename: string, bytes: Uint8Array, mime = 'application/octet-stream'): void {
  requireNonEmptyString(filename, 'filename');
  const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
  downloadBlobFile(filename, blob);
}

function downloadBlobFile(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
