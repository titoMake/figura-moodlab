/**
 * Prozedurale Preset-Generatoren (migriert aus der frueheren
 * MCP-Referenz-Implementierung `src/core/procedural.ts`, in BLOCKER 02
 * aufgeloest): ein Preset-Katalog plus Sampler, der einen Clip fuer die
 * gewaehlten Bones mit gleichmaessig abgetasteten Keyframes fuellt.
 *
 * Unterschied zu `generators.ts`: dort entstehen vollstaendige Clips pro
 * Bewegungsmuster; hier wird ein bestehender Clip aus einem Preset-Profil
 * (Kanal, Loop-Modus, Standard-Achse/-Amplitude) befuellt — die
 * Werkzeug-Oberflaeche des MCP-Servers bedient genau diesen Katalog.
 */

import { sortKeyframes } from './evaluate.js';
import {
  isChannel,
  vec3,
  type AnimationClip,
  type Channel,
  type Keyframe,
  type LoopMode,
  type Vec3,
} from './types.js';

export class ProceduralError extends Error {}

const CH_AXIS = { x: 0, y: 1, z: 2 } as const;

export interface ProceduralPreset {
  id: string;
  description: string;
  channel: Channel;
  loop: LoopMode;
  defaultAxis: 'x' | 'y' | 'z';
  defaultAmplitude: number;
}

export const PROCEDURAL_PRESETS: ProceduralPreset[] = [
  {
    id: 'loop_rotate',
    description: 'Vollstaendige Drehung um eine Achse ueber die gesamte Dauer (perfekter Loop).',
    channel: 'rotation',
    loop: 'loop',
    defaultAxis: 'y',
    defaultAmplitude: 360,
  },
  {
    id: 'sway',
    description: 'Sinusfoermiges Schwenken einer Rotation um 0 mit (Loop).',
    channel: 'rotation',
    loop: 'loop',
    defaultAxis: 'z',
    defaultAmplitude: 15,
  },
  {
    id: 'bounce',
    description: 'Huepfende Position auf der gewaehlten Achse (Loop).',
    channel: 'position',
    loop: 'loop',
    defaultAxis: 'y',
    defaultAmplitude: 2,
  },
  {
    id: 'pulse_scale',
    description: 'Pulsierende Skalierung um 1.0 auf allen Achsen (Loop).',
    channel: 'scale',
    loop: 'loop',
    defaultAxis: 'x',
    defaultAmplitude: 0.1,
  },
  {
    id: 'wave',
    description: 'Rotationswelle mit Phasenversatz pro Bone (Loop).',
    channel: 'rotation',
    loop: 'loop',
    defaultAxis: 'x',
    defaultAmplitude: 25,
  },
];

export interface ProceduralInput {
  preset: string;
  bones: Array<{ uuid: string; name?: string }>;
  duration: number;
  amplitude: number;
  axis: 'x' | 'y' | 'z';
  fps: number;
  /** UUID-Generator fuer die erzeugten Keyframes. */
  newId: () => string;
}

function sampleValue(preset: ProceduralPreset, t: number, input: ProceduralInput, phase: number): Vec3 {
  const w = (2 * Math.PI * t) / input.duration + phase;
  const s = Math.sin(w);
  if (preset.id === 'loop_rotate') {
    const v = (w / (2 * Math.PI)) * input.amplitude;
    return vec3(
      input.axis === 'x' ? v : 0,
      input.axis === 'y' ? v : 0,
      input.axis === 'z' ? v : 0,
    );
  }
  if (preset.id === 'pulse_scale') {
    const v = 1 + input.amplitude * s;
    return vec3(v, v, v);
  }
  const axisValue = (preset.id === 'bounce' ? Math.abs(s) : s) * input.amplitude;
  return vec3(
    input.axis === 'x' ? axisValue : 0,
    input.axis === 'y' ? axisValue : 0,
    input.axis === 'z' ? axisValue : 0,
  );
}

/**
 * Befuellt einen Clip prozedural: fuer jedes angegebene Bone entsteht eine
 * gleichmaessige Abtastung (fps-begrenzt) des Preset-Profils; die
 * Keyframes des Bones werden ersetzt, der Clip-Loop-Modus folgt dem Preset.
 */
export function generateProcedural(clip: AnimationClip, input: ProceduralInput): AnimationClip {
  const preset = PROCEDURAL_PRESETS.find((p) => p.id === input.preset);
  if (!preset) {
    throw new ProceduralError(
      `Unbekanntes Preset '${input.preset}'. Bekannt: ${PROCEDURAL_PRESETS.map((p) => p.id).join(', ')}.`,
    );
  }
  if (input.bones.length === 0) {
    throw new ProceduralError('Mindestens ein Bone ist erforderlich.');
  }
  if (!Number.isFinite(input.duration) || input.duration <= 0) {
    throw new ProceduralError('duration muss > 0 sein.');
  }
  if (!Number.isFinite(input.amplitude)) {
    throw new ProceduralError('amplitude muss endlich sein.');
  }
  if (!isChannel(preset.channel)) {
    throw new ProceduralError(`Preset '${preset.id}' hat ungueltigen channel '${preset.channel}'.`);
  }
  const fps = Math.min(60, Math.max(1, input.fps));
  const steps = Math.min(300, Math.max(2, Math.round(input.duration * fps)));

  const next = JSON.parse(JSON.stringify(clip)) as AnimationClip;
  next.loop = preset.loop;

  input.bones.forEach((bone, boneIndex) => {
    const phase = preset.id === 'wave' ? (boneIndex * Math.PI) / 4 : 0;
    const existing = next.animators[bone.uuid];
    const animator = existing ?? {
      name: bone.name ?? bone.uuid,
      type: 'bone' as const,
      rotation_global: false,
      quaternion_interpolation: false,
      keyframes: [] as Keyframe[],
    };
    const keyframes: Keyframe[] = [];
    const axis = input.axis ?? preset.defaultAxis;
    const sampleInput: ProceduralInput = { ...input, axis };
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * input.duration;
      keyframes.push({
        uuid: input.newId(),
        channel: preset.channel,
        time: Number(t.toFixed(6)),
        data_points: [sampleValue(preset, t, sampleInput, phase)],
        interpolation: 'linear',
        color: -1,
      });
    }
    animator.keyframes = sortKeyframes(keyframes);
    next.animators[bone.uuid] = animator;
  });
  return next;
}
