import { describe, expect, it } from 'vitest';
import { findMoodEntry } from '../data/library';
import { animationExportFilename, buildAnimationExport } from './download';
import { formatBytes, formatDuration } from './format';

describe('Formatierung', () => {
  it('formatiert Dauern deterministisch (de-DE)', () => {
    expect(formatDuration(0)).toBe('0,00 s');
    expect(formatDuration(2.41667)).toBe('2,42 s');
    expect(formatDuration(1.04167)).toBe('1,04 s');
    expect(formatDuration(Number.NaN)).toBe('–');
  });

  it('formatiert Bytegroessen', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2,0 kB');
    expect(formatBytes(603402)).toBe('589,3 kB');
    expect(formatBytes(-1)).toBe('–');
  });
});

describe('Animations-Export', () => {
  it('exportiert die Originaldaten (uuid, animators, keyframes) reproduzierbar', () => {
    const entry = findMoodEntry('glareenergy2')!;
    const first = buildAnimationExport(entry);
    const second = buildAnimationExport(entry);
    expect(second).toBe(first);

    const parsed = JSON.parse(first) as {
      format: string;
      provenance: { source: string; animation_name: string };
      animation: { name: string; uuid: string; animators: Record<string, { keyframes?: unknown[] }>; length: number };
    };
    expect(parsed.format).toBe('figura-animation');
    expect(parsed.provenance.source).toBe('packages/figura-format/data/source-model.json');
    expect(parsed.animation.name).toBe('glareenergy2');
    expect(parsed.animation.length).toBeCloseTo(1.04167, 5);
    expect(parsed.animation.uuid).toBe(entry.source.uuid);
    expect(Object.keys(parsed.animation.animators).length).toBe(Object.keys(entry.source.animators).length);

    const exportedKeyframes = Object.values(parsed.animation.animators).reduce(
      (sum, animator) => sum + (animator.keyframes?.length ?? 0),
      0,
    );
    expect(exportedKeyframes).toBe(entry.keyframeCount);
  });

  it('benennt Exportdateien stabil', () => {
    const entry = findMoodEntry('Madbase')!;
    expect(animationExportFilename(entry)).toBe('Madbase.animation.json');
  });
});
