import { describe, expect, it } from 'vitest';
import {
  evaluateAt,
  generateBlink,
  generateBobbing,
  generateBreathing,
  generateHeadShake,
  generateIdle,
  generateNodding,
  generateSecondaryMotion,
  generateTrembling,
  generateWaving,
  makeSymmetric,
  mirrorPoint,
  offsetClip,
  staggerClip,
  sortKeyframes,
  type AnimationClip,
} from './index.js';

function allKeyframes(clip: AnimationClip) {
  return Object.values(clip.animators).flatMap((a) => a.keyframes);
}

describe('Generatoren: Struktur', () => {
  it('Atmung erzeugt position+scale, sortierte Zeiten und nahtlosen Zyklus', () => {
    const clip = generateBreathing({ boneUuid: 'chest', boneName: 'Chest', duration: 4, seed: 'a' });
    expect(clip.name).toBe('breathing');
    expect(clip.loop).toBe('loop');
    const animator = clip.animators['chest']!;
    expect(animator.name).toBe('Chest');
    const channels = new Set(animator.keyframes.map((k) => k.channel));
    expect(channels).toEqual(new Set(['position', 'scale']));
    const times = animator.keyframes.map((k) => k.time);
    expect([...times].sort((x, y) => x - y)).toEqual(times);
    // Zyklus: Start == Ende (Sinus von 0 und 2pi)
    const start = evaluateAt(clip, 0)['chest'];
    const end = evaluateAt(clip, 4)['chest'];
    expect(start?.position).toEqual(end?.position);
  });

  it('Atmung pendelt im scale-Kanal um den Ruhewert 1.0 (keine Kollaps-Skalierung)', () => {
    const clip = generateBreathing({ boneUuid: 'chest', boneName: 'Chest', duration: 4, seed: 'a', scaleAmplitude: 0.02 });
    const scaleValues = clip.animators['chest']!.keyframes
      .filter((k) => k.channel === 'scale')
      .flatMap((k) => [k.data_points[0]!.x, k.data_points[0]!.y, k.data_points[0]!.z]);
    for (const v of scaleValues) {
      expect(Math.abs(v - 1)).toBeLessThanOrEqual(0.02 + 1e-9);
    }
    // Ruhewert bei Zyklusstart = 1.0 (Blockbench/Figura: Multiplikator zur Ruhegroesse)
    const start = evaluateAt(clip, 0)['chest'];
    expect(start?.scale?.x).toBeCloseTo(1, 5);
    expect(start?.scale?.y).toBeCloseTo(1, 5);
    expect(start?.scale?.z).toBeCloseTo(1, 5);
  });

  it('Wippen schwingt in position.y (Maximum bei Vierteldauer)', () => {
    const clip = generateBobbing({ boneUuid: 'waist', duration: 2, amplitude: 1, rotationAmplitude: 0, seed: 'b' });
    const q = evaluateAt(clip, 0.5)['waist']?.position;
    // Sinus-Sample-Grid + catmullrom: Nahe 1 (Sampling-Fehler < 0.05)
    expect(q?.y).toBeCloseTo(1, 1);
    const mid = evaluateAt(clip, 1)['waist']?.position;
    expect(mid?.y).toBeCloseTo(0, 4);
  });

  it('Kopfnicken erreicht die Amplitude in rotation.x und endet bei 0', () => {
    const clip = generateNodding({ boneUuid: 'head', duration: 1, amplitude: 10, repeats: 1, seed: 'c' });
    const values = allKeyframes(clip).filter((k) => k.channel === 'rotation').map((k) => k.data_points[0]!.x);
    expect(Math.max(...values)).toBeGreaterThanOrEqual(10 - 1e-9);
    const end = evaluateAt(clip, 1)['head']?.rotation;
    expect(end?.x).toBeCloseTo(0, 5);
  });

  it('Kopfschuetteln alterniert das Vorzeichen in rotation.y', () => {
    const clip = generateHeadShake({ boneUuid: 'head', duration: 2, amplitude: 20, repeats: 2, seed: 'd' });
    const ys = allKeyframes(clip).map((k) => k.data_points[0]!.y);
    expect(ys.some((y) => y > 0)).toBe(true);
    expect(ys.some((y) => y < 0)).toBe(true);
    expect(Math.max(...ys.map(Math.abs))).toBeLessThanOrEqual(20 + 1e-9);
  });

  it('Winken schwingt in rotation.z inkl. Basisauslenkung', () => {
    const clip = generateWaving({ boneUuid: 'arm_r', duration: 1.8, amplitude: 30, swings: 3, baseAngle: 15, seed: 'e' });
    const zs = allKeyframes(clip).map((k) => k.data_points[0]!.z);
    expect(Math.min(...zs)).toBeLessThan(15);
    expect(Math.max(...zs)).toBeGreaterThan(15);
  });

  it('Zittern ist dicht, deterministisch (seed) und an den Raendern ruhig', () => {
    const a = generateTrembling({ boneUuid: 'arm', duration: 1.5, frequency: 12, amplitude: 3, seed: 'seed-1' });
    const b = generateTrembling({ boneUuid: 'arm', duration: 1.5, frequency: 12, amplitude: 3, seed: 'seed-1' });
    const c = generateTrembling({ boneUuid: 'arm', duration: 1.5, frequency: 12, amplitude: 3, seed: 'seed-2' });
    expect(allKeyframes(a).length).toBeGreaterThanOrEqual(18);
    expect(allKeyframes(a)).toEqual(allKeyframes(b));
    expect(allKeyframes(a)).not.toEqual(allKeyframes(c));
    const kfs = sortKeyframes(allKeyframes(a));
    expect(kfs[0]!.data_points[0]).toEqual({ x: 0, y: 0, z: 0 });
    expect(kfs[kfs.length - 1]!.data_points[0]).toEqual({ x: 0, y: 0, z: 0 });
    for (const kf of kfs) {
      expect(Math.abs(kf.data_points[0]!.x)).toBeLessThanOrEqual(3 + 1e-9);
    }
  });

  it('Blinzeln faehrt scale.y auf "closed" und wieder hoch, loop=once', () => {
    const clip = generateBlink({ boneUuid: 'eyelids', duration: 0.4, closed: 0.1, seed: 'f' });
    expect(clip.loop).toBe('once');
    const closed = evaluateAt(clip, 0.12)['eyelids']?.scale;
    expect(closed?.y).toBeCloseTo(0.1, 5);
    const open = evaluateAt(clip, 0.4)['eyelids']?.scale;
    expect(open?.y).toBeCloseTo(1, 5);
  });

  it('Idle kombiniert mindestens zwei Bones + optionalen Kopf', () => {
    const clip = generateIdle({ boneUuid: 'chest', chestBone: 'chest', waistBone: 'waist', headBone: 'head', duration: 6, seed: 'g' });
    expect(Object.keys(clip.animators).sort()).toEqual(['chest', 'head', 'waist']);
    expect(evaluateAt(clip, 1.23)['head']?.rotation).toBeDefined();
    expect(clip.length).toBe(6);
  });

  it('erwartet gueltige Dauer und wirft sonst', () => {
    expect(() => generateBreathing({ boneUuid: 'x', duration: 0 })).toThrow(RangeError);
    expect(() => generateBreathing({ boneUuid: 'x', duration: Number.NaN })).toThrow(RangeError);
  });
});

describe('Sekundaerbewegung', () => {
  it('folgt dem Treiber verzoegert und geduempft', () => {
    const driver = generateNodding({ boneUuid: 'head', duration: 1, amplitude: 20, repeats: 1, seed: 'drv' });
    const follow = generateSecondaryMotion({
      boneUuid: 'head_copy',
      source: driver,
      sourceBone: 'head',
      channel: 'rotation',
      delay: 0.1,
      damping: 0.5,
      seed: 'sec',
    });
    const srcKf = driver.animators['head']!.keyframes.find((k) => k.data_points[0]!.x !== 0)!;
    const matched = follow.animators['head_copy']!.keyframes.find(
      (k) => Math.abs(k.time - (srcKf.time + 0.1)) < 1e-9,
    );
    expect(matched).toBeDefined();
    expect(matched!.data_points[0]!.x).toBeCloseTo(srcKf.data_points[0]!.x * 0.5, 5);
    // Ausschwingen: Clip ist laenger als der Treiber
    expect(follow.length).toBeGreaterThan(driver.length);
  });

  it('wirft bei fehlendem Treiber-Bone', () => {
    const driver = generateNodding({ boneUuid: 'head', duration: 1, seed: 'x' });
    expect(() =>
      generateSecondaryMotion({ boneUuid: 'fehlt_im_treiber', source: driver, sourceBone: 'gibtsnicht', seed: 'y' }),
    ).toThrow(RangeError);
  });
});

describe('symmetrisch & zeitversetzt', () => {
  it('makeSymmetric spiegelt Paare ueber die YZ-Ebene', () => {
    const clip = generateWaving({ boneUuid: 'arm_l', duration: 1, amplitude: 10, baseAngle: 5, seed: 'sym' });
    // Position-Keyframes hinzufuegen: Spiegelung testbar machen
    clip.animators['arm_l']!.keyframes.push({
      uuid: 'p1', time: 0, channel: 'position',
      data_points: [{ x: 3, y: 2, z: -1 }], interpolation: 'linear', color: -1,
    });
    const sym = makeSymmetric(clip, [{ left: 'arm_l', right: 'arm_r' }], { seed: 'sym2', bidirectional: false });
    const right = sym.animators['arm_r']!;
    const pos = right.keyframes.find((k) => k.channel === 'position')!;
    expect(pos.data_points[0]).toEqual({ x: -3, y: 2, z: -1 });
    const rotL = clip.animators['arm_l']!.keyframes.find((k) => k.channel === 'rotation')!;
    const rotR = right.keyframes.find((k) => k.channel === 'rotation' && Math.abs(k.time - rotL.time) < 1e-9)!;
    expect(rotR.data_points[0]!.z).toBeCloseTo(-rotL.data_points[0]!.z, 5);
  });

  it('mirrorPoint folgt der axialen Spiegelregel', () => {
    expect(mirrorPoint({ x: 1, y: 2, z: 3 }, 'position')).toEqual({ x: -1, y: 2, z: 3 });
    expect(mirrorPoint({ x: 1, y: 2, z: 3 }, 'rotation')).toEqual({ x: 1, y: -2, z: -3 });
    expect(mirrorPoint({ x: 1, y: 2, z: 3 }, 'scale')).toEqual({ x: 1, y: 2, z: 3 });
  });

  it('offsetClip verschiebt alle Keyframes und verlaengert bei Bedarf', () => {
    const clip = generateBlink({ boneUuid: 'lids', duration: 1, seed: 'off' });
    const shifted = offsetClip(clip, 2, 'blink_delayed');
    const times = allKeyframes(shifted).map((k) => k.time);
    expect(Math.min(...times)).toBeCloseTo(2, 5);
    expect(shifted.length).toBeCloseTo(3, 5);
    expect(shifted.name).toBe('blink_delayed');
  });

  it('staggerClip setzt pro Bone unterschiedliche Verzoegerungen', () => {
    const clip = generateNodding({ boneUuid: 'head', duration: 1, seed: 'st' });
    clip.animators['tail'] = {
      name: 'Tail', type: 'bone', rotation_global: false, quaternion_interpolation: false,
      keyframes: [{ uuid: 't1', time: 0, channel: 'rotation', data_points: [{ x: 0, y: 0, z: 0 }], interpolation: 'linear', color: -1 }],
    };
    const staggered = staggerClip(clip, { head: 0, tail: 0.5 }, 0);
    expect(staggered.animators['tail']!.keyframes.length).toBeGreaterThan(0);
    expect(staggered.animators['tail']!.keyframes[0]!.time).toBeCloseTo(0.5, 5);
    expect(staggered.animators['head']!.keyframes[0]!.time).toBeCloseTo(0, 5);
    expect(() => staggerClip(clip, { head: Number.NaN })).toThrow(RangeError);
  });
});
