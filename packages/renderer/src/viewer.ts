/**
 * MoodLab-Renderer-Bootstrap: framework-agnostisches Vanilla-JS/Three-Modul.
 *
 * Nimmt ein geparstes Modell + Clip-Liste entgegen und rendert Pose-Zustaende
 * live (Play/Seek/Live-Blenden). Die Animationslogik (Interpolation, Clip-
 * Zeitregeln) ist NICHT hier: die Auswertung passiert ausschliesslich ueber
 * evaluateAt aus @moodlab/animation-core; setPose() rendert auch bereits von
 * aussen ausgewertete Posen (z. B. aus dem Web-Editor) unveraendert.
 *
 * Feature-Paritaet zum verifizierten Standalone-Viewer (moodlab-moods.html):
 * Orbit-Kamera (Drag = drehen, Rad = zoom), Play/Seek/Timeline, Loop-Verhalten
 * inkl. Vorschau-Periode fuer reine Posen, Live-Blenden aller Clips,
 * Sichtbarkeit nach Elementtyp, Raycast-Auswahl mit Highlight-Outline.
 */

import * as THREE from 'three';
import {
  evaluateAt,
  type AnimationClip,
  type Pose,
} from '@moodlab/animation-core';
import { OrbitCamera, attachOrbitControls, type OrbitControlsHandle } from './camera.js';
import { SelectionHighlight } from './highlight.js';
import { createTextureMaterialCache, type TextureMaterialCache } from './materials.js';
import { buildModelScene, type ModelSceneHandle } from './model-scene.js';
import { applyPose, isStaticClip } from './pose.js';
import type {
  ClipInfo,
  ElementKind,
  MoodlabViewer,
  MoodlabViewerOptions,
  RendererLike,
  SelectionInfo,
  ViewerCameraState,
} from './types.js';

/** Lichtset wie im Standalone-Viewer (Schluessel-/Fuelllicht + Ambient). */
export function createDefaultLights(scene: THREE.Scene): void {
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(20, 30, 26);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xbcd2ff, 1.1);
  fill.position.set(-24, 14, -18);
  scene.add(fill);
  scene.add(new THREE.AmbientLight(0xffffff, 1.15));
}

export function createMoodlabViewer(options: MoodlabViewerOptions): MoodlabViewer {
  const {
    canvas,
    parsed,
    background = '#0b0d12',
    forceLoop = true,
    posePreviewPeriod = 2.0,
    idleBreathing = false,
    autoPlay = false,
    enableOrbitControls = true,
    enablePicking = true,
  } = options;

  const clips: AnimationClip[] = [...(options.clips ?? parsed.document.clips)];
  if (clips.length === 0) {
    throw new Error('createMoodlabViewer: keine AnimationClips vorhanden');
  }

  const renderer: RendererLike = (options.createRenderer ?? defaultRendererFactory)(canvas);
  if (renderer.setPixelRatio) {
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, 2));
  }

  const scene = new THREE.Scene();
  const orbit = new OrbitCamera(options.camera);
  createDefaultLights(scene);
  if (background !== null) scene.background = new THREE.Color(background);

  // Materialaufloesung: echte Texturen wie im Standalone-Viewer; austauschbar.
  let materialCache: TextureMaterialCache | null = null;
  const resolveMaterial =
    options.resolveMaterial ??
    ((textureIndex: number | null, kind: ElementKind): THREE.Material => {
      if (!materialCache) materialCache = createTextureMaterialCache(parsed.model.textures);
      return materialCache.resolve(textureIndex, kind);
    });

  const modelScene: ModelSceneHandle = buildModelScene(parsed.model, { resolveMaterial });
  scene.add(modelScene.root);

  const highlight = new SelectionHighlight(scene);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  // ---- Transport-Zustand ----
  let activeIndex = 0;
  let time = 0;
  let playing = false;
  let speed = options.speed ?? 1;
  let rafId: number | null = null;
  let playStartMs = 0;
  let selected: SelectionInfo | null = null;
  let disposed = false;

  const activeClip = (): AnimationClip => clips[activeIndex];

  /** Clip-Dauer fuer Loop/Seek wie im Standalone-Viewer. */
  const effectiveDuration = (clip: AnimationClip): number =>
    clip.length > 0.05 ? clip.length : posePreviewPeriod;

  const renderFrame = (): void => {
    renderer.render(scene, orbit.camera);
  };

  const applyInternal = (pose: Pose): void => {
    applyPose(modelScene, pose);
    highlight.update();
  };

  const drawPoseAt = (t: number): void => {
    // Auswertung IMMER ueber den gemeinsamen Kern — keine eigene Logik hier.
    applyInternal(evaluateAt(activeClip(), t));
  };

  const step = (): void => {
    if (!playing || disposed) return;
    const clip = activeClip();
    const dur = effectiveDuration(clip);
    const elapsed = (performance.now() - playStartMs) / 1000 * speed;
    // Nahtloser Loop fuer alle Clips (auch Original-'once'-Clips).
    time = forceLoop ? ((elapsed % dur) + dur) % dur : Math.min(elapsed, dur);
    drawPoseAt(time);
    if (idleBreathing && isStaticClip(clip)) {
      const realT = performance.now() / 1000;
      modelScene.root.position.y = Math.sin(realT * 1.6) * 0.12 * 0.35;
      modelScene.root.rotation.z = Math.sin(realT * 0.9) * 0.012;
    } else {
      modelScene.root.position.y = 0;
      modelScene.root.rotation.z = 0;
    }
    renderFrame();
    rafId = requestAnimationFrame(step);
  };

  // ---- Selektion ----
  const selectionFromHit = (hit: THREE.Intersection): SelectionInfo | null => {
    let node: THREE.Object3D | null = hit.object;
    while (node) {
      const uuid = node.userData['elementUuid'] as string | undefined;
      if (uuid && modelScene.elementInfo[uuid]) {
        const info = modelScene.elementInfo[uuid];
        return {
          elementUuid: info.uuid,
          elementName: info.name,
          kind: info.kind,
          object: modelScene.elementObjects[info.uuid] ?? node,
          point: { x: hit.point.x, y: hit.point.y, z: hit.point.z },
        };
      }
      node = node.parent;
    }
    return null;
  };

  const pickFromNdc = (nx: number, ny: number): SelectionInfo | null => {
    // Weltmatrizen frisch ziehen: funktioniert auch vor dem ersten echten
    // Render-Durchlauf (echte Renderer aktualisieren sie waehrend render()).
    scene.updateMatrixWorld(true);
    orbit.camera.updateMatrixWorld(true);
    ndc.set(nx, ny);
    raycaster.setFromCamera(ndc, orbit.camera);
    const hits = raycaster.intersectObjects(modelScene.root.children, true);
    for (const hit of hits) {
      const info = selectionFromHit(hit);
      if (info) return info;
    }
    return null;
  };

  const setSelected = (selection: SelectionInfo | null): void => {
    selected = selection;
    highlight.set(selection ? selection.object : null);
    renderFrame();
    options.onSelect?.(selection);
  };

  // ---- Eingabe binden ----
  let controlsHandle: OrbitControlsHandle | null = null;
  if (enableOrbitControls) {
    controlsHandle = attachOrbitControls(canvas, orbit, { onChange: renderFrame });
  }

  let pickArmed: { x: number; y: number } | null = null;
  const onPointerDown = (e: PointerEvent): void => {
    if (!enablePicking) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pickArmed = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: PointerEvent): void => {
    if (!enablePicking || !pickArmed) return;
    const dx = e.clientX - pickArmed.x;
    const dy = e.clientY - pickArmed.y;
    pickArmed = null;
    // Klick ohne Ziehen = Auswahl (Ziehen bleibt Kamera-Orbit).
    if (dx * dx + dy * dy > 9) return;
    setSelected(pickAt(e.clientX, e.clientY));
  };
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);

  const rectNdc = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: -(((clientY - rect.top) / rect.height) * 2 - 1),
    };
  };

  function pickAt(clientX: number, clientY: number): SelectionInfo | null {
    const { x, y } = rectNdc(clientX, clientY);
    return pickFromNdc(x, y);
  }

  // ---- Startzustand ----
  drawPoseAt(0);
  if (autoPlay) {
    playing = true;
    playStartMs = performance.now();
    rafId = requestAnimationFrame(step);
  }

  return {
    scene,
    camera: orbit.camera,
    modelScene,

    render: renderFrame,

    setPose(pose: Pose): void {
      applyInternal(pose);
      renderFrame();
    },

    setTime(t: number): void {
      const clip = activeClip();
      // Seek-Clamp wie im Standalone-Viewer (seek()).
      time = clip.length > 0.05 ? Math.min(Math.max(t, 0), clip.length) : 0;
      drawPoseAt(time);
      renderFrame();
    },

    getTime: () => time,

    getClips(): ClipInfo[] {
      return clips.map((clip) => ({
        uuid: clip.uuid,
        name: clip.name,
        length: clip.length,
        loop: clip.loop,
        isStatic: isStaticClip(clip),
      }));
    },

    getClip: () => activeClip().name,

    setClip(nameOrIndex: string | number, clipOptions?: { autoplay?: boolean }): void {
      const index =
        typeof nameOrIndex === 'number'
          ? nameOrIndex
          : clips.findIndex((c) => c.name === nameOrIndex);
      if (index < 0 || index >= clips.length) {
        throw new Error(`createMoodlabViewer: unbekannter Clip '${String(nameOrIndex)}'`);
      }
      activeIndex = index;
      if (clipOptions?.autoplay) {
        this.play();
      } else {
        this.setTime(time);
      }
    },

    play(): void {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      playing = true;
      //Startet wie im Standalone-Viewer ab Clip-Beginn.
      time = 0;
      playStartMs = performance.now();
      rafId = requestAnimationFrame(step);
    },

    pause(): void {
      playing = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      drawPoseAt(time);
      renderFrame();
    },

    isPlaying: () => playing,

    setSpeed(value: number): void {
      // Geschwindigkeitswechsel setzt die Startzeit relativ zur aktuellen Zeit fort.
      const elapsedSec = time / (speed || 1);
      speed = value;
      playStartMs = performance.now() - elapsedSec * 1000;
    },

    getSpeed: () => speed,

    setCameraState(patch: Partial<ViewerCameraState>): void {
      orbit.apply(patch);
      renderFrame();
    },

    getCameraState: () => ({ ...orbit.state }),

    resize(width?: number, height?: number): void {
      const w = width ?? canvas.clientWidth;
      const h = height ?? canvas.clientHeight;
      renderer.setSize(w, h, false);
      orbit.setAspect(w, h);
      renderFrame();
    },

    setVisibility(kind: ElementKind, visible: boolean): void {
      modelScene.root.traverse((obj) => {
        if (obj.userData['kind'] === kind) obj.visible = visible;
      });
      renderFrame();
    },

    pickAt,
    pickFromNdc,
    setSelected,
    getSelected: () => selected,

    dispose(): void {
      if (disposed) return;
      disposed = true;
      playing = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      controlsHandle?.dispose();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      highlight.dispose();
      modelScene.root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
      materialCache?.dispose();
      renderer.dispose?.();
    },
  };
}

function defaultRendererFactory(canvas: HTMLCanvasElement): RendererLike {
  return new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
}
