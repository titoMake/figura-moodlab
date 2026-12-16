/**
 * Typen fuer die rohe .bbmodel-Struktur und die uebersetzte Modellstruktur.
 *
 * Rohdaten bleiben als JsonObject erhalten (kein Datenverlust), die
 * uebersetzten Strukturen (Bones/Hierarchie/Elemente/Texturen) sind
 * strikt typisiert.
 */

import type { Vec3 } from '@moodlab/animation-core';

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | JsonObject;
export interface JsonObject {
  [key: string]: JsonValue;
}

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function asRecord(value: unknown): Record<string, unknown> {
  return isJsonObject(value) ? (value as Record<string, unknown>) : {};
}

/** Tolerante Zahl: akzeptiert Zahlen und numerische Strings (.bbmodel-Realitaet). */
export function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

export function toVec3(value: unknown, fallback: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  if (Array.isArray(value) && value.length >= 3) {
    return {
      x: toNumber(value[0], fallback.x),
      y: toNumber(value[1], fallback.y),
      z: toNumber(value[2], fallback.z),
    };
  }
  if (isJsonObject(value)) {
    const r = value as Record<string, unknown>;
    return {
      x: toNumber(r['x'], fallback.x),
      y: toNumber(r['y'], fallback.y),
      z: toNumber(r['z'], fallback.z),
    };
  }
  return { ...fallback };
}

export interface BoneNode {
  uuid: string;
  name: string;
  origin: Vec3;
  rotation: Vec3;
  /** Parent-Bone-UUID (aus outliner-Hierarchie) oder null am Wurzelknoten. */
  parent: string | null;
  /** Direkte Kinder (UUIDs von Bones und/oder Cubes laut outliner). */
  children: string[];
  export: boolean;
  visibility: boolean;
  /** Originale Gruppen-Rohdaten (unveraendert uebernommen). */
  raw: JsonObject;
}

export interface ElementFace {
  /** Cube-Face: uv = [u1, v1, u2, v2]. */
  uv: number[];
  /** Mesh-Face: UV pro Vertex (Schluessel = Vertex-ID laut .bbmodel). */
  meshUv?: Record<string, number[]>;
  texture: number | null;
  rotation: number;
}

export interface ModelElement {
  uuid: string;
  name: string;
  type: string;
  from: Vec3;
  to: Vec3;
  origin: Vec3;
  /** Face-UV (Seite -> uv[4]/texture-Index) — unveraendert aus den Rohdaten. */
  faces: Record<string, ElementFace>;
  /** Erster referenzierter Texture-Index (hilfreich fuer Materialzuordnung). */
  textureIndex: number | null;
  parent: string | null;
  raw: JsonObject;
}

export interface TextureInfo {
  uuid: string;
  name: string;
  id: string;
  width: number;
  height: number;
  relativePath: string;
  /** data:-URL etc. — bleibt unangetastet (echte Modellinhalte). */
  source: string;
  internal: boolean;
  raw: JsonObject;
}

/** Outliner-Knoten: Kind kann Bone-Dict oder Cube-UUID-String sein. */
export interface OutlinerNode {
  uuid: string;
  type: 'group';
  isOpen: boolean;
  children: Array<OutlinerNode | { type: 'cube'; uuid: string }>;
}

export interface ModelStructure {
  meta: JsonObject;
  resolution: { width: number; height: number };
  bones: BoneNode[];
  bonesByUuid: Record<string, BoneNode>;
  elements: ModelElement[];
  elementsByUuid: Record<string, ModelElement>;
  textures: TextureInfo[];
  outliner: OutlinerNode[];
  /** UUIDs der Wurzelknoten der Hierarchie (laut outliner). */
  rootUuids: string[];
}

export interface BbmodelParseError {
  code: string;
  message: string;
  path: string;
  details?: JsonObject;
}
