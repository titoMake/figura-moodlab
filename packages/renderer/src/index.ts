/**
 * @moodlab/renderer — framework-agnostischer Three.js-Renderer fuer
 * .bbmodel/figura-Modelle.
 *
 * Rollenverteilung (BLOCKER 04):
 *  - @moodlab/figura-format: Parsing (parseBbmodel) — KONSUM hier, keine Dublette.
 *  - @moodlab/animation-core: Animationslogik (evaluateAt) — KONSUM hier, keine Dublette.
 *  - @moodlab/renderer: rendert Pose-Zustaende, Orbit-Kamera, Play/Seek-Transport,
 *    Raycast-Selektion mit Highlight-Outline. Kein UI-Framework, keine UI.
 */

export type {
  ClipInfo,
  ElementKind,
  MoodlabViewer,
  MoodlabViewerOptions,
  RendererFactory,
  RendererLike,
  SelectionInfo,
  ViewerCameraState,
} from './types.js';

export {
  DEFAULT_CAMERA,
  DIST_LIMITS,
  OrbitCamera,
  PITCH_LIMIT,
  attachOrbitControls,
  type OrbitControlsHandle,
  type OrbitControlsOptions,
} from './camera.js';

export {
  FACE_SIDES,
  addQuad,
  buildElementObject,
  buildModelScene,
  cubeQuads,
  textureUvSize,
  uvRect,
  type BoneRest,
  type FaceSide,
  type MeshMode,
  type ModelSceneHandle,
  type ModelSceneOptions,
} from './model-scene.js';

export { applyPose, isStaticClip, resetPose } from './pose.js';

export {
  createTextureMaterialCache,
  type TextureMaterialCache,
  type TextureMaterialOptions,
} from './materials.js';

export { SelectionHighlight } from './highlight.js';

export { createDefaultLights, createMoodlabViewer } from './viewer.js';
