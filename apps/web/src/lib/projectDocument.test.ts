import { describe, expect, it } from 'vitest';
import { buildParsedImport } from './importReport';
import { classifyProject, isMoodLabProject, newProjectDocument, readProjectDocument } from './projectDocument';
import { toAnimationClip } from './poseEvaluation';
import type { FiguraAnimation } from '../types/figura';

function sampleAnimation(): FiguraAnimation {
  return {
    uuid: 'anim-p1',
    name: 'project-anim',
    loop: 'once',
    override: false,
    length: 1,
    snapping: 24,
    group_name: '',
    scope: 0,
    animators: {
      'bone-1': {
        name: 'head',
        type: 'bone',
        keyframes: [
          {
            channel: 'rotation',
            data_points: [{ x: '15', y: '0', z: '0' }],
            time: 0.5,
            interpolation: 'linear',
            uuid: 'kf-1',
            color: -1,
          },
        ],
      },
    },
  };
}

describe('gemeinsames .moodlab.json-Schema in der Web-App', () => {
  it('erstellt und validiert Projekte ueber @moodlab/animation-core (schemaVersion 1)', () => {
    const doc = newProjectDocument({ name: 'Web-Projekt', now: '2026-01-01T00:00:00.000Z' });
    doc.animations = [toAnimationClip(sampleAnimation())];
    expect(isMoodLabProject(doc)).toBe(true);
    const reloaded = readProjectDocument(JSON.parse(JSON.stringify(doc)));
    expect(reloaded.schemaVersion).toBe(1);
    expect(reloaded.animations.map((a) => a.name)).toEqual(['project-anim']);
  });

  it('klassifiziert kaputte Projektdokumente ehrlich (klare Fehler statt stummen Weiterlaufs)', () => {
    const result = classifyProject({ schemaVersion: 2, animations: [], meta: {} });
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(isMoodLabProject({ schemaVersion: 2 })).toBe(false);
  });

  it('ordnet der Import-Analyse echte .moodlab.json-Projekte dem gemeinsamen Schema zu', () => {
    const doc = newProjectDocument({ name: 'Import', now: '2026-01-01T00:00:00.000Z' });
    doc.animations = [toAnimationClip(sampleAnimation())];
    const report = buildParsedImport('projekt.moodlab.json', 100, doc);
    expect(report.kind).toBe('moodlab-project');
    expect(report.animations).toEqual(['project-anim']);
    // fremde Strukturen bleiben ehrlich unbekannt
    expect(buildParsedImport('x.json', 1, { foo: 1 }).kind).toBe('unbekannt');
  });
});
