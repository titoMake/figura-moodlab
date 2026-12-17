/**
 * Prozedurale Generatoren fuer hauefige Mood-/Idle-Bewegungen.
 *
 * Alle Generatoren liefern vollstaendige AnimationClip-Objekte im
 * .bbmodel-kompatiblen Format (animators pro Bone-UUID, Keyframes mit
 * channel/time/data_points/interpolation/color/uuid).
 *
 * Enthalten: Atmung, Wippen, Kopfnicken, Kopfschuetteln, Winken, Zittern,
 * Blinzeln, Idle (Kombination), Sekundaerbewegung, symmetrisch (Spiegelung)
 * und zeitversetzt (Versatz pro Bone).
 */

import { sortKeyframes } from './evaluate.js';
import {
  vec3,
  type AnimationClip,
  type Animator,
  type Channel,
  type Interpolation,
  type Keyframe,
  type LoopMode,
  type Vec3,
} from './types.js';
import { createUuidFactory, randomUuid, type UuidFactory } from './uuid.js';

export interface GeneratorBaseOptions {
  /** Bone-UUID, die animiert wird. */
  boneUuid: string;
  /** Anzeigename des Bones (Blockbench-Feld). */
  boneName?: string;
  /** Clip-Dauer in Sekunden. */
  duration?: number;
  /** Clip-Name. */
  name?: string;
  /** Loop-Modus (Default 'loop'). */
  loop?: LoopMode;
  /** Deterministische UUIDs (fuer Tests); Default zufaellig. */
  seed?: string | number;
  /** Blockbench-Snapping (Default 24 = 24 fps Raster). */
  snapping?: number;
}

interface InternalOptions {
  boneUuid: string;
  boneName: string;
  duration: number;
  name: string;
  loop: LoopMode;
  uuid: UuidFactory;
  snapping: number;
}

function resolveOptions(options: GeneratorBaseOptions, defaultName: string, defaultDuration: number): InternalOptions {
  const duration = options.duration ?? defaultDuration;
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new RangeError(`duration muss endlich und > 0 sein, empfangen: ${String(duration)}`);
  }
  return {
    boneUuid: options.boneUuid,
    boneName: options.boneName ?? options.boneUuid,
    duration,
    name: options.name ?? defaultName,
    loop: options.loop ?? 'loop',
    uuid: options.seed !== undefined ? createUuidFactory(options.seed) : randomUuid,
    snapping: options.snapping ?? 24,
  };
}

function mkKeyframe(
  internal: InternalOptions,
  time: number,
  channel: Channel,
  point: Vec3,
  interpolation: Interpolation,
): Keyframe {
  return {
    uuid: internal.uuid(),
    time,
    channel,
    data_points: [point],
    interpolation,
    color: -1,
  };
}

function makeClip(internal: InternalOptions, animators: Record<string, Animator>): AnimationClip {
  return {
    uuid: internal.uuid(),
    name: internal.name,
    length: internal.duration,
    loop: internal.loop,
    override: false,
    snapping: internal.snapping,
    animators,
  };
}

function animatorFrom(internal: InternalOptions, keyframes: Keyframe[]): Animator {
  return {
    name: internal.boneName,
    type: 'bone',
    rotation_global: false,
    quaternion_interpolation: false,
    keyframes: sortKeyframes(keyframes),
  };
}

/**
 * Sinus-Sample-Liste ueber einen vollen Zyklus (Start = Ende => loop-glaettet).
 *
 * `center` ist der Ruhewert des Kanals: Position/Rotation pendeln um 0,
 * der Skalierungs-Kanal pendelt in .bbmodel/Figura um 1 (Multiplikator zur
 * Ruheskala — siehe generateEyelidBlink mit vec3(1, open, 1)).
 */
function sineSamples(internal: InternalOptions, channel: Channel, amplitude: Vec3, samples: number, center: Vec3 = vec3(0, 0, 0)): Keyframe[] {
  const out: Keyframe[] = [];
  for (let i = 0; i < samples; i += 1) {
    const t = (i / samples) * internal.duration;
    const phase = (i / samples) * Math.PI * 2;
    out.push(
      mkKeyframe(
        internal,
        t,
        channel,
        vec3(
          center.x + amplitude.x * Math.sin(phase),
          center.y + amplitude.y * Math.sin(phase),
          center.z + amplitude.z * Math.sin(phase),
        ),
        'catmullrom',
      ),
    );
  }
  return out;
}

export interface BreathingOptions extends GeneratorBaseOptions {
  /** Auslenkung in Position (z = Brust vor/zurueck). */
  positionAmplitude?: number;
  /** Auslenkung der Skalierung (um den Ruhe-Multiplikator 1.0). */
  scaleAmplitude?: number;
  /** Samples pro Atemzyklus (Default 12). */
  samples?: number;
}

/** Atmung: sanfte sinusfoermige Positions-/Skalierungsbewegung. */
export function generateBreathing(options: BreathingOptions): AnimationClip {
  const internal = resolveOptions(options, 'breathing', 4);
  const posAmp = options.positionAmplitude ?? 0.25;
  const scaleAmp = options.scaleAmplitude ?? 0.015;
  const samples = Math.max(4, options.samples ?? 12);
  const keyframes = [
    ...sineSamples(internal, 'position', vec3(0, posAmp * 0.4, posAmp), samples),
    ...sineSamples(internal, 'scale', vec3(scaleAmp, scaleAmp, scaleAmp), samples, vec3(1, 1, 1)),
  ];
  return makeClip(internal, { [internal.boneUuid]: animatorFrom(internal, keyframes) });
}

export interface BobbingOptions extends GeneratorBaseOptions {
  /** Hoehen-Auslenkung (Wippen). */
  amplitude?: number;
  /** Mitgefuerte Rotation (Grad). */
  rotationAmplitude?: number;
  samples?: number;
}

/**
 * Wippen: vertikales Auf/Ab (position.y) mit schwacher Rotationsbewegung —
 * typische "idle bounce"-Grundschwingung.
 */
export function generateBobbing(options: BobbingOptions): AnimationClip {
  const internal = resolveOptions(options, 'bobbing', 2);
  const amp = options.amplitude ?? 0.5;
  const rotAmp = options.rotationAmplitude ?? 2;
  const samples = Math.max(4, options.samples ?? 10);
  const keyframes: Keyframe[] = [];
  for (let i = 0; i < samples; i += 1) {
    const t = (i / samples) * internal.duration;
    const phase = (i / samples) * Math.PI * 2;
    keyframes.push(
      mkKeyframe(internal, t, 'position', vec3(0, amp * Math.sin(phase), 0), 'catmullrom'),
      mkKeyframe(internal, t, 'rotation', vec3(rotAmp * Math.sin(phase), 0, 0), 'catmullrom'),
    );
  }
  return makeClip(internal, { [internal.boneUuid]: animatorFrom(internal, keyframes) });
}

export interface NoddingOptions extends GeneratorBaseOptions {
  /** Nicken-Amplitude (Grad, rotation.x). */
  amplitude?: number;
  /** Anzahl Nicks ueber die Dauer (Default 1). */
  repeats?: number;
}

/** Kopfnicken: rotation.x mit Down/Up/Terug-Schwingung pro Wiederholung. */
export function generateNodding(options: NoddingOptions): AnimationClip {
  const internal = resolveOptions(options, 'head_nod', 1.2);
  const amp = options.amplitude ?? 12;
  const repeats = Math.max(1, Math.floor(options.repeats ?? 1));
  const keyframes: Keyframe[] = [];
  const rep = internal.duration / repeats;
  for (let r = 0; r < repeats; r += 1) {
    const base = r * rep;
    keyframes.push(
      mkKeyframe(internal, base, 'rotation', vec3(0, 0, 0), 'catmullrom'),
      mkKeyframe(internal, base + rep * 0.3, 'rotation', vec3(amp, 0, 0), 'catmullrom'),
      mkKeyframe(internal, base + rep * 0.55, 'rotation', vec3(0, 0, 0), 'catmullrom'),
      mkKeyframe(internal, base + rep * 0.8, 'rotation', vec3(-amp * 0.25, 0, 0), 'catmullrom'),
    );
  }
  keyframes.push(mkKeyframe(internal, internal.duration, 'rotation', vec3(0, 0, 0), 'catmullrom'));
  return makeClip(internal, { [internal.boneUuid]: animatorFrom(internal, keyframes) });
}

export interface HeadShakeOptions extends GeneratorBaseOptions {
  /** Schuettel-Amplitude (Grad, rotation.y). */
  amplitude?: number;
  /** Anhaltende Wiederholungen (Default 2). */
  repeats?: number;
}

/** Kopfschuetteln: alternierendes rotation.y ueber mehrere Halbzyklen. */
export function generateHeadShake(options: HeadShakeOptions): AnimationClip {
  const internal = resolveOptions(options, 'head_shake', 1.6);
  const amp = options.amplitude ?? 18;
  const repeats = Math.max(1, Math.floor(options.repeats ?? 2));
  const keyframes: Keyframe[] = [];
  const half = internal.duration / (repeats * 2);
  keyframes.push(mkKeyframe(internal, 0, 'rotation', vec3(0, 0, 0), 'catmullrom'));
  for (let h = 0; h < repeats * 2; h += 1) {
    const sign = h % 2 === 0 ? 1 : -1;
    keyframes.push(mkKeyframe(internal, half * (h + 0.5), 'rotation', vec3(0, sign * amp, 0), 'catmullrom'));
  }
  keyframes.push(mkKeyframe(internal, internal.duration, 'rotation', vec3(0, 0, 0), 'catmullrom'));
  return makeClip(internal, { [internal.boneUuid]: animatorFrom(internal, keyframes) });
}

export interface WavingOptions extends GeneratorBaseOptions {
  /** Arm-Auslenkung (Grad, rotation.z). */
  amplitude?: number;
  /** Anzahl Schwenks ueber die Dauer (Default 3). */
  swings?: number;
  /** Ruheauslenkung des Arms (Grad). */
  baseAngle?: number;
}

/** Winken: kontrollierte rotation.z-Schwingung mit leichtem Vor-/Zurueck. */
export function generateWaving(options: WavingOptions): AnimationClip {
  const internal = resolveOptions(options, 'wave', 1.8);
  const amp = options.amplitude ?? 35;
  const swings = Math.max(1, Math.floor(options.swings ?? 3));
  const base = options.baseAngle ?? 20;
  const keyframes: Keyframe[] = [];
  const samples = swings * 4 + 1;
  for (let i = 0; i < samples; i += 1) {
    const ratio = i / (samples - 1);
    const t = ratio * internal.duration;
    const easeIn = Math.min(1, ratio * 2 / 0.4);
    const wave = Math.sin(ratio * Math.PI * 2 * swings);
    keyframes.push(
      mkKeyframe(internal, t, 'rotation', vec3(0, 0, base * easeIn + amp * wave), 'catmullrom'),
    );
  }
  return makeClip(internal, { [internal.boneUuid]: animatorFrom(internal, keyframes) });
}

export interface TremblingOptions extends GeneratorBaseOptions {
  /** Zittern-Amplitude (Grad/Unite). */
  amplitude?: number;
  /** Zitternfrequenz (Hz, Default 12). */
  frequency?: number;
  /** Abklingender Rauschfaktor (0..1, Default 0 = konstant). */
  decay?: number;
}

/**
 * Zittern: dichte pseudozufaellige Keyframes (deterministisch ueber seed);
 * Start und Ende sind ruhig (0), damit Clips sauber andocken.
 */
export function generateTrembling(options: TremblingOptions): AnimationClip {
  const internal = resolveOptions(options, 'tremble', 1.5);
  const amp = options.amplitude ?? 3;
  const frequency = Math.max(1, options.frequency ?? 12);
  const decay = options.decay ?? 0;
  const lcgSeed = (options.seed ?? 'tremble').toString().split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) || 1;
  let lcg = lcgSeed;
  const noise = (): number => {
    lcg = (Math.imul(lcg, 1664525) + 1013904223) >>> 0;
    return (lcg / 0xffffffff) * 2 - 1;
  };
  const count = Math.max(2, Math.ceil(internal.duration * frequency));
  const keyframes: Keyframe[] = [mkKeyframe(internal, 0, 'rotation', vec3(0, 0, 0), 'linear')];
  for (let i = 1; i < count; i += 1) {
    const t = (i / count) * internal.duration;
    const damping = decay > 0 ? 1 - decay * (i / (count - 1)) : 1;
    keyframes.push(
      mkKeyframe(
        internal,
        t,
        'rotation',
        vec3(amp * damping * noise(), amp * damping * noise(), amp * damping * noise()),
        'linear',
      ),
    );
  }
  keyframes.push(mkKeyframe(internal, internal.duration, 'rotation', vec3(0, 0, 0), 'linear'));
  return makeClip(internal, { [internal.boneUuid]: animatorFrom(internal, keyframes) });
}

export interface BlinkOptions extends GeneratorBaseOptions {
  /** Offener Zustand (scale.y). */
  open?: number;
  /** Geschlossener Zustand (scale.y). */
  closed?: number;
}

/**
 * Blinzeln: Skalierungs-Down/Up (scale.y) ueber kurze Dauer (Default 0.35 s)
 * im Format eines Lids-Blink-Clips.
 */
export function generateBlink(options: BlinkOptions): AnimationClip {
  const internal = resolveOptions({ ...options, loop: options.loop ?? 'once' }, 'blink', 0.35);
  const open = options.open ?? 1;
  const closed = options.closed ?? 0.05;
  const d = internal.duration;
  const keyframes = [
    mkKeyframe(internal, 0, 'scale', vec3(1, open, 1), 'linear'),
    mkKeyframe(internal, d * 0.25, 'scale', vec3(1, closed, 1), 'linear'),
    mkKeyframe(internal, d * 0.55, 'scale', vec3(1, closed, 1), 'linear'),
    mkKeyframe(internal, d, 'scale', vec3(1, open, 1), 'linear'),
  ];
  return makeClip(internal, { [internal.boneUuid]: animatorFrom(internal, keyframes) });
}

export interface IdleOptions extends GeneratorBaseOptions {
  /** Torso/Chest-Bone fuer die Atmung. */
  chestBone: string;
  /** Taille/Root-Bone fuer das Wippen. */
  waistBone: string;
  /** Optionaler Kopf-Bone fuer Mikrobewegung. */
  headBone?: string;
  /** Kopf-Nick-Amplitude fuer die Mikrobewegung (Default 1.5). */
  headAmplitude?: number;
}

/**
 * Idle: Kombination aus Atmung (Chest), Wippen (Waist) und optionaler
 * Kopf-Mikrobewegung in einem Clip mit mehreren animators.
 */
export function generateIdle(options: IdleOptions): AnimationClip {
  const internal = resolveOptions(options, 'idle', 8);
  const clips = [
    generateBreathing({ boneUuid: options.chestBone, boneName: 'Chest', duration: internal.duration, seed: options.seed ?? 'idle-breath', name: 'idle-breath' }),
    generateBobbing({ boneUuid: options.waistBone, boneName: 'Waist', duration: internal.duration, amplitude: 0.25, rotationAmplitude: 1, seed: options.seed ?? 'idle-bob', name: 'idle-bob' }),
  ];
  if (options.headBone) {
    clips.push(
      generateNodding({
        boneUuid: options.headBone,
        boneName: 'Head',
        duration: internal.duration,
        amplitude: options.headAmplitude ?? 1.5,
        repeats: 2,
        seed: options.seed ?? 'idle-head',
        name: 'idle-head',
      }),
    );
  }
  return makeClip(internal, mergeAnimators(internal, clips));
}

function mergeAnimators(internal: InternalOptions, clips: AnimationClip[]): Record<string, Animator> {
  const merged: Record<string, Animator> = {};
  for (const clip of clips) {
    for (const [bone, animator] of Object.entries(clip.animators)) {
      const existing = merged[bone];
      if (!existing) {
        merged[bone] = { ...animator, keyframes: [...animator.keyframes] };
      } else {
        existing.keyframes = sortKeyframes([...existing.keyframes, ...animator.keyframes]);
      }
    }
  }
  void internal;
  return merged;
}

export interface SecondaryMotionOptions {
  /** Ziel-Bone der Folgebewegung. */
  boneUuid: string;
  boneName?: string;
  /** Antreibender Clip (Treiber). */
  source: AnimationClip;
  /** Bone im Quell-Clip (Default: erster animator). */
  sourceBone?: string;
  /** Kanal, der gefolgt wird (Default 'rotation'). */
  channel?: Channel;
  /** Verzoegerung in Sekunden (Default 0.12). */
  delay?: number;
  /** Daempfung 0..1 (Default 0.45). */
  damping?: number;
  /** Verlaengerung ueber die Quell-Dauer (Default = 2 * delay). */
  overshoot?: number;
  name?: string;
  seed?: string | number;
  loop?: LoopMode;
}

/**
 * Sekundaerbewegung (Folgebewegung): zeitlich verzweigte, geduempfte Kopie
 * einer Treiber-Bewegung auf einem Kind-Bone inkl. leichem Ausschwingen.
 */
export function generateSecondaryMotion(options: SecondaryMotionOptions): AnimationClip {
  const internal = resolveOptions(
    { boneUuid: options.boneUuid, boneName: options.boneName, duration: (options.source.length > 0 ? options.source.length : 1) + (options.overshoot ?? (options.delay ?? 0.12) * 2), name: options.name ?? 'secondary_motion', seed: options.seed, loop: options.loop },
    'secondary_motion',
    1,
  );
  const delay = options.delay ?? 0.12;
  const damping = options.damping ?? 0.45;
  const channel: Channel = options.channel ?? 'rotation';
  const bone = options.sourceBone ?? Object.keys(options.source.animators)[0];
  if (!bone) {
    throw new RangeError('source-Clip hat keine animators');
  }
  const driver = options.source.animators[bone];
  if (!driver) {
    throw new RangeError(`source-Clip hat keinen animator fuer Bone ${bone}`);
  }
  const driverKfs = sortKeyframes(driver.keyframes.filter((kf) => kf.channel === channel));
  const keyframes: Keyframe[] = [mkKeyframe(internal, 0, channel, vec3(0, 0, 0), 'catmullrom')];
  for (const kf of driverKfs) {
    const p = kf.data_points[0] ?? vec3(0, 0, 0);
    keyframes.push(
      mkKeyframe(
        internal,
        kf.time + delay,
        channel,
        vec3(p.x * damping, p.y * damping, p.z * damping),
        'catmullrom',
      ),
    );
  }
  // Leichtes Ausschwingen: letzter Wert wird weiter abgebremst.
  const lastTime = driverKfs.length > 0 ? driverKfs[driverKfs.length - 1]!.time + delay : delay;
  const lastP = driverKfs.length > 0 ? (driverKfs[driverKfs.length - 1]!.data_points[0] ?? vec3(0, 0, 0)) : vec3(0, 0, 0);
  keyframes.push(
    mkKeyframe(internal, lastTime + delay * 0.5, channel, vec3(lastP.x * damping * 0.25, lastP.y * damping * 0.25, lastP.z * damping * 0.25), 'catmullrom'),
    mkKeyframe(internal, internal.duration, channel, vec3(0, 0, 0), 'catmullrom'),
  );
  return makeClip(internal, { [internal.boneUuid]: animatorFrom(internal, keyframes) });
}

/** Spiegelt einen Datenpunkt ueber die YZ-Ebene (x -> -x; Rotation axial: y/z -> -y/-z). */
export function mirrorPoint(point: Vec3, channel: Channel): Vec3 {
  if (channel === 'position') return vec3(-point.x, point.y, point.z);
  if (channel === 'rotation') return vec3(point.x, -point.y, -point.z);
  return vec3(point.x, point.y, point.z);
}

export interface SymmetricPair {
  left: string;
  right: string;
}

export interface SymmetricOptions {
  /** Neuer Name (Default: Name + '_symmetric'). */
  name?: string;
  /** Nur diese Kanaele spiegeln (Default alle, die vorhanden sind). */
  channels?: Channel[];
  /** true: beide Seiten werden aneinander angeglichen (Default true). */
  bidirectional?: boolean;
  seed?: string | number;
}

/**
 * Symmetrisch: erzeugt aus einem Clip einen Clip, in dem Paare (links/rechts)
 * gespiegelte Keyframes tragen. Ohne `pairs` wird jeder Bone zu sich selbst
 * gespiegelt (nur Konstanz-Testzweck) — sinnvoll immer mit Paaren nutzen.
 */
export function makeSymmetric(clip: AnimationClip, pairs: readonly SymmetricPair[], options: SymmetricOptions = {}): AnimationClip {
  const uuid = options.seed !== undefined ? createUuidFactory(options.seed) : randomUuid;
  const channels = options.channels ?? (['rotation', 'position', 'scale'] as Channel[]);
  const bidirectional = options.bidirectional ?? true;
  const animators: Record<string, Animator> = {};
  for (const [bone, animator] of Object.entries(clip.animators)) {
    animators[bone] = { ...animator, keyframes: animator.keyframes.map((kf) => ({ ...kf, data_points: kf.data_points.map((p) => ({ ...p })) })) };
  }
  const mirrorSide = (from: string, to: string): void => {
    const src = animators[from];
    if (!src) return;
    const dst: Animator = animators[to] ?? {
      name: to,
      type: 'bone',
      rotation_global: false,
      quaternion_interpolation: false,
      keyframes: [],
    };
    for (const channel of channels) {
      const mirrored = src.keyframes
        .filter((kf) => kf.channel === channel)
        .map((kf) => ({
          ...kf,
          uuid: uuid(),
          data_points: kf.data_points.map((p) => mirrorPoint(p, channel)),
        }));
      dst.keyframes = sortKeyframes([
        ...dst.keyframes.filter((kf) => kf.channel !== channel),
        ...mirrored,
      ]);
    }
    animators[to] = dst;
  };
  for (const pair of pairs) {
    mirrorSide(pair.left, pair.right);
    if (bidirectional) {
      mirrorSide(pair.right, pair.left);
    }
  }
  return {
    uuid: uuid(),
    name: options.name ?? `${clip.name}_symmetric`,
    length: clip.length,
    loop: clip.loop,
    override: clip.override,
    snapping: clip.snapping,
    animators,
  };
}

/**
 * Zeitversetzt: verschiebt alle Keyframes eines Clips um `offset` Sekunden
 * und verlaengert den Clip ggf. auf die spaeteste Keyframe-Zeit.
 */
export function offsetClip(clip: AnimationClip, offset: number, name?: string): AnimationClip {
  if (!Number.isFinite(offset)) throw new RangeError(`offset muss endlich sein, empfangen: ${String(offset)}`);
  let maxTime = 0;
  const animators: Record<string, Animator> = {};
  for (const [bone, animator] of Object.entries(clip.animators)) {
    const keyframes = animator.keyframes.map((kf) => ({ ...kf, time: kf.time + offset }));
    keyframes.forEach((kf) => {
      maxTime = Math.max(maxTime, kf.time);
    });
    animators[bone] = { ...animator, keyframes: sortKeyframes(keyframes) };
  }
  return {
    ...clip,
    name: name ?? clip.name,
    length: Math.max(clip.length, maxTime),
    animators,
  };
}

export interface StaggerOptions {
  name?: string;
  seed?: string | number;
}

/**
 * Zeitversetzt (pro Bone): unterschiedlicher Startversatz je Bone —
 * typische "nacheinander folgende" Bewegungskaskade.
 */
export function staggerClip(
  clip: AnimationClip,
  perBoneDelay: Readonly<Record<string, number>>,
  fallbackDelay = 0,
  options: StaggerOptions = {},
): AnimationClip {
  let maxTime = 0;
  const animators: Record<string, Animator> = {};
  for (const [bone, animator] of Object.entries(clip.animators)) {
    const delay = perBoneDelay[bone] ?? fallbackDelay;
    if (!Number.isFinite(delay)) throw new RangeError(`Delay fuer Bone ${bone} ist nicht endlich`);
    const keyframes = animator.keyframes.map((kf) => ({ ...kf, time: kf.time + delay }));
    keyframes.forEach((kf) => {
      maxTime = Math.max(maxTime, kf.time);
    });
    animators[bone] = { ...animator, keyframes: sortKeyframes(keyframes) };
  }
  return {
    ...clip,
    name: options.name ?? clip.name,
    length: Math.max(clip.length, maxTime),
    animators,
  };
}
