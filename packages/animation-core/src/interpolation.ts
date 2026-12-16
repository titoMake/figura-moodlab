/**
 * Numerische Interpolation fuer Keyframe-Interpolation.
 *
 * - linear:       klassische lineare Ueberblendung
 * - catmullrom:   zeitparametrisierte Catmull-Rom-Kubik (Hermite mit
 *                 finite-difference Tangenten) => C1-stetig ueber alle
 *                 inneren Keyframes (siehe Tests auf Smoothness).
 */

import type { Vec3 } from './types.js';

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

/**
 * Tangentenableitung (dp/dt) an einem Stuetzpunkt der Zeitachse.
 *
 * Zweiseitig im Inneren: (p_next - p_prev) / (t_next - t_prev);
 * einseitig an den Raendern. Dadurch benachbarte Segmente an gemeinsamen
 * Keyframes identische Tangenten verwenden => geglaettet (C1).
 */
function tangentStart(
  pPrev: number,
  p0: number,
  p1: number,
  tPrev: number,
  t0: number,
  t1: number,
  hasPrev: boolean,
): number {
  if (hasPrev) {
    const span = t1 - tPrev;
    if (span <= 0) return 0;
    return (p1 - pPrev) / span;
  }
  const span = t1 - t0;
  if (span <= 0) return 0;
  return (p1 - p0) / span;
}

function tangentEnd(
  p0: number,
  p1: number,
  pNext: number,
  t0: number,
  t1: number,
  tNext: number,
  hasNext: boolean,
): number {
  if (hasNext) {
    const span = tNext - t0;
    if (span <= 0) return 0;
    return (pNext - p0) / span;
  }
  const span = t1 - t0;
  if (span <= 0) return 0;
  return (p1 - p0) / span;
}

/**
 * Catmull-Rom-Wert eines Segments [t0, t1] zwischen p0 und p1 mit
 * Nachbarstuetzstellen (pPrev bei tPrev, pNext bei tNext fuer die Tangenten).
 */
function catmullRomComponent(
  pPrev: number,
  p0: number,
  p1: number,
  pNext: number,
  tPrev: number,
  t0: number,
  t1: number,
  tNext: number,
  time: number,
  hasPrev: boolean,
  hasNext: boolean,
): number {
  const h = t1 - t0;
  if (h <= 0) return p1;
  const s = (time - t0) / h;
  const m0 = tangentStart(pPrev, p0, p1, tPrev, t0, t1, hasPrev);
  const m1 = tangentEnd(p0, p1, pNext, t0, t1, tNext, hasNext);
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  return h00 * p0 + h10 * h * m0 + h01 * p1 + h11 * h * m1;
}

export interface SegmentContext {
  pPrev: Vec3;
  p0: Vec3;
  p1: Vec3;
  pNext: Vec3;
  tPrev: number;
  t0: number;
  t1: number;
  tNext: number;
  hasPrev: boolean;
  hasNext: boolean;
}

/** Catmull-Rom-Interpolation eines Segments in 3D. */
export function catmullRomVec3(ctx: SegmentContext, time: number): Vec3 {
  return {
    x: catmullRomComponent(
      ctx.pPrev.x, ctx.p0.x, ctx.p1.x, ctx.pNext.x,
      ctx.tPrev, ctx.t0, ctx.t1, ctx.tNext,
      time, ctx.hasPrev, ctx.hasNext,
    ),
    y: catmullRomComponent(
      ctx.pPrev.y, ctx.p0.y, ctx.p1.y, ctx.pNext.y,
      ctx.tPrev, ctx.t0, ctx.t1, ctx.tNext,
      time, ctx.hasPrev, ctx.hasNext,
    ),
    z: catmullRomComponent(
      ctx.pPrev.z, ctx.p0.z, ctx.p1.z, ctx.pNext.z,
      ctx.tPrev, ctx.t0, ctx.t1, ctx.tNext,
      time, ctx.hasPrev, ctx.hasNext,
    ),
  };
}

/** Lerp/Catmull-Rom nach Interpolationstyp. */
export function interpolateVec3(
  interpolation: 'linear' | 'catmullrom',
  ctx: SegmentContext,
  time: number,
): Vec3 {
  if (interpolation === 'catmullrom') {
    return catmullRomVec3(ctx, time);
  }
  const span = ctx.t1 - ctx.t0;
  const t = span <= 0 ? 1 : (time - ctx.t0) / span;
  return lerpVec3(ctx.p0, ctx.p1, t);
}
