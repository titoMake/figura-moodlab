/**
 * Serialisierung zurueck in gueltiges .bbmodel-JSON.
 *
 * Round-Trip-Garantie: parse(serialize(x)) bleibt fuer unberuehrte Felder
 * strukturell identisch. Unveraenderte Clips werden exakt als Rohdaten
 * zurueckgeschrieben; veraenderte Clips werden aus dem Modell neu aufgebaut
 * und dabei mit ihren Original-Rohfeldern zusammengefuehrt.
 */

import type {
  AnimationClip,
  AnimationDocument,
  Animator,
  Keyframe,
} from '@moodlab/animation-core';

import { toClip } from './parse.js';
import { asRecord, isJsonObject, type JsonObject, type JsonValue } from './types.js';

function cloneJson<T>(value: T): T {
  return structuredClone(value);
}

function keyframeToRaw(kf: Keyframe): JsonObject {
  return {
    channel: kf.channel,
    data_points: kf.data_points.map((p) => ({ x: p.x, y: p.y, z: p.z })),
    uuid: kf.uuid,
    time: kf.time,
    color: kf.color,
    interpolation: kf.interpolation,
  };
}

function animatorToRaw(animator: Animator, rawAnimator: unknown): JsonObject {
  const base = isJsonObject(rawAnimator) ? { ...rawAnimator } : {};
  return {
    ...base,
    name: animator.name,
    type: animator.type,
    rotation_global: animator.rotation_global,
    quaternion_interpolation: animator.quaternion_interpolation,
    keyframes: animator.keyframes.map(keyframeToRaw),
  };
}

function clipToRaw(clip: AnimationClip, rawAnim: unknown): JsonObject {
  const base = isJsonObject(rawAnim) ? { ...rawAnim } : {};
  const animators: JsonObject = {};
  for (const [boneUuid, animator] of Object.entries(clip.animators)) {
    animators[boneUuid] = animatorToRaw(animator, asRecord(rawAnim ? asRecord(rawAnim)['animators'] : {})[boneUuid]);
  }
  return {
    ...base,
    name: clip.name,
    loop: clip.loop,
    override: clip.override,
    length: clip.length,
    snapping: clip.snapping,
    animators,
  };
}

/** Struktureller Vergleich zweier kanonischer Clips (Numerik exakt). */
function clipsEqual(a: AnimationClip, b: AnimationClip): boolean {
  if (a.uuid !== b.uuid || a.name !== b.name) return false;
  if (a.length !== b.length || a.loop !== b.loop || a.override !== b.override || a.snapping !== b.snapping) {
    return false;
  }
  const keysA = Object.keys(a.animators).sort();
  const keysB = Object.keys(b.animators).sort();
  if (keysA.length !== keysB.length || keysA.some((k, i) => k !== keysB[i])) return false;
  for (const key of keysA) {
    const anA = a.animators[key]!;
    const anB = b.animators[key]!;
    if (anA.name !== anB.name || anA.type !== anB.type) return false;
    if (anA.rotation_global !== anB.rotation_global || anA.quaternion_interpolation !== anB.quaternion_interpolation) return false;
    if (anA.keyframes.length !== anB.keyframes.length) return false;
    for (let i = 0; i < anA.keyframes.length; i += 1) {
      const kA = anA.keyframes[i]!;
      const kB = anB.keyframes[i]!;
      if (kA.uuid !== kB.uuid || kA.time !== kB.time || kA.channel !== kB.channel) return false;
      if (kA.interpolation !== kB.interpolation || kA.color !== kB.color) return false;
      if (kA.data_points.length !== kB.data_points.length) return false;
      for (let d = 0; d < kA.data_points.length; d += 1) {
        const pA = kA.data_points[d]!;
        const pB = kB.data_points[d]!;
        if (pA.x !== pB.x || pA.y !== pB.y || pA.z !== pB.z) return false;
      }
    }
  }
  return true;
}

export interface SerializeResult {
  /** Gueltige .bbmodel-JSON-Struktur (Rohdaten + aktualisierte animations). */
  json: JsonObject;
  /** Anzahl Clips, die aus dem Dokument neu serialisiert wurden. */
  rewrittenClips: number;
  /** Anzahl unveraendert aus Rohdaten uebernommener Clips. */
  preservedClips: number;
}

/**
 * Serialisiert Dokument + Rohdaten in eine gueltige .bbmodel-Struktur.
 *
 * - Unveraenderte Clips (kanonisch gleich zum Rohdaten-Clip) bleiben exakt
 *   erhalten (Struktur-Identitaet fuer unberuehrte Felder).
 * - Veraenderte Clips werden als .bbmodel-Animation geschrieben, wobei
 *   nicht modellierte Rohfelder (group_name, scope, blend_weight, ...)
 *   erhalten bleiben.
 */
export function serializeBbmodel(document: AnimationDocument, raw: JsonObject): SerializeResult {
  const json = cloneJson(raw);
  const rawAnims = Array.isArray(json['animations']) ? (json['animations'] as unknown[]) : [];
  const byUuid = new Map<string, AnimationClip>();
  const byName = new Map<string, AnimationClip>();
  for (const clip of document.clips) {
    if (clip.uuid !== '') byUuid.set(clip.uuid, clip);
    if (clip.name !== '') byName.set(clip.name, clip);
  }

  const consumed = new Set<AnimationClip>();
  let preserved = 0;
  let rewritten = 0;
  const outAnims: JsonValue[] = rawAnims.map((rawAnim, i) => {
    const canonical = toClip(rawAnim, `animations[${i}]`);
    const clip = (canonical.uuid !== '' ? byUuid.get(canonical.uuid) : undefined) ?? byName.get(canonical.name);
    if (!clip) {
      // Animation existiert im Dokument nicht mehr/nie: Rohdaten unveraendert.
      preserved += 1;
      return rawAnim as JsonValue;
    }
    consumed.add(clip);
    if (clipsEqual(clip, canonical)) {
      preserved += 1;
      return rawAnim as JsonValue;
    }
    rewritten += 1;
    return clipToRaw(clip, rawAnim) as JsonValue;
  });

  for (const clip of document.clips) {
    if (!consumed.has(clip)) {
      outAnims.push(clipToRaw(clip, undefined) as JsonValue);
      rewritten += 1;
    }
  }

  json['animations'] = outAnims;
  return { json, rewrittenClips: rewritten, preservedClips: preserved };
}

/** Wie serializeBbmodel, aber als JSON-String (gueltiges .bbmodel). */
export function serializeBbmodelJson(document: AnimationDocument, raw: JsonObject, pretty = true): string {
  const { json } = serializeBbmodel(document, raw);
  return pretty ? JSON.stringify(json, null, 2) : JSON.stringify(json);
}
