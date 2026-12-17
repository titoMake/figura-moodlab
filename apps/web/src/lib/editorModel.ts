/**
 * Editor-Modell der Web-App (rein, ohne DOM/React) fuer BLOCKER 03.
 *
 * Diese Schicht enthaelt NUR editor-spezifische Logik, die es im gemeinsamen
 * Kern `@moodlab/animation-core` nicht gibt (Clipboard-Format, Snapping-
 * Raster, Tastenkuerzel-Tabelle, Namensvergabe). Alles Animationsinhaltliche
 * (Interpolation, Auswertung, Clip-Operationen, Undo/Redo) kommt direkt aus
 * dem Kern — hier wird NICHTS davon dupliziert.
 */
import {
  DEFAULT_META,
  cloneVec3,
  createClip,
  evaluateAt,
  type AnimationClip,
  type AnimationDocument,
  type Channel,
  type Interpolation,
  type Keyframe,
  type LoopMode,
  type Vec3,
} from '@moodlab/animation-core';
import type { ParsedBbmodel } from '@moodlab/figura-format';
import { toAnimationClip } from './poseEvaluation';
import { newProjectDocument, readProjectDocument } from './projectDocument';
import type { FiguraAnimation } from '../types/figura';

export interface BoneInfo {
  uuid: string;
  name: string;
}

/** Referenz auf einen Keyframe (Bone + Keyframe-UUID). */
export interface KeyframeRef {
  boneUuid: string;
  keyframeUuid: string;
}

/* ------------------------------------------------------------------ */
/* Dokument-Aufbau                                                     */
/* ------------------------------------------------------------------ */

export function documentFromClips(clips: AnimationClip[], name = 'moodlab-editor'): AnimationDocument {
  return { meta: { ...DEFAULT_META, name }, clips };
}

/** Konvertiert eine Figura-Animation (Bibliothek/Import) in den Kern-Clip. */
export function moodAnimationToClip(animation: FiguraAnimation): AnimationClip {
  return toAnimationClip(animation);
}

/** Alle Bones eines Dokuments (uuid -> name), Reihenfolge stabil. */
export function collectBones(doc: AnimationDocument, seeds: BoneInfo[] = []): BoneInfo[] {
  const seen = new Map<string, BoneInfo>();
  for (const bone of seeds) {
    if (!seen.has(bone.uuid)) seen.set(bone.uuid, { uuid: bone.uuid, name: bone.name });
  }
  for (const clip of doc.clips) {
    for (const [boneUuid, animator] of Object.entries(clip.animators)) {
      if (!seen.has(boneUuid)) seen.set(boneUuid, { uuid: boneUuid, name: animator.name });
    }
  }
  return [...seen.values()];
}

/** Eindeutiger Animationsname gegenueber `existing`. */
export function uniqueAnimationName(existing: readonly string[], base: string): string {
  const taken = new Set(existing);
  if (!taken.has(base)) return base;
  let index = 2;
  while (taken.has(`${base} (${index})`)) index += 1;
  return `${base} (${index})`;
}

/** Neuer leerer Clip ueber die Kern-Fabrik (createClip aus clip-ops). */
export function newClip(input: { name: string; length: number; loop: LoopMode; uuid: string; snapping?: number }): AnimationClip {
  return createClip(input);
}

/* ------------------------------------------------------------------ */
/* Snapping                                                            */
/* ------------------------------------------------------------------ */

/**
 * Rastet eine Zeit auf ein Gitter der Breite `step` ein und begrenzt sie
 * auf [0, length]. `step <= 0` oder nicht endlich: nur begrenzen.
 */
export function snapTime(time: number, step: number, length: number): number {
  const clamped = Math.min(Math.max(time, 0), Math.max(length, 0));
  if (!Number.isFinite(step) || step <= 0) return round6(clamped);
  return round6(Math.round(clamped / step) * step);
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/* ------------------------------------------------------------------ */
/* Clipboard (Kopieren/Einfuegen von Keyframes)                        */
/* ------------------------------------------------------------------ */

export interface ClipboardEntry {
  boneUuid: string;
  boneName: string;
  /** Zeit relativ zum Clipboard-Ankerpunkt. */
  relTime: number;
  channel: Channel;
  value: Vec3;
  interpolation: Interpolation;
  color: number;
}

export interface KeyframeClipboard {
  anchor: number;
  entries: ClipboardEntry[];
}

/** Baut ein Clipboard aus den referenzierten Keyframes eines Clips. */
export function buildClipboard(
  clip: AnimationClip,
  refs: readonly KeyframeRef[],
  anchor: number,
): KeyframeClipboard {
  const entries: ClipboardEntry[] = [];
  for (const ref of refs) {
    const animator = clip.animators[ref.boneUuid];
    const kf: Keyframe | undefined = animator?.keyframes.find((k) => k.uuid === ref.keyframeUuid);
    if (!animator || !kf) continue;
    entries.push({
      boneUuid: ref.boneUuid,
      boneName: animator.name,
      relTime: round6(kf.time - anchor),
      channel: kf.channel,
      value: cloneVec3(kf.data_points[0] ?? { x: 0, y: 0, z: 0 }),
      interpolation: kf.interpolation,
      color: kf.color,
    });
  }
  entries.sort((a, b) => a.relTime - b.relTime);
  return { anchor, entries };
}

export interface PastePlanEntry {
  boneUuid: string;
  boneName: string;
  channel: Channel;
  time: number;
  value: Vec3;
  interpolation: Interpolation;
  color: number;
}

export interface PastePlan {
  entries: PastePlanEntry[];
  /** Verworfene Eintraege (Zeit nach Verschiebung ausserhalb [0, length]). */
  skipped: number;
}

/**
 * Uebersetzt ein Clipboard in einfuegbare Keyframes ab `targetTime`.
 * Ausserehalb [0, length] fallende Zeiten werden verworfen und gezaehlt —
 * keine stillen Korrekturen.
 */
export function planPaste(
  clipboard: KeyframeClipboard,
  targetTime: number,
  snapStep: number,
  length: number,
): PastePlan {
  const entries: PastePlanEntry[] = [];
  let skipped = 0;
  for (const entry of clipboard.entries) {
    const raw = targetTime + entry.relTime;
    // Grenzen auf der ROHEN Zeit pruefen: clappen waere eine stille Korrektur.
    if (raw < -1e-9 || raw > length + 1e-9) {
      skipped += 1;
      continue;
    }
    const time = snapTime(raw, snapStep, length);
    entries.push({
      boneUuid: entry.boneUuid,
      boneName: entry.boneName,
      channel: entry.channel,
      time,
      value: cloneVec3(entry.value),
      interpolation: entry.interpolation,
      color: entry.color,
    });
  }
  return { entries, skipped };
}

/* ------------------------------------------------------------------ */
/* Tastenkuerzel                                                       */
/* ------------------------------------------------------------------ */

export type ShortcutAction =
  | 'toggle-play'
  | 'toggle-autokey'
  | 'insert-keyframe'
  | 'delete'
  | 'copy'
  | 'cut'
  | 'paste'
  | 'duplicate'
  | 'undo'
  | 'redo'
  | 'select-all'
  | 'frame-back'
  | 'frame-forward'
  | 'nudge-back'
  | 'nudge-forward'
  | 'goto-start'
  | 'goto-end'
  | 'zoom-in'
  | 'zoom-out';

export interface ShortcutSpec {
  combo: string;
  action: ShortcutAction;
  label: string;
}

/** Kanonische Tabelle — UI-Hilfe und Event-Dispatch nutzen dieselbe Quelle. */
export const KEYBOARD_SHORTCUTS: readonly ShortcutSpec[] = [
  { combo: 'Space', action: 'toggle-play', label: 'Play/Pause' },
  { combo: 'K', action: 'toggle-autokey', label: 'Auto-Key an/aus' },
  { combo: 'I', action: 'insert-keyframe', label: 'Keyframe am Playhead einfügen' },
  { combo: 'Entf / Backspace', action: 'delete', label: 'Auswahl löschen' },
  { combo: 'Strg/⌘ + C', action: 'copy', label: 'Keyframes kopieren' },
  { combo: 'Strg/⌘ + X', action: 'cut', label: 'Keyframes ausschneiden' },
  { combo: 'Strg/⌘ + V', action: 'paste', label: 'Keyframes einfügen' },
  { combo: 'Strg/⌘ + D', action: 'duplicate', label: 'Auswahl duplizieren' },
  { combo: 'Strg/⌘ + Z', action: 'undo', label: 'Rückgängig' },
  { combo: 'Strg/⌘ + Shift + Z / Strg + Y', action: 'redo', label: 'Wiederholen' },
  { combo: 'Strg/⌘ + A', action: 'select-all', label: 'Alle Keyframes auswählen' },
  { combo: '← / →', action: 'frame-back', label: 'Ein Bild zurück/vor (als Paar)' },
  { combo: 'Shift + ← / →', action: 'nudge-back', label: 'Auswahl 1 Bild schieben (als Paar)' },
  { combo: 'Pos1 / Ende', action: 'goto-start', label: 'Zum Anfang/Ende' },
  { combo: 'Strg/⌘ + + / −', action: 'zoom-in', label: 'Timeline-Zoom' },
] as const;

export interface ShortcutEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

/** Ordnet ein Tastatur-Event einer Aktion zu (Strg = Ctrl oder Meta). */
export function matchShortcut(event: ShortcutEventLike): ShortcutAction | null {
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key;
  if (key === ' ') return 'toggle-play';
  if (!mod && (key === 'k' || key === 'K')) return 'toggle-autokey';
  if (!mod && (key === 'i' || key === 'I')) return 'insert-keyframe';
  if (!mod && (key === 'Delete' || key === 'Backspace')) return 'delete';
  if (!mod && (key === 'Home')) return 'goto-start';
  if (!mod && (key === 'End')) return 'goto-end';
  if (!mod && key === 'ArrowLeft') return event.shiftKey ? 'nudge-back' : 'frame-back';
  if (!mod && key === 'ArrowRight') return event.shiftKey ? 'nudge-forward' : 'frame-forward';
  if (mod && !event.shiftKey && (key === 'c' || key === 'C')) return 'copy';
  if (mod && !event.shiftKey && (key === 'x' || key === 'X')) return 'cut';
  if (mod && !event.shiftKey && (key === 'v' || key === 'V')) return 'paste';
  if (mod && !event.shiftKey && (key === 'd' || key === 'D')) return 'duplicate';
  if (mod && !event.shiftKey && (key === 'a' || key === 'A')) return 'select-all';
  if (mod && !event.shiftKey && (key === 'z' || key === 'Z')) return 'undo';
  if (mod && event.shiftKey && (key === 'z' || key === 'Z')) return 'redo';
  if (mod && (key === 'y' || key === 'Y')) return 'redo';
  if (mod && (key === '+' || key === '=')) return 'zoom-in';
  if (mod && key === '-') return 'zoom-out';
  return null;
}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

/**
 * Export eines bearbeiteten Clips im gleichen Umschlagformat wie die
 * Bibliotheks-Exporte (`format: 'figura-animation'`), aber mit den echten
 * Kern-Clip-Daten (reproduzierbar: keine Timestamps/IDs).
 */
export function buildClipExport(clip: AnimationClip): string {
  const payload = {
    format: 'figura-animation',
    format_version: 1,
    generator: 'MoodLab 0.1.0',
    animation: clip,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

/** Export des ganzen Projekts ueber das gemeinsame `.moodlab.json`-Schema. */
export function buildProjectExport(clips: readonly AnimationClip[], name: string, model?: ParsedBbmodel): string {
  const project = newProjectDocument({ name });
  project.animations = clips.map((clip) => ({ ...clip }));
  if (model) project.modelRef = {
    source: 'avatar.bbmodel',
    bones: model.model.bones.map(({ uuid, name, parent }) => ({ uuid, name, parent })),
    elements: model.model.elements.map(({ uuid, name }) => ({ uuid, name })),
    raw: structuredClone(model.raw),
  };
  readProjectDocument(project); // gleiche Validierung wie der MCP-Pfad
  return `${JSON.stringify(project, null, 2)}\n`;
}

/* ------------------------------------------------------------------ */
/* Auswertung (duenn gegen den Kern)                                   */
/* ------------------------------------------------------------------ */

/** Pose eines Clips zum Zeitpunkt — Kern-Auswertung `evaluateAt`. */
export function poseAtClip(clip: AnimationClip, time: number): ReturnType<typeof evaluateAt> {
  return evaluateAt(clip, time);
}

/** Keyframe eines Bones/Kanals exakt bei `time` (Toleranz in Sekunden). */
export function keyframeAt(
  clip: AnimationClip,
  boneUuid: string,
  channel: Channel,
  time: number,
  epsilon = 1e-3,
): Keyframe | null {
  const animator = clip.animators[boneUuid];
  if (!animator) return null;
  return animator.keyframes.find((k) => k.channel === channel && Math.abs(k.time - time) <= epsilon) ?? null;
}

/** Alle Keyframe-Referenzen eines Clips (Zeile = Bone). */
export function allKeyframeRefs(clip: AnimationClip): KeyframeRef[] {
  const refs: KeyframeRef[] = [];
  for (const [boneUuid, animator] of Object.entries(clip.animators)) {
    for (const kf of animator.keyframes) {
      refs.push({ boneUuid, keyframeUuid: kf.uuid });
    }
  }
  return refs;
}
