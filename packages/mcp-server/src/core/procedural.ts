/**
 * Prozedurale Animationsgeneratoren (Referenz-Implementierung, Teil des
 * `AnimationCoreScope` ueber `src/bridge.ts`).
 */

import type {
  Animation,
  ProceduralInput,
  ProceduralPreset,
  Value3,
} from '../contracts/index.js';

export class ProceduralError extends Error {}

const CH_AXIS = { x: 0, y: 1, z: 2 } as const;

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

function sampleValue(preset: ProceduralPreset, t: number, input: ProceduralInput, phase: number): Value3 {
  const w = (2 * Math.PI * t) / input.duration + phase;
  const s = Math.sin(w);
  if (preset.id === 'loop_rotate') {
    const v = (w / (2 * Math.PI)) * input.amplitude;
    const out: Value3 = [0, 0, 0];
    out[CH_AXIS[input.axis]] = v;
    return out;
  }
  if (preset.id === 'pulse_scale') {
    const v = 1 + input.amplitude * s;
    return [v, v, v];
  }
  if (preset.id === 'bounce') {
    const out: Value3 = [0, 0, 0];
    out[CH_AXIS[input.axis]] = Math.abs(s) * input.amplitude;
    return out;
  }
  const out: Value3 = [0, 0, 0];
  out[CH_AXIS[input.axis]] = s * input.amplitude;
  return out;
}

/** Erzeugt einen Sampler-Rahmen mit `fps` Abtastung ueber die Dauer. */
export function generateProcedural(anim: Animation, input: ProceduralInput): Animation {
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
  const fps = Math.min(60, Math.max(1, input.fps));
  const steps = Math.min(300, Math.max(2, Math.round(input.duration * fps)));

  const next: Animation = JSON.parse(JSON.stringify(anim)) as Animation;
  next.loop = preset.loop;

  input.bones.forEach((bone, boneIndex) => {
    const phase = preset.id === 'wave' ? (boneIndex * Math.PI) / 4 : 0;
    const animator = (next.animators[bone.uuid] ??= {
      boneUuid: bone.uuid,
      boneName: bone.name,
      keyframes: [],
    });
    animator.keyframes = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * input.duration;
      animator.keyframes.push({
        id: input.newId(),
        channel: preset.channel,
        time: Number(t.toFixed(6)),
        value: sampleValue(preset, t, input, phase),
        interpolation: 'linear',
      });
    }
  });
  return next;
}
