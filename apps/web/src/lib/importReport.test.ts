import { describe, expect, it } from 'vitest';
import { buildParsedImport } from './importReport';
import { findMoodEntry } from '../data/library';
import { buildAnimationExport } from './download';

describe('Import-Analyse', () => {
  it('erkennt MoodLab-Exports und zaehlt die enthaltenen Daten', () => {
    const entry = findMoodEntry('glareenergy2')!;
    const report = buildParsedImport('glareenergy2.animation.json', 1234, JSON.parse(buildAnimationExport(entry)));
    expect(report.kind).toBe('figura-animation-export');
    expect(report.animations).toEqual(['glareenergy2']);
    expect(report.parsed).toBe(true);
    expect(report.topLevelKeys).toContain('animation');
  });

  it('erkennt Figura/Blockbench-Modelle anhand realer Felder', () => {
    const report = buildParsedImport('avatar.bbmodel', 10, {
      meta: { format_version: '4.5' },
      elements: [{}, {}, {}],
      outliner: [{}, {}],
      textures: [{}],
      animations: [{ name: 'idle' }, { name: 'Fearbase' }],
    });
    expect(report.kind).toBe('figura-model');
    expect(report.counts.elements).toBe(3);
    expect(report.counts.outliner).toBe(2);
    expect(report.counts.animations).toBe(2);
    expect(report.animations).toEqual(['idle', 'Fearbase']);
  });

  it('markiert fremde JSON ehrlich als unbekannt', () => {
    const report = buildParsedImport('random.json', 5, { hello: 'world' });
    expect(report.kind).toBe('unbekannt');
    expect(report.counts).toEqual({});
  });
});
