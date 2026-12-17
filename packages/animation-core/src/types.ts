/**
 * Kern-Datentypen des Animationsmodells.
 *
 * Ausrichtung am .bbmodel-Feldformat:
 *  - AnimationClip.animators wird pro Bone-UUID gefuehrt
 *  - Keyframes tragen Felder "channel", "time", "data_points[{x,y,z}]",
 *    "interpolation", "color" und "uuid"
 *
 * Reines Modell: keine UI-, DOM- oder Blockbench-Abhaengigkeiten.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type Channel = 'rotation' | 'position' | 'scale';

export const CHANNELS: readonly Channel[] = ['rotation', 'position', 'scale'] as const;

export type Interpolation = 'linear' | 'catmullrom';

export const INTERPOLATIONS: readonly Interpolation[] = ['linear', 'catmullrom'] as const;

/** Loop-Modi analog zum .bbmodel-Feld "loop" (Blockbench: once | loop | hold). */
export type LoopMode = 'once' | 'loop' | 'hold';

export const LOOP_MODES: readonly LoopMode[] = ['once', 'loop', 'hold'] as const;

/** Ein Keyframe im .bbmodel-Feldformat. */
export interface Keyframe {
  /** channel + time + data_points[{x,y,z}] + interpolation + color + uuid */
  uuid: string;
  time: number;
  channel: Channel;
  /** In .bbmodel regulaer genau ein Datenpunkt; mehrere werden toleriert. */
  data_points: Vec3[];
  interpolation: Interpolation;
  /** Blockbench Keyframe-Farbmarker (-1 = keine Farbe). */
  color: number;
}

export interface Animator {
  /** Blockbench-Bone-Name (Anzeige); die Zuordnung zum Bone ist der Schluessel. */
  name: string;
  type: 'bone';
  rotation_global: boolean;
  quaternion_interpolation: boolean;
  keyframes: Keyframe[];
}

/** Animationsclip; animators pro Bone-UUID (Schluessel = Bone-UUID). */
export interface AnimationClip {
  uuid: string;
  name: string;
  length: number;
  loop: LoopMode;
  override: boolean;
  snapping: number;
  animators: Record<string, Animator>;
}

export interface DocumentMeta {
  format_version: string;
  model_format: string;
  name?: string;
}

export interface AnimationDocument {
  meta: DocumentMeta;
  clips: AnimationClip[];
}

/** Auswertungsergebnis pro Bone: nur vorhandene Kanaele. */
export interface PoseChannelSet {
  rotation?: Vec3;
  position?: Vec3;
  scale?: Vec3;
}

/** Pose zum Zeitpunkt t: Schluessel = Bone-UUID. */
export type Pose = Record<string, PoseChannelSet>;

export const DEFAULT_META: DocumentMeta = {
  format_version: '5.0',
  model_format: 'figura',
};

/** Keyframe-Eingabe fuer Edit-Operationen (uuid/time optional). */
export interface KeyframeInput {
  uuid?: string;
  time: number;
  channel: Channel;
  data_points: Vec3[];
  interpolation?: Interpolation;
  color?: number;
}

export function vec3(x: number, y: number, z: number): Vec3 {
  return { x, y, z };
}

export function cloneVec3(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

export function isFiniteVec3(v: unknown): v is Vec3 {
  if (typeof v !== 'object' || v === null) return false;
  const c = v as Record<string, unknown>;
  return (
    typeof c.x === 'number' &&
    typeof c.y === 'number' &&
    typeof c.z === 'number' &&
    Number.isFinite(c.x) &&
    Number.isFinite(c.y) &&
    Number.isFinite(c.z)
  );
}

export function isChannel(value: unknown): value is Channel {
  return value === 'rotation' || value === 'position' || value === 'scale';
}

export function isInterpolation(value: unknown): value is Interpolation {
  return value === 'linear' || value === 'catmullrom';
}

export function isLoopMode(value: unknown): value is LoopMode {
  return value === 'once' || value === 'loop' || value === 'hold';
}
