import { describe, expect, it } from 'vitest';
import {
  LIBRARY_STATS,
  MOOD_ANIMATION_ORDER,
  MOOD_CATEGORIES,
  MOOD_LIBRARY,
  buildMoodEntry,
  findMoodEntry,
  timelineFor,
} from './library';

const EXPECTED_ORDER = [
  'Fearbase',
  'glarefear1',
  'glarefear2',
  'Tensebase',
  'glaretense1',
  'glaretense2',
  'Happybase',
  'glarehappy1',
  'glarehappy2',
  'Annoybase',
  'glareannoy1',
  'glareannoy2',
  'Exhaustbase',
  'glareexhaust1',
  'glareexhaust2',
  'Energybase',
  'glareenergy1',
  'glareenergy2',
  'Madbase',
  'glaremad1',
  'glaremad2',
];

const EXPECTED_KEYFRAMES: Record<string, number> = {
  Fearbase: 65,
  glarefear1: 47,
  glarefear2: 31,
  Tensebase: 42,
  glaretense1: 27,
  glaretense2: 27,
  Happybase: 45,
  glarehappy1: 42,
  glarehappy2: 23,
  Annoybase: 45,
  glareannoy1: 27,
  glareannoy2: 25,
  Exhaustbase: 49,
  glareexhaust1: 19,
  glareexhaust2: 18,
  Energybase: 53,
  glareenergy1: 29,
  glareenergy2: 26,
  Madbase: 6,
  glaremad1: 40,
  glaremad2: 38,
};

const EXPECTED_AGGREGATES: Record<string, { category: string; loop: string; length: number }> = {
  Fearbase: { category: 'Angst', loop: 'loop', length: 2.41667 },
  glarefear1: { category: 'Angst', loop: 'once', length: 1.04167 },
  Tensebase: { category: 'Angespannt', loop: 'loop', length: 3.20833 },
  Happybase: { category: 'Fröhlich', loop: 'loop', length: 2.41667 },
  Annoybase: { category: 'Genervt', loop: 'loop', length: 2.91667 },
  Exhaustbase: { category: 'Ausgelaugt', loop: 'loop', length: 3.58333 },
  Energybase: { category: 'Energetisch', loop: 'loop', length: 1 },
  glareenergy2: { category: 'Energetisch', loop: 'once', length: 1.04167 },
  Madbase: { category: 'Wut', loop: 'loop', length: 0 },
  glaremad2: { category: 'Wut', loop: 'once', length: 1.04167 },
};

describe('MoodLab Katalog (aus source-model.json)', () => {
  it('enthält exakt die 21 Mood/Wut-Einträge in Katalogreihenfolge', () => {
    expect(MOOD_ANIMATION_ORDER).toEqual(EXPECTED_ORDER);
    expect(MOOD_LIBRARY.map((entry) => entry.name)).toEqual(EXPECTED_ORDER);
    expect(MOOD_LIBRARY).toHaveLength(21);
  });

  it('uebernimmt Dauer und Loop-Modus aus den echten Animationsdaten', () => {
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

  it('aggregiert Bibliotheksstatistiken konsistent', () => {
    const keyframeSum = MOOD_LIBRARY.reduce((sum, entry) => sum + entry.keyframeCount, 0);
    expect(LIBRARY_STATS.animationCount).toBe(21);
    expect(LIBRARY_STATS.categoryCount).toBe(MOOD_CATEGORIES.length);
    expect(LIBRARY_STATS.keyframeTotal).toBe(keyframeSum);
  });

  it('bildet alle 7 Mood-Kategorien ab', () => {
    const categories = new Set(MOOD_LIBRARY.map((entry) => entry.category));
    expect([...categories].sort()).toEqual(MOOD_CATEGORIES.map((c) => c.id).sort());
    for (const category of MOOD_CATEGORIES) {
      expect(MOOD_LIBRARY.filter((entry) => entry.category === category.id)).toHaveLength(3);
    }
  });

  it('leitet echte Timeline-Zeilen aus den Bone-Animatoren ab', () => {
    const entry = findMoodEntry('glareenergy2');
    const timeline = timelineFor(entry!);
    expect(timeline.rows).toHaveLength(7);
    expect(timeline.rows.map((row) => row.bone)).toContain('Head');
    expect(timeline.rows.map((row) => row.bone)).toContain('Tail');
    expect(timeline.maxKeyframeTime).toBeCloseTo(1.04167, 5);
    expect(timeline.isStaticPose).toBe(false);

    const mad = timelineFor(findMoodEntry('Madbase')!);
    expect(mad.isStaticPose).toBe(true);
    expect(mad.rows.flatMap((row) => row.keyframes)).toHaveLength(6);
  });

  it('validiert die Schema-Grenze hart gegen kaputte Daten', () => {
    expect(() => buildMoodEntry({ name: 'Fearbase', loop: 'sideways' }, 'Fearbase')).toThrow();
    expect(() => buildMoodEntry({ ...findMoodEntry('Fearbase')!.source, name: 'FearbaseX' }, 'Fearbase')).toThrow();
  });
});
