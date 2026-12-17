/**
 * Bone-Mapping-Utility: namensbasierter und toleranter Zugriff auf Bones.
 *
 * Aufloesung (in Reihenfolge):
 *  1. exakte Bone-UUID
 *  2. exakter Name
 *  3. normalisierter Name (case/Leerzeichen/Unterstriche/Bindestriche egal)
 *  4. praefix-/inbegriffssuche (Bsp. "eyelids" findet "Eyelids")
 *  5. Levenshtein-Aehnlichkeit (tolerant gegen Tippfehler)
 * Sonst: keine Zuordnung + Kandidatenvorschlaege (maschinenlesbar).
 */

import type { AnimationClip } from '@moodlab/animation-core';
import type { BoneNode, ModelStructure } from './types.js';

export interface BoneResolution {
  uuid: string | null;
  matchedBy: 'uuid' | 'name' | 'normalized' | 'partial' | 'fuzzy' | 'none';
  /** Aehnlichkeitswert 0..1 (1 = exakt). */
  score: number;
  /** Beste Alternativvorschlaege (Bone-Namen). */
  candidates: Array<{ uuid: string; name: string; score: number }>;
}

export interface BoneLookup {
  model: ModelStructure;
  byUuid: Map<string, BoneNode>;
  byNormalized: Map<string, BoneNode[]>;
  resolve(query: string): BoneResolution;
  /** Alle Bones im Format "name -> uuid" (fuer Mapping-Listen). */
  names(): Array<{ name: string; uuid: string }>;
}

export function normalizeBoneName(name: string): string {
  return name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let prev = new Array<number>(b.length + 1);
  let cur = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
    }
    const swap = prev;
    prev = cur;
    cur = swap;
  }
  return prev[b.length]!;
}

function similarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(a, b) / maxLen;
}

export function createBoneLookup(model: ModelStructure): BoneLookup {
  const byUuid = new Map<string, BoneNode>();
  const byNormalized = new Map<string, BoneNode[]>();
  for (const bone of model.bones) {
    byUuid.set(bone.uuid, bone);
    const key = normalizeBoneName(bone.name);
    const list = byNormalized.get(key) ?? [];
    list.push(bone);
    byNormalized.set(key, list);
  }

  const resolve = (query: string): BoneResolution => {
    const empty: BoneResolution = { uuid: null, matchedBy: 'none', score: 0, candidates: [] };
    if (typeof query !== 'string' || query === '') return empty;

    const uuidHit = byUuid.get(query);
    if (uuidHit) {
      return { uuid: uuidHit.uuid, matchedBy: 'uuid', score: 1, candidates: [] };
    }

    const candidates = scoreCandidates(query, model.bones);
    const best = candidates[0];

    const normalizedQuery = normalizeBoneName(query);
    const exactName = model.bones.find((b) => b.name === query);
    if (exactName) {
      return { uuid: exactName.uuid, matchedBy: 'name', score: 1, candidates };
    }
    const normalizedHits = byNormalized.get(normalizedQuery);
    if (normalizedHits && normalizedHits.length > 0) {
      return { uuid: normalizedHits[0]!.uuid, matchedBy: 'normalized', score: 1, candidates };
    }
    const partial = candidates.find((c) => {
      const n = normalizeBoneName(c.name);
      return n.includes(normalizedQuery) || normalizedQuery.includes(n);
    });
    if (partial && Math.min(normalizedQuery.length, normalizeBoneName(partial.name).length) >= 3) {
      return { uuid: partial.uuid, matchedBy: 'partial', score: partial.score, candidates };
    }
    if (best && best.score >= 0.6) {
      return { uuid: best.uuid, matchedBy: 'fuzzy', score: best.score, candidates };
    }
    return { uuid: null, matchedBy: 'none', score: best ? best.score : 0, candidates };
  };

  return {
    model,
    byUuid,
    byNormalized,
    resolve,
    names: () => model.bones.map((b) => ({ name: b.name, uuid: b.uuid })),
  };
}

function scoreCandidates(query: string, bones: BoneNode[]): Array<{ uuid: string; name: string; score: number }> {
  const nq = normalizeBoneName(query);
  return bones
    .map((b) => ({
      uuid: b.uuid,
      name: b.name,
      score: similarity(nq, normalizeBoneName(b.name)),
    }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, 5);
}

/** Bequeme Einzelauflösung ohne Lookup-Instanz. */
export function resolveBoneUuid(model: ModelStructure, query: string): string | null {
  return createBoneLookup(model).resolve(query).uuid;
}

export interface AnimatorBoneMapping {
  boneUuid: string;
  /** Aufgeloester Bone (null, wenn die UUID im Modell unbekannt ist). */
  bone: BoneNode | null;
  /** Animator-Name laut Animation (.bbmodel animator.name). */
  animatorName: string;
  /** Tolerante Namensauflösung gegenueber Modell-Bones. */
  resolution: BoneResolution;
}

/**
 * Ordnet die animators eines Clips den Modell-Bones zu (Schluessel sind
 * Bone-UUIDs; der Name wird tolerant gegenueber dem Modell geprueft).
 */
export function mapAnimatorsToBones(model: ModelStructure, clip: AnimationClip): AnimatorBoneMapping[] {
  const lookup = createBoneLookup(model);
  return Object.entries(clip.animators).map(([boneUuid, animator]) => {
    const bone = lookup.byUuid.get(boneUuid) ?? null;
    const resolution = bone
      ? { uuid: bone.uuid, matchedBy: 'uuid' as const, score: 1, candidates: [] }
      : lookup.resolve(animator.name);
    return {
      boneUuid,
      bone,
      animatorName: animator.name,
      resolution,
    };
  });
}
