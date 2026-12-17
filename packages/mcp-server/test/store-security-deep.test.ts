/**
 * Echte Dateisystem- und Objekt-Tests fuer die Abschnitt-8-Haertung:
 *   - tiefe verschachtelte Projekt-Validierung (Keyframes, Animator-Daten,
 *     IDs, Referenzen, endliche Zahlen, strenge Maxima) VOR jedem Schreiben,
 *   - atomare Schreibvorgaenge (tmp + fsync + rename) mit Schutz vor blindem
 *     Ueberschreiben und strukturierten Fehlern,
 *   - Symlink-/Traversal-/Race-Guard der Pfadschicht (guardWriteTarget),
 *   - Eingabegrenzen (Dokumentgroesse, Zeilenlaenge).
 * Alles gegen echte temporäre Dateien, nichts gemockt.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createMoodLabProject,
  createClip,
  addKeyframe,
  type AnimationClip,
  type MoodLabProjectDocument,
} from '@moodlab/animation-core';
import {
  atomicWrite,
  loadProject,
  saveProject,
  validateProjectDeep,
  ProjectError,
  PROJECT_LIMITS,
} from '../src/store.js';
import { PathSecurityError, guardWriteTarget, resolveWithinRoots } from '../src/security.js';

let workspace: string;
let root: string;
let roots: string[];
let doc: MoodLabProjectDocument;

function baseDoc(): MoodLabProjectDocument {
  return JSON.parse(JSON.stringify(doc)) as MoodLabProjectDocument;
}

function clipWithKeyframes(): AnimationClip {
  let clip = createClip({ name: 'x', length: 1, loop: 'once', uuid: 'clip-x' });
  clip = addKeyframe(clip, {
    boneUuid: 'bone-1',
    boneName: 'Bone Eins',
    channel: 'rotation',
    time: 0,
    value: { x: 0, y: 0, z: 0 },
    interpolation: 'linear',
    uuid: 'kf-1',
  });
  return clip;
}

beforeAll(() => {
  workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'moodlab-deep-'));
  root = path.join(workspace, 'projects');
  fs.mkdirSync(root, { recursive: true });
  roots = [fs.realpathSync(root)];
  doc = createMoodLabProject({ name: 'Deep', now: '2026-01-01T00:00:00.000Z' });
  doc.modelRef = {
    source: 'fixture.bbmodel',
    bones: [
      { uuid: 'bone-1', name: 'Bone Eins', parent: null },
      { uuid: 'bone-2', name: 'Bone Zwei', parent: 'bone-1' },
    ],
    elements: [{ uuid: 'elem-1', name: 'Wuerfel' }],
    raw: { meta: { model_format: 'figura' }, elements: [], outliner: [] },
  };
});

afterAll(() => {
  fs.rmSync(workspace, { recursive: true, force: true });
});

describe('validateProjectDeep (verschachtelte Validierung)', () => {
  it('laesst ein korrektes Dokument mit Keyframes durch', () => {
    const d = baseDoc();
    d.animations = [clipWithKeyframes()];
    const result = validateProjectDeep(d);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('blockiert nicht-endliche Zahlen auch tief in modelRef.raw', () => {
    const d = baseDoc();
    (d.modelRef!.raw as { garbage?: unknown }).garbage = { deep: { value: Number.POSITIVE_INFINITY } };
    const result = validateProjectDeep(d);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === 'NON_FINITE_NUMBER')).toBe(true);
  });

  it('blockiert Keyframe-Zeiten ausserhalb [0, Laenge] (BAD_KEYFRAME)', () => {
    const d = baseDoc();
    const clip = clipWithKeyframes();
    clip.animators['bone-1']!.keyframes[0]!.time = 5;
    d.animations = [clip];
    const result = validateProjectDeep(d);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === 'BAD_KEYFRAME' && e.path.includes('time'))).toBe(true);
  });

  it('blockiert Werte ueber dem strikten Absolut-Maximum (OVER_LIMIT)', () => {
    const d = baseDoc();
    const clip = clipWithKeyframes();
    clip.animators['bone-1']!.keyframes[0]!.data_points[0]!.y = 1e9;
    d.animations = [clip];
    const result = validateProjectDeep(d);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === 'OVER_LIMIT')).toBe(true);
  });

  it('blockiert unbekannte Animator-Bone-Referenzen (BAD_REFERENCE)', () => {
    const d = baseDoc();
    const clip = clipWithKeyframes();
    clip.animators['ghost-bone'] = clip.animators['bone-1']!;
    delete clip.animators['bone-1'];
    d.animations = [clip];
    const result = validateProjectDeep(d);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === 'BAD_REFERENCE')).toBe(true);
  });

  it('blockiert kaputte bone.parent-Referenzen (BAD_REFERENCE)', () => {
    const d = baseDoc();
    d.modelRef!.bones[1]!.parent = 'nope';
    const result = validateProjectDeep(d);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === 'BAD_REFERENCE')).toBe(true);
  });

  it('blockiert doppelte Clip-UUIDs und doppelte Keyframe-UUIDs (DUPLICATE_ID)', () => {
    const d = baseDoc();
    const a = clipWithKeyframes();
    const b = { ...clipWithKeyframes(), uuid: 'clip-y', name: 'y' };
    d.animations = [a, b];
    // Clip-UUID doppelt
    b.uuid = a.uuid;
    expect(validateProjectDeep(d).errors.some((e) => e.code === 'DUPLICATE_ID' && e.path.includes('.uuid'))).toBe(true);
    // Keyframe-UUID innerhalb eines Clips doppelt
    b.uuid = 'clip-y';
    const dup = clipWithKeyframes();
    dup.uuid = 'clip-z';
    dup.name = 'z';
    dup.animators['bone-2'] = JSON.parse(JSON.stringify(dup.animators['bone-1']));
    dup.animators['bone-2']!.keyframes[0]!.uuid = 'kf-1';
    d.animations = [a, dup];
    const result = validateProjectDeep(d);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === 'DUPLICATE_ID')).toBe(true);
  });

  it('blockiert Animationsnamen-Duplikate (findAnimation waere mehrdeutig)', () => {
    const d = baseDoc();
    const a = clipWithKeyframes();
    const b = { ...clipWithKeyframes(), uuid: 'clip-y' };
    d.animations = [a, b];
    const result = validateProjectDeep(d);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === 'DUPLICATE_ID' && e.path.endsWith('.name'))).toBe(true);
  });

  it('erzwingt strenge Anzahl-Maxima (Animationen)', () => {
    const d = baseDoc();
    d.animations = Array.from({ length: PROJECT_LIMITS.MAX_ANIMATIONS + 1 }, (_, i) => ({
      ...clipWithKeyframes(),
      uuid: `clip-${i}`,
      name: `anim-${i}`,
      animators: {},
    }));
    const result = validateProjectDeep(d);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === 'OVER_LIMIT')).toBe(true);
  });

  it('erzwingt strenge Anzahl-Maxima (Keyframes pro Animator)', () => {
    const d = baseDoc();
    const clip = clipWithKeyframes();
    clip.length = PROJECT_LIMITS.MAX_DURATION - 1;
    const animator = clip.animators['bone-1']!;
    animator.keyframes = Array.from(
      { length: PROJECT_LIMITS.MAX_KEYFRAMES_PER_ANIMATOR + 1 },
      (_, i) => ({
        uuid: `kf-${i}`,
        time: i,
        channel: 'rotation' as const,
        data_points: [{ x: 0, y: 0, z: 0 }],
        interpolation: 'linear' as const,
        color: -1,
      }),
    );
    d.animations = [clip];
    const result = validateProjectDeep(d);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === 'OVER_LIMIT')).toBe(true);
  });

  it('erzwingt Feldlaengen-Limits (BAD_ID/OVER_LIMIT)', () => {
    const d = baseDoc();
    d.animations = [{ ...clipWithKeyframes(), name: 'x'.repeat(PROJECT_LIMITS.MAX_NAME_LEN + 1) }];
    const result = validateProjectDeep(d);
    expect(result.ok).toBe(false);
  });

  it('Slot-Duplikate bleiben dokumentierte Warnung statt Haertefehler (reale Daten)', () => {
    const d = baseDoc();
    const clip = clipWithKeyframes();
    clip.animators['bone-1']!.keyframes.push({
      ...clip.animators['bone-1']!.keyframes[0]!,
      uuid: 'kf-2',
    });
    d.animations = [clip];
    const result = validateProjectDeep(d);
    expect(result.ok).toBe(true);
    expect(result.warnings.some((w) => w.code.includes('duplicate-time'))).toBe(true);
  });
});

describe('saveProject/loadProject (atomar, tief validiert)', () => {
  it('speichert atomar und laedt identisch zurueck (nur updatedAt gestempelt)', () => {
    const d = baseDoc();
    d.animations = [clipWithKeyframes()];
    const file = path.join(root, 'roundtrip.moodlab.json');
    const abs = saveProject(file, d, { roots });
    expect(fs.existsSync(abs)).toBe(true);
    expect(fs.readdirSync(root).some((f: string) => f.includes('.tmp-'))).toBe(false);
    const loaded = loadProject(abs, roots);
    expect(loaded.doc.animations).toHaveLength(1);
    expect(loaded.doc.animations[0]!.animators['bone-1']!.keyframes[0]!.uuid).toBe('kf-1');
  });

  it('verweigert das Schreiben unguelter verschachtelter Daten mit strukturiertem Fehler', () => {
    const d = baseDoc();
    d.animations = [clipWithKeyframes()];
    d.animations[0]!.animators['bone-1']!.keyframes[0]!.time = Number.NaN;
    let caught: unknown;
    try {
      saveProject(path.join(root, 'invalid.moodlab.json'), d, { roots });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ProjectError);
    expect((caught as ProjectError).code).toBe('SCHEMA_INVALID');
    expect((caught as ProjectError).message).toContain('[SCHEMA_INVALID]');
    expect(fs.existsSync(path.join(root, 'invalid.moodlab.json'))).toBe(false);
  });

  it('verweigert blindes Ueberschreiben (FILE_EXISTS) und erlaubt es nur explizit', () => {
    const file = path.join(root, 'overwrite.txt');
    atomicWrite(file, 'erste Fassung', { roots });
    let caught: unknown;
    try {
      atomicWrite(file, 'zweite Fassung', { roots });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ProjectError);
    expect((caught as ProjectError).code).toBe('FILE_EXISTS');
    expect((caught as ProjectError).message).toContain('[FILE_EXISTS]');
    expect(fs.readFileSync(file, 'utf8')).toBe('erste Fassung');
    atomicWrite(file, 'zweite Fassung', { roots, overwrite: true });
    expect(fs.readFileSync(file, 'utf8')).toBe('zweite Fassung');
  });

  it('erzwingt Dokument- und Zeilenlimits (TOO_LARGE/LINE_TOO_LONG)', () => {
    const bigFile = path.join(root, 'big.moodlab.json');
    fs.writeFileSync(bigFile, 'x'.repeat(PROJECT_LIMITS.MAX_PROJECT_BYTES + 1));
    expect(() => loadProject(bigFile, roots)).toThrow(/\[TOO_LARGE\]/);
    let caught: unknown;
    try {
      atomicWrite(path.join(root, 'longline.txt'), 'a'.repeat(1024), {
        roots,
      });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeUndefined();
    try {
      atomicWrite(
        path.join(root, 'longline2.txt'),
        'a'.repeat(PROJECT_LIMITS.MAX_LINE_BYTES + 10),
        { roots },
      );
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ProjectError);
    expect((caught as ProjectError).code).toBe('LINE_TOO_LONG');
  });

  it('haelt den Fehlerpfad sauber: keine tmp-Reste bei abgebrochenen Schreibvorgaengen', () => {
    const file = path.join(root, 'fail-clean.txt');
    atomicWrite(file, 'ok', { roots });
    expect(() => atomicWrite(file, 'versuch', { roots })).toThrow(/\[FILE_EXISTS\]/);
    expect(fs.readdirSync(root).filter((f: string) => f.includes('.tmp-'))).toEqual([]);
  });
});

describe('guardWriteTarget (Symlink/Race-Guard fuer Schreibziele)', () => {
  it('weist Symlinks als Schreibziel ab — auch haengende', () => {
    const outside = path.join(workspace, 'draussen.txt');
    fs.writeFileSync(outside, 'x');
    const link = path.join(root, 'link.txt');
    fs.symlinkSync(outside, link);
    expect(() => guardWriteTarget(link, roots)).toThrow(PathSecurityError);
    expect(() => guardWriteTarget(link, roots)).toThrow(/\[SYMLINK_IN_PATH\]/);
    const dangling = path.join(root, 'dangling.txt');
    fs.symlinkSync(path.join(workspace, 'fehlt.txt'), dangling);
    expect(() => guardWriteTarget(dangling, roots)).toThrow(/\[SYMLINK_IN_PATH\]/);
    fs.rmSync(link);
    fs.rmSync(dangling);
  });

  it('weist Schreibziele ausserhalb der Wurzeln ab (OUTSIDE_ROOT)', () => {
    const outside = path.join(workspace, 'out.txt');
    fs.writeFileSync(outside, 'x');
    expect(() => guardWriteTarget(outside, roots)).toThrow(/\[OUTSIDE_ROOT\]/);
  });

  it('erlaubt normale Ziele innerhalb der Wurzel', () => {
    expect(() => guardWriteTarget(path.join(root, 'fine.txt'), roots)).not.toThrow();
  });

  it('resolveWithinRoots beibehalten: Traversierung und Nullbytes weiter abgewiesen', () => {
    // Roher String mit '..'-Segment: PATH_TRAVERSAL.
    expect(() => resolveWithinRoots(`${root}/../x`, { roots })).toThrow(/\[PATH_TRAVERSAL\]/);
    // path.join normalisiert '..' bereits weg — die Eindämmung (OUTSIDE_ROOT)
    // faengt den dann auch noch.
    expect(() => resolveWithinRoots(path.join(root, '..', 'x'), { roots })).toThrow(PathSecurityError);
    expect(() => resolveWithinRoots(`${root}/a\u0000b`, { roots })).toThrow(/\[PATH_NULLBYTE\]/);
  });
});
