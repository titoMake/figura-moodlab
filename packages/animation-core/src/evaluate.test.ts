import { describe, expect, it } from 'vitest';
import {
  catmullRomVec3,
  evaluateAt,
  evaluateChannel,
  lerpVec3,
  sortKeyframes,
  validateDocument,
  vec3,
  type AnimationClip,
  type Keyframe,
  type SegmentContext,
} from './index.js';

function kf(time: number, point: { x: number; y: number; z: number }, interpolation: 'linear' | 'catmullrom' = 'linear', channel: 'rotation' | 'position' | 'scale' = 'rotation'): Keyframe {
  return {
    uuid: `kf-${time}-${channel}-${point.x}`,
    time,
    channel,
    data_points: [vec3(point.x, point.y, point.z)],
    interpolation,
    color: -1,
  };
}

function clipWith(keyframes: Keyframe[], opts: { loop?: 'once' | 'loop' | 'hold'; length?: number } = {}): AnimationClip {
  return {
    uuid: 'clip-1',
    name: 'test',
    length: opts.length ?? 2,
    loop: opts.loop ?? 'once',
    override: false,
    snapping: 24,
    animators: {
      boneA: {
        name: 'Bone A',
        type: 'bone',
        rotation_global: false,
        quaternion_interpolation: false,
        keyframes,
      },
    },
  };
}

describe('Interpolation linear', () => {
  it('interpoliert die Mitte exakt zwischen zwei Keyframes', () => {
    const value = evaluateChannel(
      [kf(0, { x: 0, y: 0, z: 0 }), kf(2, { x: 10, y: -4, z: 6 })],
      'rotation',
      1,
    );
    expect(value).toEqual({ x: 5, y: -2, z: 3 });
  });

  it('liefert exakte Keyframe-Werte an den Stuetzstellen', () => {
    const kfs = [kf(0, { x: 1, y: 2, z: 3 }), kf(1, { x: 4, y: 5, z: 6 })];
    expect(evaluateChannel(kfs, 'rotation', 0)).toEqual({ x: 1, y: 2, z: 3 });
    expect(evaluateChannel(kfs, 'rotation', 1)).toEqual({ x: 4, y: 5, z: 6 });
  });

  it('lerpVec3 ist komponentenweise linear', () => {
    expect(lerpVec3(vec3(0, 0, 0), vec3(2, 4, 6), 0.5)).toEqual({ x: 1, y: 2, z: 3 });
  });
});

describe('evaluateAt Randfaelle', () => {
  it('Leeranimation (keine animators) liefert leere Pose', () => {
    const clip: AnimationClip = {
      uuid: 'e1',
      name: 'empty',
      length: 1,
      loop: 'once',
      override: false,
      snapping: 24,
      animators: {},
    };
    expect(evaluateAt(clip, 0.5)).toEqual({});
  });

  it('Bone ohne Keyframes tritt nicht in der Pose auf', () => {
    const clip = clipWith([]);
    expect(evaluateAt(clip, 1)).toEqual({});
  });

  it('Zeit ausserhalb [0, length] wird auf die Raender begrenzt (hold)', () => {
    const clip = clipWith([kf(0, { x: 1, y: 1, z: 1 }), kf(2, { x: 9, y: 9, z: 9 })], { loop: 'hold' });
    expect(evaluateAt(clip, -5).boneA?.rotation).toEqual({ x: 1, y: 1, z: 1 });
    expect(evaluateAt(clip, 99).boneA?.rotation).toEqual({ x: 9, y: 9, z: 9 });
  });

  it('loop-Modus wrapt die Zeit ueber das Ende hinaus', () => {
    const clip = clipWith([kf(0, { x: 0, y: 0, z: 0 }), kf(1, { x: 8, y: 8, z: 8 }), kf(2, { x: 0, y: 0, z: 0 })], {
      loop: 'loop',
      length: 2,
    });
    expect(evaluateAt(clip, 2.5).boneA?.rotation).toEqual({ x: 4, y: 4, z: 4 });
    expect(evaluateAt(clip, -1.5).boneA?.rotation).toEqual({ x: 4, y: 4, z: 4 });
  });

  it('ein einzelner Keyframe ergibt eine konstante Pose', () => {
    const clip = clipWith([kf(1, { x: 3, y: 3, z: 3 })]);
    expect(evaluateAt(clip, 0).boneA?.rotation).toEqual({ x: 3, y: 3, z: 3 });
    expect(evaluateAt(clip, 1.7).boneA?.rotation).toEqual({ x: 3, y: 3, z: 3 });
  });

  it('Kanaele werden isoliert ausgewertet (rotation beeinflusst position nicht)', () => {
    const clip = clipWith([
      kf(0, { x: 0, y: 0, z: 0 }, 'linear', 'rotation'),
      kf(2, { x: 9, y: 9, z: 9 }, 'linear', 'rotation'),
      kf(0, { x: 100, y: 0, z: 0 }, 'linear', 'position'),
      kf(2, { x: 200, y: 0, z: 0 }, 'linear', 'position'),
    ]);
    const pose = evaluateAt(clip, 1);
    expect(pose.boneA?.rotation).toEqual({ x: 4.5, y: 4.5, z: 4.5 });
    expect(pose.boneA?.position).toEqual({ x: 150, y: 0, z: 0 });
    expect(pose.boneA?.scale).toBeUndefined();
  });

  it('unsortierte Keyframes werden stabil sortiert ausgewertet', () => {
    const kfs = [kf(2, { x: 9, y: 9, z: 9 }), kf(0, { x: 1, y: 1, z: 1 }), kf(1, { x: 5, y: 5, z: 5 })];
    const sorted = sortKeyframes(kfs);
    expect(sorted.map((k) => k.time)).toEqual([0, 1, 2]);
    expect(evaluateChannel(kfs, 'rotation', 0.5)).toEqual({ x: 3, y: 3, z: 3 });
  });
});

describe('catmullrom', () => {
  const kfs = [
    kf(0, { x: 0, y: 0, z: 0 }, 'catmullrom'),
    kf(1, { x: 4, y: -2, z: 1 }, 'catmullrom'),
    kf(2, { x: 6, y: 3, z: -2 }, 'catmullrom'),
    kf(3, { x: 2, y: 1, z: 0 }, 'catmullrom'),
    kf(4, { x: 0, y: 0, z: 0 }, 'catmullrom'),
  ];

  it('geht exakt durch alle Stuetzstellen', () => {
    for (const k of kfs) {
      expect(evaluateChannel(kfs, 'rotation', k.time)).toEqual(k.data_points[0]);
    }
  });

  it('ist an inneren Keyframes C1-stetig (nahezu gleiche Ableitung links/rechts)', () => {
    const h = 1e-4;
    for (const interior of [1, 2, 3]) {
      const left = evaluateChannel(kfs, 'rotation', interior - h)!;
      const right = evaluateChannel(kfs, 'rotation', interior + h)!;
      const mid = evaluateChannel(kfs, 'rotation', interior)!;
      // zentrale Ableitung auf beiden Seiten des Keyframes
      const dLeft = {
        x: (mid.x - left.x) / h,
        y: (mid.y - left.y) / h,
        z: (mid.z - left.z) / h,
      };
      const dRight = {
        x: (right.x - mid.x) / h,
        y: (right.y - mid.y) / h,
        z: (right.z - mid.z) / h,
      };
      expect(Math.abs(dLeft.x - dRight.x)).toBeLessThan(1);
      expect(Math.abs(dLeft.y - dRight.y)).toBeLessThan(1);
      expect(Math.abs(dLeft.z - dRight.z)).toBeLessThan(1);
    }
  });

  it('catmullrom vermeidet Ableitungsspruenge (glatter als linear)', () => {
    const catVel: Array<{ x: number; y: number; z: number }> = [];
    const linVel: Array<{ x: number; y: number; z: number }> = [];
    const linearKfs = kfs.map((k) => ({ ...k, interpolation: 'linear' as const }));
    const h = 0.01;
    for (let i = 0; i <= 400; i += 1) {
      const t = i / 100;
      const c1 = evaluateChannel(kfs, 'rotation', t)!;
      const c2 = evaluateChannel(kfs, 'rotation', t + h)!;
      const l1 = evaluateChannel(linearKfs, 'rotation', t)!;
      const l2 = evaluateChannel(linearKfs, 'rotation', t + h)!;
      catVel.push({ x: (c2.x - c1.x) / h, y: (c2.y - c1.y) / h, z: (c2.z - c1.z) / h });
      linVel.push({ x: (l2.x - l1.x) / h, y: (l2.y - l1.y) / h, z: (l2.z - l1.z) / h });
    }
    const maxJump = (arr: Array<{ x: number; y: number; z: number }>): number => {
      let max = 0;
      for (let i = 1; i < arr.length; i += 1) {
        const a = arr[i]!;
        const b = arr[i - 1]!;
        max = Math.max(max, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
      }
      return max;
    };
    // Linear hat harte Geschwindigkeitsspruenge an den Keyframes, catmullrom
    // nicht (C1): der groesste Sprung der Ableitung muss deutlich kleiner sein.
    expect(maxJump(catVel)).toBeLessThan(maxJump(linVel) * 0.5);
  });

  it('catmullRomVec3 arbeitet ueber Segmente mit Nachbar-Kontext', () => {
    const ctx: SegmentContext = {
      pPrev: vec3(0, 0, 0), p0: vec3(0, 0, 0), p1: vec3(2, 0, 0), pNext: vec3(4, 0, 0),
      tPrev: -1, t0: 0, t1: 1, tNext: 2,
      hasPrev: true, hasNext: true,
    };
    expect(catmullRomVec3(ctx, 0)).toEqual({ x: 0, y: 0, z: 0 });
    expect(catmullRomVec3(ctx, 1)).toEqual({ x: 2, y: 0, z: 0 });
  });
});

describe('Schema-Validierung', () => {
  it('akzeptiert ein gueltiges Dokument', () => {
    const doc = {
      meta: { format_version: '5.0', model_format: 'figura' },
      clips: [
        {
          uuid: 'c1',
          name: 'idle',
          length: 1,
          loop: 'loop',
          override: false,
          snapping: 24,
          animators: {
            b1: {
              name: 'B1',
              type: 'bone',
              rotation_global: false,
              quaternion_interpolation: false,
              keyframes: [
                { uuid: 'k1', time: 0, channel: 'position', data_points: [vec3(0, 0, 0)], interpolation: 'linear', color: -1 },
              ],
            },
          },
        },
      ],
    };
    expect(validateDocument(doc).ok).toBe(true);
  });

  it('lehnst fehlende/fehlerhafte Felder mit Pfadangaben ab', () => {
    const bad = { meta: {}, clips: [{ uuid: 'c1', name: '', length: -1 }] };
    const result = validateDocument(bad);
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.some((e) => e.path.startsWith('clips') || e.path.startsWith('meta'))).toBe(true);
  });
});
