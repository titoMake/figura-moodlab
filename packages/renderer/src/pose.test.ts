/**
 * Pose-Anwendungstests: echtes Modell + echte evaluateAt-Auswertung aus
 * @moodlab/animation-core. Der Renderer wendet nur an — die erwarteten Werte
 * werden unabhaengig aus der Pose-Formel (Ruhe + Delta) nachgerechnet.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { evaluateAt, type AnimationClip, type Pose } from '@moodlab/animation-core';
import { parseBbmodel, type JsonObject, type ParsedBbmodel } from '@moodlab/figura-format';

import { buildModelScene, type ModelSceneHandle } from './model-scene.js';
import { applyPose, isStaticClip, resetPose } from './pose.js';

const D2R = Math.PI / 180;
const SOURCE_PATH = new URL('../../figura-format/data/source-model.json', import.meta.url);

function loadParsed(): ParsedBbmodel {
  return parseBbmodel(JSON.parse(readFileSync(SOURCE_PATH, 'utf8')) as JsonObject);
}

function loadScene(): { parsed: ParsedBbmodel; scene: ModelSceneHandle } {
  const parsed = loadParsed();
  return { parsed, scene: buildModelScene(parsed.model) };
}

function clipByName(parsed: ParsedBbmodel, name: string): AnimationClip {
  const clip = parsed.document.clips.find((c) => c.name === name);
  if (!clip) throw new Error(`Clip '${name}' fehlt im echten Modell`);
  return clip;
}

describe('applyPose mit evaluateAt-Auswertung des echten Modells', () => {
  it('wendet eine reale Pose an und trifft exakt die Formel (Ruhe + Delta) * Grad', () => {
    const { parsed, scene } = loadScene();
    const clip = clipByName(parsed, 'Happybase');
    const pose: Pose = evaluateAt(clip, 0.5);
    expect(Object.keys(pose).length).toBeGreaterThan(0);

    applyPose(scene, pose);
    let checked = 0;
    for (const [boneUuid, channels] of Object.entries(pose)) {
      const obj = scene.groupObjs[boneUuid];
      const rest = scene.boneRest[boneUuid];
      if (!obj || !rest) continue;
      const r = channels.rotation;
      if (r) {
        expect(obj.rotation.x).toBeCloseTo((rest.rotation.x + r.x) * D2R, 9);
        expect(obj.rotation.y).toBeCloseTo((rest.rotation.y + r.y) * D2R, 9);
        expect(obj.rotation.z).toBeCloseTo((rest.rotation.z + r.z) * D2R, 9);
        checked += 1;
      }
      const p = channels.position;
      if (p) {
        expect(obj.position.x).toBeCloseTo(rest.basePosition.x + p.x, 6);
        expect(obj.position.y).toBeCloseTo(rest.basePosition.y + p.y, 6);
        expect(obj.position.z).toBeCloseTo(rest.basePosition.z + p.z, 6);
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('bewegt real mindestens eine Gruppe gegenueber der Ruhelage', () => {
    const { parsed, scene } = loadScene();
    const clip = clipByName(parsed, 'Happybase');
    applyPose(scene, evaluateAt(clip, 0.5));
    let moved = 0;
    for (const [uuid, obj] of Object.entries(scene.groupObjs)) {
      const rest = scene.boneRest[uuid];
      const restEuler = new THREE.Euler(rest.rotation.x * D2R, rest.rotation.y * D2R, rest.rotation.z * D2R);
      if (Math.abs(obj.rotation.x - restEuler.x) > 1e-6) moved += 1;
    }
    expect(moved).toBeGreaterThan(0);
  });

  it('Scale-Deltas des Clips "scared" werden als Multiplikator gesetzt', () => {
    const { parsed, scene } = loadScene();
    const clip = clipByName(parsed, 'scared');
    const pose = evaluateAt(clip, 0);
    let scaled = 0;
    applyPose(scene, pose);
    for (const [boneUuid, channels] of Object.entries(pose)) {
      const obj = scene.groupObjs[boneUuid];
      const s = channels.scale;
      if (!obj || !s) continue;
      expect(obj.scale.x).toBeCloseTo(s.x, 6);
      expect(obj.scale.y).toBeCloseTo(s.y, 6);
      expect(obj.scale.z).toBeCloseTo(s.z, 6);
      scaled += 1;
    }
    expect(scaled).toBeGreaterThan(0);
  });

  it('resetPose stellt Ruhelage wieder her (auch nach Skalierung)', () => {
    const { parsed, scene } = loadScene();
    applyPose(scene, evaluateAt(clipByName(parsed, 'scared'), 0));
    resetPose(scene);
    for (const [uuid, obj] of Object.entries(scene.groupObjs)) {
      const rest = scene.boneRest[uuid];
      expect(obj.rotation.x).toBeCloseTo(rest.rotation.x * D2R, 9);
      expect(obj.rotation.y).toBeCloseTo(rest.rotation.y * D2R, 9);
      expect(obj.rotation.z).toBeCloseTo(rest.rotation.z * D2R, 9);
      expect(obj.position.x).toBeCloseTo(rest.basePosition.x, 9);
      expect(obj.scale.x).toBe(1);
      expect(obj.scale.y).toBe(1);
      expect(obj.scale.z).toBe(1);
    }
  });

  it('Live-Blenden zwischen Clips hinterlaesst keine Skalierung des vorherigen Clips', () => {
    const { parsed, scene } = loadScene();
    applyPose(scene, evaluateAt(clipByName(parsed, 'scared'), 0));
    // Danach ein Clip OHNE Skalierungs-Channel auf denselben Gruppen...
    const other = clipByName(parsed, 'Happybase');
    applyPose(scene, evaluateAt(other, 0));
    for (const obj of Object.values(scene.groupObjs)) {
      expect(obj.scale.x).toBe(1);
      expect(obj.scale.y).toBe(1);
      expect(obj.scale.z).toBe(1);
    }
  });

  it('isStaticClip klassifiziert die realen 36 Clips (Happybase ist bewegt)', () => {
    const { parsed } = loadScene();
    const staticness = parsed.document.clips.map((c) => isStaticClip(c));
    expect(staticness).toHaveLength(36);
    expect(isStaticClip(clipByName(parsed, 'Happybase'))).toBe(false);
    expect(staticness.some((s) => s)).toBe(true);
  });
});
