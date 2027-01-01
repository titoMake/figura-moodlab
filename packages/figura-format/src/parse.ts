/**
 * Parsing der rohen .bbmodel-Struktur in AnimationDocument + ModelStructure.
 *
 * Die Rohdaten werden NICHT verworfen: parseBbmodel() liefert das Original
 * als JsonObject zurueck, Serialisierung greift darauf zurueck, damit
 * unberuehrte Felder strukturell identisch bleiben.
 */

import {
  sortKeyframes,
  vec3,
  type AnimationClip,
  type AnimationDocument,
  type Animator,
  type Channel,
  type Interpolation,
  type Keyframe,
  type LoopMode,
} from '@moodlab/animation-core';

import {
  asRecord,
  isJsonObject,
  toNumber,
  toVec3,
  type BoneNode,
  type JsonObject,
  type ModelElement,
  type ModelStructure,
  type OutlinerNode,
  type TextureInfo,
} from './types.js';

export class BbmodelParseFailure extends Error {
  readonly code: string;
  readonly path: string;
  readonly details: JsonObject | undefined;

  constructor(code: string, message: string, path: string, details?: JsonObject) {
    super(message);
    this.name = 'BbmodelParseFailure';
    this.code = code;
    this.path = path;
    this.details = details;
  }
}

export interface ParsedBbmodel {
  /** Animationsmodell (Clips im .bbmodel-Feldformat). */
  document: AnimationDocument;
  /** Modellstruktur: Bones/Hierarchie, Elemente (Face-UV), Texturen. */
  model: ModelStructure;
  /** Rohe .bbmodel-Daten, vollstaendig erhalten. */
  raw: JsonObject;
}

function requireArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new BbmodelParseFailure('invalid_field', `Feld '${path}' muss ein Array sein`, path);
  }
  return value;
}

function mapInterpolation(value: unknown): Interpolation {
  if (value === 'catmullrom' || value === 'smooth' || value === 'bezier_smooth') return 'catmullrom';
  return 'linear';
}

function mapLoop(value: unknown): LoopMode {
  if (value === 'loop' || value === true) return 'loop';
  if (value === 'hold') return 'hold';
  return 'once';
}

export function toKeyframe(raw: unknown, path: string): Keyframe {
  const r = asRecord(raw);
  const channel = String(r['channel'] ?? '');
  if (channel !== 'rotation' && channel !== 'position' && channel !== 'scale') {
    throw new BbmodelParseFailure('invalid_channel', `Unbekannter channel '${channel}'`, `${path}.channel`);
  }
  const dataPointsRaw = Array.isArray(r['data_points']) ? (r['data_points'] as unknown[]) : [];
  const dataPoints = dataPointsRaw.map((dp) => toVec3(dp));
  if (dataPoints.length === 0) dataPoints.push(vec3(0, 0, 0));
  return {
    uuid: String(r['uuid'] ?? ''),
    time: toNumber(r['time'], 0),
    channel: channel as Channel,
    data_points: dataPoints,
    interpolation: mapInterpolation(r['interpolation']),
    color: toNumber(r['color'], -1),
  };
}

export function toAnimator(raw: unknown, path: string): Animator {
  const r = asRecord(raw);
  const keyframesRaw = Array.isArray(r['keyframes']) ? (r['keyframes'] as unknown[]) : [];
  return {
    name: String(r['name'] ?? ''),
    type: 'bone',
    rotation_global: r['rotation_global'] === true,
    quaternion_interpolation: r['quaternion_interpolation'] === true,
    keyframes: sortKeyframes(keyframesRaw.map((kf, i) => toKeyframe(kf, `${path}.keyframes[${i}]`))),
  };
}

/** Konvertiert eine rohe Animation in einen AnimationClip (.bbmodel-Felder). */
export function toClip(raw: unknown, path: string): AnimationClip {
  const r = asRecord(raw);
  const animatorsRaw = asRecord(r['animators']);
  const animators: Record<string, Animator> = {};
  for (const [boneUuid, animator] of Object.entries(animatorsRaw)) {
    animators[boneUuid] = toAnimator(animator, `${path}.animators.${boneUuid}`);
  }
  return {
    uuid: String(r['uuid'] ?? ''),
    name: String(r['name'] ?? ''),
    length: toNumber(r['length'], 0),
    loop: mapLoop(r['loop']),
    override: r['override'] === true,
    snapping: toNumber(r['snapping'], 24),
    animators,
  };
}

function parseOutlinerNode(value: unknown, path: string): OutlinerNode | { type: 'cube'; uuid: string } {
  if (typeof value === 'string') {
    return { type: 'cube', uuid: value };
  }
  const r = asRecord(value);
  const uuid = String(r['uuid'] ?? '');
  if (uuid === '') {
    throw new BbmodelParseFailure('invalid_field', `outliner-Knoten ohne uuid`, path);
  }
  const childrenRaw = Array.isArray(r['children']) ? (r['children'] as unknown[]) : [];
  return {
    uuid,
    type: 'group',
    isOpen: r['isOpen'] !== false,
    children: childrenRaw.map((child, i) => parseOutlinerNode(child, `${path}.children[${i}]`)),
  };
}

/**
 * Baut Parent/Children-Maps aus der Outliner-Hierarchie.
 * Gruppen UND ihre Blatt-Kinder (Elemente) landen in `result` — das
 * Element->Bone-Mapping (Picking, Outliner-Hierarchie) braucht element.parent.
 */
function parentWalk(nodes: OutlinerNode[], parent: string | null, result: Map<string, string | null>, childMap: Map<string, string[]>): void {
  for (const node of nodes) {
    result.set(node.uuid, parent);
    const owned: string[] = [];
    for (const child of node.children) {
      owned.push(child.uuid);
      // Blatt-Elemente (Cubes) denselben Parent geben wie die Gruppen-Kinder.
      // Vorher trugen nur Gruppen UUIDs einen Eintrag — element.parent war
      // dadurch immer null und das Viewport-Picking konnte keinen Bone
      // auswaehlen (siehe docs/QA_PICKING.md).
      result.set(child.uuid, node.uuid);
    }
    childMap.set(node.uuid, owned);
    parentWalk(
      node.children.filter((c): c is OutlinerNode => c.type === 'group'),
      node.uuid,
      result,
      childMap,
    );
  }
}

function parseModel(raw: JsonObject): ModelStructure {
  const meta = isJsonObject(raw['meta']) ? raw['meta'] : {};
  const resolutionRaw = asRecord(raw['resolution']);
  const resolution = {
    width: toNumber(resolutionRaw['width'], 16),
    height: toNumber(resolutionRaw['height'], 16),
  };

  // Outliner-Hierarchie zuerst: sie definiert Parent/Children der Bones.
  const outlinerRaw = Array.isArray(raw['outliner']) ? (raw['outliner'] as unknown[]) : [];
  const outliner = outlinerRaw.map((node, i) => {
    const parsed = parseOutlinerNode(node, `outliner[${i}]`);
    if (parsed.type !== 'group') {
      throw new BbmodelParseFailure('invalid_field', 'outliner-Wurzel muss ein group-Knoten sein', `outliner[${i}]`);
    }
    return parsed;
  });
  const parentMap = new Map<string, string | null>();
  const childMap = new Map<string, string[]>();
  parentWalk(outliner, null, parentMap, childMap);

  const bonesByUuid: Record<string, BoneNode> = {};
  const groupsRaw = Array.isArray(raw['groups']) ? (raw['groups'] as unknown[]) : [];
  groupsRaw.forEach((g, i) => {
    const r = asRecord(g);
    const uuid = String(r['uuid'] ?? '');
    if (uuid === '') {
      throw new BbmodelParseFailure('invalid_field', 'group ohne uuid', `groups[${i}].uuid`);
    }
    if (bonesByUuid[uuid]) {
      throw new BbmodelParseFailure('duplicate_bone_uuid', `Doppelte Bone-UUID '${uuid}'`, `groups[${i}].uuid`);
    }
    const childrenRaw = Array.isArray(r['children']) ? (r['children'] as unknown[]) : [];
    const ownChildren = childrenRaw.map((c) => (typeof c === 'string' ? c : String(asRecord(c)['uuid'] ?? ''))).filter((s) => s !== '');
    bonesByUuid[uuid] = {
      uuid,
      name: String(r['name'] ?? ''),
      origin: toVec3(r['origin']),
      rotation: toVec3(r['rotation']),
      parent: parentMap.get(uuid) ?? null,
      children: childMap.get(uuid) ?? ownChildren,
      export: r['export'] !== false,
      visibility: r['visibility'] !== false,
      raw: isJsonObject(g) ? g : {},
    };
  });

  // Bones, die nur im outliner existieren (defensiv ergaenzen).
  for (const node of flattenGroups(outliner)) {
    if (!bonesByUuid[node.uuid]) {
      bonesByUuid[node.uuid] = {
        uuid: node.uuid,
        name: node.uuid,
        origin: vec3(0, 0, 0),
        rotation: vec3(0, 0, 0),
        parent: parentMap.get(node.uuid) ?? null,
        children: childMap.get(node.uuid) ?? [],
        export: true,
        visibility: true,
        raw: {},
      };
    }
  }

  const textures: TextureInfo[] = [];
  const texturesRaw = Array.isArray(raw['textures']) ? (raw['textures'] as unknown[]) : [];
  texturesRaw.forEach((t, i) => {
    const r = asRecord(t);
    textures.push({
      uuid: String(r['uuid'] ?? ''),
      name: String(r['name'] ?? ''),
      id: String(r['id'] ?? ''),
      width: toNumber(r['width'], 0),
      height: toNumber(r['height'], 0),
      relativePath: String(r['relative_path'] ?? ''),
      source: String(r['source'] ?? ''),
      internal: r['internal'] === true,
      raw: isJsonObject(t) ? t : {},
    });
    void i;
  });

  const textureIndexByUuid = new Map<string, number>();
  textures.forEach((t, i) => {
    if (t.uuid !== '') textureIndexByUuid.set(t.uuid, i);
    if (t.id !== '') textureIndexByUuid.set(t.id, i);
  });

  const elementsByUuid: Record<string, ModelElement> = {};
  const elementsRaw = Array.isArray(raw['elements']) ? (raw['elements'] as unknown[]) : [];
  elementsRaw.forEach((e, i) => {
    const r = asRecord(e);
    const uuid = String(r['uuid'] ?? '');
    if (uuid === '') {
      throw new BbmodelParseFailure('invalid_field', 'element ohne uuid', `elements[${i}].uuid`);
    }
    const faces: Record<string, ModelElement['faces'][string]> = {};
    let textureIndex: number | null = null;
    const facesRaw = asRecord(r['faces']);
    for (const [side, faceRaw] of Object.entries(facesRaw)) {
      const fr = asRecord(faceRaw);
      let uv: number[] = [];
      let meshUv: Record<string, number[]> | undefined;
      const uvRawValue = fr['uv'];
      if (Array.isArray(uvRawValue)) {
        uv = (uvRawValue as unknown[]).map((n) => toNumber(n, 0));
      } else if (isJsonObject(uvRawValue)) {
        // Mesh-Face: UV pro Vertex ({vertexId: [u, v]})
        meshUv = {};
        for (const [vertexId, pair] of Object.entries(uvRawValue as Record<string, unknown>)) {
          const arr = Array.isArray(pair) ? (pair as unknown[]) : [];
          meshUv[vertexId] = [toNumber(arr[0], 0), toNumber(arr[1], 0)];
        }
      }
      const texRaw = fr['texture'];
      let texIndex: number | null = null;
      if (typeof texRaw === 'number' && Number.isFinite(texRaw) && texRaw >= 0) {
        texIndex = Math.floor(texRaw);
      } else if (typeof texRaw === 'string') {
        texIndex = textureIndexByUuid.get(texRaw) ?? null;
      }
      if (textureIndex === null && texIndex !== null) textureIndex = texIndex;
      faces[side] = { uv, meshUv, texture: texIndex, rotation: toNumber(fr['rotation'], 0) };
    }
    elementsByUuid[uuid] = {
      uuid,
      name: String(r['name'] ?? ''),
      type: String(r['type'] ?? 'cube'),
      from: toVec3(r['from']),
      to: toVec3(r['to']),
      origin: toVec3(r['origin']),
      faces,
      textureIndex,
      parent: parentMap.get(uuid) ?? null,
      raw: isJsonObject(e) ? e : {},
    };
  });

  return {
    meta,
    resolution,
    bones: Object.values(bonesByUuid),
    bonesByUuid,
    elements: Object.values(elementsByUuid),
    elementsByUuid,
    textures,
    outliner,
    rootUuids: outliner.map((n) => n.uuid),
  };
}

function flattenGroups(nodes: OutlinerNode[]): OutlinerNode[] {
  const out: OutlinerNode[] = [];
  for (const node of nodes) {
    out.push(node);
    out.push(...flattenGroups(node.children.filter((c): c is OutlinerNode => c.type === 'group')));
  }
  return out;
}

/**
 * Liest eine rohe .bbmodel-Struktur (JSON-String oder bereits geparstes
 * Objekt) und liefert AnimationDocument + ModelStructure + Rohdaten.
 *
 * Wirft BbmodelParseFailure bei strukturell unbrauchbaren Daten
 * (fehlende/fehlerhafte Pflichtfelder) mit maschinenlesbarem Code+Pfad.
 */
export function parseBbmodel(input: string | unknown): ParsedBbmodel {
  let data: unknown = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch (err) {
      throw new BbmodelParseFailure(
        'invalid_json',
        `Ungueltiges JSON: ${err instanceof Error ? err.message : String(err)}`,
        '$',
      );
    }
  }
  if (!isJsonObject(data)) {
    throw new BbmodelParseFailure('invalid_root', 'Wurzel muss ein JSON-Objekt sein', '$');
  }
  const raw = data as JsonObject;

  const animationsRaw = raw['animations'];
  if (animationsRaw !== undefined && !Array.isArray(animationsRaw)) {
    throw new BbmodelParseFailure('invalid_field', "Feld 'animations' muss ein Array sein", 'animations');
  }
  const clips: AnimationClip[] = [];
  const seen = new Set<string>();
  (Array.isArray(animationsRaw) ? (animationsRaw as unknown[]) : []).forEach((anim, i) => {
    const clip = toClip(anim, `animations[${i}]`);
    if (clip.uuid !== '') {
      if (seen.has(clip.uuid)) {
        throw new BbmodelParseFailure('duplicate_clip_uuid', `Doppelte Animations-UUID '${clip.uuid}'`, `animations[${i}].uuid`);
      }
      seen.add(clip.uuid);
    }
    clips.push(clip);
  });

  const metaRaw = asRecord(raw['meta']);
  return {
    document: {
      meta: {
        format_version: String(metaRaw['format_version'] ?? '5.0'),
        model_format: String(metaRaw['model_format'] ?? 'figura'),
      },
      clips,
    },
    model: parseModel(raw),
    raw,
  };
}
