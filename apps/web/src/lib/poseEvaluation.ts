/**
 * Auswertung von Keyframes zu Posen in der Web-App.
 *
 * Die Web-App besitzt KEINE eigene Interpolations-/Loop-Logik mehr: diese
 * Schicht uebersetzt nur die Figura-Datenform (data_points als Strings,
 * siehe `types/figura.ts`) in das gemeinsame Modell von
 * `@moodlab/animation-core` und wertet ausschliesslich ueber `evaluateAt`
 * aus — derselbe Kern, den `@moodlab/mcp-server` benutzt.
 */

import {
  evaluateAt,
  sortKeyframes,
  type AnimationClip,
  type Animator,
  type Channel,
  type Interpolation,
  type Keyframe,
  type LoopMode,
  type Pose,
  type Vec3,
} from '@moodlab/animation-core';
import type { FiguraAnimation, FiguraKeyframe } from '../types/figura';

const KNOWN_CHANNELS: ReadonlySet<string> = new Set(['rotation', 'position', 'scale']);

/** Tolerante Zahl (Quelldaten halten Werte teils als Strings). */
function toNumber(value: unknown, field: string): number {
  const n = typeof value === 'number' ? value : Number(String(value ?? ''));
  if (!Number.isFinite(n)) {
    throw new Error(`[MoodLab] ${field}: keine endliche Zahl (${JSON.stringify(value)})`);
  }
  return n;
}

function toVec3(point: FiguraKeyframe['data_points'][number], field: string): Vec3 {
  return {
    x: toNumber(point.x, `${field}.x`),
    y: toNumber(point.y, `${field}.y`),
    z: toNumber(point.z, `${field}.z`),
  };
}

function toChannel(raw: string, field: string): Channel {
  if (!KNOWN_CHANNELS.has(raw)) {
    throw new Error(`[MoodLab] ${field}: unbekannter channel '${raw}' (erwartet rotation|position|scale)`);
  }
  return raw as Channel;
}

/**
 * Interpolation: identische Zuordnung wie der gemeinsame .bbmodel-Parser
 * (`@moodlab/figura-format`): catmullrom|smooth|bezier_smooth -> catmullrom,
 * alles andere -> linear.
 */
function toInterpolation(raw: string): Interpolation {
  return raw === 'catmullrom' || raw === 'smooth' || raw === 'bezier_smooth' ? 'catmullrom' : 'linear';
}

function toKeyframe(kf: FiguraKeyframe, index: number, boneUuid: string): Keyframe {
  const point = kf.data_points[0];
  if (!point) {
    throw new Error(`[MoodLab] Keyframe ${boneUuid}#${index}: data_points darf nicht leer sein`);
  }
  return {
    uuid: kf.uuid ?? `kf-${boneUuid}-${index}`,
    time: toNumber(kf.time, `keyframe[${index}].time`),
    channel: toChannel(kf.channel, `keyframe[${index}].channel`),
    data_points: [toVec3(point, `keyframe[${index}].data_points[0]`)],
    interpolation: toInterpolation(kf.interpolation),
    color: kf.color ?? -1,
  };
}

/** Konvertiert eine Figura-Animation in den gemeinsamen Kern-Clip. */
export function toAnimationClip(animation: FiguraAnimation): AnimationClip {
  const animators: Record<string, Animator> = {};
  for (const [boneUuid, animator] of Object.entries(animation.animators)) {
    const keyframes = (animator.keyframes ?? []).map((kf, index) => toKeyframe(kf, index, boneUuid));
    animators[boneUuid] = {
      name: animator.name,
      type: 'bone',
      rotation_global: false,
      quaternion_interpolation: false,
      // Reihenfolge wie im Kern (sortKeyframes): identisches Modell auf beiden Pfaden.
      keyframes: sortKeyframes(keyframes),
    };
  }
  return {
    uuid: animation.uuid,
    name: animation.name,
    length: toNumber(animation.length, 'length'),
    loop: animation.loop as LoopMode,
    override: animation.override,
    snapping: toNumber(animation.snapping, 'snapping'),
    animators,
  };
}

const clipCache = new WeakMap<FiguraAnimation, AnimationClip>();

function clipOf(animation: FiguraAnimation): AnimationClip {
  const cached = clipCache.get(animation);
  if (cached) return cached;
  const clip = toAnimationClip(animation);
  clipCache.set(animation, clip);
  return clip;
}

/**
 * Pose einer Animation zum Zeitpunkt `time` — Kern-Auswertung
 * (`@moodlab/animation-core` evaluateAt inkl. Loop-Verhalten).
 */
export function poseAtTime(animation: FiguraAnimation, time: number): Pose {
  return evaluateAt(clipOf(animation), time);
}
