/**
 * Oeffentliche Typen des @moodlab/renderer.
 *
 * Der Renderer ist bewusst framework-agnostisch (kein React): ein Vanilla-
 * Three.js-Bootstrap, der eine bereits ausgewertete Pose rendert und einen
 * einfachen Play/Seek-Transport anbietet. Die Auswertung selbst (Interpolation,
 * Clip-Zeitregeln) liegt ausschliesslich in @moodlab/animation-core (evaluateAt).
 */

import type * as THREE from 'three';
import type { AnimationClip, Pose } from '@moodlab/animation-core';
import type { ParsedBbmodel } from '@moodlab/figura-format';
import type { ModelSceneHandle } from './model-scene.js';

/** Elementtypen des Quellmodells (so wie im Standalone-Viewer unterschieden). */
export type ElementKind = 'cube' | 'mesh';

/**
 * Kamera-Zustand der Orbit-Steuerung (Grad, nicht Radiant) —
 * identisch zu den Werten des verifizierten Standalone-Viewers.
 */
export interface ViewerCameraState {
  yaw: number;
  pitch: number;
  dist: number;
  targetY: number;
  targetZ: number;
}

/**
 * Minimaler Renderer-Schnittstellenbereich (entspricht THREE.WebGLRenderer).
 * Ermöglicht den Bootstrap-Test ohne GPU/Dokument; Standard ist der echte
 * THREE.WebGLRenderer (siehe createMoodlabViewer).
 */
export interface RendererLike {
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  setSize(width: number, height: number, updateStyle?: boolean): void;
  setPixelRatio?(ratio: number): void;
  dispose?(): void;
}

export type RendererFactory = (canvas: HTMLCanvasElement) => RendererLike;

/** Ergebnis einer Raycast-Auswahl (Modellteil unter dem Zeiger). */
export interface SelectionInfo {
  elementUuid: string;
  elementName: string;
  kind: ElementKind;
  object: THREE.Object3D;
  point: { x: number; y: number; z: number };
}

/** Metadaten eines Clips fuer UI-Listen (Chips, Timeline-Maxima). */
export interface ClipInfo {
  uuid: string;
  name: string;
  length: number;
  loop: AnimationClip['loop'];
  /** true: Clip hat hoechstens eine Keyframe-Zeit (reine Pose). */
  isStatic: boolean;
}

export interface MoodlabViewerOptions {
  /** Ziel-Canvas fuer den Three.js-Renderer. */
  canvas: HTMLCanvasElement;
  /** Echtes, mit parseBbmodel geparstes Modell (Konsument, keine Dublette). */
  parsed: ParsedBbmodel;
  /** Clips; Default: parsed.document.clips. */
  clips?: readonly AnimationClip[];
  /** Hintergrundfarbe; null = transparent. */
  background?: string | null;
  /** Alle Clips laufen nahtlos im Loop, auch Original-'once'-Clips (Default: true, wie im Standalone-Viewer). */
  forceLoop?: boolean;
  /** Vorschau-Periode fuer Clips ohne Zeitachse (length <= 0.05), Default 2.0 s. */
  posePreviewPeriod?: number;
  /** Vorschau-Atmung bei statischen Posen (nur solange "playing"; Default: aus). */
  idleBreathing?: boolean;
  /** Abspielgeschwindigkeit (Default 1). */
  speed?: number;
  /** Beim Start sofort abspielen (Default: false — Standbild auf Frame 0). */
  autoPlay?: boolean;
  /** Kamera-Startwerte (Teilwerte ueberschreiben die Defaults). */
  camera?: Partial<ViewerCameraState>;
  /** Pointer-Orbit (Drag = drehen, Rad = zoom) binden (Default: true). */
  enableOrbitControls?: boolean;
  /** Klick-Auswahl mit Highlight-Outline (Default: true). */
  enablePicking?: boolean;
  /** Hero-/Fallback-Farbe fuer Elemente ohne Textur (Default neutrales Grau). */
  fallbackColor?: number;
  /** Textur-Materialien; Default: MeshBasicMaterial + NearestFilter wie im Standalone-Viewer. */
  resolveMaterial?: (textureIndex: number | null, kind: ElementKind) => THREE.Material;
  /** Selektion geaendert (auch auf null = abgewaehlt). */
  onSelect?: (selection: SelectionInfo | null) => void;
  /**
   * Test-/Spezial-Nahtstelle: Erzeugt den Renderer statt THREE.WebGLRenderer.
   * Nur fuer Headless-Tests (WebGL-Kontext braucht Browser-GPU), dokumentiert
   * in README "Testabdeckung".
   */
  createRenderer?: RendererFactory;
}

/**
 * Framework-agnostische Hauptschnittstelle: rendert Pose-Zustaende und
 * bedient Play/Seek/Orbit/Selektion — ohne UI und ohne Animationslogik.
 */
export interface MoodlabViewer {
  /** Einmalig zeichnen. */
  render(): void;
  /** Szenen-Root (fuer Integrationen, die eigene Hinzufuege brauchen). */
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  /**
   * Modell-Szene (Gruppen pro Bone + Ruhewerte): fuer Integrationen, die die
   * Pose<->Transform-Korrespondenz direkt nutzen (z. B. ein Transform-Gizmo,
   * das Drag-Ergebnisse auf die Renderer-Ruhewerte bezieht).
   */
  readonly modelScene: ModelSceneHandle;

  /** Bereits ausgewertete Pose anwenden und zeichnen (KEINE Auswertung hier). */
  setPose(pose: Pose): void;
  /** Pose eines Clips zu Zeit t auswerten (evaluateAt statt interner Logik) und zeichnen. */
  setTime(time: number): void;
  getTime(): number;

  getClips(): ClipInfo[];
  getClip(): string | null;
  /** Aktiven Clip wechseln; autoplay: sofort abspielen, sonst Standbild auf aktueller Zeit. */
  setClip(nameOrIndex: string | number, options?: { autoplay?: boolean }): void;

  play(): void;
  pause(): void;
  isPlaying(): boolean;
  setSpeed(speed: number): void;
  getSpeed(): number;

  setCameraState(patch: Partial<ViewerCameraState>): void;
  getCameraState(): ViewerCameraState;
  /** Ggfls. Canvas-Groesse uebernehmen und zeichnen (auch ohne Argumente: clientWidth/Height). */
  resize(width?: number, height?: number): void;

  setVisibility(kind: ElementKind, visible: boolean): void;

  /** Auswahl per Client-Koordinate (Canvas-Relativ via getBoundingClientRect). */
  pickAt(clientX: number, clientY: number): SelectionInfo | null;
  /** Auswahl per NDC (-1..1) — fuer Tests und eigene Eingabebindings. */
  pickFromNdc(nx: number, ny: number): SelectionInfo | null;
  setSelected(selection: SelectionInfo | null): void;
  getSelected(): SelectionInfo | null;

  dispose(): void;
}
