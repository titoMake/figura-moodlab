/**
 * Szenenaufbau-Tests mit dem ECHTEN Modell (data/source-model.json aus
 * @moodlab/figura-format — dieselbe Quelle wie die dortigen Tests, keine
 * Duplikat-Fixture). Three.js bleibt ungemockt: echte BufferGeometry,
 * echte Hierarchie.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { parseBbmodel, type JsonObject, type ParsedBbmodel } from '@moodlab/figura-format';

import {
  buildModelScene,
  cubeQuads,
  textureUvSize,
  uvRect,
  type ModelSceneHandle,
} from './model-scene.js';

const SOURCE_PATH = new URL('../../figura-format/data/source-model.json', import.meta.url);

function loadParsed(): ParsedBbmodel {
  return parseBbmodel(JSON.parse(readFileSync(SOURCE_PATH, 'utf8')) as JsonObject);
}

function loadScene(): { parsed: ParsedBbmodel; scene: ModelSceneHandle } {
  const parsed = loadParsed();
  return { parsed, scene: buildModelScene(parsed.model) };
}

function countMeshes(root: THREE.Group): { meshes: number; triangles: number; withUv: number } {
  let meshes = 0;
  let triangles = 0;
  let withUv = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!(mesh as unknown as { isMesh?: boolean }).isMesh) return;
    meshes += 1;
    const pos = mesh.geometry.getAttribute('position');
    const uv = mesh.geometry.getAttribute('uv');
    const index = mesh.geometry.getIndex();
    if (pos) triangles += (index ? index.count : pos.count) / 3;
    if (uv) withUv += 1;
  });
  return { meshes, triangles, withUv };
}

describe('buildModelScene mit echtem parseBbmodel-Modell (36 Animationen, 340 Elemente, 164 Gruppen)', () => {
  it('erzeugt die vollstaendige Hierarchie als echte Three.js-Objekte (ohne Mocks)', () => {
    const { parsed, scene } = loadScene();
    expect(parsed.document.clips.length).toBe(36);
    expect(Object.keys(scene.groupObjs)).toHaveLength(164);
    expect(Object.keys(scene.elementObjects)).toHaveLength(340);
    expect(Object.keys(scene.boneRest)).toHaveLength(164);

    const { meshes, triangles, withUv } = countMeshes(scene.root);
    expect(meshes).toBeGreaterThan(300);
    expect(triangles).toBeGreaterThan(1000);
    // Jede Flaeche hat echte UV-Koordinaten (Textur-Mapping wie im Viewer).
    expect(withUv).toBe(meshes);
  });

  it('setzt Gruppen relativ zum Parent-Origin (Root-Bone bei y = 23.5 wie im Modell)', () => {
    const { parsed, scene } = loadScene();
    const rootBone = parsed.model.bones.find((b) => b.parent === null && b.name === 'Root');
    expect(rootBone).toBeDefined();
    const obj = scene.groupObjs[rootBone!.uuid];
    expect(obj).toBeDefined();
    expect(obj.position.x).toBeCloseTo(rootBone!.origin.x, 6);
    expect(obj.position.y).toBeCloseTo(rootBone!.origin.y, 6);
    expect(obj.position.z).toBeCloseTo(rootBone!.origin.z, 6);
    // Ruhedrehung in Grad wird korrekt als Radiant auf die Gruppe uebertragen.
    expect(obj.rotation.x).toBeCloseTo(rootBone!.rotation.x * (Math.PI / 180), 9);
    expect(scene.boneRest[rootBone!.uuid].basePosition.y).toBeCloseTo(23.5, 6);
  });

  it('Elemente haengen an der Gruppe ihres Parents (outliner-getreu)', () => {
    const { parsed, scene } = loadScene();
    // Erwartete Parents aus der outliner-Hierarchie ableiten (element.parent
    // ist im Parser-Output fuer Blatt-Elemente nicht befuellt).
    const expectedParent = new Map<string, string>();
    const walkNodes = (
      nodes: readonly { uuid: string; type: 'group'; children: unknown[] }[],
    ): void => {
      for (const node of nodes) {
        for (const child of node.children as Array<{ uuid: string; type: string }>) {
          if (child.type === 'group') {
            walkNodes([child] as unknown as { uuid: string; type: 'group'; children: unknown[] }[]);
          } else {
            expectedParent.set(child.uuid, node.uuid);
          }
        }
      }
    };
    walkNodes(parsed.model.outliner);
    expect(expectedParent.size).toBe(340);
    for (const [uuid, obj] of Object.entries(scene.elementObjects)) {
      const parentBoneUuid = obj.parent!.userData['boneUuid'] as string;
      expect(parentBoneUuid).toBe(expectedParent.get(uuid));
    }
  });

  it('uvRect folgt der Formel uv_width/uv_height des Standalone-Viewers', () => {
    const { parsed, scene } = loadScene();
    void scene;
    const texture = parsed.model.textures[0];
    const { su, sv } = textureUvSize(texture);
    expect(uvRect(texture, [20, 28, 28, 32])).toEqual([
      20 * su,
      1 - 28 * sv,
      28 * su,
      1 - 32 * sv,
    ]);
  });

  it('cubeQuads liefert die geordneten Ecken [TL, TR, BR, BL] je Flaeche', () => {
    const quads = cubeQuads([0, 0, 0], [2, 4, 6]);
    // north = z1-Seite: Reihenfolge wie im Standalone-Viewer.
    expect(quads.north.map((v) => [v.x, v.y, v.z])).toEqual([
      [2, 4, 0],
      [0, 4, 0],
      [0, 0, 0],
      [2, 0, 0],
    ]);
    expect(quads.up.map((v) => v.y)).toEqual([4, 4, 4, 4]);
    expect(quads.down.map((v) => v.y)).toEqual([0, 0, 0, 0]);
  });

  it('Mesh-Elemente uebernehmen ihre Roh-Rotation (Pivot-Backen wie im Viewer)', () => {
    const { parsed, scene } = loadScene();
    // Erstes Mesh-Element mit nicht-null Rotation aus den echten Rohdaten.
    const meshElement = parsed.model.elements.find(
      (e) =>
        e.type === 'mesh' &&
        Array.isArray(e.raw['rotation']) &&
        (e.raw['rotation'] as unknown[]).some((v) => Math.abs(Number(v)) > 1e-9),
    );
    expect(meshElement).toBeDefined();
    const holder = scene.elementObjects[meshElement!.uuid];
    expect(holder).toBeDefined();
    // Nach dem Bau ist die Rotation in die Vertices eingerechnet (pivot.rotation = 0).
    expect(holder!.children.length).toBeGreaterThan(0);
    const pivot = holder!.children[0] as THREE.Object3D;
    expect(pivot.rotation.x).toBe(0);
    expect(pivot.rotation.y).toBe(0);
    expect(pivot.rotation.z).toBe(0);
  });
});
