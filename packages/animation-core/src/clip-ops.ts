/**
 * Clip-Ebene: Edit-Operationen auf einem einzelnen AnimationClip.
 *
 * Diese Operationen sind die migrierten Semantiken der frueheren
 * MCP-Referenzimplementierung (`packages/mcp-server/src/core/animation-ops.ts`,
 * in BLOCKER 02 aufgeloest): reine Funktionen, keine Mutation der Eingabe,
 * harte, klar benannte Fehler statt stiller Korrekturen:
 *  - Zeiten liegen in [0, length]
 *  - Werte sind endlich
 *  - pro Bone/Channel/Zeit existiert hoechstens ein Keyframe
 *  - Duerfen laenger als der letzte Keyframe sein, kuerzer nicht
 *
 * `history.ts` (Undo/Redo ueber Dokumente) bleibt davon unberuehrt; dieses
 * Modul ist die validerende Single-Clip-API fuer Konsumenten (MCP-Server,
 * Web-App).
 */

import { sortKeyframes } from './evaluate.js';
import {
  cloneVec3,
  isChannel,
  isInterpolation,
  isLoopMode,
  type AnimationClip,
  type Animator,
  type Channel,
  type Interpolation,
  type Keyframe,
  type LoopMode,
  type Vec3,
} from './types.js';

export class ClipOperationError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ClipOperationError';
    this.code = code;
  }
}

function cloneClip(clip: AnimationClip): AnimationClip {
  return JSON.parse(JSON.stringify(clip)) as AnimationClip;
}

function assertFiniteTime(time: number, length: number): void {
  if (!Number.isFinite(time) || time < 0) {
    throw new ClipOperationError('invalid_value', `Ungueltige Zeit ${time} (erwartet: >= 0, endlich).`);
  }
  if (time > length + 1e-9) {
    throw new ClipOperationError('invalid_value', `Zeit ${time}s liegt ausserhalb der Animationsdauer ${length}s.`);
  }
}

function assertValue(value: Vec3): void {
  if (!Number.isFinite(value.x) || !Number.isFinite(value.y) || !Number.isFinite(value.z)) {
    throw new ClipOperationError('invalid_value', 'Wert muss ein endliches Tripel [x, y, z] sein.');
  }
}

function assertLength(length: number): void {
  if (!Number.isFinite(length) || length <= 0) {
    throw new ClipOperationError('invalid_value', `Animationsdauer muss > 0 sein, empfangen: ${String(length)}.`);
  }
}

function animatorFor(clip: AnimationClip, boneUuid: string, create: boolean, boneName?: string): Animator {
  const existing = clip.animators[boneUuid];
  if (existing) return existing;
  if (!create) {
    throw new ClipOperationError('bone_not_found', `Clip '${clip.name}' hat keinen animator fuer Bone '${boneUuid}'.`);
  }
  const animator: Animator = {
    name: boneName ?? boneUuid,
    type: 'bone',
    rotation_global: false,
    quaternion_interpolation: false,
    keyframes: [],
  };
  clip.animators[boneUuid] = animator;
  return animator;
}

/** Leert einen Clip (Name/Dauer/Loop), z.B. fuer prozedurale Generatoren. */
export interface CreateClipInput {
  name: string;
  length: number;
  loop: LoopMode;
  uuid: string;
  snapping?: number;
  override?: boolean;
}

export function createClip(input: CreateClipInput): AnimationClip {
  if (typeof input.name !== 'string' || input.name.trim() === '') {
    throw new ClipOperationError('invalid_value', 'Animationsname darf nicht leer sein.');
  }
  assertLength(input.length);
  if (!isLoopMode(input.loop)) {
    throw new ClipOperationError('invalid_value', `Unbekannter loop-Modus '${String(input.loop)}'.`);
  }
  const snapping = input.snapping ?? 24;
  if (!Number.isFinite(snapping) || snapping <= 0) {
    throw new ClipOperationError('invalid_value', `snapping muss > 0 sein, empfangen: ${String(snapping)}.`);
  }
  return {
    uuid: input.uuid,
    name: input.name,
    length: input.length,
    loop: input.loop,
    override: input.override ?? false,
    snapping,
    animators: {},
  };
}

export interface AddKeyframeInput {
  boneUuid: string;
  boneName?: string;
  channel: Channel;
  time: number;
  value: Vec3;
  interpolation?: Interpolation;
  /** Keyframe-UUID; ohne wird eine deterministische UUID erzeugt. */
  uuid?: string;
  color?: number;
}

/** Fuegt einen Keyframe hinzu (sortiert); lehnt doppelte Slots ab. */
export function addKeyframe(clip: AnimationClip, input: AddKeyframeInput): AnimationClip {
  assertFiniteTime(input.time, clip.length);
  assertValue(input.value);
  const interpolation = input.interpolation ?? 'linear';
  if (!isChannel(input.channel)) {
    throw new ClipOperationError('invalid_value', `Unbekannter channel '${String(input.channel)}'.`);
  }
  if (!isInterpolation(interpolation)) {
    throw new ClipOperationError('invalid_value', `Unbekannte interpolation '${String(interpolation)}'.`);
  }
  const next = cloneClip(clip);
  const animator = animatorFor(next, input.boneUuid, true, input.boneName);
  const clash = animator.keyframes.find(
    (k) => k.channel === input.channel && Math.abs(k.time - input.time) < 1e-6,
  );
  if (clash) {
    throw new ClipOperationError(
      'duplicate_keyframe',
      `Keyframe auf '${animator.name}'/${input.channel} bei ${input.time}s existiert bereits (uuid ${clash.uuid}).`,
    );
  }
  const uuid = input.uuid ?? `kf-${next.uuid}-${input.boneUuid}-${animator.keyframes.length}-${input.time}`;
  if (animator.keyframes.some((k) => k.uuid === uuid)) {
    throw new ClipOperationError('duplicate_keyframe', `Keyframe-UUID '${uuid}' existiert bereits.`, );
  }
  const keyframe: Keyframe = {
    uuid,
    time: input.time,
    channel: input.channel,
    data_points: [cloneVec3(input.value)],
    interpolation,
    color: input.color ?? -1,
  };
  animator.keyframes = sortKeyframes([...animator.keyframes, keyframe]);
  return next;
}

export interface UpdateKeyframeInput {
  keyframeUuid: string;
  patch: {
    time?: number;
    channel?: Channel;
    value?: Vec3;
    interpolation?: Interpolation;
    color?: number;
  };
}

export function updateKeyframe(clip: AnimationClip, input: UpdateKeyframeInput): AnimationClip {
  const next = cloneClip(clip);
  let found = false;
  for (const animator of Object.values(next.animators)) {
    const kf = animator.keyframes.find((k) => k.uuid === input.keyframeUuid);
    if (!kf) continue;
    found = true;
    const patch = input.patch;
    if (patch.time !== undefined) {
      assertFiniteTime(patch.time, next.length);
      kf.time = patch.time;
    }
    if (patch.channel !== undefined) {
      if (!isChannel(patch.channel)) {
        throw new ClipOperationError('invalid_value', `Unbekannter channel '${String(patch.channel)}'.`);
      }
      kf.channel = patch.channel;
    }
    if (patch.value !== undefined) {
      assertValue(patch.value);
      kf.data_points = [cloneVec3(patch.value)];
    }
    if (patch.interpolation !== undefined) {
      if (!isInterpolation(patch.interpolation)) {
        throw new ClipOperationError('invalid_value', `Unbekannte interpolation '${String(patch.interpolation)}'.`);
      }
      kf.interpolation = patch.interpolation;
    }
    if (patch.color !== undefined) {
      if (!Number.isFinite(patch.color)) {
        throw new ClipOperationError('invalid_value', `color muss endlich sein, empfangen: ${String(patch.color)}.`);
      }
      kf.color = patch.color;
    }
  }
  if (!found) {
    throw new ClipOperationError('keyframe_not_found', `Keyframe '${input.keyframeUuid}' nicht gefunden.`);
  }
  for (const animator of Object.values(next.animators)) {
    animator.keyframes = sortKeyframes([...animator.keyframes]);
  }
  return next;
}

/** Loescht einen Keyframe; leere Animatoren werden entfernt. */
export function deleteKeyframe(clip: AnimationClip, keyframeUuid: string): AnimationClip {
  const next = cloneClip(clip);
  for (const [boneUuid, animator] of Object.entries(next.animators)) {
    const before = animator.keyframes.length;
    animator.keyframes = animator.keyframes.filter((k) => k.uuid !== keyframeUuid);
    if (animator.keyframes.length !== before) {
      if (animator.keyframes.length === 0) delete next.animators[boneUuid];
      return next;
    }
  }
  throw new ClipOperationError('keyframe_not_found', `Keyframe '${keyframeUuid}' nicht gefunden.`);
}

export function findKeyframe(clip: AnimationClip, keyframeUuid: string): Keyframe | null {
  for (const animator of Object.values(clip.animators)) {
    const kf = animator.keyframes.find((k) => k.uuid === keyframeUuid);
    if (kf) return kf;
  }
  return null;
}

/** Aendert die Dauer; darf keinen Keyframe abschneiden. */
export function setDuration(clip: AnimationClip, length: number): AnimationClip {
  assertLength(length);
  const maxTime = Math.max(
    0,
    ...Object.values(clip.animators).flatMap((a) => a.keyframes.map((k) => k.time)),
  );
  if (length + 1e-9 < maxTime) {
    throw new ClipOperationError(
      'invalid_value',
      `Dauer ${length}s wuerde Keyframe bei ${maxTime}s abschneiden.`,
    );
  }
  return { ...cloneClip(clip), length };
}

export function setLoopMode(clip: AnimationClip, loop: LoopMode): AnimationClip {
  if (!isLoopMode(loop)) {
    throw new ClipOperationError('invalid_value', `Unbekannter loop-Modus '${String(loop)}'.`);
  }
  return { ...cloneClip(clip), loop };
}

export interface MirrorClipInput {
  sourceBone: { uuid: string; name: string };
  targetBone: { uuid: string; name: string };
  channels: Channel[];
  /** Achsen, deren Vorzeichen gespiegelt wird. */
  mirrorAxes: Array<'x' | 'y' | 'z'>;
}

/**
 * Spiegelt Keyframes eines Bones auf einen anderen: die gewaehlten Achsen
 * werden im Vorzeichen gedreht, gleiche Zeitpunkte auf dem Ziel ersetzt.
 */
export function mirrorClip(clip: AnimationClip, input: MirrorClipInput): AnimationClip {
  const next = cloneClip(clip);
  const source = next.animators[input.sourceBone.uuid];
  if (!source || source.keyframes.length === 0) {
    throw new ClipOperationError(
      'keyframe_not_found',
      `Quell-Bone '${input.sourceBone.name}' hat keine Keyframes.`,
    );
  }
  for (const channel of input.channels) {
    if (!isChannel(channel)) {
      throw new ClipOperationError('invalid_value', `Unbekannter channel '${String(channel)}'.`);
    }
  }
  const target = animatorFor(next, input.targetBone.uuid, true, input.targetBone.name);
  const axisIndex = { x: 0, y: 1, z: 2 } as const;
  let copied = 0;
  for (const kf of source.keyframes) {
    if (!input.channels.includes(kf.channel)) continue;
    const point = kf.data_points[0] ?? { x: 0, y: 0, z: 0 };
    const value: [number, number, number] = [point.x, point.y, point.z];
    for (const axis of input.mirrorAxes) value[axisIndex[axis]] = -value[axisIndex[axis]];
    const mirroredPoint: Vec3 = { x: value[0], y: value[1], z: value[2] };
    const existing = target.keyframes.find(
      (k) => k.channel === kf.channel && Math.abs(k.time - kf.time) < 1e-6,
    );
    if (existing) {
      existing.data_points = [mirroredPoint];
      existing.interpolation = kf.interpolation;
    } else {
      target.keyframes.push({
        ...kf,
        uuid: `${kf.uuid}-mirror`,
        data_points: [mirroredPoint],
      });
    }
    copied += 1;
  }
  if (copied === 0) {
    throw new ClipOperationError(
      'keyframe_not_found',
      `Keine Keyframes auf '${input.sourceBone.name}' fuer Kanaele ${input.channels.join(', ')}.`,
    );
  }
  target.keyframes = sortKeyframes([...target.keyframes]);
  return next;
}

// ---------------------------------------------------------------------------
// Validierung
// ---------------------------------------------------------------------------

export interface ClipValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  keyframeUuid?: string;
  boneUuid?: string;
}

export interface ClipValidationResult {
  ok: boolean;
  issues: ClipValidationIssue[];
}

/**
 * Validiert einen Clip gegen die bekannten Bones: Zeiten, Werte,
 * Bone-Zuordnung und Slots (Zeit/Channel) auf Duplikate.
 */
export function validateClip(
  clip: AnimationClip,
  knownBones: Array<{ uuid: string; name: string }>,
): ClipValidationResult {
  const issues: ClipValidationIssue[] = [];
  const known = new Set(knownBones.map((b) => b.uuid));
  if (clip.length <= 0) {
    issues.push({ severity: 'error', code: 'length', message: 'Animationsdauer muss > 0 sein.' });
  }
  if (Object.keys(clip.animators).length === 0) {
    issues.push({ severity: 'warning', code: 'empty', message: 'Animation enthaelt keine Keyframes.' });
  }
  for (const [boneUuid, animator] of Object.entries(clip.animators)) {
    if (known.size > 0 && !known.has(boneUuid)) {
      issues.push({
        severity: 'error',
        code: 'unknown-bone',
        message: `Bone '${animator.name}' (${boneUuid}) existiert nicht im Modell.`,
        boneUuid,
      });
    }
    const perSlot = new Map<string, number>();
    for (const kf of animator.keyframes) {
      const tag = `${kf.uuid}`;
      if (!Number.isFinite(kf.time) || kf.time < 0) {
        issues.push({
          severity: 'error',
          code: 'time',
          message: `Keyframe ${tag}: ungueltige Zeit ${kf.time}.`,
          keyframeUuid: kf.uuid,
          boneUuid,
        });
      }
      if (kf.time > clip.length + 1e-9) {
        issues.push({
          severity: 'error',
          code: 'time-out-of-range',
          message: `Keyframe ${tag}: Zeit ${kf.time}s > Dauer ${clip.length}s.`,
          keyframeUuid: kf.uuid,
          boneUuid,
        });
      }
      const point = kf.data_points[0];
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) {
        issues.push({
          severity: 'error',
          code: 'value',
          message: `Keyframe ${tag}: nicht-numerischer Wert.`,
          keyframeUuid: kf.uuid,
          boneUuid,
        });
      }
      const slot = `${kf.channel}@${kf.time.toFixed(6)}`;
      perSlot.set(slot, (perSlot.get(slot) ?? 0) + 1);
    }
    for (const [slot, count] of perSlot) {
      if (count > 1) {
        issues.push({
          severity: 'warning',
          code: 'duplicate-time',
          message: `${count} Keyframes auf '${animator.name}' bei ${slot.replace('@', ' / t=')}.`,
          boneUuid,
        });
      }
    }
  }
  return { ok: !issues.some((i) => i.severity === 'error'), issues };
}
