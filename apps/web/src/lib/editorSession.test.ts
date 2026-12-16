/**
 * Tests fuer die Editor-Session (BLOCKER 03): alle Editierfunktionen des
 * Web-Editors ueber den gemeinsamen Kern `@moodlab/animation-core`.
 * Jede inhaltliche Aenderung laeuft ueber AnimationHistory/applyOperation,
 * evaluateAt bleibt die einzige Auswertung.
 */
import { describe, expect, it } from 'vitest';
import {
  deepClone,
  evaluateAt,
  type AnimationClip,
  type AnimationDocument,
} from '@moodlab/animation-core';
import { EditorSession, ZOOM_MAX, ZOOM_MIN } from './editorSession';
import { documentFromClips, newClip, type KeyframeRef } from './editorModel';

function seedClip(): AnimationClip {
  return {
    uuid: 'clip-seed',
    name: 'Seed',
    length: 2,
    loop: 'loop',
    override: false,
    snapping: 4, // 4 Bilder/Sekunde -> Raster 0.25 s
    animators: {
      head: {
        name: 'Head',
        type: 'bone',
        rotation_global: false,
        quaternion_interpolation: false,
        keyframes: [
          {
            uuid: 'k-0',
            time: 0,
            channel: 'rotation',
            data_points: [{ x: 0, y: 0, z: 0 }],
            interpolation: 'linear',
            color: -1,
          },
          {
            uuid: 'k-1',
            time: 1,
            channel: 'rotation',
            data_points: [{ x: 0, y: 20, z: 0 }],
            interpolation: 'linear',
            color: -1,
          },
        ],
      },
      tail: {
        name: 'Tail',
        type: 'bone',
        rotation_global: false,
        quaternion_interpolation: false,
        keyframes: [
          {
            uuid: 'k-t0',
            time: 0.5,
            channel: 'position',
            data_points: [{ x: 1, y: 0, z: 0 }],
            interpolation: 'catmullrom',
            color: -1,
          },
        ],
      },
    },
  };
}

function makeSession(): EditorSession {
  return new EditorSession(documentFromClips([seedClip()]), {
    bones: [
      { uuid: 'head', name: 'Head' },
      { uuid: 'tail', name: 'Tail' },
      { uuid: 'body', name: 'Body' },
    ],
    activeClipId: 'clip-seed',
  });
}

const ref = (boneUuid: string, keyframeUuid: string): KeyframeRef => ({ boneUuid, keyframeUuid });

describe('EditorSession: Animationen anlegen/umbenennen/duplizieren/loeschen', () => {
  it('createAnimation legt ueber den Kern an und waehlt die neue Animation', () => {
    const session = makeSession();
    const uuid = session.createAnimation({ name: 'Wippen', length: 1.5, loop: 'loop' });
    expect(session.document.clips).toHaveLength(2);
    expect(session.clip?.name).toBe('Wippen');
    expect(session.clip?.length).toBe(1.5);
    expect(session.clip?.loop).toBe('loop');
    expect(session.activeClipId).toBe(uuid);
  });

  it('renameAnimation benennt um (undo-bar)', () => {
    const session = makeSession();
    session.renameAnimation('clip-seed', 'Atmung');
    expect(session.clip?.name).toBe('Atmung');
    session.undo();
    expect(session.clip?.name).toBe('Seed');
    session.redo();
    expect(session.clip?.name).toBe('Atmung');
    expect(() => session.renameAnimation('clip-seed', '   ')).toThrow(/leer/);
  });

  it('duplicateAnimation kopiert inkl. Keyframes mit neuen UUIDs', () => {
    const session = makeSession();
    const copyId = session.duplicateAnimation('clip-seed');
    const copy = session.document.clips.find((c) => c.uuid === copyId)!;
    expect(copy.name).toBe('Seed (Kopie)');
    expect(copy.animators['head']!.keyframes).toHaveLength(2);
    expect(copy.animators['head']!.keyframes[0]!.uuid).not.toBe('k-0');
    expect(session.activeClipId).toBe(copyId);
    session.undo();
    expect(session.document.clips).toHaveLength(1);
  });

  it('deleteAnimation entfernt und faellt auf eine andere Animation zurueck', () => {
    const session = makeSession();
    session.createAnimation({ name: 'Temp' });
    expect(session.document.clips).toHaveLength(2);
    session.deleteAnimation(session.activeClipId!);
    expect(session.document.clips).toHaveLength(1);
    expect(session.activeClipId).toBe('clip-seed');
    session.undo();
    expect(session.document.clips).toHaveLength(2);
  });
});

describe('EditorSession: Dauer + Loop', () => {
  it('setAnimationDuration und setAnimationLoop wirken undo-bar', () => {
    const session = makeSession();
    session.setAnimationDuration(3);
    expect(session.clip?.length).toBe(3);
    session.setAnimationLoop('once');
    expect(session.clip?.loop).toBe('once');
    session.undo();
    expect(session.clip?.loop).toBe('loop');
    session.undo();
    expect(session.clip?.length).toBe(2);
  });

  it('setAnimationDuration lehnt Werte ab, die Keyframes abschneiden wuerden', () => {
    const session = makeSession();
    expect(() => session.setAnimationDuration(0.7)).toThrow(/abschneiden/);
  });
});

describe('EditorSession: Keyframes add/delete/move', () => {
  it('addKeyframeAt legt am gesnappten Zeitpunkt an und waehlt ihn', () => {
    const session = makeSession();
    const result = session.addKeyframeAt('head', 'rotation', 0.6);
    expect(result.ok).toBe(true);
    const kf = session.clip!.animators['head']!.keyframes.find((k) => k.uuid === result.ref!.keyframeUuid)!;
    expect(kf.time).toBe(0.5); // auf 0.25er Raster gesnappt
    // Wert kommt aus der Kern-Auswertung (evaluateAt) am Zielzeitpunkt
    const pose = evaluateAt(session.clip!, 0.5);
    expect(kf.data_points[0]).toEqual(pose['head']!.rotation!);
    expect(session.selectedRefs()).toHaveLength(1);
  });

  it('addKeyframeAt erzeugt keinen doppelten Slot', () => {
    const session = makeSession();
    session.addKeyframeAt('head', 'rotation', 1);
    const count = session.clip!.animators['head']!.keyframes.length;
    const again = session.addKeyframeAt('head', 'rotation', 1);
    expect(again.ok).toBe(true);
    expect(session.clip!.animators['head']!.keyframes.length).toBe(count);
  });

  it('deleteSelection loescht die Mehrfachauswahl in einem Undo-Schritt', () => {
    const session = makeSession();
    session.select(ref('head', 'k-0'), 'replace');
    session.select(ref('tail', 'k-t0'), 'add');
    expect(session.selectedRefs()).toHaveLength(2);
    const deleted = session.deleteSelection();
    expect(deleted).toBe(2);
    expect(session.clip!.animators['head']!.keyframes).toHaveLength(1);
    expect(session.clip!.animators['tail']).toBeUndefined(); // leerer Animator wird entfernt
    session.undo();
    expect(session.clip!.animators['head']!.keyframes).toHaveLength(2);
    expect(session.clip!.animators['tail']!.keyframes).toHaveLength(1);
  });

  it('moveSelectedBy verschiebt (Drag&Drop-Semantik) mit Undo', () => {
    const session = makeSession();
    session.select(ref('head', 'k-1'), 'replace');
    const moved = session.moveSelectedBy(0.25);
    expect(moved).toBe(1);
    const kf = session.clip!.animators['head']!.keyframes.find((k) => k.uuid === 'k-1')!;
    expect(kf.time).toBe(1.25);
    session.undo();
    expect(session.clip!.animators['head']!.keyframes.find((k) => k.uuid === 'k-1')!.time).toBe(1);
  });

  it('moveSelectedBy clippt auf die Animationsdauer (kein stiller Exportfehler)', () => {
    const session = makeSession();
    session.select(ref('head', 'k-1'), 'replace');
    session.moveSelectedBy(9);
    const kf = session.clip!.animators['head']!.keyframes.find((k) => k.uuid === 'k-1')!;
    expect(kf.time).toBe(2);
    expect(() => session.moveSelectedBy(-9)).not.toThrow();
    expect(session.clip!.animators['head']!.keyframes.find((k) => k.uuid === 'k-1')!.time).toBe(0);
  });

  it('add/delete/move lassen sich kombiniert rueckgaengig machen', () => {
    const session = makeSession();
    const before = deepClone(session.document);
    session.addKeyframeAt('body', 'rotation', 1.5);
    session.select(ref('head', 'k-0'), 'replace');
    session.moveSelectedBy(0.25);
    session.deleteSelection();
    session.undo();
    session.undo();
    session.undo();
    expect(session.document).toEqual(before);
    expect(session.canUndo).toBe(false);
  });
});

describe('EditorSession: Mehrfachauswahl', () => {
  it('select mit replace/add/toggle', () => {
    const session = makeSession();
    session.select(ref('head', 'k-0'));
    expect(session.selectedRefs()).toHaveLength(1);
    session.select(ref('head', 'k-1'), 'add');
    session.select(ref('head', 'k-1'), 'add'); // doppeltes add ist aequidistant
    expect(session.selectedRefs()).toHaveLength(2);
    session.select(ref('head', 'k-0'), 'toggle');
    expect(session.selectedRefs().map((r) => r.keyframeUuid)).toEqual(['k-1']);
    session.select(ref('head', 'k-0'), 'toggle');
    expect(session.selectedRefs()).toHaveLength(2);
    session.select(null);
    expect(session.selectedRefs()).toHaveLength(0);
  });

  it('selectAll waehlt alle Keyframes des aktiven Clips', () => {
    const session = makeSession();
    session.selectAll();
    expect(session.selectedRefs()).toHaveLength(3);
  });

  it('Selection wird nach Loeschen/Undo automatisch bereinigt', () => {
    const session = makeSession();
    session.select(ref('head', 'k-1'), 'replace');
    session.deleteSelection();
    expect(session.selectedRefs()).toHaveLength(0);
  });
});

describe('EditorSession: Kopieren/Einfuegen', () => {
  it('copy/paste uebertraegt Werte an eine neue Position', () => {
    const session = makeSession();
    session.select(ref('head', 'k-1'), 'replace'); // t=1.0
    expect(session.copySelection()).toBe(1);
    session.seek(1.5);
    expect(session.paste()).toEqual({ inserted: 1, replaced: 0, skipped: 0 });
    const times = session.clip!.animators['head']!.keyframes.map((k) => k.time).sort((a, b) => a - b);
    expect(times).toEqual([0, 1, 1.5]);
    const pasted = session.clip!.animators['head']!.keyframes.find((k) => k.time === 1.5)!;
    expect(pasted.data_points[0]).toEqual({ x: 0, y: 20, z: 0 });
    session.undo();
    expect(session.clip!.animators['head']!.keyframes).toHaveLength(2);
  });

  it('cutSelection kopiert und loescht in zwei nachvollziehbaren Schritten', () => {
    const session = makeSession();
    session.select(ref('tail', 'k-t0'), 'replace');
    expect(session.cutSelection()).toBe(1);
    expect(session.clip!.animators['tail']).toBeUndefined();
    session.undo(); // Loeschen rueckgaengig
    expect(session.clip!.animators['tail']!.keyframes).toHaveLength(1);
  });

  it('paste verwirft Zeiten ausserhalb der Dauer und meldet das', () => {
    const session = makeSession();
    session.select(ref('head', 'k-1'), 'replace'); // relTime 1.0 ab Anchor 1.0 -> rel 0
    session.copySelection();
    session.seek(1.9);
    // rel 0 -> 2.0 gesnappt passt noch; aber k-0 (rel -1) wurde nicht kopiert
    expect(session.paste().inserted).toBe(1);
    session.seek(2);
    session.select(ref('head', 'k-1'), 'replace');
    session.copySelection();
    session.seek(1.5);
    session.clipboard = { anchor: 0, entries: [{ boneUuid: 'head', boneName: 'Head', relTime: 2, channel: 'rotation', value: { x: 0, y: 1, z: 0 }, interpolation: 'linear', color: -1 }] };
    expect(session.paste()).toEqual({ inserted: 0, replaced: 0, skipped: 1 });
    expect(session.status).toMatch(/ausserhalb/);
  });

  it('duplicateSelection verdoppelt die Auswahl um ein Bild', () => {
    const session = makeSession();
    session.select(ref('head', 'k-0'), 'replace');
    expect(session.duplicateSelection()).toBe(1);
    const times = session.clip!.animators['head']!.keyframes.map((k) => k.time).sort();
    expect(times).toEqual([0, 0.25, 1]);
    expect(session.selectedRefs()).toHaveLength(1);
  });
});

describe('EditorSession: X/Y/Z-Werte fuer Rotation/Position/Scale', () => {
  it('setValueForSelection patcht einzelne Achsen', () => {
    const session = makeSession();
    session.select(ref('head', 'k-1'), 'replace');
    const result = session.setValueForSelection('y', 45);
    expect(result.ok).toBe(true);
    expect(session.clip!.animators['head']!.keyframes.find((k) => k.uuid === 'k-1')!.data_points[0]).toEqual({
      x: 0,
      y: 45,
      z: 0,
    });
    session.setValueForSelection('x', -3);
    expect(session.clip!.animators['head']!.keyframes.find((k) => k.uuid === 'k-1')!.data_points[0]).toEqual({
      x: -3,
      y: 45,
      z: 0,
    });
    session.undo();
    session.undo();
    expect(session.clip!.animators['head']!.keyframes.find((k) => k.uuid === 'k-1')!.data_points[0]).toEqual({
      x: 0,
      y: 20,
      z: 0,
    });
  });

  it('setValueForSelection arbeitet ueber Kanaele hinweg (rotation/position/scale)', () => {
    const session = makeSession();
    session.addKeyframeAt('body', 'scale', 0.5);
    session.setValueForSelection('z', 1.5);
    const kf = session.clip!.animators['body']!.keyframes[0]!;
    expect(kf.channel).toBe('scale');
    expect(kf.data_points[0]!.z).toBe(1.5);
  });

  it('setValueForSelection mit Mehrfachauswahl aendert alle in einem Undo-Schritt', () => {
    const session = makeSession();
    session.select(ref('head', 'k-0'), 'replace');
    session.select(ref('head', 'k-1'), 'add');
    session.setValueForSelection('z', 7);
    expect(session.clip!.animators['head']!.keyframes.map((k) => k.data_points[0]!.z)).toEqual([7, 7]);
    session.undo();
    expect(session.clip!.animators['head']!.keyframes.map((k) => k.data_points[0]!.z)).toEqual([0, 0]);
  });

  it('setValueForSelection ohne Auswahl und ohne Auto-Key weist ab (kein Fake-Erfolg)', () => {
    const session = makeSession();
    const result = session.setValueForSelection('x', 1);
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/Auto-Key/);
  });
});

describe('EditorSession: Interpolation umschalten', () => {
  it('setInterpolationForSelected schaltet Mehrfachauswahl in einem Schritt um', () => {
    const session = makeSession();
    session.select(ref('head', 'k-0'), 'replace');
    session.select(ref('head', 'k-1'), 'add');
    expect(session.setInterpolationForSelected('catmullrom')).toBe(2);
    expect(session.clip!.animators['head']!.keyframes.map((k) => k.interpolation)).toEqual([
      'catmullrom',
      'catmullrom',
    ]);
    session.undo();
    expect(session.clip!.animators['head']!.keyframes.map((k) => k.interpolation)).toEqual(['linear', 'linear']);
    session.redo();
    expect(session.clip!.animators['head']!.keyframes.map((k) => k.interpolation)).toEqual([
      'catmullrom',
      'catmullrom',
    ]);
  });

  it('ohne Auswahl wird nichts veraendert (0)', () => {
    const session = makeSession();
    expect(session.setInterpolationForSelected('linear')).toBe(0);
  });
});

describe('EditorSession: Timeline-Zoom + Snapping', () => {
  it('Zoom wird auf [min,max] begrenzt', () => {
    const session = makeSession();
    session.setZoom(5);
    expect(session.zoom).toBe(ZOOM_MIN);
    session.setZoom(100000);
    expect(session.zoom).toBe(ZOOM_MAX);
    session.setZoom(200);
    expect(session.zoom).toBe(200);
  });

  it('Snapping rastet auf 1/snapping Bilder und laesst sich abschalten', () => {
    const session = makeSession();
    expect(session.snapStepFor(session.clip)).toBeCloseTo(0.25, 6);
    expect(session.snap(0.36, session.clip)).toBeCloseTo(0.25, 6);
    expect(session.snap(0.63, session.clip)).toBeCloseTo(0.75, 6); // kaufmaennisch gerundet
    session.toggleSnap();
    expect(session.snapEnabled).toBe(false);
    expect(session.snap(0.38, session.clip)).toBeCloseTo(0.38, 6);
    session.toggleSnap();
    expect(session.snapEnabled).toBe(true);
  });
});

describe('EditorSession: Playhead + Scrubbing', () => {
  it('seek/scrub clippen auf [0, Dauer]', () => {
    const session = makeSession();
    session.scrub(1.234);
    expect(session.playhead).toBeCloseTo(1.234, 6);
    session.seek(-5);
    expect(session.playhead).toBe(0);
    session.seek(99);
    expect(session.playhead).toBe(2);
  });

  it('stepFrame bewegt um exakt ein Rasterbild (relativ zum Playhead)', () => {
    const session = makeSession();
    session.seek(0.4);
    session.stepFrame(1);
    expect(session.playhead).toBeCloseTo(0.65, 6);
    session.stepFrame(-1);
    expect(session.playhead).toBeCloseTo(0.4, 6);
  });

  it('Bewegung des Playheads updatet die Pose-Vorschau (evaluateAt)', () => {
    const session = makeSession();
    session.seek(0.5);
    const pose = session.poseAtPlayhead()!;
    expect(pose['head']!.rotation!.y).toBeCloseTo(10, 6); // halbwegs zwischen 0 und 20 (linear)
    expect(pose).toEqual(evaluateAt(session.clip!, 0.5));
  });
});

describe('EditorSession: Play/Pause + Tempo', () => {
  it('play/pause/tick laeuft in Echtzeit', () => {
    const session = makeSession();
    session.seek(0);
    session.play();
    expect(session.playing).toBe(true);
    session.tick(0.25);
    expect(session.playhead).toBeCloseTo(0.25, 6);
    session.pause();
    session.tick(1);
    expect(session.playhead).toBeCloseTo(0.25, 6);
  });

  it('rate skaliert das Tempo', () => {
    const session = makeSession();
    session.setRate(2);
    session.play();
    session.tick(0.25);
    expect(session.playhead).toBeCloseTo(0.5, 6);
  });

  it('Loop-Clips wrappen ueber das Ende (Kern: normalizeTime)', () => {
    const session = makeSession();
    session.seek(1.8);
    session.play();
    session.tick(0.5); // 2.3 -> wrap auf 0.3
    expect(session.playhead).toBeCloseTo(0.3, 6);
    expect(session.playing).toBe(true);
  });

  it('Once-Clips stoppen am Ende', () => {
    const session = makeSession();
    session.setAnimationLoop('once');
    session.seek(1.9);
    session.play();
    session.tick(0.5);
    expect(session.playhead).toBe(2);
    expect(session.playing).toBe(false);
    session.togglePlay();
    expect(session.playing).toBe(true);
    session.togglePlay();
    expect(session.playing).toBe(false);
  });
});

describe('EditorSession: Undo/Redo', () => {
  it('Undo/Redo ueber Animationen+Keyframes hinweg ist symmetrisch', () => {
    const session = makeSession();
    const start = deepClone(session.document);
    session.createAnimation({ name: 'Nacht' });
    const afterCreate = deepClone(session.document);
    session.addKeyframeAt('body', 'rotation', 1);
    session.undo(); // Keyframe weg
    expect(session.document).toEqual(afterCreate);
    session.undo(); // Create weg
    expect(session.document).toEqual(start);
    session.redo();
    expect(session.document).toEqual(afterCreate);
    expect(session.canRedo).toBe(true); // der Keyframe-Schritt folgt noch
    session.redo();
    expect(session.canRedo).toBe(false);
    expect(session.canUndo).toBe(true);
  });
});

describe('EditorSession: automatische Keyframes (Auto-Key)', () => {
  it('Auto-Key legt am Playhead einen Keyframe an, wenn keiner existiert', () => {
    const session = makeSession();
    expect(session.autoKey).toBe(false);
    session.autoKey = true;
    session.seek(0.75);
    const result = session.setValueForSelection('y', 5, { boneUuid: 'tail', channel: 'position' });
    expect(result.ok).toBe(true);
    const created = session.clip!.animators['tail']!.keyframes.find((k) => k.time === 0.75)!;
    expect(created.data_points[0]).toEqual({ x: 1, y: 5, z: 0 }); // x/z aus evaluateAt uebernommen
  });

  it('Auto-Key setzt am Playhead bestehende Keyframes statt Duplikate anzulegen', () => {
    const session = makeSession();
    session.autoKey = true;
    session.seek(1); // hier liegt k-1 (rotation/head)
    const before = session.clip!.animators['head']!.keyframes.length;
    const result = session.setValueForSelection('y', 99, { boneUuid: 'head', channel: 'rotation' });
    expect(result.ok).toBe(true);
    expect(session.clip!.animators['head']!.keyframes.length).toBe(before);
    expect(session.clip!.animators['head']!.keyframes.find((k) => k.uuid === 'k-1')!.data_points[0]!.y).toBe(99);
    session.undo();
    expect(session.clip!.animators['head']!.keyframes.find((k) => k.uuid === 'k-1')!.data_points[0]!.y).toBe(20);
  });

  it('Auto-Key kann ausgeschaltet werden und wehrt sich dann', () => {
    const session = makeSession();
    session.autoKey = true;
    session.autoKey = false;
    session.seek(0.75);
    const result = session.setValueForSelection('y', 5, { boneUuid: 'tail', channel: 'position' });
    expect(result.ok).toBe(false);
    expect(session.clip!.animators['tail']!.keyframes.find((k) => k.time === 0.75)).toBeUndefined();
  });
});

describe('EditorSession: Zustand/Abonnement', () => {
  it('subscribe benachrichtigt bei Aenderungen und kann gekuendigt werden', () => {
    const session = makeSession();
    let calls = 0;
    const unsubscribe = session.subscribe(() => {
      calls += 1;
    });
    const v0 = session.getSnapshot();
    session.seek(0.5);
    expect(calls).toBe(1);
    expect(session.getSnapshot()).toBeGreaterThan(v0);
    unsubscribe();
    session.seek(1);
    expect(calls).toBe(1);
  });

  it('Statusmeldungen sind ruecklesbar (Clipboard, Paste)', () => {
    const session = makeSession();
    session.select(ref('head', 'k-1'), 'replace');
    session.copySelection();
    expect(session.status).toMatch(/kopiert/);
    const pasted = session.paste();
    expect(pasted).toEqual({ inserted: 0, replaced: 1, skipped: 0 });
    expect(session.status).toMatch(/ersetzt/);
  });
});

describe('EditorSession: Kern ist die einzige Logik', () => {
  it('Sitzungs-Dokumente sind echte AnimationDocument-Werte des Kerns', () => {
    const session = makeSession();
    const doc: AnimationDocument = session.document;
    expect(doc.clips[0]).toBeInstanceOf(Object);
    expect(() => newClip({ name: '', length: 1, loop: 'loop', uuid: 'x' })).toThrow();
  });
});
describe('EditorSession: Regression aktive Animation ueber Undo/Redo', () => {
  it('undo von createAnimation faellt auf die erste Animation zurueck (kein leerer Zustand)', () => {
    const session = makeSession();
    const startUuid = session.clip?.uuid;
    expect(startUuid).toBeTruthy();
    session.createAnimation({ name: 'Zwinkern', length: 1 });
    expect(session.clip?.name).toBe('Zwinkern');
    session.undo();
    // Die neue Animation ist weg, aber das Dokument hat weiterhin Clips.
    expect(session.document.clips).toHaveLength(1);
    expect(session.clip).not.toBeNull();
    expect(session.clip?.uuid).toBe(startUuid);
    expect(session.activeClipId).toBe(startUuid);
  });

  it('redo stellt die Animation wieder her und haelt sie aktiv', () => {
    const session = makeSession();
    session.createAnimation({ name: 'Zwinkern', length: 1 });
    const createdUuid = session.clip?.uuid;
    session.undo();
    session.redo();
    expect(session.document.clips).toHaveLength(2);
    expect(session.clip?.uuid).toBe(createdUuid);
    expect(session.clip?.name).toBe('Zwinkern');
  });
});
