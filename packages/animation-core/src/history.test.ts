import { describe, expect, it } from 'vitest';
import {
  AnimationEditError,
  AnimationHistory,
  applyOperation,
  deepClone,
  generateBlink,
  generateWaving,
  vec3,
  type AnimationClip,
  type AnimationDocument,
  type EditOperation,
} from './index.js';

function makeDoc(): AnimationDocument {
  return {
    meta: { format_version: '5.0', model_format: 'figura', name: 'test-model' },
    clips: [generateBlink({ boneUuid: 'lids', boneName: 'Eyelids', duration: 1, seed: 'hist' })],
  };
}

const clipId = (doc: AnimationDocument): string => doc.clips[0]!.uuid;

function deepFreezeCopy<T>(value: T): T {
  return deepClone(value);
}

describe('UndoStack/History', () => {
  it('addKeyframe: undo/redo ist symmetrisch (tief gleich)', () => {
    const doc = makeDoc();
    const original = deepFreezeCopy(doc);
    const history = new AnimationHistory(doc);
    history.execute({
      type: 'addKeyframe',
      clipId: clipId(doc),
      boneUuid: 'lids',
      keyframe: { uuid: 'k-new', time: 0.5, channel: 'scale', data_points: [vec3(1, 0.2, 1)], interpolation: 'linear', color: -1 },
    });
    const after = deepFreezeCopy(history.document);
    expect(history.document.clips[0]!.animators['lids']!.keyframes.length).toBe(5);
    expect(history.undo()).toBe(true);
    expect(history.document).toEqual(original);
    expect(history.redo()).toBe(true);
    expect(history.document).toEqual(after);
  });

  it('addKeyframe legt einen animator an, wenn der Bone fehlt', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    history.execute({
      type: 'addKeyframe',
      clipId: doc.clips[0]!.name, // Lookup ueber den Namen ist erlaubt
      boneUuid: 'tail',
      keyframe: { time: 0, channel: 'rotation', data_points: [vec3(0, 1, 0)] },
    });
    expect(history.document.clips[0]!.animators['tail']!.keyframes[0]!.time).toBe(0);
    expect(history.document.clips[0]!.animators['tail']!.keyframes[0]!.interpolation).toBe('linear');
  });

  it('updateKeyframe patched Felder, behaelt die uuid und sortiert neu', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    const before = deepFreezeCopy(history.document);
    const firstKf = history.document.clips[0]!.animators['lids']!.keyframes[0]!;
    history.execute({
      type: 'updateKeyframe',
      clipId: clipId(doc),
      boneUuid: 'lids',
      keyframeUuid: firstKf.uuid,
      patch: { time: 10, data_points: [vec3(2, 2, 2)], interpolation: 'catmullrom', color: 3 },
    });
    const kfs = history.document.clips[0]!.animators['lids']!.keyframes;
    const patched = kfs.find((k) => k.uuid === firstKf.uuid)!;
    expect(patched.time).toBe(10);
    expect(patched.interpolation).toBe('catmullrom');
    expect(patched.color).toBe(3);
    expect(kfs[kfs.length - 1]!.uuid).toBe(firstKf.uuid); // neu sortiert ans Ende
    expect(history.undo()).toBe(true);
    expect(history.document).toEqual(before);
  });

  it('deleteKeyframe entfernt genau einen Keyframe; fehlende wirft code "keyframe_not_found"', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    const before = deepFreezeCopy(history.document);
    const kf = history.document.clips[0]!.animators['lids']!.keyframes[0]!;
    history.execute({ type: 'deleteKeyframe', clipId: clipId(doc), boneUuid: 'lids', keyframeUuid: kf.uuid });
    expect(history.document.clips[0]!.animators['lids']!.keyframes.length).toBe(3);
    expect(history.undo()).toBe(true);
    expect(history.document).toEqual(before);
    try {
      history.execute({ type: 'deleteKeyframe', clipId: clipId(doc), boneUuid: 'lids', keyframeUuid: 'gibtsnicht' });
      expect.unreachable('Exception erwartet');
    } catch (err) {
      expect(err).toBeInstanceOf(AnimationEditError);
      expect((err as AnimationEditError).code).toBe('keyframe_not_found');
    }
  });

  it('setInterpolation wirkt auf einzelne Keyframes und Ganz-Clip-Scope', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    const before = deepFreezeCopy(history.document);
    const kf = history.document.clips[0]!.animators['lids']!.keyframes[1]!;
    history.execute({
      type: 'setInterpolation',
      clipId: clipId(doc),
      interpolation: 'catmullrom',
      keyframeUuid: kf.uuid,
    });
    let kfs = history.document.clips[0]!.animators['lids']!.keyframes;
    expect(kfs.find((k) => k.uuid === kf.uuid)!.interpolation).toBe('catmullrom');
    expect(kfs.filter((k) => k.interpolation === 'catmullrom').length).toBe(1);
    history.execute({ type: 'setInterpolation', clipId: clipId(doc), interpolation: 'catmullrom' });
    kfs = history.document.clips[0]!.animators['lids']!.keyframes;
    expect(kfs.every((k) => k.interpolation === 'catmullrom')).toBe(true);
    expect(history.undo()).toBe(true);
    expect(history.undo()).toBe(true);
    expect(history.document).toEqual(before);
  });

  it('setDuration validiert und ist umkehrbar', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    const before = deepFreezeCopy(history.document);
    history.execute({ type: 'setDuration', clipId: clipId(doc), length: 2.5 });
    expect(history.document.clips[0]!.length).toBe(2.5);
    expect(() => history.execute({ type: 'setDuration', clipId: clipId(doc), length: -1 })).toThrow(AnimationEditError);
    expect(() => history.execute({ type: 'setDuration', clipId: clipId(doc), length: Number.NaN })).toThrow(AnimationEditError);
    expect(history.undo()).toBe(true);
    expect(history.document).toEqual(before);
  });

  it('setLoopMode validiert und ist umkehrbar', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    const before = deepFreezeCopy(history.document);
    history.execute({ type: 'setLoopMode', clipId: clipId(doc), loop: 'loop' });
    expect(history.document.clips[0]!.loop).toBe('loop');
    expect(() =>
      history.execute({ type: 'setLoopMode', clipId: clipId(doc), loop: 'pingpong' as unknown as 'loop' }),
    ).toThrow(AnimationEditError);
    expect(history.undo()).toBe(true);
    expect(history.document).toEqual(before);
  });

  it('mirror spiegelt Paare (position.x-Vorzeichen) und ist mit undo umkehrbar', () => {
    const doc: AnimationDocument = {
      meta: { format_version: '5.0', model_format: 'figura' },
      clips: [makeWavingClip()],
    };
    const history = new AnimationHistory(doc);
    const before = deepFreezeCopy(history.document);
    history.execute({
      type: 'mirror',
      clipId: clipId(doc),
      pairs: [{ left: 'arm_l', right: 'arm_r' }],
      channels: ['position'],
    });
    const rightKf = history.document.clips[0]!.animators['arm_r']!.keyframes[0]!;
    expect(rightKf.data_points[0]).toEqual({ x: -2, y: 0, z: 0 });
    expect(history.undo()).toBe(true);
    expect(history.document).toEqual(before);
    expect(history.redo()).toBe(true);
    expect(history.document.clips[0]!.animators['arm_r']!.keyframes[0]!.data_points[0]).toEqual({ x: -2, y: 0, z: 0 });
  });

  it('undo/redo ohne Inhalt ist sicher (false), neue Operation leert den Redo-Stapel', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    expect(history.undo()).toBe(false);
    expect(history.redo()).toBe(false);
    history.execute({ type: 'setDuration', clipId: clipId(doc), length: 5 });
    history.undo();
    expect(history.canRedo).toBe(true);
    history.execute({ type: 'setDuration', clipId: clipId(doc), length: 6 });
    expect(history.canRedo).toBe(false);
    // operations zeigt den aktuellen Undo-Stapel (die zurueckgenommene
    // erste Operation wurde durch die neue ersetzt)
    expect(history.operations.length).toBe(1);
    expect(history.operations[0]!.type).toBe('setDuration');
  });

  it('applyOperation veraendert das Eingabe-Dokument nicht (Zustandsfreiheit)', () => {
    const doc = makeDoc();
    const original = deepFreezeCopy(doc);
    const op: EditOperation = {
      type: 'addKeyframe',
      clipId: clipId(doc),
      boneUuid: 'lids',
      keyframe: { time: 0.1, channel: 'scale', data_points: [vec3(1, 1, 1)] },
    };
    const changed = applyOperation(doc, op);
    expect(doc).toEqual(original);
    expect(changed).not.toEqual(original);
    expect(() => applyOperation(doc, { ...op, clipId: 'unbekannt' })).toThrow(/Kein Clip/);
  });
});

function makeWavingClip(): AnimationClip {
  const clip = generateWaving({ boneUuid: 'arm_l', duration: 1, amplitude: 0, baseAngle: 0, seed: 'mir' });
  clip.animators['arm_l'] = {
    name: 'Arm L',
    type: 'bone',
    rotation_global: false,
    quaternion_interpolation: false,
    keyframes: [
      { uuid: 'pl', time: 0, channel: 'position', data_points: [vec3(2, 0, 0)], interpolation: 'linear', color: -1 },
    ],
  };
  clip.animators['arm_r'] = {
    name: 'Arm R',
    type: 'bone',
    rotation_global: false,
    quaternion_interpolation: false,
    keyframes: [
      { uuid: 'pr', time: 0, channel: 'position', data_points: [vec3(7, 1, 1)], interpolation: 'linear', color: -1 },
    ],
  };
  return clip;
}
