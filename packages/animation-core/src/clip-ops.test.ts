import { describe, expect, it } from 'vitest';
import {
  addKeyframe,
  ClipOperationError,
  createClip,
  deleteKeyframe,
  findKeyframe,
  mirrorClip,
  setDuration,
  setLoopMode,
  updateKeyframe,
  validateClip,
  vec3,
  type AnimationClip,
} from './index.js';

function sampleClip(): AnimationClip {
  let clip = createClip({ name: 'walk', length: 2, loop: 'loop', uuid: 'anim-test' });
  clip = addKeyframe(clip, {
    boneUuid: 'bone-l',
    boneName: 'arm_left',
    channel: 'rotation',
    time: 0,
    value: vec3(0, 0, 0),
    uuid: 'kf-0',
  });
  clip = addKeyframe(clip, {
    boneUuid: 'bone-l',
    boneName: 'arm_left',
    channel: 'rotation',
    time: 1,
    value: vec3(0, 45, 0),
    interpolation: 'catmullrom',
    uuid: 'kf-1',
  });
  return clip;
}

describe('clip-ops (migrierte Edit-Semantik)', () => {
  it('erzeugt Clips und lehnt leere Namen/Dauern klar ab', () => {
    expect(() => createClip({ name: '  ', length: 1, loop: 'once', uuid: 'x' })).toThrow(ClipOperationError);
    expect(() => createClip({ name: 'a', length: 0, loop: 'once', uuid: 'x' })).toThrow(ClipOperationError);
  });

  it('fuegt sortiert hinzu und erhaelt die Eingabe unveraendert', () => {
    const clip = sampleClip();
    const next = addKeyframe(clip, {
      boneUuid: 'bone-l',
      channel: 'rotation',
      time: 0.5,
      value: vec3(0, 22.5, 0),
      uuid: 'kf-mid',
    });
    expect(next.animators['bone-l']!.keyframes.map((k) => k.time)).toEqual([0, 0.5, 1]);
    expect(clip.animators['bone-l']!.keyframes).toHaveLength(2);
  });

  it('weist doppelte Slots und Zeiten ausserhalb der Dauer ab', () => {
    const clip = sampleClip();
    expect(() =>
      addKeyframe(clip, {
        boneUuid: 'bone-l',
        channel: 'rotation',
        time: 0,
        value: vec3(1, 0, 0),
        uuid: 'kf-dup',
      }),
    ).toThrow(/existiert bereits/);
    expect(() =>
      addKeyframe(clip, {
        boneUuid: 'bone-l',
        channel: 'rotation',
        time: 3,
        value: vec3(1, 0, 0),
        uuid: 'kf-late',
      }),
    ).toThrow(/ausserhalb/);
  });

  it('updated und loescht Keyframes ueber die UUID', () => {
    const clip = sampleClip();
    const moved = updateKeyframe(clip, { keyframeUuid: 'kf-1', patch: { time: 1.5, value: vec3(0, 30, 0) } });
    expect(findKeyframe(moved, 'kf-1')).toMatchObject({ time: 1.5 });
    const deleted = deleteKeyframe(deleteKeyframe(moved, 'kf-0'), 'kf-1');
    expect(deleted.animators['bone-l']).toBeUndefined();
    expect(() => deleteKeyframe(clip, 'missing')).toThrow(ClipOperationError);
  });

  it('setDuration schneidet keine Keyframes ab; setLoopMode kennt nur die Modell-Modi', () => {
    const clip = sampleClip();
    expect(() => setDuration(clip, 0.5)).toThrow(/abschneiden/);
    expect(setDuration(clip, 2.5).length).toBe(2.5);
    expect(setLoopMode(clip, 'hold').loop).toBe('hold');
  });

  it('mirrorClip spiegelt gewaehlte Achsen auf den Ziel-Bone', () => {
    const clip = sampleClip();
    const mirrored = mirrorClip(clip, {
      sourceBone: { uuid: 'bone-l', name: 'arm_left' },
      targetBone: { uuid: 'bone-r', name: 'arm_right' },
      channels: ['rotation'],
      mirrorAxes: ['y'],
    });
    const target = mirrored.animators['bone-r']!.keyframes;
    expect(target).toHaveLength(2);
    const first = target[0]!.data_points[0]!;
    expect(first.x).toBe(0);
    expect(first.y === 0).toBe(true); // -(0) ist -0, === 0
    expect(first.z).toBe(0);
    expect(target[1]!.data_points[0]).toEqual({ x: 0, y: -45, z: 0 });
  });

  it('validiert Bones, Zeiten, Werte und Doppel-Slots maschinenlesbar', () => {
    const clip = sampleClip();
    const good = validateClip(clip, [
      { uuid: 'bone-l', name: 'arm_left' },
    ]);
    expect(good.ok).toBe(true);
    const unknown = validateClip(clip, [{ uuid: 'other', name: 'x' }]);
    expect(unknown.ok).toBe(false);
    expect(unknown.issues.some((i) => i.code === 'unknown-bone')).toBe(true);
  });
});
