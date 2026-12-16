/**
 * THE COMPATIBILITY CONTRACT (Interface-Kompatibilitaetsscope).
 *
 * Dieses Modul ist die verbindliche Nahtstelle zwischen dem MCP-Server und den
 * Paketen `@moodlab/animation-core` (Wahrheit ueber Animationen/Interpolation)
 * und `@moodlab/figura-format` (Wahrheit ueber .bbmodel/Blockbench-Daten).
 *
 * Vertrag:
 *  1. Alle Module in `packages/mcp-server` duerfen FUER ZEILENTYPEN nur auf die
 *     Typen dieses Moduls zugreifen (`src/contracts`), nie direkt auf die
 *     Felder einer konkreten Fremd-Implementierung.
 *  2. `src/bridge.ts` versucht zur Laufzeit, die echten Pakete zu laden und
 *     prueft per Duck-Typing gegen die Scopes `AnimationCoreScope` /
 *     `FiguraFormatScope`. Passt ein Export-Muster nicht, bleibt die
 *     eingebaute Referenz-Implementierung (`src/core/*`) aktiv — der Server
 *     bleibt also in jedem Fall funktionsfaehig und korrekt typisiert.
 *  3. Wenn `@moodlab/animation-core` / `@moodlab/figura-format` spaeter
 *     erscheinen, muessen deren betreffende Funktionen genau diesen Scopes
 *     genuegen (Signatur + Semantik: Immutabilitaet, Sekunden, Grad/Figura-
 *     Einheiten). Felder, die hier nicht beschrieben sind, sind kein Teil des
 *     Vertrags und werden ignoriert.
 */

export const CONTRACT_VERSION = 1;

// ---------------------------------------------------------------------------
// Grundwert-Typen
// ---------------------------------------------------------------------------

/** 3D-Tripel, numerisch, endliche Werte. Rotation in Grad, Position in
 *  Blockbench-Einheiten, Scale als Faktor (1 = unskaliert). */
export type Value3 = [number, number, number];

/** Keyframe-Kanaele, identisch zu Blockbench/.bbmodel. */
export type Channel = 'rotation' | 'position' | 'scale';

/** Interpolationsmodi, identisch zu Blockbench/.bbmodel. */
export type InterpolationMode = 'normal' | 'linear' | 'catmullrom' | 'bezier';

/** Loop-Modi einer Animation. */
export type LoopMode = 'once' | 'loop' | 'pingpong';

// ---------------------------------------------------------------------------
// Modelldaten (figura-format Scope)
// ---------------------------------------------------------------------------

export interface BoneInfo {
  uuid: string;
  name: string;
  parent: string | null;
}

export interface ElementInfo {
  uuid: string;
  name: string;
}

/**
 * Struktureller Scope eines eingelesenen .bbmodel-Dokuments. Bekannte Felder
 * sind typisiert; alle uebrigen Felder bleiben ueber den Index-Signatur-Zugriff
 * erhalten (rundum verlustfrei).
 */
export interface BBModelDocument {
  elements: Array<Record<string, unknown>>;
  outliner: Array<unknown>;
  animations?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

/** Scope der Logik aus `@moodlab/figura-format`. */
export interface FiguraFormatScope {
  /** Wirft `FormatError` bei ungueltigem Inhalt. */
  parseBbmodel(rawText: string): BBModelDocument;
  serializeBbmodel(doc: BBModelDocument): string;
  extractBones(doc: BBModelDocument): BoneInfo[];
}

// ---------------------------------------------------------------------------
// Animationsdaten (animation-core Scope)
// ---------------------------------------------------------------------------

export interface Keyframe {
  id: string;
  channel: Channel;
  /** Zeitpunkte in Sekunden ab Animationsstart. */
  time: number;
  value: Value3;
  interpolation: InterpolationMode;
}

export interface BoneAnimator {
  boneUuid: string;
  boneName: string;
  keyframes: Keyframe[];
}

export interface Animation {
  id: string;
  name: string;
  /** Dauer in Sekunden. */
  length: number;
  loop: LoopMode;
  /** nach boneUuid indiziert. */
  animators: Record<string, BoneAnimator>;
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  keyframeId?: string;
  boneUuid?: string;
}

export interface ValidationResult {
  ok: boolean;
  issues: ValidationIssue[];
}

/** Scope der Logik aus `@moodlab/animation-core`. Alle Operationen sind rein:
 *  sie mutieren die Eingabe nicht und liefern eine neue Animation zurueck. */
export interface AnimationCoreScope {
  createAnimation(input: {
    name: string;
    length: number;
    loop: LoopMode;
  }): Animation;
  addKeyframe(
    anim: Animation,
    input: {
      bone: BoneInfo;
      channel: Channel;
      time: number;
      value: Value3;
      interpolation: InterpolationMode;
      newId: () => string;
    },
  ): Animation;
  updateKeyframe(
    anim: Animation,
    input: {
      keyframeId: string;
      patch: Partial<Pick<Keyframe, 'time' | 'value' | 'interpolation' | 'channel'>>;
    },
  ): Animation;
  deleteKeyframe(anim: Animation, keyframeId: string): Animation;
  setAnimationDuration(anim: Animation, length: number): Animation;
  setLoopMode(anim: Animation, loop: LoopMode): Animation;
  mirrorAnimation(
    anim: Animation,
    input: {
      sourceBone: BoneInfo;
      targetBone: BoneInfo;
      channels: Channel[];
      mirrorAxes: Array<'x' | 'y' | 'z'>;
    },
  ): Animation;
  generateProcedural(
    anim: Animation,
    input: ProceduralInput,
  ): Animation;
  validateAnimation(anim: Animation, knownBones: BoneInfo[]): ValidationResult;
}

export interface ProceduralInput {
  preset: string;
  bones: BoneInfo[];
  duration: number;
  amplitude: number;
  axis: 'x' | 'y' | 'z';
  fps: number;
  newId: () => string;
}

export interface ProceduralPreset {
  id: string;
  description: string;
  channel: Channel;
  loop: LoopMode;
  defaultAxis: 'x' | 'y' | 'z';
  defaultAmplitude: number;
}

// ---------------------------------------------------------------------------
// Projektdokument (.moodlab.json, siehe docs/ARCHITECTURE.md)
// ---------------------------------------------------------------------------

export interface ProjectMeta {
  name: string;
  description: string;
  category: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ModelRef {
  source: string;
  bones: BoneInfo[];
  elements: ElementInfo[];
  /** Originaldokument, verlustfreier Rundum-Lauf (Import -> Export). */
  raw: BBModelDocument;
}

export interface ProjectDocument {
  schemaVersion: number;
  modelRef: ModelRef | null;
  animations: Animation[];
  meta: ProjectMeta;
}
