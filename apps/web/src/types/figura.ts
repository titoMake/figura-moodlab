/**
 * Figura model/animation shapes as they appear in
 * packages/figura-format/data/source-model.json (Blockbench/figura exports).
 * Values are kept as strings where the source format keeps them as strings,
 * so exported .json files stay byte-faithful to the source model.
 */

export interface FiguraDataPoint {
  x: string;
  y: string;
  z: string;
  w?: string;
}

export interface FiguraKeyframe {
  channel: string;
  data_points: FiguraDataPoint[];
  time: number;
  interpolation: string;
  uuid?: string;
  color?: number;
}

export interface FiguraBoneAnimator {
  name: string;
  type: string;
  keyframes?: FiguraKeyframe[];
  [extra: string]: unknown;
}

export interface FiguraAnimation {
  uuid: string;
  name: string;
  loop: 'loop' | 'once' | 'hold';
  override: boolean;
  length: number;
  snapping: number;
  group_name: string;
  scope: number;
  animators: Record<string, FiguraBoneAnimator>;
  [extra: string]: unknown;
}

export interface TimelineBoneRow {
  bone: string;
  channels: string[];
  keyframes: FiguraKeyframe[];
}
