/**
 * Werkzeug-Ansichten (JSON-Projektion der Tool-Oberflaeche).
 *
 * Speicher und Logik liegen im gemeinsamen Modell von
 * `@moodlab/animation-core` (AnimationClip/Keyframe im .bbmodel-Feldformat).
 * Diese Projektion bildet es in die flache Werkzeug-Lesart ab
 * (`value`-Tripel, `id` pro Keyframe/Animation) — reines Mapping ohne
 * eigene Auswertungslogik; bewerten tut ausschliesslich der Shared Core.
 */

import type { AnimationClip, Channel, Interpolation, Keyframe, LoopMode, Vec3 } from '@moodlab/animation-core';

export type Value3 = [number, number, number];

export interface KeyframeView {
  id: string;
  channel: Channel;
  time: number;
  value: Value3;
  interpolation: Interpolation;
}

export interface BoneAnimatorView {
  boneUuid: string;
  boneName: string;
  keyframes: KeyframeView[];
}

export interface AnimationView {
  id: string;
  name: string;
  length: number;
  loop: LoopMode;
  animators: Record<string, BoneAnimatorView>;
}

export function valueToVec3(value: Value3): Vec3 {
  return { x: value[0], y: value[1], z: value[2] };
}

export function vec3ToValue(point: Vec3): Value3 {
  return [point.x, point.y, point.z];
}

export function viewKeyframe(kf: Keyframe): KeyframeView {
  const point = kf.data_points[0] ?? { x: 0, y: 0, z: 0 };
  return {
    id: kf.uuid,
    channel: kf.channel,
    time: kf.time,
    value: vec3ToValue(point),
    interpolation: kf.interpolation,
  };
}

export function viewAnimation(clip: AnimationClip): AnimationView {
  const animators: Record<string, BoneAnimatorView> = {};
  for (const [boneUuid, animator] of Object.entries(clip.animators)) {
    animators[boneUuid] = {
      boneUuid,
      boneName: animator.name,
      keyframes: animator.keyframes.map(viewKeyframe),
    };
  }
  return {
    id: clip.uuid,
    name: clip.name,
    length: clip.length,
    loop: clip.loop,
    animators,
  };
}
