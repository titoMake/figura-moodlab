/**
 * Auswertung von Clips: evaluateAt(clip, time) -> Pose.
 *
 * Zeitregeln:
 *  - loop 'loop': Zeit wird in [0, length) zurueckgerechnet
 *  - loop 'once' | 'hold': Zeit wird auf [0, length] begrenzt
 *  - length <= 0: keine Wrap-Behandlung, Zeit auf 0 begrenzt
 * Leeranimation (keine animators/Keyframes) liefert eine leere Pose.
 */

import { interpolateVec3, type SegmentContext } from './interpolation.js';
import {
  cloneVec3,
  type AnimationClip,
  type Channel,
  type Keyframe,
  type Pose,
  type PoseChannelSet,
  type Vec3,
} from './types.js';

export interface EvaluateOptions {
  /** true: loop-Clip wrappt ueber das Ende hinaus (Default: aus clip.loop). */
  wrap?: boolean;
}

/** Keyframes eines Kanals, aufsteigend nach Zeit sortiert (stabil). */
export function collectChannelKeyframes(
  clip: AnimationClip,
  boneUuid: string,
  channel: Channel,
): Keyframe[] {
  const animator = clip.animators[boneUuid];
  if (!animator) return [];
  return sortKeyframes(animator.keyframes.filter((kf) => kf.channel === channel));
}

export function sortKeyframes(keyframes: readonly Keyframe[]): Keyframe[] {
  return keyframes
    .map((kf, index) => ({ kf, index }))
    .sort((a, b) => (a.kf.time - b.kf.time) || (a.index - b.index))
    .map((entry) => entry.kf);
}

function firstPoint(kf: Keyframe): Vec3 {
  return cloneVec3(kf.data_points[0] ?? { x: 0, y: 0, z: 0 });
}

/**
 * Wertet eine sortierte Keyframe-Liste eines Kanals zum Zeitpunkt `time` aus.
 * Liefert null, wenn keine Keyframes existieren.
 * Ausserhalb der Zeitraender: konstanter Endwert (Clamp).
 */
export function evaluateChannel(
  keyframes: readonly Keyframe[],
  channel: Channel,
  time: number,
): Vec3 | null {
  void channel; // Kanal steckt bereits in der Liste; Parameter dient der Lesbarkeit.
  const sorted = sortKeyframes(keyframes);
  if (sorted.length === 0) return null;
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  if (time <= first.time) return firstPoint(first);
  if (time >= last.time) return firstPoint(last);
  if (sorted.length === 1) return firstPoint(first);

  // Segment [i, i+1] mit positiver Dauer suchen, das `time` enthaelt.
  let i = -1;
  for (let k = 0; k < sorted.length - 1; k += 1) {
    const a = sorted[k]!;
    const b = sorted[k + 1]!;
    if (b.time > a.time && a.time <= time && time <= b.time) {
      i = k;
      break;
    }
  }
  if (i < 0) return firstPoint(last);

  const kf0 = sorted[i]!;
  const kf1 = sorted[i + 1]!;

  const kfPrev = i > 0 ? sorted[i - 1]! : kf0;
  const kfNext = i + 2 < sorted.length ? sorted[i + 2]! : kf1;
  const ctx: SegmentContext = {
    pPrev: firstPoint(kfPrev),
    p0: firstPoint(kf0),
    p1: firstPoint(kf1),
    pNext: firstPoint(kfNext),
    tPrev: kfPrev.time,
    t0: kf0.time,
    t1: kf1.time,
    tNext: kfNext.time,
    hasPrev: i > 0,
    hasNext: i + 2 < sorted.length,
  };
  return interpolateVec3(kf0.interpolation, ctx, time);
}

export function normalizeTime(clip: AnimationClip, time: number, wrap?: boolean): number {
  const doWrap = wrap ?? clip.loop === 'loop';
  if (!Number.isFinite(time)) return 0;
  if (clip.length > 0 && doWrap) {
    const t = time % clip.length;
    return t < 0 ? t + clip.length : t;
  }
  if (clip.length <= 0) return 0;
  return Math.min(Math.max(time, 0), clip.length);
}

/**
 * Haupt-Einstieg: Pose eines Clips zum Zeitpunkt `time`.
 * Kanaele ohne Keyframes fehlen im Ergebnis.
 */
export function evaluateAt(
  clip: AnimationClip,
  time: number,
  options: EvaluateOptions = {},
): Pose {
  const t = normalizeTime(clip, time, options.wrap);
  const pose: Pose = {};
  for (const [boneUuid, animator] of Object.entries(clip.animators)) {
    const channels: PoseChannelSet = {};
    for (const channel of ['rotation', 'position', 'scale'] as const) {
      const kfs = animator.keyframes.filter((kf) => kf.channel === channel);
      const value = evaluateChannel(kfs, channel, t);
      if (value !== null) channels[channel] = value;
    }
    if (channels.rotation !== undefined || channels.position !== undefined || channels.scale !== undefined) {
      pose[boneUuid] = channels;
    }
  }
  return pose;
}
