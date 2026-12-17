import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DEMO_MODEL_PATH,
  LIBRARY_STATS,
  MOOD_ANIMATION_ORDER,
  MOOD_CATEGORIES,
  MOOD_LIBRARY,
  buildMoodEntry,
  findMoodEntry,
  timelineFor,
} from './library';

const EXPECTED_ORDER = [
  'mood_neutral_subtle',
  'mood_neutral_normal',
  'mood_neutral_intense',
  'mood_happy_subtle',
  'mood_happy_normal',
  'mood_happy_intense',
  'mood_scared_subtle',
  'mood_scared_normal',
  'mood_scared_intense',
  'mood_tense_subtle',
  'mood_tense_normal',
  'mood_tense_intense',
  'mood_annoyed_subtle',
  'mood_annoyed_normal',
  'mood_annoyed_intense',
  'mood_exhausted_subtle',
  'mood_exhausted_normal',
  'mood_exhausted_intense',
  'mood_energetic_subtle',
  'mood_energetic_normal',
  'mood_energetic_intense',
  'mood_angry_subtle',
  'mood_angry_normal',
  'mood_angry_intense',
];

const EXPECTED_KEYFRAMES: Record<string, number> = {
  mood_neutral_subtle: 53,
  mood_neutral_normal: 53,
  mood_neutral_intense: 53,
  mood_happy_subtle: 59,
  mood_happy_normal: 59,
  mood_happy_intense: 59,
  mood_scared_subtle: 59,
  mood_scared_normal: 52,
  mood_scared_intense: 47,
  mood_tense_subtle: 54,
  mood_tense_normal: 52,
  mood_tense_intense: 50,
  mood_annoyed_subtle: 55,
  mood_annoyed_normal: 55,
  mood_annoyed_intense: 55,
  mood_exhausted_subtle: 32,
  mood_exhausted_normal: 32,
  mood_exhausted_intense: 32,
  mood_energetic_subtle: 79,
  mood_energetic_normal: 79,
  mood_energetic_intense: 79,
  mood_angry_subtle: 57,
  mood_angry_normal: 49,
  mood_angry_intense: 44,
};

const EXPECTED_AGGREGATES: Record<string, { category: string; loop: string; length: number }> = {
  mood_neutral_normal: { category: 'Neutral', loop: 'loop', length: 4 },
  mood_happy_subtle: { category: 'Fröhlich', loop: 'loop', length: 2.16 },
  mood_scared_intense: { category: 'Angst', loop: 'loop', length: 1.275 },
  mood_tense_normal: { category: 'Angespannt', loop: 'loop', length: 2.2 },
  mood_annoyed_subtle: { category: 'Genervt', loop: 'loop', length: 1.92 },
  mood_exhausted_normal: { category: 'Ausgelaugt', loop: 'loop', length: 3.96 },
  mood_energetic_intense: { category: 'Energetisch', loop: 'loop', length: 0.935 },
  mood_angry_normal: { category: 'Wut', loop: 'loop', length: 1.4 },
};

describe('MoodLab Demo-Katalog (eigene 24 Demo-Animationen, Mission 4.1)', () => {
  it('enthält exakt die 24 eigenen Demo-Einträge in Katalogreihenfolge', () => {
    expect(MOOD_ANIMATION_ORDER).toEqual(EXPECTED_ORDER);
    expect(MOOD_LIBRARY.map((entry) => entry.name)).toEqual(EXPECTED_ORDER);
    expect(MOOD_LIBRARY).toHaveLength(24);
  });

  it('verweist als Datenquelle auf eigene Fixtures und den eigenen Demo-Koerper', () => {
    expect(DEMO_MODEL_PATH).toBe('packages/figura-format/data/demo.bbmodel.json');
    for (const entry of MOOD_LIBRARY) {
      expect(entry.sourceFile, entry.name).toMatch(/^tests\/own-animation-fixtures\/[a-z]+-[a-z]+\.animation\.json$/);
    }
  });

  it('uebernimmt Dauer und Loop-Modus aus den echten Clip-Daten', () => {
    for (const [name, expected] of Object.entries(EXPECTED_AGGREGATES)) {
      const entry = findMoodEntry(name);
      expect(entry, name).toBeDefined();
      expect(entry?.categoryLabel, name).toBe(expected.category);
      expect(entry?.loop, name).toBe(expected.loop);
      expect(entry?.durationSeconds, name).toBeCloseTo(expected.length, 5);
    }
  });

  it('zaehlt die echten Keyframes und Bones je Animation', () => {
    for (const [name, count] of Object.entries(EXPECTED_KEYFRAMES)) {
      const entry = findMoodEntry(name);
      expect(entry?.keyframeCount, name).toBe(count);
      expect(entry?.animatedBoneCount, name).toBeGreaterThan(0);
      expect(entry?.description.length, name).toBeGreaterThan(40);
    }
  });

  it('aggregiert Bibliotheksstatistiken konsistent (24 Clips, 1.298 Keyframes)', () => {
    const keyframeSum = MOOD_LIBRARY.reduce((sum, entry) => sum + entry.keyframeCount, 0);
    expect(LIBRARY_STATS.animationCount).toBe(24);
    expect(LIBRARY_STATS.categoryCount).toBe(MOOD_CATEGORIES.length);
    expect(LIBRARY_STATS.keyframeTotal).toBe(keyframeSum);
    expect(LIBRARY_STATS.keyframeTotal).toBe(1298);
    expect(LIBRARY_STATS.boneTotal).toBe(81);
  });

  it('bildet alle 8 Demo-Mood-Kategorien mit je 3 Intensitaeten ab', () => {
    const categories = new Set(MOOD_LIBRARY.map((entry) => entry.category));
    expect([...categories].sort()).toEqual(MOOD_CATEGORIES.map((c) => c.id).sort());
    for (const category of MOOD_CATEGORIES) {
      expect(MOOD_LIBRARY.filter((entry) => entry.category === category.id)).toHaveLength(3);
    }
    for (const entry of MOOD_LIBRARY) {
      expect(['subtle', 'normal', 'intense'], entry.name).toContain(entry.variant);
    }
  });

  it('leitet echte Timeline-Zeilen aus den Bone-Animatoren ab', () => {
    const entry = findMoodEntry('mood_energetic_intense');
    const timeline = timelineFor(entry!);
    expect(timeline.rows).toHaveLength(4);
    expect(timeline.rows.map((row) => row.bone)).toContain('Head');
    expect(timeline.rows.map((row) => row.bone)).toContain('ArmLeft');
    expect(timeline.maxKeyframeTime).toBeCloseTo(0.935, 5);
    expect(timeline.isStaticPose).toBe(false);

    const neutral = timelineFor(findMoodEntry('mood_neutral_normal')!);
    expect(neutral.rows).toHaveLength(3);
    expect(neutral.rows.flatMap((row) => row.keyframes)).toHaveLength(53);
  });

  it('validiert die Schema-Grenze hart gegen kaputte Daten', () => {
    expect(() => buildMoodEntry({ name: 'mood_happy_normal', loop: 'sideways' }, 'mood_happy_normal')).toThrow();
    expect(() =>
      buildMoodEntry({ ...findMoodEntry('mood_happy_normal')!.source, name: 'mood_happy_anders' }, 'mood_happy_normal'),
    ).toThrow();
    // Zahlen-Koordinaten (Generatorform) werden an der Grenze normalisiert.
    const entry = buildMoodEntry(findMoodEntry('mood_neutral_normal')!.source, 'mood_neutral_normal');
    const point = Object.values(entry.source.animators)[0]?.keyframes?.[0]?.data_points[0];
    expect(typeof point?.x).toBe('string');
  });

  it('enthaelt keine UUIDs/Namen des privaten Modells (Nachweis eigener Daten)', () => {
    const modelPath = fileURLToPath(new URL('../../../../packages/figura-format/data/source-model.json', import.meta.url));
    const privateModel = JSON.parse(readFileSync(modelPath, 'utf8')) as {
      groups?: Array<{ uuid?: string; name?: string }>;
      animations?: Array<{ uuid?: string; name?: string }>;
    };
    const privateUuids = new Set<string>();
    for (const group of privateModel.groups ?? []) if (group.uuid) privateUuids.add(group.uuid);
    for (const animation of privateModel.animations ?? []) if (animation.uuid) privateUuids.add(animation.uuid);
    const privateNames = new Set<string>();
    for (const animation of privateModel.animations ?? []) if (animation.name) privateNames.add(animation.name);

    for (const entry of MOOD_LIBRARY) {
      expect(privateNames.has(entry.name), entry.name).toBe(false);
      expect(privateUuids.has(entry.source.uuid), entry.name).toBe(false);
      for (const [uuid, animator] of Object.entries(entry.source.animators)) {
        expect(privateUuids.has(uuid), `${entry.name}#${uuid}`).toBe(false);
        for (const kf of animator.keyframes ?? []) {
          if (kf.uuid) expect(privateUuids.has(kf.uuid), `${entry.name} kf ${kf.uuid}`).toBe(false);
        }
      }
    }
  });
});
