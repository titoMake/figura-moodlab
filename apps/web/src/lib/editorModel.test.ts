/**
 * Tests fuer das Editor-Modell (reine Logik, BLOCKER 03):
 * Clipboard, Snapping, Tastenkuerzel, Dokument-Aufbau — ohne Duplikate
 * zur Animationslogik (die kommt ausschliesslich aus @moodlab/animation-core).
 */
import { describe, expect, it } from 'vitest';
import { createClip, evaluateAt, vec3, type AnimationClip, type AnimationDocument } from '@moodlab/animation-core';
import {
  allKeyframeRefs,
  buildClipboard,
  collectBones,
  documentFromClips,
  keyframeAt,
  matchShortcut,
  KEYBOARD_SHORTCUTS,
  moodAnimationToClip,
  newClip,
  planPaste,
  poseAtClip,
  snapTime,
  uniqueAnimationName,
} from './editorModel';
import { buildMoodEntry } from '../data/library';
import rawMoodAnimations from '../data/mood-animations.json';

function clipWithKeyframes(): AnimationClip {
  return {
    uuid: 'clip-1',
    name: 'Test',
    length: 2,
    loop: 'loop',
    override: false,
    snapping: 24,
    animators: {
      head: {
        name: 'Head',
        type: 'bone',
        rotation_global: false,
        quaternion_interpolation: false,
        keyframes: [
          {
            uuid: 'k-a',
            time: 0,
            channel: 'rotation',
            data_points: [vec3(0, 0, 0)],
            interpolation: 'linear',
            color: -1,
          },
          {
            uuid: 'k-b',
            time: 0.5,
            channel: 'rotation',
            data_points: [vec3(0, 30, 0)],
            interpolation: 'catmullrom',
            color: -1,
          },
          {
            uuid: 'k-c',
            time: 1,
            channel: 'position',
            data_points: [vec3(0, 1, 0)],
            interpolation: 'linear',
            color: -1,
          },
        ],
      },
    },
  };
}

describe('editorModel: Dokument-Aufbau', () => {
  it('documentFromClips erzeugt ein Kern-Dokument mit Meta', () => {
    const doc = documentFromClips([clipWithKeyframes()]);
    expect(doc.meta.format_version).toBe('5.0');
    expect(doc.clips).toHaveLength(1);
  });

  it('moodAnimationToClip konvertiert echte Bibliotheksdaten in den Kern-Clip', () => {
    const entry = buildMoodEntry(rawMoodAnimations[0], 'Fearbase');
    const clip = moodAnimationToClip(entry.source);
    expect(clip.name).toBe('Fearbase');
    expect(Object.keys(clip.animators).length).toBeGreaterThan(0);
    // Auswertung laeuft ausschliesslich ueber den Kern
    const pose = evaluateAt(clip, 0);
    expect(Object.keys(pose).length).toBeGreaterThan(0);
  });

  it('collectBones vereinigt Seeds und Clip-Bones ohne Duplikate', () => {
    const bones = collectBones(documentFromClips([clipWithKeyframes()]), [
      { uuid: 'head', name: 'Head' },
      { uuid: 'tail', name: 'Tail' },
    ]);
    expect(bones.map((b) => b.uuid)).toEqual(['head', 'tail']);
  });

  it('uniqueAnimationName vergibt Suffixe statt zu ueberschreiben', () => {
    expect(uniqueAnimationName([], 'Wippen')).toBe('Wippen');
    expect(uniqueAnimationName(['Wippen'], 'Wippen')).toBe('Wippen (2)');
    expect(uniqueAnimationName(['Wippen', 'Wippen (2)'], 'Wippen')).toBe('Wippen (3)');
  });

  it('newClip baut auf der Kern-Fabrik createClip auf', () => {
    const clip = newClip({ name: 'Neu', length: 1.5, loop: 'once', uuid: 'clip-new', snapping: 12 });
    expect(clip.snapping).toBe(12);
    expect(clip.loop).toBe('once');
  });
});

describe('editorModel: Snapping', () => {
  it('snapTime rastet auf das Gitter ein und begrenzt auf [0, length]', () => {
    expect(snapTime(0.31, 0.25, 2)).toBeCloseTo(0.25, 6);
    expect(snapTime(0.39, 0.25, 2)).toBeCloseTo(0.5, 6);
    expect(snapTime(-0.7, 0.25, 2)).toBe(0);
    expect(snapTime(9, 0.25, 2)).toBe(2);
  });

  it('snapTime ohne gueltigen Step begrenzt nur', () => {
    expect(snapTime(0.3125, 0, 2)).toBeCloseTo(0.3125, 6);
  });
});

describe('editorModel: Clipboard', () => {
  it('buildClipboard/planPaste setzt relative Zeiten wieder an die Zielposition', () => {
    const clip = clipWithKeyframes();
    const refs = [
      { boneUuid: 'head', keyframeUuid: 'k-a' },
      { boneUuid: 'head', keyframeUuid: 'k-b' },
    ];
    const clipboard = buildClipboard(clip, refs, 0);
    expect(clipboard.entries.map((e) => e.relTime)).toEqual([0, 0.5]);
    const plan = planPaste(clipboard, 1, 0.25, 2);
    expect(plan.entries.map((e) => e.time)).toEqual([1, 1.5]);
    expect(plan.skipped).toBe(0);
  });

  it('planPaste verwirft Zeiten ausserhalb der Dauer statt sie zu verschieben', () => {
    const clip = clipWithKeyframes();
    const clipboard = buildClipboard(clip, [{ boneUuid: 'head', keyframeUuid: 'k-b' }], 0.5);
    // relTime 0 ab 1.5 innerhalb der Dauer -> aufs Raster gesnappt
    const plan = planPaste(clipboard, 1.5, 0.25, 2);
    expect(plan.entries.map((e) => e.time)).toEqual([1.5]);
    expect(plan.skipped).toBe(0);
    // relTime 0 ab 2.5 liegt ausserhalb (2.5 > 2) -> verworfen, nicht geclippt
    const plan2 = planPaste({ anchor: 0, entries: [{ ...clipboard.entries[0]!, relTime: 0 }] }, 2.5, 0.25, 2);
    expect(plan2.entries).toHaveLength(0);
    expect(plan2.skipped).toBe(1);
  });

  it('Clipboard traegt Wert, Kanal, Interpolation und Bone ueber', () => {
    const clip = clipWithKeyframes();
    const clipboard = buildClipboard(clip, [{ boneUuid: 'head', keyframeUuid: 'k-b' }], 0.5);
    const entry = clipboard.entries[0]!;
    expect(entry.channel).toBe('rotation');
    expect(entry.value).toEqual({ x: 0, y: 30, z: 0 });
    expect(entry.interpolation).toBe('catmullrom');
    expect(entry.boneName).toBe('Head');
  });
});

describe('editorModel: Auswertung & Slots', () => {
  it('poseAtClip ist die Kern-Auswertung evaluateAt (identische Pose)', () => {
    const clip = clipWithKeyframes();
    expect(poseAtClip(clip, 0.25)).toEqual(evaluateAt(clip, 0.25));
  });

  it('keyframeAt findet den Slot exakt, inkl. Toleranz', () => {
    const clip = clipWithKeyframes();
    expect(keyframeAt(clip, 'head', 'rotation', 0.5)?.uuid).toBe('k-b');
    expect(keyframeAt(clip, 'head', 'rotation', 0.5005)?.uuid).toBe('k-b');
    expect(keyframeAt(clip, 'head', 'rotation', 0.7)).toBeNull();
    expect(keyframeAt(clip, 'head', 'scale', 0.5)).toBeNull();
  });

  it('allKeyframeRefs sammelt alle Referenzen eines Clips', () => {
    expect(allKeyframeRefs(clipWithKeyframes())).toHaveLength(3);
  });
});

describe('editorModel: Tastenkuerzel', () => {
  it('matchShortcut bildet die kanonische Tabelle ab', () => {
    const ev = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }> = {}) => ({
      key,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      ...mods,
    });
    expect(matchShortcut(ev(' '))).toBe('toggle-play');
    expect(matchShortcut(ev('k'))).toBe('toggle-autokey');
    expect(matchShortcut(ev('i'))).toBe('insert-keyframe');
    expect(matchShortcut(ev('Delete'))).toBe('delete');
    expect(matchShortcut(ev('Backspace'))).toBe('delete');
    expect(matchShortcut(ev('c', { ctrlKey: true }))).toBe('copy');
    expect(matchShortcut(ev('c', { metaKey: true }))).toBe('copy');
    expect(matchShortcut(ev('x', { ctrlKey: true }))).toBe('cut');
    expect(matchShortcut(ev('v', { ctrlKey: true }))).toBe('paste');
    expect(matchShortcut(ev('d', { ctrlKey: true }))).toBe('duplicate');
    expect(matchShortcut(ev('a', { ctrlKey: true }))).toBe('select-all');
    expect(matchShortcut(ev('z', { ctrlKey: true }))).toBe('undo');
    expect(matchShortcut(ev('z', { ctrlKey: true, shiftKey: true }))).toBe('redo');
    expect(matchShortcut(ev('y', { ctrlKey: true }))).toBe('redo');
    expect(matchShortcut(ev('ArrowLeft'))).toBe('frame-back');
    expect(matchShortcut(ev('ArrowRight', { shiftKey: true }))).toBe('nudge-forward');
    expect(matchShortcut(ev('Home'))).toBe('goto-start');
    expect(matchShortcut(ev('End'))).toBe('goto-end');
    expect(matchShortcut(ev('=', { ctrlKey: true }))).toBe('zoom-in');
    expect(matchShortcut(ev('-', { ctrlKey: true }))).toBe('zoom-out');
  });

  it('unbelegte Kombinationen landen nicht auf Aktionen', () => {
    expect(matchShortcut({ key: 'q', ctrlKey: false, metaKey: false, shiftKey: false })).toBeNull();
    expect(matchShortcut({ key: 'a', ctrlKey: false, metaKey: false, shiftKey: true })).toBeNull();
  });

  it('Shortcut-Tabelle deckt alle Editor-Aktionen ab', () => {
    const actions = new Set(KEYBOARD_SHORTCUTS.map((s) => s.action));
    expect(actions.size).toBeGreaterThanOrEqual(14);
    for (const spec of KEYBOARD_SHORTCUTS) expect(spec.label.length).toBeGreaterThan(0);
  });
});

describe('editorModel: Kern-Kontrakt', () => {
  it('keine eigene Interpolationslogik — evaluateAt bleibt die Quelle', () => {
    const clip = clipWithKeyframes();
    const doc: AnimationDocument = documentFromClips([clip]);
    const fromCore = evaluateAt(doc.clips[0]!, 0.25);
    expect(fromCore['head']!.rotation!.y).toBeCloseTo(15, 6);
  });

  it('createClip aus dem Kern wird unveraendert uebernommen', () => {
    const clip = createClip({ name: 'X', length: 1, loop: 'hold', uuid: 'u1' });
    expect(clip.animators).toEqual({});
  });
});
