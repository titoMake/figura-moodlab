/**
 * UndoStack/History fuer Edit-Operationen am Animationsmodell.
 *
 * Reines Command-Muster: applyOperation() ist zustandsfrei (liefert ein
 * neues Dokument), AnimationHistory fuehrt Undo/Redo ueber Zustandsbilder.
 * Undo/Redo ist symmetrisch: undo(execute(op)) == Ausgangsdokument (tief).
 *
 * Operationen: add/update/delete keyframe, set interpolation, set duration,
 * set loop mode, mirror.
 */

import { sortKeyframes } from './evaluate.js';
import {
  cloneVec3,
  isChannel,
  isInterpolation,
  isLoopMode,
  type AnimationClip,
  type AnimationDocument,
  type Channel,
  type Interpolation,
  type Keyframe,
  type KeyframeInput,
  type LoopMode,
  type Vec3,
} from './types.js';
import { AnimationClipSchema } from './schema.js';
import { mirrorPoint } from './generators.js';
import { deepClone } from './util.js';

export type EditOperation =
  | { type: 'addKeyframe'; clipId: string; boneUuid: string; keyframe: KeyframeInput }
  | {
      type: 'updateKeyframe';
      clipId: string;
      boneUuid: string;
      keyframeUuid: string;
      patch: { time?: number; channel?: Channel; data_points?: Vec3[]; interpolation?: Interpolation; color?: number };
    }
  | { type: 'deleteKeyframe'; clipId: string; boneUuid: string; keyframeUuid: string }
  | {
      type: 'setInterpolation';
      clipId: string;
      interpolation: Interpolation;
      keyframeUuid?: string;
      /** Mehrere Keyframes (Mehrfachauswahl) in EINEM History-Schritt. */
      keyframeUuids?: string[];
      boneUuid?: string;
    }
  | { type: 'setDuration'; clipId: string; length: number }
  | { type: 'setLoopMode'; clipId: string; loop: LoopMode }
  | {
      type: 'mirror';
      clipId: string;
      pairs: Array<{ left: string; right: string }>;
      channels?: Channel[];
    }
  /** Fuegt einen vollstaendigen Clip hinzu (Animation anlegen). */
  | { type: 'addClip'; clip: AnimationClip }
  | { type: 'renameClip'; clipId: string; name: string }
  | { type: 'duplicateClip'; clipId: string; newUuid: string; newName: string }
  | { type: 'deleteClip'; clipId: string }
  /** Mehrere Operationen als EIN Undo/Redo-Schritt (atomar angewandt). */
  | { type: 'batch'; operations: EditOperation[] };

export type EditOperationType = EditOperation['type'];

export class AnimationEditError extends Error {
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;

  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'AnimationEditError';
    this.code = code;
    this.details = details;
  }
}

function cloneDoc(doc: AnimationDocument): AnimationDocument {
  return deepClone(doc);
}

function findClip(doc: AnimationDocument, clipId: string): AnimationClip {
  const byUuid = doc.clips.find((clip) => clip.uuid === clipId);
  if (byUuid) return byUuid;
  const byName = doc.clips.find((clip) => clip.name === clipId);
  if (byName) return byName;
  throw new AnimationEditError('clip_not_found', `Kein Clip mit uuid/name '${clipId}'`, { clipId });
}

function animatorOf(clip: AnimationClip, boneUuid: string, create: boolean) {
  const existing = clip.animators[boneUuid];
  if (existing) return existing;
  if (!create) {
    throw new AnimationEditError('bone_not_found', `Clip '${clip.name}' hat keinen animator fuer Bone '${boneUuid}'`, {
      clipId: clip.uuid,
      boneUuid,
    });
  }
  const animator = {
    name: boneUuid,
    type: 'bone' as const,
    rotation_global: false,
    quaternion_interpolation: false,
    keyframes: [] as Keyframe[],
  };
  clip.animators[boneUuid] = animator;
  return animator;
}

function normalizeKeyframeInput(input: KeyframeInput, uuid: string): Keyframe {
  if (!isChannel(input.channel)) {
    throw new AnimationEditError('invalid_value', `Unbekannter channel '${String(input.channel)}'`, {
      channel: input.channel,
    });
  }
  if (!Array.isArray(input.data_points) || input.data_points.length === 0) {
    throw new AnimationEditError('invalid_value', 'data_points darf nicht leer sein', {});
  }
  for (const p of input.data_points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) {
      throw new AnimationEditError('invalid_value', 'data_points muessen endliche Zahlen sein', { point: p });
    }
  }
  if (!Number.isFinite(input.time)) {
    throw new AnimationEditError('invalid_value', `time muss endlich sein, empfangen: ${String(input.time)}`, {
      time: input.time,
    });
  }
  const interpolation = input.interpolation ?? 'linear';
  if (!isInterpolation(interpolation)) {
    throw new AnimationEditError('invalid_value', `Unbekannte interpolation '${String(interpolation)}'`, {
      interpolation,
    });
  }
  return {
    uuid,
    time: input.time,
    channel: input.channel,
    data_points: input.data_points.map(cloneVec3),
    interpolation,
    color: input.color ?? -1,
  };
}

/**
 * Wendet eine Edit-Operation zustandsfrei auf ein Dokument an.
 * Liefert ein neues Dokument mit struktureller Kopie; das Eingabe-Dokument
 * bleibt unveraendert.
 */
export function applyOperation(document: AnimationDocument, op: EditOperation): AnimationDocument {
  const doc = cloneDoc(document);
  switch (op.type) {
    case 'addKeyframe': {
      const clip = findClip(doc, op.clipId);
      const animator = animatorOf(clip, op.boneUuid, true);
      const uuid = op.keyframe.uuid ?? `kf-${clip.uuid}-${op.boneUuid}-${animator.keyframes.length}-${op.keyframe.time}`;
      if (animator.keyframes.some((kf) => kf.uuid === uuid)) {
        throw new AnimationEditError('duplicate_keyframe', `Keyframe-UUID '${uuid}' existiert bereits`, { uuid });
      }
      animator.keyframes = sortKeyframes([...animator.keyframes, normalizeKeyframeInput(op.keyframe, uuid)]);
      return doc;
    }
    case 'updateKeyframe': {
      const clip = findClip(doc, op.clipId);
      const animator = animatorOf(clip, op.boneUuid, false);
      const kf = animator.keyframes.find((k) => k.uuid === op.keyframeUuid);
      if (!kf) {
        throw new AnimationEditError('keyframe_not_found', `Kein Keyframe '${op.keyframeUuid}' an Bone '${op.boneUuid}'`, {
          keyframeUuid: op.keyframeUuid,
          boneUuid: op.boneUuid,
        });
      }
      const patch = op.patch;
      if (patch.time !== undefined) {
        if (!Number.isFinite(patch.time)) {
          throw new AnimationEditError('invalid_value', `time muss endlich sein, empfangen: ${String(patch.time)}`, {});
        }
        kf.time = patch.time;
      }
      if (patch.channel !== undefined) {
        if (!isChannel(patch.channel)) {
          throw new AnimationEditError('invalid_value', `Unbekannter channel '${String(patch.channel)}'`, {});
        }
        kf.channel = patch.channel;
      }
      if (patch.data_points !== undefined) {
        if (patch.data_points.length === 0 || patch.data_points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z))) {
          throw new AnimationEditError('invalid_value', 'data_points muessen nicht-leer und endlich sein', {});
        }
        kf.data_points = patch.data_points.map(cloneVec3);
      }
      if (patch.interpolation !== undefined) {
        if (!isInterpolation(patch.interpolation)) {
          throw new AnimationEditError('invalid_value', `Unbekannte interpolation '${String(patch.interpolation)}'`, {});
        }
        kf.interpolation = patch.interpolation;
      }
      if (patch.color !== undefined) {
        if (!Number.isFinite(patch.color)) {
          throw new AnimationEditError('invalid_value', `color muss endlich sein, empfangen: ${String(patch.color)}`, {});
        }
        kf.color = patch.color;
      }
      animator.keyframes = sortKeyframes([...animator.keyframes]);
      return doc;
    }
    case 'deleteKeyframe': {
      const clip = findClip(doc, op.clipId);
      const animator = animatorOf(clip, op.boneUuid, false);
      const keyframes = animator.keyframes.filter((kf) => kf.uuid !== op.keyframeUuid);
      if (keyframes.length === animator.keyframes.length) {
        throw new AnimationEditError('keyframe_not_found', `Kein Keyframe '${op.keyframeUuid}' an Bone '${op.boneUuid}'`, {
          keyframeUuid: op.keyframeUuid,
          boneUuid: op.boneUuid,
        });
      }
      animator.keyframes = keyframes;
      // Paritaet zu clip-ops.deleteKeyframe: leere Animatoren verschwinden mit.
      if (animator.keyframes.length === 0) delete clip.animators[op.boneUuid];
      return doc;
    }
    case 'setInterpolation': {
      const clip = findClip(doc, op.clipId);
      if (!isInterpolation(op.interpolation)) {
        throw new AnimationEditError('invalid_value', `Unbekannte interpolation '${String(op.interpolation)}'`, {});
      }
      if (op.keyframeUuids !== undefined && op.keyframeUuids.length === 0) {
        throw new AnimationEditError('invalid_value', 'keyframeUuids darf nicht leer sein (leere Auswahl)', {});
      }
      const targets: string[] =
        op.keyframeUuids !== undefined
          ? [...op.keyframeUuids]
          : op.keyframeUuid !== undefined
            ? [op.keyframeUuid]
            : [];
      let changed = 0;
      for (const bone of op.boneUuid !== undefined ? [op.boneUuid] : Object.keys(clip.animators)) {
        const animator = animatorOf(clip, bone, false);
        for (const kf of animator.keyframes) {
          if (targets.length === 0 || targets.includes(kf.uuid)) {
            kf.interpolation = op.interpolation;
            changed += 1;
          }
        }
      }
      if (targets.length > 0 && changed === 0) {
        throw new AnimationEditError('keyframe_not_found', `Keine passenden Keyframes fuer ${JSON.stringify(targets)}`, {
          keyframeUuid: op.keyframeUuid,
          boneUuid: op.boneUuid,
        });
      }
      return doc;
    }
    case 'setDuration': {
      const clip = findClip(doc, op.clipId);
      if (!Number.isFinite(op.length) || op.length < 0) {
        throw new AnimationEditError('invalid_value', `length muss endlich und >= 0 sein, empfangen: ${String(op.length)}`, {});
      }
      clip.length = op.length;
      return doc;
    }
    case 'setLoopMode': {
      const clip = findClip(doc, op.clipId);
      if (!isLoopMode(op.loop)) {
        throw new AnimationEditError('invalid_value', `Unbekannter loop-Modus '${String(op.loop)}'`, {});
      }
      clip.loop = op.loop;
      return doc;
    }
    case 'mirror': {
      const clip = findClip(doc, op.clipId);
      const channels = op.channels ?? (['rotation', 'position', 'scale'] as Channel[]);
      for (const channel of channels) {
        if (!isChannel(channel)) {
          throw new AnimationEditError('invalid_value', `Unbekannter channel '${String(channel)}'`, {});
        }
      }
      for (const pair of op.pairs) {
        const src = animatorOf(clip, pair.left, false);
        const dst = animatorOf(clip, pair.right, true);
        for (const channel of channels) {
          const mirrored = src.keyframes
            .filter((kf) => kf.channel === channel)
            .map((kf) => ({
              ...kf,
              uuid: `kf-${clip.uuid}-${pair.right}-${channel}-${kf.uuid}`,
              data_points: kf.data_points.map((p) => mirrorPoint(p, channel)),
            }));
          dst.keyframes = sortKeyframes([
            ...dst.keyframes.filter((kf) => kf.channel !== channel),
            ...mirrored,
          ]);
        }
      }
      return doc;
    }
    case 'addClip': {
      const parsed = AnimationClipSchema.safeParse(op.clip);
      if (!parsed.success) {
        throw new AnimationEditError('invalid_value', `Ungueltiger Clip: ${parsed.error.issues.map((i) => i.message).join('; ')}`, {});
      }
      if (doc.clips.some((clip) => clip.uuid === op.clip.uuid)) {
        throw new AnimationEditError('duplicate_clip', `Clip-UUID '${op.clip.uuid}' existiert bereits`, { uuid: op.clip.uuid });
      }
      doc.clips.push(deepClone(op.clip));
      return doc;
    }
    case 'renameClip': {
      const clip = findClip(doc, op.clipId);
      if (typeof op.name !== 'string' || op.name.trim() === '') {
        throw new AnimationEditError('invalid_value', 'Animationsname darf nicht leer sein', {});
      }
      clip.name = op.name;
      return doc;
    }
    case 'duplicateClip': {
      const clip = findClip(doc, op.clipId);
      if (typeof op.newName !== 'string' || op.newName.trim() === '') {
        throw new AnimationEditError('invalid_value', 'Animationsname darf nicht leer sein', {});
      }
      if (doc.clips.some((c) => c.uuid === op.newUuid)) {
        throw new AnimationEditError('duplicate_clip', `Clip-UUID '${op.newUuid}' existiert bereits`, { uuid: op.newUuid });
      }
      const copy = deepClone(clip);
      copy.uuid = op.newUuid;
      copy.name = op.newName;
      // Keyframe-UUIDs eindeutig neu vergeben, damit Selektion/Exporte sauber bleiben.
      for (const animator of Object.values(copy.animators)) {
        animator.keyframes = animator.keyframes.map((kf) => ({ ...kf, uuid: `kf-${op.newUuid}-${kf.uuid}` }));
      }
      doc.clips.push(copy);
      return doc;
    }
    case 'deleteClip': {
      const clip = findClip(doc, op.clipId);
      doc.clips = doc.clips.filter((c) => c.uuid !== clip.uuid);
      return doc;
    }
    case 'batch': {
      let current: AnimationDocument = doc;
      for (const inner of op.operations) {
        current = applyOperation(current, inner);
      }
      return current;
    }
    default: {
      const never: never = op;
      throw new AnimationEditError('invalid_operation', `Unbekannte Operation '${JSON.stringify(never)}'`, {});
    }
  }
}

export interface HistoryEntry {
  operation: EditOperation;
  before: AnimationDocument;
  after: AnimationDocument;
}

/**
 * Undo/Redo-History ueber Edit-Operationen am Animationsdokument.
 *
 * - execute(op): Operation anwenden und auf den Undo-Stapel legen
 * - undo(): letzte Operation zuruecknehmen (Redo-Stapel)
 * - redo(): zurueckgenommene Operation erneut anwenden
 */
export class AnimationHistory {
  private doc: AnimationDocument;
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];

  constructor(document: AnimationDocument) {
    this.doc = cloneDoc(document);
  }

  get document(): AnimationDocument {
    return this.doc;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Kopien der bisherigen Operationen (chronologisch). */
  get operations(): EditOperation[] {
    return this.undoStack.map((entry) => deepClone(entry.operation));
  }

  execute(op: EditOperation): AnimationDocument {
    const before = this.doc;
    const after = applyOperation(before, op);
    this.undoStack.push({ operation: deepClone(op), before, after });
    this.redoStack = [];
    this.doc = after;
    return this.doc;
  }

  undo(): boolean {
    const entry = this.undoStack.pop();
    if (!entry) return false;
    this.doc = entry.before;
    this.redoStack.push(entry);
    return true;
  }

  redo(): boolean {
    const entry = this.redoStack.pop();
    if (!entry) return false;
    this.doc = entry.after;
    this.undoStack.push(entry);
    return true;
  }

  /** Ersetzt das Dokument (z.B. beim Laden) und verwirft die History. */
  reset(document: AnimationDocument): void {
    this.doc = cloneDoc(document);
    this.undoStack = [];
    this.redoStack = [];
  }
}
