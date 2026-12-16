/**
 * Orbit-Kamera (Yaw/Pitch/Distanz um ein Ziel) — Formeln 1:1 aus dem
 * verifizierten Standalone-Viewer (placeCamera/camState) uebernommen.
 */

import * as THREE from 'three';
import type { ViewerCameraState } from './types.js';

const D2R = Math.PI / 180;

export const DEFAULT_CAMERA: Readonly<ViewerCameraState> = Object.freeze({
  yaw: 25,
  pitch: 8,
  dist: 62,
  targetY: 15,
  targetZ: 0,
});

/** Pitch-Grenzen in Grad (wie im Standalone-Viewer: ±82). */
export const PITCH_LIMIT = 82;
/** Zoom-Distanz-Grenzen (wie im Standalone-Viewer: 18..140). */
export const DIST_LIMITS = Object.freeze({ min: 18, max: 140 });

/**
 * Orbit-Kamera mit zugehoeriger PerspectiveCamera (fov 30, near 0.5,
 * far 400 — identisch zum Standalone-Viewer).
 */
export class OrbitCamera {
  readonly camera: THREE.PerspectiveCamera;
  state: ViewerCameraState;

  constructor(initial: Partial<ViewerCameraState> = {}) {
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
    this.state = { ...DEFAULT_CAMERA, ...initial };
    this.place();
  }

  /** Kamera entlang Yaw/Pitch/Distanz um das Ziel positionieren. */
  place(): void {
    const { yaw, pitch, dist, targetY, targetZ } = this.state;
    const target = new THREE.Vector3(0, targetY, targetZ);
    const y = yaw * D2R;
    const p = pitch * D2R;
    this.camera.position.set(
      target.x + dist * Math.cos(p) * Math.sin(y),
      target.y + dist * Math.sin(p),
      target.z + dist * Math.cos(p) * Math.cos(y),
    );
    this.camera.lookAt(target);
  }

  apply(patch: Partial<ViewerCameraState>): void {
    Object.assign(this.state, patch);
    this.place();
  }

  setAspect(width: number, height: number): void {
    this.camera.aspect = height > 0 ? width / height : 1;
    this.camera.updateProjectionMatrix();
  }
}

export interface OrbitControlsHandle {
  dispose(): void;
}

export interface OrbitControlsOptions {
  /** Wird bei jeder Kameraaenderung aufgerufen (z. B. zum Neuzeichnen). */
  onChange?: () => void;
  /** Grad pro Pixel horizontal (Default 0.35 wie im Standalone-Viewer). */
  yawSpeed?: number;
  /** Grad pro Pixel vertikal (Default 0.28 wie im Standalone-Viewer). */
  pitchSpeed?: number;
}

/**
 * Pointer-Orbit fuer ein Canvas-Element: Drag = drehen, Mausrad = zoom.
 * Verhalten (Faktoren, Grenzen, Cursor, Pointer-Capture) uebernommen aus dem
 * Standalone-Viewer (Kamera-Orbit-Abschnitt).
 */
export function attachOrbitControls(
  canvas: HTMLCanvasElement,
  orbit: OrbitCamera,
  options: OrbitControlsOptions = {},
): OrbitControlsHandle {
  const yawSpeed = options.yawSpeed ?? 0.35;
  const pitchFactor = options.pitchSpeed ?? 0.28;
  const onChange = options.onChange ?? (() => {});
  let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;

  canvas.style.cursor = 'grab';
  canvas.style.touchAction = 'none';

  const onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, yaw: orbit.state.yaw, pitch: orbit.state.pitch };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* Pointer-Capture ist optional */
    }
    canvas.style.cursor = 'grabbing';
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    orbit.state.yaw = drag.yaw - dx * yawSpeed;
    orbit.state.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, drag.pitch + dy * pitchFactor));
    orbit.place();
    onChange();
  };

  const endDrag = (e: PointerEvent): void => {
    if (!drag) return;
    drag = null;
    canvas.style.cursor = 'grab';
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* egal */
    }
  };

  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const next = orbit.state.dist * (1 + e.deltaY * 0.0012);
    orbit.state.dist = Math.max(DIST_LIMITS.min, Math.min(DIST_LIMITS.max, next));
    orbit.place();
    onChange();
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return {
    dispose(): void {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', endDrag);
      canvas.removeEventListener('pointercancel', endDrag);
      canvas.removeEventListener('wheel', onWheel);
    },
  };
}
