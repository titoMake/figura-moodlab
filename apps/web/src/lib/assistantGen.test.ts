/**
 * Tests fuer den gefuehrten Animations-Assistenten (Mission 2, Abschnitt 7).
 * Jeder der 11 im Katalog stehenden Generatortypen wird ECHT gebaut und
 * muss eine echte Pose-Bewegung ueber den Kern `evaluateAt` liefern.
 */
import { describe, expect, it } from 'vitest';

import {
  ASSISTANT_GENERATORS,
  BODY_PART_GROUPS,
  buildAssistantClip,
  bonesOfGroups,
  clearAssistantClip,
  findSymmetricPairs,
  findGeneratorType,
  groupBones,
  peekAssistantClip,
  previewPoseAt,
  storeAssistantClip,
  type AssistantConfig,
  type AssistantGeneratorId,
} from './assistantGen';
import type { BoneInfo } from './editorModel';

const BONES: BoneInfo[] = [
  { uuid: 'bone-head', name: 'Head' },
  { uuid: 'bone-chest', name: 'Chest' },
  { uuid: 'bone-hips', name: 'Hips' },
  { uuid: 'bone-larm', name: 'LeftArm' },
  { uuid: 'bone-rarm', name: 'RightArm' },
  { uuid: 'bone-lh', name: 'l_h' },
  { uuid: 'bone-rh', name: 'r_h' },
  { uuid: 'bone-hair', name: 'hair_main' },
];

function configFor(id: AssistantGeneratorId, boneUuids: string[], overrides: Partial<AssistantConfig> = {}): AssistantConfig {
  return {
    generatorId: id,
    name: `Test ${id}`,
    speed: 1,
    amplitude: 0.5,
    duration: 2,
    loop: 'once',
    boneUuids,
    seed: 'assistant-test',
    ...overrides,
  };
}


function poseMovedReal(clip: Parameters<typeof previewPoseAt>[0], times = 8): boolean {
  // Vergleicht nur Werte der betroffenen Bones gegen den Zeit-Nullpunkt.
  const at = (t: number): string => JSON.stringify(previewPoseAt(clip, t));
  const first = at(0);
  return Array.from({ length: times }, (_, i) => at(((i + 1) / times) * Math.min(clip.length, 1.5))).some((v) => v !== first);
}

describe('Assistant: Katalog', () => {
  it('fuehrt genau die 11 Generatortypen des Kerns', () => {
    expect(ASSISTANT_GENERATORS).toHaveLength(11);
    expect(ASSISTANT_GENERATORS.map((g) => g.id).sort()).toEqual(
      [
        'blink',
        'bobbing',
        'breathing',
        'headshake',
        'idle',
        'nodding',
        'secondary',
        'stagger',
        'symmetric',
        'trembling',
        'waving',
      ].sort(),
    );
  });

  it('findet Typen und weist unbekannte ab', () => {
    expect(findGeneratorType('waving')?.label).toBe('Winken');
    expect(findGeneratorType('was-anderes')).toBeNull();
  });
});

describe('Assistant: alle 11 Typen bauen echte Kern-Clips', () => {
  const cases: Array<{ id: AssistantGeneratorId; bones: string[] }> = [
    { id: 'breathing', bones: ['bone-chest', 'bone-hips'] },
    { id: 'bobbing', bones: ['bone-hips'] },
    { id: 'nodding', bones: ['bone-head'] },
    { id: 'headshake', bones: ['bone-head'] },
    { id: 'waving', bones: ['bone-larm'] },
    { id: 'trembling', bones: ['bone-head'] },
    { id: 'blink', bones: ['bone-head'] },
    { id: 'idle', bones: ['bone-chest', 'bone-hips', 'bone-head'] },
    { id: 'secondary', bones: ['bone-head', 'bone-hair'] },
    { id: 'symmetric', bones: ['bone-larm', 'bone-rarm'] },
    { id: 'stagger', bones: ['bone-larm', 'bone-rarm', 'bone-head'] },
  ];

  for (const { id, bones } of cases) {
    it(`${id}: erzeugt einen editierbaren Clip mit echter Bewegung`, () => {
      const result = buildAssistantClip(configFor(id, bones), BONES);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const clip = result.clip;
      // editierbarer Clip: Struktur wie handgemachte Clips
      expect(clip.name).toBe(`Test ${id}`);
      expect(clip.length).toBeCloseTo(2, 6);
      expect(Object.keys(clip.animators).length).toBeGreaterThanOrEqual(1);
      const allKfs = Object.values(clip.animators).flatMap((a) => a.keyframes);
      expect(allKfs.length).toBeGreaterThanOrEqual(2);
      // eindeutige Keyframe-UUIDs (React-Keys/Auswahl im Editor)
      expect(new Set(allKfs.map((k) => k.uuid)).size).toBe(allKfs.length);
      // VORHER/NACHHER ueber den ECHTEN Kern evaluateAt sichtbar
      expect(poseMovedReal(clip)).toBe(true);
    });
  }
});

describe('Assistant: Validierung und Grenzen', () => {
  it('lehnt unbekannte Typen, leere Namen und Grenzverstoesse mit Klartext ab', () => {
    const bad = { ...configFor('bobbing', ['bone-hips']), name: '   ' };
    const r1 = buildAssistantClip(bad, BONES);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error).toMatch(/Namen/);

    const r2 = buildAssistantClip({ ...configFor('bobbing', ['bone-hips']), duration: 9999 }, BONES);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error).toMatch(/Dauer/);

    const r3 = buildAssistantClip({ ...configFor('bobbing', ['bone-hips']), speed: 0 }, BONES);
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.error).toMatch(/Tempo/);

    const r4 = buildAssistantClip({ ...configFor('nodding', ['bone-head']), amplitude: Number.NaN }, BONES);
    expect(r4.ok).toBe(false);
    if (!r4.ok) expect(r4.error).toMatch(/Staerke/);
  });

  it('verlangt fuer „symmetrisch“ ein echtes Links/Rechts-Paar', () => {
    const noPair = buildAssistantClip(configFor('symmetric', ['bone-head', 'bone-chest']), BONES);
    expect(noPair.ok).toBe(false);
    if (!noPair.ok) expect(noPair.error).toMatch(/Links\/Rechts-Paar/);

    const pairs = findSymmetricPairs(BONES);
    expect(pairs).toContainEqual({ left: 'bone-larm', right: 'bone-rarm' });
    expect(pairs).toContainEqual({ left: 'bone-lh', right: 'bone-rh' });
    // unpaarte Bones erzeugen keine Paare (gefahrlose Heuristik)
    expect(pairs.every((p) => p.left !== p.right)).toBe(true);
  });

  it('begrenzt die Auswahl auf existierende Bones und Mindest-Bone-Zahl', () => {
    // idle braucht 2 Bones
    const r = buildAssistantClip(configFor('idle', ['bone-head']), BONES);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/mindestens 2/);
  });
});

describe('Assistant: Koerperteil-Gruppen', () => {
  it('gruppiert die realen Bone-Namen sinnvoll', () => {
    const { groups, rest } = groupBones(BONES);
    const byId = new Map(groups.map((g) => [g.group.id, g.bones.map((b) => b.name)]));
    expect(byId.get('eyes') ?? []).toEqual([]);
    expect(byId.get('head') ?? []).toContain('Head');
    expect(byId.get('hair') ?? []).toContain('hair_main');
    expect(byId.get('arms') ?? []).toEqual(expect.arrayContaining(['LeftArm', 'RightArm', 'l_h', 'r_h']));
    expect(byId.get('torso') ?? []).toEqual(expect.arrayContaining(['Chest', 'Hips']));
    expect(BODY_PART_GROUPS.length).toBe(6);
    expect(groups.flatMap((g) => g.bones).length + rest.bones.length).toBe(BONES.length);
  });

  it('bonesOfGroups liefert alle Bones ausgewaehlter Gruppen', () => {
    const picked = bonesOfGroups(BONES, ['arms', 'hair']).map((b) => b.name).sort();
    expect(picked).toEqual(['LeftArm', 'RightArm', 'hair_main', 'l_h', 'r_h'].sort());
  });
});

describe('Assistant: Live-Vorschau und Editor-Uebergabe', () => {
  it('previewPoseAt ist der echte Kern-Aufruf und reagiert auf die Zeit', () => {
    const result = buildAssistantClip(configFor('bobbing', ['bone-hips']), BONES);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const poses = [0, 0.25, 0.5, 0.75, 1, 1.5].map((t) => previewPoseAt(result.clip, t));
    expect(new Set(poses.map((p) => JSON.stringify(p))).size).toBeGreaterThan(1);
  });

  it('uebergibt einen fertigen Clip in die Editor-Session (peek bleibt lesbar)', () => {
    const result = buildAssistantClip(configFor('waving', ['bone-larm']), BONES);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const id = storeAssistantClip(result.clip);
    expect(id).toBe(result.clip.uuid);
    expect(peekAssistantClip(id)).toBe(result.clip);
    clearAssistantClip(id);
    expect(peekAssistantClip(id)).toBeNull();
  });

  it('baut deterministisch bei gleichem Seed', () => {
    const a = buildAssistantClip(configFor('trembling', ['bone-head']), BONES);
    const b = buildAssistantClip(configFor('trembling', ['bone-head']), BONES);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) expect(JSON.stringify(a.clip)).toBe(JSON.stringify(b.clip));
    // ohne Seed: zufaellige, aber gueltige, eindeutige UUIDs
    const c = buildAssistantClip(configFor('trembling', ['bone-head'], { seed: undefined }), BONES);
    expect(c.ok).toBe(true);
    if (c.ok) {
      const kfs = Object.values(c.clip.animators).flatMap((x) => x.keyframes).map((k) => k.uuid);
      expect(kfs.length).toBeGreaterThan(0);
      expect(new Set(kfs).size).toBe(kfs.length);
    }
  });

  it('blaest Atmung mit hoeherem Tempo in kuerzeren Zyklen (Temporegel wirkt)', () => {
    const slow = buildAssistantClip(configFor('breathing', ['bone-chest'], { speed: 0.5, duration: 4 }), BONES);
    const fast = buildAssistantClip(configFor('breathing', ['bone-chest'], { speed: 4, duration: 4 }), BONES);
    expect(slow.ok && fast.ok).toBe(true);
    if (!slow.ok || !fast.ok) return;
    const kfCount = (clip: typeof slow.clip) => Object.values(clip.animators).flatMap((a) => a.keyframes).length;
    expect(kfCount(fast.clip)).toBeGreaterThan(kfCount(slow.clip));
  });
});
