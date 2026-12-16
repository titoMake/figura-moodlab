import { describe, expect, it } from 'vitest';
import {
  createClip,
  createMoodLabProject,
  MOODLAB_SCHEMA_VERSION,
  parseMoodLabProject,
  ProjectSchemaError,
  validateMoodLabProject,
  addKeyframe,
  vec3,
} from './index.js';

describe('gemeinsames .moodlab.json-Schema (schemaVersion 1)', () => {
  it('erzeugt gueltige Projekt-Dokumente mit stabiler Version', () => {
    const doc = createMoodLabProject({ name: 'Demo', now: '2026-01-01T00:00:00.000Z' });
    expect(doc.schemaVersion).toBe(MOODLAB_SCHEMA_VERSION);
    expect(doc.schemaVersion).toBe(1);
    expect(doc.animations).toEqual([]);
    expect(doc.meta.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(validateMoodLabProject(doc).ok).toBe(true);
    expect(() => createMoodLabProject({ name: '   ' })).toThrow(ProjectSchemaError);
  });

  it('validiert Clips strikt und liefert Pfade bei Fehlern', () => {
    const validation = validateMoodLabProject({
      schemaVersion: 1,
      modelRef: null,
      meta: {},
      animations: [{ name: 'kaputt' }],
    });
    expect(validation.ok).toBe(false);
    expect(validation.errors.some((e) => e.path.startsWith('animations.0'))).toBe(true);
  });

  it('weist unbekannte/falsche schemaVersionen klar ab (kein stiller Weiterlauf)', () => {
    expect(() => parseMoodLabProject({ schemaVersion: 2, animations: [], meta: {} })).toThrow(
      /schemaVersion/,
    );
    expect(() => parseMoodLabProject({ animations: [], meta: {} })).toThrow(ProjectSchemaError);
    const err = (() => {
      try {
        parseMoodLabProject({ schemaVersion: 2, animations: [], meta: {} });
        return null;
      } catch (e) {
        return e as ProjectSchemaError;
      }
    })();
    expect(err?.issues.length ?? 0).toBeGreaterThan(0);
  });

  it('laedt unvollstaendige Metadaten mit dokumentierten Defaults, haelt modelRef.raw unangetastet', () => {
    const raw = { elements: [{ uuid: 'e1', name: 'cube', extra: 'bleibt' }], outliner: [] };
    const doc = parseMoodLabProject({
      schemaVersion: 1,
      animations: [],
      meta: {},
      modelRef: { source: '/tmp/m.bbmodel', bones: [], elements: [], raw },
    });
    expect(doc.meta.name).toBe('');
    expect(doc.meta.category).toBe('allgemein');
    expect(doc.modelRef?.raw).toBe(raw);
  });

  it('speichert und laedt erzeugte Clips ueber das Schema im Rundlauf', () => {
    let clip = createClip({ name: 'nod', length: 1, loop: 'once', uuid: 'anim-1' });
    clip = addKeyframe(clip, {
      boneUuid: 'bone-1',
      channel: 'rotation',
      time: 0.5,
      value: vec3(15, 0, 0),
      uuid: 'kf-1',
    });
    const doc = createMoodLabProject({ name: 'Rundlauf', now: '2026-01-01T00:00:00.000Z' });
    doc.animations = [clip];
    const reloaded = parseMoodLabProject(JSON.parse(JSON.stringify(doc)));
    expect(reloaded.animations).toEqual([clip]);
  });
});
