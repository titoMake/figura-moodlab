import { describe, expect, it } from 'vitest';
import { evaluateAt } from '@moodlab/animation-core';
import { poseAtTime, toAnimationClip } from './poseEvaluation';
import type { FiguraAnimation } from '../types/figura';

/**
 * Beispielanimation wie die echten MoodLab-Daten: data_points als Strings,
 * gemischte Interpolationen, Loop-Modus 'loop'.
 */
function sampleAnimation(): FiguraAnimation {
  return {
    uuid: 'anim-sample',
    name: 'sample',
    loop: 'loop',
    override: false,
    length: 1,
    snapping: 24,
    group_name: '',
    scope: 0,
    animators: {
      'bone-l': {
        name: 'arm_left',
        type: 'bone',
        keyframes: [
          {
            channel: 'rotation',
            data_points: [{ x: '0', y: '0', z: '0' }],
            time: 0,
            interpolation: 'linear',
            uuid: 'kf-r0',
            color: -1,
          },
          {
            channel: 'rotation',
            data_points: [{ x: '0', y: '45', z: '0' }],
            time: 0.5,
            interpolation: 'catmullrom',
            uuid: 'kf-r1',
            color: -1,
          },
          {
            channel: 'position',
            data_points: [{ x: '0', y: '0', z: '0' }],
            time: 0,
            interpolation: 'linear',
            uuid: 'kf-p0',
            color: -1,
          },
          {
            channel: 'position',
            data_points: [{ x: '0', y: '2', z: '0' }],
            time: 1,
            interpolation: 'linear',
            uuid: 'kf-p1',
            color: -1,
          },
        ],
      },
    },
  };
}

describe('Pose-Auswertung der Web-App (gemeinsamer Kern)', () => {
  it('uebersetzt String-Data-Points und Interpolation in das Kernmodell', () => {
    const clip = toAnimationClip(sampleAnimation());
    const kf = clip.animators['bone-l']!.keyframes;
    expect(kf).toHaveLength(4);
    // kanonische Reihenfolge wie im Kern (sortKeyframes, Zeit + stabiler Kanal)
    expect(kf.map((k) => k.time)).toEqual([0, 0, 0.5, 1]);
    expect(kf[2]!.data_points[0]).toEqual({ x: 0, y: 45, z: 0 });
    expect(kf.map((k) => k.interpolation)).toEqual(['linear', 'linear', 'catmullrom', 'linear']);
    expect(kf.map((k) => k.channel)).toEqual(['rotation', 'position', 'rotation', 'position']);
  });

  it('interpoliert ueber evaluateAt (lineare Mitte exakt berechnet)', () => {
    const animation = sampleAnimation();
    const pose = poseAtTime(animation, 0.25);
    expect(pose['bone-l']!.rotation!.y).toBeCloseTo(22.5, 10);
    // identisch zum Kern-Aufruf
    expect(pose).toEqual(evaluateAt(toAnimationClip(animation), 0.25));
  });

  it('Loop-Modus loop wrapt Zeiten ueber das Ende hinaus', () => {
    const animation = sampleAnimation();
    expect(poseAtTime(animation, 1.25)).toEqual(poseAtTime(animation, 0.25));
    expect(poseAtTime(animation, -0.25)).toEqual(poseAtTime(animation, 0.75));
  });

  it('weist unbekannte Kanaele und kaputte Werte klar ab (kein stiller Ersatz)', () => {
    const broken = sampleAnimation();
    broken.animators['bone-l']!.keyframes![0]!.channel = 'roll';
    expect(() => poseAtTime(broken, 0)).toThrow(/unbekannter channel/);
    const badValue = sampleAnimation();
    badValue.animators['bone-l']!.keyframes![0]!.data_points[0]!.x = 'nan';
    expect(() => poseAtTime(badValue, 0)).toThrow(/keine endliche Zahl/);
  });
});
