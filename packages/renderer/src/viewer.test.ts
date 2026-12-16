/**
 * Bootstrap-Tests fuer createMoodlabViewer.
 *
 * Ehrliche Abdeckungsgrenze: Szene, Hierarchie, Geometrie, Pose-Anwendung,
 * Kamera-Mathematik und Raycast-Selektion laufen mit ECHTEM Three.js (ohne
 * Mocks); nur der finale Rasterisierer (THREE.WebGLRenderer braucht Browser-
 * GPU) wird ersetzt, Texture-Bild-Loading ueber DOM und Pointer-/Wheel-
 * Ereignisse werden nicht ausgefuehrt. Browser-Rendering bleibt manueller
 * Nachtest (dokumentiert in README "Testabdeckung").
 */

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { evaluateAt } from '@moodlab/animation-core';
import { parseBbmodel, type JsonObject, type ParsedBbmodel } from '@moodlab/figura-format';

import { createMoodlabViewer } from './viewer.js';
import type { MoodlabViewer, RendererLike, SelectionInfo } from './types.js';

const D2R = Math.PI / 180;
const SOURCE_PATH = new URL('../../figura-format/data/source-model.json', import.meta.url);

function loadParsed(): ParsedBbmodel {
  return parseBbmodel(JSON.parse(readFileSync(SOURCE_PATH, 'utf8')) as JsonObject);
}

/** Minimaler Canvas-Stub (Browser-API, nicht Three.js). */
function stubCanvas(): HTMLCanvasElement {
  const listeners = new Map<string, Set<(e: unknown) => void>>();
  const canvas = {
    clientWidth: 1000,
    clientHeight: 800,
    style: {} as CSSStyleDeclaration,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 800 }),
    addEventListener(type: string, fn: (e: unknown) => void): void {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (e: unknown) => void): void {
      listeners.get(type)?.delete(fn);
    },
    setPointerCapture: (): void => undefined,
    releasePointerCapture: (): void => undefined,
  };
  return canvas as unknown as HTMLCanvasElement;
}

/** Renderer-Stub: nur die GPU-Rasterisierung wird ersetzt (benoetigt WebGL). */
function stubRenderer(): { renderer: RendererLike; calls: { renders: number; sizes: number[][] } } {
  const calls = { renders: 0, sizes: [] as number[][] };
  const renderer: RendererLike = {
    render: () => {
      calls.renders += 1;
    },
    setSize: (w: number, h: number) => {
      calls.sizes.push([w, h]);
    },
    setPixelRatio: () => undefined,
    dispose: () => undefined,
  };
  return { renderer, calls };
}

function findGroup(viewer: MoodlabViewer, boneUuid: string): THREE.Group | null {
  let found: THREE.Group | null = null;
  viewer.scene.traverse((obj) => {
    if (obj.userData['boneUuid'] === boneUuid) found = obj as THREE.Group;
  });
  return found;
}

function countBoxHelpers(viewer: MoodlabViewer): number {
  let count = 0;
  viewer.scene.traverse((obj) => {
    if (obj.type === 'BoxHelper') count += 1;
  });
  return count;
}

describe('createMoodlabViewer Bootstrap (echtes Modell, echtes Three.js, WebGL-Rasterisierung ersetzt)', () => {
  let parsed: ParsedBbmodel;

  beforeEach(() => {
    parsed = loadParsed();
    // rAF existiert nicht in Node — der Transport-Loop braucht es beim play().
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback): number =>
      setTimeout(() => cb(Date.now()), 16) as unknown as number);
    vi.stubGlobal('cancelAnimationFrame', (id: number): void => clearTimeout(id));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function makeViewer(
    extra: { onSelect?: (sel: SelectionInfo | null) => void } = {},
  ): { viewer: MoodlabViewer; calls: { renders: number; sizes: number[][] } } {
    const { renderer, calls } = stubRenderer();
    const viewer = createMoodlabViewer({
      canvas: stubCanvas(),
      parsed,
      createRenderer: () => renderer,
      // Echtes Three-Material; Texture-Bild-Loading braucht DOM+WebGL wie der
      // Rasterisierer selbst (README "Testabdeckung").
      resolveMaterial: () => new THREE.MeshBasicMaterial(),
      ...extra,
    });
    return { viewer, calls };
  }

  it('laedt ohne Exception und listet alle 36 realen Clips (inkl. Mood/Wut-Sets)', () => {
    const { viewer } = makeViewer();
    const clips = viewer.getClips();
    expect(clips).toHaveLength(36);
    const names = clips.map((c) => c.name);
    for (const expected of [
      'Happybase',
      'Madbase',
      'Fearbase',
      'Tensebase',
      'Energybase',
      'Annoybase',
      'Exhaustbase',
      'idle',
    ]) {
      expect(names).toContain(expected);
    }
    viewer.dispose();
  });

  it('setTime wendet die reale Pose an (Formel Ruhe + Delta wie bei evaluateAt)', () => {
    const { viewer } = makeViewer();
    viewer.setClip('Happybase');
    viewer.setTime(0.5);
    expect(viewer.getTime()).toBe(0.5);

    const clip = parsed.document.clips.find((c) => c.name === 'Happybase')!;
    const pose = evaluateAt(clip, 0.5);
    let checked = 0;
    for (const [boneUuid, channels] of Object.entries(pose)) {
      const group = findGroup(viewer, boneUuid);
      const rest = parsed.model.bonesByUuid[boneUuid]?.rotation;
      if (!group || !rest || !channels.rotation) continue;
      expect(group.rotation.x).toBeCloseTo((rest.x + channels.rotation.x) * D2R, 9);
      expect(group.rotation.y).toBeCloseTo((rest.y + channels.rotation.y) * D2R, 9);
      expect(group.rotation.z).toBeCloseTo((rest.z + channels.rotation.z) * D2R, 9);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
    viewer.dispose();
  });

  it('setPose rendert eine extern ausgewertete Pose ohne eigene Logik', () => {
    const { viewer } = makeViewer();
    const clip = parsed.document.clips.find((c) => c.name === 'scared')!;
    const pose = evaluateAt(clip, 0);
    viewer.setPose(pose);
    const scaled = Object.entries(pose).filter(([, ch]) => ch.scale);
    expect(scaled.length).toBeGreaterThan(0);
    for (const [boneUuid, ch] of scaled) {
      const group = findGroup(viewer, boneUuid);
      if (!group || !ch.scale) continue;
      expect(group.scale.x).toBeCloseTo(ch.scale.x, 6);
      expect(group.scale.y).toBeCloseTo(ch.scale.y, 6);
      expect(group.scale.z).toBeCloseTo(ch.scale.z, 6);
    }
    viewer.dispose();
  });

  it('Play/Seek/Loop-Transport laeuft (Zeit laeuft, Pause friert ein)', async () => {
    const { viewer } = makeViewer();
    viewer.setClip('Happybase');
    viewer.setSpeed(1);
    viewer.play();
    expect(viewer.isPlaying()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 120));
    const t = viewer.getTime();
    expect(t).toBeGreaterThan(0);
    viewer.pause();
    expect(viewer.isPlaying()).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(viewer.getTime()).toBe(t);
    viewer.dispose();
  });

  it('setClip wechselt live; unbekannte Clips werfen einen klaren Fehler', () => {
    const { viewer } = makeViewer();
    expect(viewer.getClip()).toBe('test');
    viewer.setClip('Madbase', { autoplay: false });
    expect(viewer.getClip()).toBe('Madbase');
    viewer.setClip(4);
    expect(viewer.getClip()).toBe(parsed.document.clips[4]!.name);
    expect(() => viewer.setClip('gibtsnicht')).toThrow(/unbekannter Clip/);
    viewer.dispose();
  });

  it('Raycast-Auswahl trifft reale Modellteile (NDC) und Highlight-Outline folgt', () => {
    let notified: SelectionInfo | null = null;
    const { viewer } = makeViewer({ onSelect: (sel) => (notified = sel) });

    const center = viewer.pickFromNdc(0, 0);
    expect(center).not.toBeNull();
    expect(center!.elementUuid).toBeTruthy();
    expect(center!.elementName).toBeTruthy();
    expect(['cube', 'mesh']).toContain(center!.kind);

    // Ausserhalb des Modells: keine Auswahl.
    expect(viewer.pickFromNdc(2, 2)).toBeNull();
    expect(viewer.pickFromNdc(-2, -2)).toBeNull();

    viewer.setSelected(center);
    expect(viewer.getSelected()).not.toBeNull();
    expect(notified).not.toBeNull();
    expect(notified!.elementUuid).toBe(center!.elementUuid);
    // BoxHelper liegt als Outline in der Szene.
    expect(countBoxHelpers(viewer)).toBe(1);

    viewer.setSelected(null);
    expect(viewer.getSelected()).toBeNull();
    expect(countBoxHelpers(viewer)).toBe(0);

    viewer.dispose();
  });

  it('Kamera-Zustand folgt der Orbit-Formel; Resize passt das Seitenverhaeltnis', () => {
    const { viewer, calls } = makeViewer();
    viewer.setCameraState({ yaw: 25, pitch: 8, dist: 62, targetY: 15, targetZ: 0 });
    const cam = viewer.camera;
    const y = 25 * D2R;
    const p = 8 * D2R;
    expect(cam.position.x).toBeCloseTo(62 * Math.cos(p) * Math.sin(y), 6);
    expect(cam.position.y).toBeCloseTo(15 + 62 * Math.sin(p), 6);
    expect(cam.position.z).toBeCloseTo(62 * Math.cos(p) * Math.cos(y), 6);
    expect(viewer.getCameraState().yaw).toBe(25);

    viewer.resize(500, 250);
    expect(cam.aspect).toBeCloseTo(2, 6);
    expect(calls.sizes.at(-1)).toEqual([500, 250]);
    viewer.dispose();
  });

  it('Sichtbarkeit nach Elementtyp (cube/mesh) umschaltbar', () => {
    const { viewer } = makeViewer();
    viewer.setVisibility('mesh', false);
    let visibleMeshes = 0;
    viewer.scene.traverse((obj) => {
      if (obj.userData['kind'] === 'mesh' && obj.visible) visibleMeshes += 1;
    });
    expect(visibleMeshes).toBe(0);
    viewer.setVisibility('mesh', true);
    visibleMeshes = 0;
    viewer.scene.traverse((obj) => {
      if (obj.userData['kind'] === 'mesh' && obj.visible) visibleMeshes += 1;
    });
    expect(visibleMeshes).toBeGreaterThan(0);
    viewer.dispose();
  });

  it('dispose ist idempotent', () => {
    const { viewer } = makeViewer();
    expect(() => {
      viewer.dispose();
      viewer.dispose();
    }).not.toThrow();
  });
});
