/**
 * @moodlab/animation-core
 *
 * UI-freies Animationsmodell im .bbmodel-Feldformat:
 *  - Typen: AnimationDocument, AnimationClip, Keyframe, Animator, Channel,
 *    Interpolation (linear | catmullrom), LoopMode, Pose
 *  - Auswertung: evaluateAt(clip, time) -> Pose
 *  - Prozedurale Generatoren: Atmung, Wippen, Kopfnicken, Kopfschuetteln,
 *    Winken, Zittern, Blinzeln, Idle, Sekundaerbewegung, symmetrisch,
 *    zeitversetzt
 *  - UndoStack/History fuer Edit-Operationen
 */

export * from './types.js';
export * from './interpolation.js';
export * from './evaluate.js';
export * from './generators.js';
export * from './history.js';
export * from './schema.js';
export * from './clip-ops.js';
export * from './procedural-presets.js';
export * from './project-schema.js';
export { deepClone } from './util.js';
export { createUuidFactory, randomUuid, type UuidFactory } from './uuid.js';
