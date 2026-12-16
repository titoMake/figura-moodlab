/**
 * Szenenaufbau aus einem MIT parseBbmodel geparstes Modell (@moodlab/figura-format).
 *
 * Diese Datei ist die Migration des nachweislich funktionierenden Standalone-
 * Viewers (moodlab_gen.py -> moodlab-moods.html): cubeQuads/addQuad/uvRect/
 * buildElement/walk sind 1:1 uebernommen, nur auf die geparste Struktur
 * umgesetzt. Es wird KEINE eigene Modellstruktur erfunden — Konsum von
 * ModelStructure/ModelElement sowie der dort erhaltenen Rohfelder (element.raw
 * fuer rotation/inflate/mesh-vertices, texture.raw fuer uv_width/uv_height).
 */

import * as THREE from 'three';
import {
  toNumber,
  type ModelElement,
  type ModelStructure,
  type TextureInfo,
} from '@moodlab/figura-format';
import type { ElementKind } from './types.js';

const D2R = Math.PI / 180;

export type FaceSide = 'north' | 'south' | 'east' | 'west' | 'up' | 'down';
export const FACE_SIDES: readonly FaceSide[] = ['north', 'south', 'east', 'west', 'up', 'down'];

/** Mesherzeugungs-Modus (wie im Standalone-Viewer via __meshMode waehlbar). */
export type MeshMode = 'local' | 'pivot' | 'raw';

/** Ebenes {x,y,z} (identisch zu Vec3 aus @moodlab/animation-core). */
export type Vec3Like = { x: number; y: number; z: number };

export interface ModelSceneOptions {
  /**
   * Material je Element/Flaeche. textureIndex null = kein Texturbezug.
   * Default: neutraler MeshBasicMaterial (Viewer liefert Textur-Material).
   */
  resolveMaterial?: (textureIndex: number | null, kind: ElementKind) => THREE.Material;
  /** Default 'local' (verifizierte Einstellung des Standalone-Viewers). */
  meshMode?: MeshMode;
}

export interface BoneRest {
  /** Ruhedrehung in Grad (wie im .bbmodel gespeichert). */
  rotation: { x: number; y: number; z: number };
  /** Ruhelage der Gruppe relativ zum Eltern-Origin. */
  basePosition: THREE.Vector3;
}

export interface ModelSceneHandle {
  /** Szenen-Root (alle Gruppen haengen hieran). */
  root: THREE.Group;
  /** Bone-UUID -> THREE.Group (Pose-Ziel). */
  groupObjs: Record<string, THREE.Group>;
  /** Element-UUID -> Object3D des Elements (fuer Selektion). */
  elementObjects: Record<string, THREE.Object3D>;
  /** Element-UUID -> Basisdaten fuer SelectionInfo. */
  elementInfo: Record<string, { uuid: string; name: string; kind: ElementKind }>;
  /** Bone-UUID -> Ruhewerte (fuer Reset/Pose-Anwendung). */
  boneRest: Record<string, BoneRest>;
}

interface RawFaceExtras {
  vertices?: unknown;
}

interface RawElementExtras {
  rotation?: unknown;
  inflate?: unknown;
  vertices?: Record<string, unknown>;
  faces?: Record<string, RawFaceExtras>;
}

function rawExtras(element: ModelElement): RawElementExtras {
  return element.raw as unknown as RawElementExtras;
}

/** UV-Ebene einer Textur: uv_width/uv_height aus Rohdaten, sonst width/height. */
export function textureUvSize(texture: TextureInfo): { su: number; sv: number } {
  const su = toNumber(texture.raw['uv_width'], 0) || texture.width;
  const sv = toNumber(texture.raw['uv_height'], 0) || texture.height;
  return { su: 1 / (su || 16), sv: 1 / (sv || 16) };
}

/**
 * UV-Rechteck [u1, v1, u2, v2] einer Cube-Flaeche in Texturkoordinaten —
 * Formel uebernommen aus uvRect() des Standalone-Viewers.
 */
export function uvRect(texture: TextureInfo, rect: readonly number[]): [number, number, number, number] {
  const { su, sv } = textureUvSize(texture);
  return [rect[0] * su, 1 - rect[1] * sv, rect[2] * su, 1 - rect[3] * sv];
}

/**
 * Geordnete Quad-Ecken je Flaeche [TL, TR, BR, BL] in Elementkoordinaten —
 * uebernommen aus cubeQuads() des Standalone-Viewers.
 */
export function cubeQuads(
  from: readonly number[],
  to: readonly number[],
): Record<FaceSide, THREE.Vector3[]> {
  const x1 = Math.min(from[0], to[0]);
  const x2 = Math.max(from[0], to[0]);
  const y1 = Math.min(from[1], to[1]);
  const y2 = Math.max(from[1], to[1]);
  const z1 = Math.min(from[2], to[2]);
  const z2 = Math.max(from[2], to[2]);
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  return {
    north: [V(x2, y2, z1), V(x1, y2, z1), V(x1, y1, z1), V(x2, y1, z1)],
    south: [V(x1, y2, z2), V(x2, y2, z2), V(x2, y1, z2), V(x1, y1, z2)],
    east: [V(x2, y2, z2), V(x2, y2, z1), V(x2, y1, z1), V(x2, y1, z2)],
    west: [V(x1, y2, z1), V(x1, y2, z2), V(x1, y1, z2), V(x1, y1, z1)],
    up: [V(x1, y2, z1), V(x2, y2, z1), V(x2, y2, z2), V(x1, y2, z2)],
    down: [V(x1, y1, z2), V(x2, y1, z2), V(x2, y1, z1), V(x1, y1, z1)],
  };
}

function quadIndex(count: number): number[] {
  if (count === 4) return [0, 1, 2, 0, 2, 3];
  // Robustheit fuer Nicht-Quads (im realen Modell treten nur Quads auf):
  // Triangle-Fan ueber den ersten Vertex.
  const indices: number[] = [];
  for (let i = 1; i + 1 < count; i += 1) indices.push(0, i, i + 1);
  return indices;
}

/**
 * Quad/Flaeche als echte THREE.BufferGeometry (position + uv, Index) —
 * uebernommen aus addQuad() des Standalone-Viewers.
 */
export function addQuad(
  parent: THREE.Object3D,
  corners: readonly THREE.Vector3[],
  uv: readonly number[],
  material: THREE.Material,
  kind: ElementKind,
  elementUuid: string,
): THREE.Mesh {
  const pos = new Float32Array(corners.length * 3);
  corners.forEach((c, i) => {
    pos[i * 3] = c.x;
    pos[i * 3 + 1] = c.y;
    pos[i * 3 + 2] = c.z;
  });
  const uvs: number[] = [];
  if (uv.length === 4) {
    const [u1, v1, u2, v2] = uv as [number, number, number, number];
    uvs.push(u1, v1, u2, v1, u2, v2, u1, v2);
  } else {
    uvs.push(...uv);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(quadIndex(corners.length));
  const mesh = new THREE.Mesh(g, material);
  mesh.userData.kind = kind;
  mesh.userData.elementUuid = elementUuid;
  parent.add(mesh);
  return mesh;
}

function vec3Array(v: { x: number; y: number; z: number }): [number, number, number] {
  return [v.x, v.y, v.z];
}

/**
 * Baut die Flaeche(n) eines Elements — uebernommen aus buildElement() des
 * Standalone-Viewers (holder + pivot um den eigenen origin-Pivot).
 */
export function buildElementObject(
  element: ModelElement,
  textures: readonly TextureInfo[],
  resolveMaterial: (textureIndex: number | null, kind: ElementKind) => THREE.Material,
  meshMode: MeshMode = 'local',
): THREE.Object3D {
  const extras = rawExtras(element);
  const holder = new THREE.Object3D();
  holder.userData.elementUuid = element.uuid;
  holder.userData.elementName = element.name;

  const rotRaw = Array.isArray(extras.rotation) ? (extras.rotation as unknown[]) : [0, 0, 0];
  const rotDeg = [toNumber(rotRaw[0], 0), toNumber(rotRaw[1], 0), toNumber(rotRaw[2], 0)];
  const pivot = new THREE.Object3D();
  pivot.rotation.set(rotDeg[0] * D2R, rotDeg[1] * D2R, rotDeg[2] * D2R);
  holder.add(pivot);

  const org = element.origin;
  const kind: ElementKind = element.type === 'cube' ? 'cube' : 'mesh';

  if (element.type === 'cube') {
    const inflate = toNumber(extras.inflate, 0);
    const f = vec3Array(element.from);
    const t = vec3Array(element.to);
    const ff: [number, number, number] = [f[0] - inflate, f[1] - inflate, f[2] - inflate];
    const tt: [number, number, number] = [t[0] + inflate, t[1] + inflate, t[2] + inflate];
    const quads = cubeQuads(ff, tt);
    for (const side of FACE_SIDES) {
      const face = element.faces[side];
      if (!face || face.texture === null) continue;
      if (!face.uv || face.uv.length < 4) continue;
      const texture = textures[face.texture];
      if (!texture) continue;
      const corners = quads[side].map((v) => v.clone().sub(new THREE.Vector3(org.x, org.y, org.z)));
      addQuad(pivot, corners, uvRect(texture, face.uv), resolveMaterial(face.texture, kind), kind, element.uuid);
    }
  } else {
    const verticesRaw = (extras.vertices ?? {}) as Record<string, unknown>;
    const orgVec = new THREE.Vector3(org.x, org.y, org.z);
    const worldv: Record<string, THREE.Vector3> = {};
    for (const [name, v] of Object.entries(verticesRaw)) {
      const arr = Array.isArray(v) ? (v as unknown[]) : [0, 0, 0];
      const p = new THREE.Vector3(toNumber(arr[0], 0), toNumber(arr[1], 0), toNumber(arr[2], 0));
      if (meshMode === 'raw') worldv[name] = p.clone();
      else if (meshMode === 'pivot') worldv[name] = p.clone().sub(orgVec).applyEuler(pivot.rotation).add(orgVec);
      else worldv[name] = p.clone().sub(orgVec).applyEuler(pivot.rotation);
    }
    for (const [faceKey, face] of Object.entries(element.faces)) {
      if (face.texture === null) continue;
      const texture = textures[face.texture];
      if (!texture) continue;
      const orderRaw = extras.faces?.[faceKey]?.vertices;
      const order = Array.isArray(orderRaw) ? (orderRaw as unknown[]).map(String) : Object.keys(face.meshUv ?? {});
      const { su, sv } = textureUvSize(texture);
      const corners: THREE.Vector3[] = [];
      const uvs: number[] = [];
      for (const name of order) {
        const v = worldv[name];
        if (!v) continue;
        corners.push(v);
        const uvPair = face.meshUv?.[name] ?? [0, 0];
        uvs.push(uvPair[0] * su, 1 - uvPair[1] * sv);
      }
      if (corners.length < 3) continue;
      addQuad(pivot, corners, uvs, resolveMaterial(face.texture, kind), kind, element.uuid);
    }
    // Rotation ist in die Vertices eingerechnet (wie im Standalone-Viewer).
    pivot.rotation.set(0, 0, 0);
  }
  return holder;
}

/**
 * Baut die vollstaendige Modell-Hierarchie: Gruppen als THREE.Group relativ zum
 * Parent-Origin, Elemente relativ zum Group-Origin — uebernommen aus
 * walk()/attachElement() des Standalone-Viewers.
 */
export function buildModelScene(
  model: ModelStructure,
  options: ModelSceneOptions = {},
): ModelSceneHandle {
  const meshMode = options.meshMode ?? 'local';
  let fallback: THREE.Material | null = null;
  const resolveMaterial =
    options.resolveMaterial ??
    ((textureIndex: number | null, _kind: ElementKind): THREE.Material => {
      if (!fallback) {
        fallback = new THREE.MeshBasicMaterial({ color: 0x8899aa, transparent: false });
      }
      void textureIndex;
      return fallback;
    });

  const root = new THREE.Group();
  const groupObjs: Record<string, THREE.Group> = {};
  const elementObjects: Record<string, THREE.Object3D> = {};
  const elementInfo: Record<string, { uuid: string; name: string; kind: ElementKind }> = {};
  const boneRest: Record<string, BoneRest> = {};

  const attachElement = (uuid: string, parentObj: THREE.Object3D, groupOrigin: Vec3Like): void => {
    const element = model.elementsByUuid[uuid];
    if (!element) return;
    const obj = buildElementObject(element, model.textures, resolveMaterial, meshMode);
    const org = element.origin;
    obj.position.set(org.x - groupOrigin.x, org.y - groupOrigin.y, org.z - groupOrigin.z);
    parentObj.add(obj);
    elementObjects[uuid] = obj;
    elementInfo[uuid] = {
      uuid,
      name: element.name,
      kind: element.type === 'cube' ? 'cube' : 'mesh',
    };
  };

  const walk = (nodeUuid: string, parentObj: THREE.Object3D, parentOrigin: Vec3Like): void => {
    const bone = model.bonesByUuid[nodeUuid];
    if (!bone) return;
    const obj = new THREE.Group();
    obj.position.set(
      bone.origin.x - parentOrigin.x,
      bone.origin.y - parentOrigin.y,
      bone.origin.z - parentOrigin.z,
    );
    obj.rotation.set(bone.rotation.x * D2R, bone.rotation.y * D2R, bone.rotation.z * D2R);
    obj.name = bone.name;
    obj.userData.boneUuid = nodeUuid;
    parentObj.add(obj);
    groupObjs[nodeUuid] = obj;
    boneRest[nodeUuid] = {
      rotation: { x: bone.rotation.x, y: bone.rotation.y, z: bone.rotation.z },
      basePosition: obj.position.clone(),
    };

    const outlinerNode = findOutlinerNode(model.outliner, nodeUuid);
    for (const child of outlinerNode?.children ?? []) {
      if (child.type === 'group') walk(child.uuid, obj, bone.origin);
      else attachElement(child.uuid, obj, bone.origin);
    }
  };

  for (const topUuid of model.rootUuids) walk(topUuid, root, new THREE.Vector3(0, 0, 0));

  return { root, groupObjs, elementObjects, elementInfo, boneRest };
}

function findOutlinerNode(
  nodes: readonly { uuid: string; type: 'group'; children: unknown[] }[],
  uuid: string,
): { uuid: string; type: 'group'; children: Array<{ uuid: string; type: 'group' } | { uuid: string; type: 'cube' }> } | null {
  for (const node of nodes) {
    if (node.uuid === uuid) {
      return node as unknown as {
        uuid: string;
        type: 'group';
        children: Array<{ uuid: string; type: 'group' } | { uuid: string; type: 'cube' }>;
      };
    }
    const groups = node.children.filter((c) => (c as { type?: string }).type === 'group') as unknown as {
      uuid: string;
      type: 'group';
      children: unknown[];
    }[];
    const hit = findOutlinerNode(groups, uuid);
    if (hit) return hit;
  }
  return null;
}
