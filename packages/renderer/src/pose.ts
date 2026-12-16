/**
 * Pose-Anwendung: rendert einen BEREITS ausgewerteten Pose-Zustand
 * (Pose aus evaluateAt in @moodlab/animation-core) auf die Szenen-Hierarchie.
 *
 * Transformationsregeln uebernommen aus applyAnim() des Standalone-Viewers:
 *  - rotation: (Ruhewert + Delta) * Grad->Radiant
 *  - position: Basisposition + Delta
 *  - scale:    direkter Multiplikator (Default 1)
 * Reset stellt vor JEDEM Clip-Frame alle Gruppen zurueck (auch scale —
 * verhindert ueberbleibende Skalierung beim Live-Blenden zwischen Clips;
 * im Standalone-Viewer nur latent betroffen, hier explizit korrekt).
 */

import type { AnimationClip, Pose } from '@moodlab/animation-core';
import type { ModelSceneHandle } from './model-scene.js';
import type { BoneRest } from './model-scene.js';

const D2R = Math.PI / 180;

/** Setzt alle Gruppen auf ihre Ruhewerte zurueck. */
export function resetPose(scene: ModelSceneHandle): void {
  for (const [uuid, obj] of Object.entries(scene.groupObjs)) {
    const rest: BoneRest | undefined = scene.boneRest[uuid];
    if (!rest) continue;
    obj.rotation.set(rest.rotation.x * D2R, rest.rotation.y * D2R, rest.rotation.z * D2R);
    obj.position.copy(rest.basePosition);
    obj.scale.set(1, 1, 1);
  }
}

/**
 * Wendet eine ausgewertete Pose an. Kanaele ohne Werte bleiben auf Ruhe.
 * Unbekannte Bone-UUIDs (z. B. geloeschte Gruppen) werden ignoriert.
 */
export function applyPose(scene: ModelSceneHandle, pose: Pose): void {
  resetPose(scene);
  for (const [boneUuid, channels] of Object.entries(pose)) {
    const obj = scene.groupObjs[boneUuid];
    const rest = scene.boneRest[boneUuid];
    if (!obj || !rest) continue;
    const r = channels.rotation;
    obj.rotation.set(
      (rest.rotation.x + (r ? r.x : 0)) * D2R,
      (rest.rotation.y + (r ? r.y : 0)) * D2R,
      (rest.rotation.z + (r ? r.z : 0)) * D2R,
    );
    const p = channels.position;
    obj.position.set(
      rest.basePosition.x + (p ? p.x : 0),
      rest.basePosition.y + (p ? p.y : 0),
      rest.basePosition.z + (p ? p.z : 0),
    );
    const s = channels.scale;
    if (s) obj.scale.set(s.x, s.y, s.z);
    else obj.scale.set(1, 1, 1);
  }
}

/**
 * true: Clip enthaelt hoechstens eine Keyframe-Zeit (reine Pose) —
 * uebernommen aus der __distinctTimes-Statistik des Standalone-Viewers.
 */
export function isStaticClip(clip: AnimationClip): boolean {
  const times = new Set<string>();
  for (const animator of Object.values(clip.animators)) {
    for (const kf of animator.keyframes) times.add(kf.time.toFixed(4));
  }
  return times.size <= 1;
}
