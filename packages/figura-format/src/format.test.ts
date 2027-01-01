import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  AnimationHistory,
  evaluateAt,
  type AnimationDocument,
} from '@moodlab/animation-core';

import {
  BbmodelParseFailure,
  boneMappingReport,
  createBoneLookup,
  formatIssues,
  mapAnimatorsToBones,
  normalizeBoneName,
  parseBbmodel,
  resolveBoneUuid,
  serializeBbmodel,
  serializeBbmodelJson,
  validateExport,
  type JsonObject,
  type OutlinerNode,
} from './index.js';

const SOURCE_PATH = new URL('../data/source-model.json', import.meta.url);

function loadRaw(): JsonObject {
  return JSON.parse(readFileSync(SOURCE_PATH, 'utf8')) as JsonObject;
}

function loadParsed() {
  return parseBbmodel(loadRaw());
}

describe('parseBbmodel mit echtem source-model.json', () => {
  it('liest die echten Modellinhalte vollstaendig (36 Animationen, 340 elements, 164 groups, 51 Texturen)', () => {
    const { document, model, raw } = loadParsed();
    expect(document.clips.length).toBe(36);
    expect(model.elements.length).toBe(340);
    expect(model.bones.length).toBe(164);
    expect(model.textures.length).toBe(51);
    expect(model.meta['model_format']).toBe('figura');
    // Rohdaten bleiben vollstaendig erhalten
    expect(Object.keys(raw).sort()).toEqual(Object.keys(loadRaw()).sort());
  });

  it('Element.parent verweist auf den Bone der outliner-Gruppe (Regression: Pick-Mapping brauchte element.parent)', () => {
    const { model } = loadParsed();
    // Erwartete Element->Bone-Map aus der outliner-Hierarchie ableiten:
    // jedes Blatt (String-UUID) haengt genau an einer Gruppe.
    const expected = new Map<string, string>();
    const walk = (nodes: OutlinerNode[]): void => {
      for (const node of nodes) {
        for (const child of node.children) {
          if (child.type === 'group') walk([child]);
          else expected.set(child.uuid, node.uuid);
        }
      }
    };
    walk(model.outliner);
    // Jedes der 340 Elemente ist genau ein Outliner-Blattknoten und traegt
    // den zugehoerigen Bone als Parent. Vor dem Fix war element.parent
    // fuer ALLE Elemente null -> leeres Element->Bone-Mapping im Viewport.
    expect(expected.size).toBe(model.elements.length);
    for (const element of model.elements) {
      expect(element.parent, `Element '${element.name}' (${element.uuid}) ohne Parent-Bone`).toBe(expected.get(element.uuid));
    }
    for (const parentUuid of expected.values()) {
      expect(model.bonesByUuid[parentUuid], `Parent ${parentUuid} ist kein bekannter Bone`).toBeDefined();
    }
  });

  it('enthaelt das Mood-Set (Fearbase/Tensebase/Happybase/Annoybase/Exhaustbase/Energybase) und glare*', () => {
    const { document } = loadParsed();
    const names = document.clips.map((c) => c.name);
    for (const mood of ['Fearbase', 'Tensebase', 'Happybase', 'Annoybase', 'Exhaustbase', 'Energybase', 'Madbase']) {
      expect(names).toContain(mood);
    }
    const glares = names.filter((n) => n.startsWith('glare'));
    expect(glares.length).toBeGreaterThanOrEqual(11); // glare1..4, glaremad1/2, glarefear*, ...
  });

  it('animators sind pro Bone-UUID geschluesselt und Keyframes tragen das .bbmodel-Feldformat', () => {
    const { document, model } = loadParsed();
    const blink = document.clips.find((c) => c.name === 'blink')!;
    expect(blink).toBeDefined();
    const animatorKeys = Object.keys(blink.animators);
    expect(animatorKeys.length).toBeGreaterThan(0);
    for (const key of animatorKeys) {
      expect(model.bonesByUuid[key]).toBeDefined();
    }
    const kf = Object.values(blink.animators)[0]!.keyframes[0]!;
    expect(kf).toMatchObject({ channel: expect.any(String), time: expect.any(Number), color: expect.any(Number), interpolation: expect.any(String) });
    expect(kf.uuid).toMatch(/^[0-9a-f]{8}-/);
    expect(kf.data_points.length).toBeGreaterThan(0);
    expect(typeof kf.data_points[0]!.x).toBe('number');
    expect(typeof kf.data_points[0]!.y).toBe('number');
    expect(typeof kf.data_points[0]!.z).toBe('number');
    // Keyframes sind zeitlich konsistent (innerhalb der Clip-Laenge)
    const times = Object.values(blink.animators).flatMap((a) => a.keyframes.map((k) => k.time));
    expect(Math.min(...times)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...times)).toBeLessThanOrEqual(blink.length + 1e-6);
    // Kanaele: blink animiert position+scale; alle Werte aus dem gueltigen Set
    const channels = new Set(Object.values(blink.animators).flatMap((a) => a.keyframes.map((k) => k.channel)));
    for (const ch of channels) {
      expect(['rotation', 'position', 'scale']).toContain(ch);
    }
    expect(channels.has('position')).toBe(true);
    expect(channels.has('scale')).toBe(true);
  });

  it('numerische Strings in data_points werden toleriert und normalisiert', () => {
    const fixture = {
      meta: { format_version: '5.0', model_format: 'figura' },
      animations: [
        {
          uuid: 'a1', name: 'str', length: 1, loop: 'once', override: false, snapping: 24,
          animators: {
            b1: {
              name: 'B1', type: 'bone', rotation_global: false, quaternion_interpolation: false,
              keyframes: [
                { channel: 'position', data_points: [{ x: '1.5', y: '2', z: '-3' }], uuid: 'k1', time: 0, color: -1, interpolation: 'linear' },
                { channel: 'position', data_points: [{ x: '3', y: '4', z: '5' }], uuid: 'k2', time: '0.5', color: -1, interpolation: 'catmullrom' },
              ],
            },
          },
        },
      ],
    };
    const { document } = parseBbmodel(fixture);
    const kfs = document.clips[0]!.animators['b1']!.keyframes;
    expect(kfs[0]!.data_points[0]).toEqual({ x: 1.5, y: 2, z: -3 });
    expect(kfs[1]!.time).toBe(0.5);
    expect(kfs[0]!.interpolation).toBe('linear');
  });

  it('evaluateAt funktioniert mit aus dem echten Modell geparsten Clips', () => {
    const { document } = loadParsed();
    const blink = document.clips.find((c) => c.name === 'blink')!;
    const pose = evaluateAt(blink, blink.length / 2);
    expect(Object.keys(pose).length).toBeGreaterThan(0);
    const someBone = Object.keys(pose)[0]!;
    expect(pose[someBone]).toBeDefined();
  });

  it('Bones/Hierarchie/Face-UV korrekt uebersetzt; Texturen inkl. d20_* und Bling-Original erhalten', () => {
    const { model } = loadParsed();
    // Hierarchie: Wurzel vorhanden, parent/children konsistent
    expect(model.rootUuids.length).toBeGreaterThan(0);
    for (const bone of model.bones) {
      if (bone.parent !== null) {
        const parent = model.bonesByUuid[bone.parent];
        expect(parent).toBeDefined();
        expect(parent!.children).toContain(bone.uuid);
      }
    }
    // Face-UV: mindestens ein Element mit 6 UV-Faces
    const withFaces = model.elements.filter((e) => Object.keys(e.faces).length === 6);
    expect(withFaces.length).toBeGreaterThan(0);
    for (const face of Object.values(withFaces[0]!.faces)) {
      expect(face.uv.length).toBe(4);
      for (const n of face.uv) expect(Number.isFinite(n)).toBe(true);
    }
    // Mesh-Elemente: Vertex-UVs werden pro Face erhalten (echte Modellinhalte)
    const meshes = model.elements.filter((e) => e.type === 'mesh');
    expect(meshes.length).toBeGreaterThan(0);
    const meshFace = Object.values(meshes[0]!.faces)[0]!;
    expect(Object.keys(meshFace.meshUv ?? {}).length).toBeGreaterThan(0);
    for (const pair of Object.values(meshFace.meshUv!)) {
      expect(pair.length).toBe(2);
      for (const n of pair) expect(Number.isFinite(n)).toBe(true);
    }
    // Texturen: d20_* und Bling-Deko sind echte Modellinhalte und bleiben erhalten
    const texNames = model.textures.map((t) => t.name);
    expect(texNames.some((n) => n.startsWith('d20_'))).toBe(true);
    expect(texNames.some((n) => n.toLowerCase().includes('bling'))).toBe(true);
    const embedded = model.textures.filter((t) => t.source.startsWith('data:image/'));
    expect(embedded.length).toBeGreaterThanOrEqual(1);
  });
});

describe('serializeBbmodel Round-Trip', () => {
  it('unveraenderte Felder bleiben strukturell identisch (parse(serialize(x)) == x)', () => {
    const raw = loadRaw();
    const { document } = parseBbmodel(raw);
    const result = serializeBbmodel(document, raw);
    expect(result.rewrittenClips).toBe(0);
    expect(result.preservedClips).toBe(36);
    expect(result.json).toEqual(raw);
    // Nochmal parsen: kanonische Clips identisch zum ersten Lauf
    const second = parseBbmodel(result.json);
    expect(second.document).toEqual(document);
    expect(second.model.bones.length).toBe(164);
  });

  it('serializeBbmodelJson erzeugt gueltiges JSON mit allen Original-Schluesseln', () => {
    const raw = loadRaw();
    const { document } = parseBbmodel(raw);
    const text = serializeBbmodelJson(document, raw);
    const parsed = JSON.parse(text) as JsonObject;
    expect(Object.keys(parsed).sort()).toEqual(Object.keys(raw).sort());
    expect(Array.isArray(parsed['animations'])).toBe(true);
    expect((parsed['animations'] as unknown[]).length).toBe(36);
  });

  it('veraenderte Clips werden ueberschrieben, unberuehrte bleiben exakt', () => {
    const raw = loadRaw();
    const { document } = parseBbmodel(raw);
    const history = new AnimationHistory(document);
    const blink = document.clips.find((c) => c.name === 'blink')!;
    history.execute({ type: 'setLoopMode', clipId: blink.uuid, loop: 'loop' });
    history.execute({
      type: 'addKeyframe',
      clipId: blink.uuid,
      boneUuid: Object.keys(blink.animators)[0]!,
      keyframe: { uuid: 'kf-neu', time: 0.05, channel: 'rotation', data_points: [{ x: 1, y: 2, z: 3 }], interpolation: 'catmullrom', color: 7 },
    });

    const result = serializeBbmodel(history.document, raw);
    expect(result.rewrittenClips).toBe(1);
    expect(result.preservedClips).toBe(35);

    // Round-Trip: geaenderter Clip traegt die neuen Werte
    const reparsed = parseBbmodel(result.json);
    const blinkOut = reparsed.document.clips.find((c) => c.name === 'blink')!;
    expect(blinkOut.loop).toBe('loop');
    const kfOut = Object.values(blinkOut.animators).flat().find((a) => a.keyframes.some((k) => k.uuid === 'kf-neu'));
    expect(kfOut).toBeDefined();
    expect(kfOut!.keyframes.find((k) => k.uuid === 'kf-neu')!.interpolation).toBe('catmullrom');

    // Unberuehrte Felder: alle Nicht-animations-Bereiche identisch
    for (const key of Object.keys(raw)) {
      if (key === 'animations') continue;
      expect(result.json[key]).toEqual(raw[key]);
    }
    // Alle ausser blink (erste Aenderung veraenderte open-clip 'blink') bleiben rohidentisch
    const rawAnims = raw['animations'] as JsonObject[];
    const outAnims = result.json['animations'] as JsonObject[];
    for (let i = 0; i < rawAnims.length; i += 1) {
      const name = rawAnims[i]!['name'];
      if (name !== 'blink') {
        expect(outAnims[i]).toEqual(rawAnims[i]);
      }
    }
  });

  it('weist ungeltige Eingaben mit maschinenlesbarem Code zurueck', () => {
    expect(() => parseBbmodel('{kaputt')).toThrow(BbmodelParseFailure);
    try {
      parseBbmodel('{kaputt');
    } catch (err) {
      expect((err as BbmodelParseFailure).code).toBe('invalid_json');
    }
    expect(() =>
      parseBbmodel({ meta: {}, animations: { nicht: 'array' } }),
    ).toThrow(/animations/);
  });
});

describe('Bone-Mapping-Utility', () => {
  it('loest Namen tolerant auf (exakt, normalisiert, fuzzy) und meldet Kandidaten', () => {
    const { model } = loadParsed();
    const lookup = createBoneLookup(model);
    const someBone = model.bones.find((b) => b.name.length > 0)!;

    expect(lookup.resolve(someBone.uuid).matchedBy).toBe('uuid');
    expect(lookup.resolve(someBone.name).matchedBy).toBe('name');
    expect(lookup.resolve(someBone.name.toUpperCase()).uuid).toBe(someBone.uuid);
    expect(lookup.resolve(someBone.name.toLowerCase()).uuid).toBe(someBone.uuid);
    expect(lookup.resolve(someBone.name.replace(/\s+/g, '_')).uuid).toBe(someBone.uuid);

    // Fuzzy: Tippfehler im Namen
    const typo = `${someBone.name}zz`;
    const fuzzy = lookup.resolve(typo);
    if (someBone.name.length >= 4) {
      expect(fuzzy.uuid).toBe(someBone.uuid);
    }

    // Unbekannt: keine Zuordnung, aber Kandidatenvorschlaege
    const unknown = lookup.resolve('diesergibtsgarnicht_9f3x');
    expect(unknown.uuid).toBeNull();
    expect(unknown.matchedBy).toBe('none');
    expect(unknown.candidates.length).toBeGreaterThan(0);
  });

  it('mapAnimatorsToBones ordnet alle animators eines echten Clips Bones zu', () => {
    const { document, model } = loadParsed();
    const blink = document.clips.find((c) => c.name === 'blink')!;
    const mapping = mapAnimatorsToBones(model, blink);
    expect(mapping.length).toBe(Object.keys(blink.animators).length);
    for (const entry of mapping) {
      expect(entry.bone).not.toBeNull();
      expect(entry.boneUuid).toBe(entry.resolution.uuid);
    }
    expect(normalizeBoneName('Eyelids')).toBe('eyelids');
    const report = boneMappingReport(model, document);
    expect(Object.keys(report).length).toBe(36);
  });

  it('resolveBoneUuid ist ein Toleranz-Direkteinstieg', () => {
    const { model } = loadParsed();
    const bone = model.bones[0]!;
    expect(resolveBoneUuid(model, bone.uuid)).toBe(bone.uuid);
    expect(resolveBoneUuid(model, '')).toBeNull();
  });
});

describe('Export-Validierung', () => {
  it('das echte Modell validiert ohne Fehler', () => {
    const raw = loadRaw();
    const { document, model } = parseBbmodel(raw);
    const result = validateExport(document, model, { raw, allowOutOfRangeKeyframes: true });
    if (!result.ok) {
      // Fehlerhafte Annahme wuerde hier sichtbar (echte Diagnose in Testlauf)
      console.error(formatIssues(result.errors));
    }
    expect(result.ok).toBe(true);
    expect(result.summary.clips).toBe(36);
    expect(result.summary.bones).toBe(164);
    expect(result.summary.elements).toBe(340);
    expect(result.summary.textures).toBe(51);
  });

  it('liefert maschinenlesbare Fehlerdiagnosen (code/path) fuer kaputte Dokumente', () => {
    const raw = loadRaw();
    const { document, model } = parseBbmodel(raw);
    // Fehler 1: animator verweist auf unbekannten Bone
    const broken: AnimationDocument = structuredClone(document);
    const clip = broken.clips[0]!;
    clip.animators['00000000-0000-0000-0000-000000000000'] = {
      name: 'Kaputt',
      type: 'bone',
      rotation_global: false,
      quaternion_interpolation: false,
      keyframes: [
        { uuid: 'kx', time: Number.NaN, channel: 'rotation', data_points: [{ x: 0, y: 0, z: 0 }], interpolation: 'linear', color: -1 },
        { uuid: 'kx', time: 999, channel: 'banana' as unknown as 'rotation', data_points: [], interpolation: 'linear' as unknown as 'linear', color: -1 },
      ],
    };
    const result = validateExport(broken, model, { allowOutOfRangeKeyframes: true });
    expect(result.ok).toBe(false);
    const codes = result.errors.map((e) => e.code);
    expect(codes).toContain('unknown_bone_ref');
    expect(codes).toContain('invalid_keyframe_time');
    expect(codes).toContain('invalid_channel');
    expect(codes).toContain('empty_data_points');
    expect(codes).toContain('duplicate_keyframe_uuid');
    for (const issue of result.issues) {
      expect(issue.path.length).toBeGreaterThan(0);
      expect(JSON.parse(JSON.stringify(issue))).toEqual(issue); // serialisierbar
    }
    expect(formatIssues(result.errors).split('\n').every((line) => JSON.parse(line).code)).toBe(true);
  });

  it('erkennt doppelte Clip-Namen und ungeltige Laengen', () => {
    const raw = loadRaw();
    const { document, model } = parseBbmodel(raw);
    const broken: AnimationDocument = structuredClone(document);
    broken.clips[1]!.name = broken.clips[0]!.name;
    broken.clips[1]!.length = -5;
    const result = validateExport(broken, model, { allowOutOfRangeKeyframes: true });
    const codes = result.errors.map((e) => e.code);
    expect(codes).toContain('duplicate_clip_name');
    expect(codes).toContain('invalid_length');
    expect(validateExport(broken, model).ok).toBe(false);
  });
});
