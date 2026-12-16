/**
 * Referenz-Implementierung des `AnimationCoreScope`
 * (stabil, bis `@moodlab/animation-core` denselben Scope erfuellt).
 * Alle Operationen sind rein (keine Mutation der Eingabe).
 */

import type {
  Animation,
  AnimationCoreScope,
  BoneAnimator,
  Channel,
  Keyframe,
  ValidationIssue,
  ValidationResult,
} from '../contracts/index.js';

export class AnimationError extends Error {}

function clone(anim: Animation): Animation {
  return JSON.parse(JSON.stringify(anim)) as Animation;
}

function findKeyframe(anim: Animation, keyframeId: string): { animator: BoneAnimator; kf: Keyframe } {
  for (const animator of Object.values(anim.animators)) {
    const kf = animator.keyframes.find((k) => k.id === keyframeId);
    if (kf) return { animator, kf };
  }
  throw new AnimationError(`Keyframe '${keyframeId}' nicht gefunden.`);
}

function assertTime(time: number, length: number): void {
  if (!Number.isFinite(time) || time < 0) {
    throw new AnimationError(`Ungueltige Zeit ${time} (erwartet: >= 0, endlich).`);
  }
  if (time > length + 1e-9) {
    throw new AnimationError(`Zeit ${time}s liegt ausserhalb der Animationsdauer ${length}s.`);
  }
}

function assertValue(value: number[]): void {
  if (value.length !== 3 || value.some((v) => !Number.isFinite(v))) {
    throw new AnimationError('value muss ein endliches Zahlen-Tripel [x, y, z] sein.');
  }
}

export function createAnimation(input: { name: string; length: number; loop: Animation['loop'] }): Animation {
  if (!input.name.trim()) throw new AnimationError('Animationsname darf nicht leer sein.');
  if (!Number.isFinite(input.length) || input.length <= 0) {
    throw new AnimationError('Animationsdauer muss > 0 sein.');
  }
  return {
    id: `anim-${Math.random().toString(36).slice(2, 10)}`,
    name: input.name,
    length: input.length,
    loop: input.loop,
    animators: {},
  };
}

export function addKeyframe(
  anim: Animation,
  input: {
    bone: { uuid: string; name: string };
    channel: Channel;
    time: number;
    value: [number, number, number];
    interpolation: Keyframe['interpolation'];
    newId: () => string;
  },
): Animation {
  assertTime(input.time, anim.length);
  assertValue(input.value);
  const next = clone(anim);
  const animator = (next.animators[input.bone.uuid] ??= {
    boneUuid: input.bone.uuid,
    boneName: input.bone.name,
    keyframes: [],
  });
  const clash = animator.keyframes.find(
    (k) => k.channel === input.channel && Math.abs(k.time - input.time) < 1e-6,
  );
  if (clash) {
    throw new AnimationError(
      `Keyframe auf '${input.bone.name}'/${input.channel} bei ${input.time}s existiert bereits (id ${clash.id}).`,
    );
  }
  animator.keyframes.push({
    id: input.newId(),
    channel: input.channel,
    time: input.time,
    value: [...input.value],
    interpolation: input.interpolation,
  });
  animator.keyframes.sort((a, b) => a.time - b.time);
  return next;
}

export function updateKeyframe(
  anim: Animation,
  input: {
    keyframeId: string;
    patch: Partial<Pick<Keyframe, 'time' | 'value' | 'interpolation' | 'channel'>>;
  },
): Animation {
  const next = clone(anim);
  const { kf } = findKeyframe(next, input.keyframeId);
  if (input.patch.time !== undefined) {
    assertTime(input.patch.time, next.length);
    kf.time = input.patch.time;
  }
  if (input.patch.value !== undefined) {
    assertValue(input.patch.value);
    kf.value = [...input.patch.value];
  }
  if (input.patch.interpolation !== undefined) kf.interpolation = input.patch.interpolation;
  if (input.patch.channel !== undefined) kf.channel = input.patch.channel;
  for (const animator of Object.values(next.animators)) {
    animator.keyframes.sort((a, b) => a.time - b.time);
  }
  return next;
}

export function deleteKeyframe(anim: Animation, keyframeId: string): Animation {
  const next = clone(anim);
  for (const [uuid, animator] of Object.entries(next.animators)) {
    const before = animator.keyframes.length;
    animator.keyframes = animator.keyframes.filter((k) => k.id !== keyframeId);
    if (animator.keyframes.length !== before) {
      if (animator.keyframes.length === 0) delete next.animators[uuid];
      return next;
    }
  }
  throw new AnimationError(`Keyframe '${keyframeId}' nicht gefunden.`);
}

export function setAnimationDuration(anim: Animation, length: number): Animation {
  if (!Number.isFinite(length) || length <= 0) {
    throw new AnimationError('Animationsdauer muss > 0 sein.');
  }
  const maxTime = Math.max(
    0,
    ...Object.values(anim.animators).flatMap((a) => a.keyframes.map((k) => k.time)),
  );
  if (length + 1e-9 < maxTime) {
    throw new AnimationError(`Dauer ${length}s wuerde Keyframe bei ${maxTime}s abschneiden.`);
  }
  return { ...clone(anim), length };
}

export function setLoopMode(anim: Animation, loop: Animation['loop']): Animation {
  return { ...clone(anim), loop };
}

export function mirrorAnimation(
  anim: Animation,
  input: {
    sourceBone: { uuid: string; name: string };
    targetBone: { uuid: string; name: string };
    channels: Channel[];
    mirrorAxes: Array<'x' | 'y' | 'z'>;
  },
): Animation {
  const next = clone(anim);
  const source = next.animators[input.sourceBone.uuid];
  if (!source || source.keyframes.length === 0) {
    throw new AnimationError(`Quell-Bone '${input.sourceBone.name}' hat keine Keyframes.`);
  }
  const target = (next.animators[input.targetBone.uuid] ??= {
    boneUuid: input.targetBone.uuid,
    boneName: input.targetBone.name,
    keyframes: [],
  });
  const axisIndex = { x: 0, y: 1, z: 2 } as const;
  let copied = 0;
  for (const kf of source.keyframes) {
    if (!input.channels.includes(kf.channel)) continue;
    const value: [number, number, number] = [...kf.value];
    for (const axis of input.mirrorAxes) value[axisIndex[axis]] = -value[axisIndex[axis]];
    const existing = target.keyframes.find(
      (k) => k.channel === kf.channel && Math.abs(k.time - kf.time) < 1e-6,
    );
    if (existing) {
      existing.value = value;
      existing.interpolation = kf.interpolation;
    } else {
      target.keyframes.push({ ...kf, id: `${kf.id}-mirror`, value });
    }
    copied += 1;
  }
  if (copied === 0) {
    throw new AnimationError(
      `Keine Keyframes auf '${input.sourceBone.name}' fuer Kanaele ${input.channels.join(', ')}.`,
    );
  }
  target.keyframes.sort((a, b) => a.time - b.time);
  return next;
}

export function validateAnimation(anim: Animation, knownBones: Array<{ uuid: string; name: string }>): ValidationResult {
  const issues: ValidationIssue[] = [];
  const known = new Set(knownBones.map((b) => b.uuid));
  if (anim.length <= 0) {
    issues.push({ severity: 'error', code: 'length', message: 'Animationsdauer muss > 0 sein.' });
  }
  if (Object.keys(anim.animators).length === 0) {
    issues.push({ severity: 'warning', code: 'empty', message: 'Animation enthaelt keine Keyframes.' });
  }
  for (const [uuid, animator] of Object.entries(anim.animators)) {
    if (known.size > 0 && !known.has(uuid)) {
      issues.push({
        severity: 'error',
        code: 'unknown-bone',
        message: `Bone '${animator.boneName}' (${uuid}) existiert nicht im Modell.`,
        boneUuid: uuid,
      });
    }
    const perChannel = new Map<string, number>();
    for (const kf of animator.keyframes) {
      const tag = `${kf.id}`;
      if (!Number.isFinite(kf.time) || kf.time < 0) {
        issues.push({ severity: 'error', code: 'time', message: `Keyframe ${tag}: ungueltige Zeit ${kf.time}.`, keyframeId: kf.id, boneUuid: uuid });
      }
      if (kf.time > anim.length + 1e-9) {
        issues.push({ severity: 'error', code: 'time-out-of-range', message: `Keyframe ${tag}: Zeit ${kf.time}s > Dauer ${anim.length}s.`, keyframeId: kf.id, boneUuid: uuid });
      }
      if (kf.value.some((v) => !Number.isFinite(v))) {
        issues.push({ severity: 'error', code: 'value', message: `Keyframe ${tag}: nicht-numerischer Wert.`, keyframeId: kf.id, boneUuid: uuid });
      }
      const bucket = `${kf.channel}@${kf.time.toFixed(6)}`;
      perChannel.set(bucket, (perChannel.get(bucket) ?? 0) + 1);
    }
    for (const [bucket, count] of perChannel) {
      if (count > 1) {
        issues.push({ severity: 'warning', code: 'duplicate-time', message: `${count} Keyframes auf '${animator.boneName}' bei ${bucket.replace('@', ' / t=')}.`, boneUuid: uuid });
      }
    }
  }
  return { ok: !issues.some((i) => i.severity === 'error'), issues };
}

export const animationCoreReference: AnimationCoreScope = {
  createAnimation,
  addKeyframe,
  updateKeyframe,
  deleteKeyframe,
  setAnimationDuration,
  setLoopMode,
  mirrorAnimation,
  generateProcedural: () => {
    throw new AnimationError('generateProcedural wird durch procedural.ts/bridge bereitgestellt.');
  },
  validateAnimation,
};
