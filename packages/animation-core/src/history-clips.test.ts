/**
 * Tests fuer die Clip-Management-Operationen und Batch-Operationen der
 * History (BLOCKER 03: Editor braucht Anlegen/Umbenennen/Duplizieren/
 * Loeschen von Animationen als symmetrische Undo/Redo-Schritte).
 */
import { describe, expect, it } from 'vitest';
import {
  AnimationEditError,
  AnimationHistory,
  applyOperation,
  createClip,
  deepClone,
  generateBlink,
  vec3,
  type AnimationDocument,
} from './index.js';

function makeDoc(): AnimationDocument {
  return {
    meta: { format_version: '5.0', model_format: 'figura', name: 'clips-test' },
    clips: [generateBlink({ boneUuid: 'lids', boneName: 'Eyelids', duration: 1, seed: 'clips' })],
  };
}

describe('History: Clip-Management', () => {
  it('addClip fuegt einen validierten Clip hinzu und ist undo-bar', () => {
    const doc = makeDoc();
    const original = deepClone(doc);
    const history = new AnimationHistory(doc);
    const clip = createClip({ name: 'Neu', length: 2, loop: 'loop', uuid: 'clip-new' });
    history.execute({ type: 'addClip', clip });
    expect(history.document.clips.map((c) => c.uuid)).toEqual([original.clips[0]!.uuid, 'clip-new']);
    expect(history.undo()).toBe(true);
    expect(history.document).toEqual(original);
    expect(history.redo()).toBe(true);
    expect(history.document.clips.some((c) => c.name === 'Neu')).toBe(true);
  });

  it('addClip lehnt ungueltige und doppelte Clips ab', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    const invalid = createClip({ name: 'X', length: 1, loop: 'loop', uuid: 'clip-x' });
    expect(() => history.execute({ type: 'addClip', clip: { ...invalid, length: -1 } })).toThrow(AnimationEditError);
    expect(() => history.execute({ type: 'addClip', clip: { ...invalid, uuid: doc.clips[0]!.uuid } })).toThrow(
      /existiert bereits/,
    );
  });

  it('renameClip setzt den Namen und ist undo-bar', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    const before = deepClone(history.document);
    history.execute({ type: 'renameClip', clipId: doc.clips[0]!.uuid, name: 'Umbenannt' });
    expect(history.document.clips[0]!.name).toBe('Umbenannt');
    expect(history.undo()).toBe(true);
    expect(history.document).toEqual(before);
  });

  it('renameClip lehnt leere Namen ab', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    expect(() => history.execute({ type: 'renameClip', clipId: doc.clips[0]!.uuid, name: '  ' })).toThrow(
      AnimationEditError,
    );
  });

  it('duplicateClip kopiert den Clip inkl. Keyframes mit neuen UUIDs', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    const source = doc.clips[0]!;
    history.execute({
      type: 'duplicateClip',
      clipId: source.uuid,
      newUuid: 'clip-copy',
      newName: `${source.name} (Kopie)`,
    });
    const copy = history.document.clips.find((c) => c.uuid === 'clip-copy')!;
    expect(copy).toBeDefined();
    expect(copy.name).toBe(`${source.name} (Kopie)`);
    const srcKfs = source.animators['lids']!.keyframes;
    const copyKfs = copy.animators['lids']!.keyframes;
    expect(copyKfs.length).toBe(srcKfs.length);
    expect(copyKfs.map((k) => k.time)).toEqual(srcKfs.map((k) => k.time));
    // Keyframe-UUIDs sind eindeutig gegenueber dem Original
    for (const kf of copyKfs) expect(srcKfs.some((s) => s.uuid === kf.uuid)).toBe(false);
    expect(history.undo()).toBe(true);
    expect(history.document.clips.length).toBe(1);
  });

  it('deleteClip entfernt den Clip und ist undo-bar', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    history.execute({ type: 'addClip', clip: createClip({ name: 'Temp', length: 1, loop: 'once', uuid: 'clip-temp' }) });
    const before = deepClone(history.document);
    history.execute({ type: 'deleteClip', clipId: 'clip-temp' });
    expect(history.document.clips.length).toBe(1);
    expect(history.undo()).toBe(true);
    expect(history.document).toEqual(before);
    expect(() => history.execute({ type: 'deleteClip', clipId: 'fehlt' })).toThrow(AnimationEditError);
  });

  it('batch fasst mehrere Operationen zu EINEM Undo-Schritt zusammen', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    const clipId = doc.clips[0]!.uuid;
    const before = deepClone(history.document);
    history.execute({
      type: 'batch',
      operations: [
        {
          type: 'addKeyframe',
          clipId,
          boneUuid: 'tail',
          keyframe: { uuid: 'k-1', time: 0.2, channel: 'rotation', data_points: [vec3(0, 0, 0)] },
        },
        {
          type: 'addKeyframe',
          clipId,
          boneUuid: 'tail',
          keyframe: { uuid: 'k-2', time: 0.6, channel: 'rotation', data_points: [vec3(0, 10, 0)] },
        },
      ],
    });
    expect(history.document.clips[0]!.animators['tail']!.keyframes.length).toBe(2);
    expect(history.undo()).toBe(true);
    expect(history.document).toEqual(before);
    expect(history.undo()).toBe(false); // nur EIN Schritt
  });

  it('setInterpolation akzeptiert keyframeUuids (Mehrfachauswahl) in einem Schritt', () => {
    const doc = makeDoc();
    const history = new AnimationHistory(doc);
    const clipId = doc.clips[0]!.uuid;
    const kfs = history.document.clips[0]!.animators['lids']!.keyframes;
    const uuids = kfs.slice(0, 2).map((k) => k.uuid);
    const before = deepClone(history.document);
    history.execute({ type: 'setInterpolation', clipId, interpolation: 'catmullrom', keyframeUuids: uuids });
    const after = history.document.clips[0]!.animators['lids']!.keyframes;
    for (const uuid of uuids) {
      expect(after.find((k) => k.uuid === uuid)!.interpolation).toBe('catmullrom');
    }
    expect(history.undo()).toBe(true);
    expect(history.document).toEqual(before);
    expect(() =>
      history.execute({ type: 'setInterpolation', clipId, interpolation: 'linear', keyframeUuids: [] }),
    ).toThrow(AnimationEditError);
    expect(() =>
      history.execute({ type: 'setInterpolation', clipId, interpolation: 'linear', keyframeUuids: ['kennt-keiner'] }),
    ).toThrow(AnimationEditError);
  });

  it('applyOperation bleibt zustandsfrei (Eingabedokument unveraendert)', () => {
    const doc = makeDoc();
    const snapshot = deepClone(doc);
    applyOperation(doc, { type: 'renameClip', clipId: doc.clips[0]!.uuid, name: 'mutiert?' });
    applyOperation(doc, { type: 'deleteClip', clipId: doc.clips[0]!.uuid });
    expect(doc).toEqual(snapshot);
  });
});
