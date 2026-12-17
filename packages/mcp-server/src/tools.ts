/**
 * Tool-Implementierungen (23 Tools). Jeder Handler ist eine reine Funktion
 * auf Dateiebene — das MCP-Register in `server.ts` kapselt sie nur. Tests
 * rufen diese Funktionen direkt auf.
 *
 * Konventionen:
 *  - Pfade: nur innerhalb der erlaubten Projektwurzeln (security.ts).
 *  - Logik: statische Workspace-Abhaengigkeiten `@moodlab/animation-core`
 *    (Modell, Auswertung, Interpolation, Edit-Operationen, .moodlab.json-
 *    Schema) und `@moodlab/figura-format` (.bbmodel Parsing/Serialisierung).
 *    Fehlt ein Paket oder passt es nicht, faellt der BUILD/START an — es gibt
 *    bewusst keinen Ersatz-Implementierungsweg mehr.
 *  - Fehler: `ToolError` mit Klartext; der Server meldet sie als Tool-Error.
 *  - Die JSON-Ansichten der Tools (value-Tripel, id-Felder) sind reine
 *    Projektionen aus `views.ts`; gespeichert und ausgewertet wird
 *    ausschliesslich im gemeinsamen Modell des Shared Core.
 */

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  addKeyframe,
  ClipOperationError,
  createClip,
  createMoodLabProject,
  DEFAULT_META,
  deleteKeyframe,
  evaluateAt,
  mirrorClip,
  parseMoodLabProject,
  PROCEDURAL_PRESETS,
  generateProcedural,
  ProjectSchemaError,
  setDuration,
  setLoopMode,
  updateKeyframe,
  validateClip,
  type AnimationClip,
  type Interpolation,
  type LoopMode,
  type MoodLabProjectDocument,
} from '@moodlab/animation-core';
import { parseBbmodel, serializeBbmodelJson, type JsonObject } from '@moodlab/figura-format';
import { configuredRoots, resolveWithinRoots, PathSecurityError } from './security.js';
import { atomicWrite, loadProject, saveProject, ProjectError, PROJECT_LIMITS } from './store.js';
import { viewAnimation, viewKeyframe, valueToVec3, type AnimationView, type Value3 } from './views.js';

/**
 * Strukturierter Werkzeug-Fehler: `code` ist ein stabiler Kuerzel-Schluessel
 * (PATH_*, PROJECT-codes, CLIP-codes, TOOL); die Message beginnt mit `[CODE]`,
 * damit auch ueber den MCP-Transport (nur Text) Struktur erkennbar bleibt.
 */
export class ToolError extends Error {
  readonly code: string;

  constructor(message: string, code = 'TOOL') {
    super(message);
    this.name = 'ToolError';
    this.code = code;
  }
}

type Result = Record<string, unknown>;

/** Statische Implementierungsquellen (ehrliche Auskunft fuer get_documentation). */
export const ACTIVE_IMPLEMENTATIONS = {
  animationCore: '@moodlab/animation-core (statische Workspace-Abhaengigkeit)',
  figuraFormat: '@moodlab/figura-format (statische Workspace-Abhaengigkeit)',
} as const;

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'project';
}

function countKeyframes(anim: AnimationClip): number {
  return Object.values(anim.animators).reduce((n, a) => n + a.keyframes.length, 0);
}

function animSummary(anim: AnimationClip): Result {
  return {
    id: anim.uuid,
    name: anim.name,
    length: anim.length,
    loop: anim.loop,
    boneCount: Object.keys(anim.animators).length,
    keyframeCount: countKeyframes(anim),
  };
}

function findAnimation(doc: MoodLabProjectDocument, idOrName: string): AnimationClip {
  const anim = doc.animations.find((a) => a.uuid === idOrName) ??
    doc.animations.find((a) => a.name === idOrName);
  if (!anim) {
    throw new ToolError(
      `Animation '${idOrName}' nicht gefunden (vorhanden: ${doc.animations.map((a) => a.name).join(', ') || '-'}).`,
    );
  }
  return anim;
}

function replaceAnimation(doc: MoodLabProjectDocument, anim: AnimationClip): void {
  const idx = doc.animations.findIndex((a) => a.uuid === anim.uuid);
  if (idx < 0) throw new ToolError(`Animation '${anim.uuid}' nicht im Projekt.`);
  doc.animations[idx] = anim;
}

function resolveBone(doc: MoodLabProjectDocument, bone: string): { uuid: string; name: string } {
  const bones = doc.modelRef?.bones ?? [];
  const found = bones.find((b) => b.uuid === bone) ?? bones.find((b) => b.name === bone);
  if (!found) {
    throw new ToolError(
      `Bone '${bone}' nicht im Modell (import_model noetig? Bones: ${bones.map((b) => b.name).join(', ') || '-'}).`,
    );
  }
  return found;
}

function openProject(project: string): { path: string; doc: MoodLabProjectDocument } {
  try {
    return loadProject(project);
  } catch (e) {
    if (e instanceof ToolError) throw e;
    throw new ToolError((e as Error).message);
  }
}

function wrapErrors<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    // Tool-Grenze: jeder Fehler wird als strukturierter ToolError gemeldet
    // ([CODE] -Präfix + .code-Feld; auch PathSecurityError/ProjectError/
    // ClipOperationError/Schema-Fehler).
    if (e instanceof ToolError) throw e;
    if (e instanceof PathSecurityError) throw new ToolError(e.message, e.code);
    if (e instanceof ProjectError) throw new ToolError(e.message, e.code);
    if (e instanceof ProjectSchemaError) throw new ToolError(`[SCHEMA_INVALID] ${e.message}`, 'SCHEMA_INVALID');
    if (e instanceof ClipOperationError) {
      throw new ToolError(`[${e.code.toUpperCase()}] ${e.message}`, e.code);
    }
    if (e instanceof Error) throw new ToolError(e.message);
    throw e;
  }
}

/** Eingabegrenze fuer Werkzeug-Argumente (Anzahl-Zeitpunkte, Batch-Edits). */
function assertInputLimit(condition: boolean, message: string): void {
  if (!condition) throw new ToolError(`[OVER_LIMIT] ${message}`, 'OVER_LIMIT');
}

function ensureClipUuid(clip: AnimationClip): AnimationClip {
  return clip.uuid === '' ? { ...clip, uuid: `anim-${randomUUID()}` } : clip;
}

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

export const toolHandlers = {
  create_project(input: {
    root: string;
    name: string;
    description?: string;
    category?: string;
    tags?: string[];
  }): Result {
    return wrapErrors(() => {
      const rootAbs = resolveWithinRoots(input.root);
      fs.mkdirSync(rootAbs, { recursive: true });
      if (!fs.statSync(rootAbs).isDirectory()) {
        throw new ToolError(`root ist kein Verzeichnis: ${input.root}`);
      }
      const projectFile = path.join(rootAbs, `${slugify(input.name)}.moodlab.json`);
      if (fs.existsSync(projectFile)) {
        throw new ToolError(`Projekt existiert bereits: ${projectFile}`);
      }
      // Gemeinsames Schema (schemaVersion 1) aus @moodlab/animation-core.
      const doc = createMoodLabProject({
        name: input.name,
        description: input.description ?? '',
        category: input.category ?? 'allgemein',
        tags: input.tags ?? [],
      });
      const abs = saveProject(projectFile, doc);
      return {
        project: abs,
        name: input.name,
        created: true,
        hint: 'Naechster Schritt: import_model mit einer .bbmodel-Datei.',
      };
    });
  },

  get_project(input: { project: string }): Result {
    return wrapErrors(() => {
      const { path: abs, doc } = openProject(input.project);
      return {
        project: abs,
        document: doc,
        summary: {
          animations: doc.animations.length,
          bones: doc.modelRef?.bones.length ?? 0,
          elements: doc.modelRef?.elements.length ?? 0,
          modelSource: doc.modelRef?.source ?? null,
        },
      };
    });
  },

  save_project(input: { project: string; document: Record<string, unknown> }): Result {
    return wrapErrors(() => {
      const doc = parseMoodLabProject(input.document);
      const abs = saveProject(input.project, doc);
      return { project: abs, saved: true, animations: doc.animations.length };
    });
  },

  import_model(input: { project: string; modelPath: string; importAnimations?: boolean }): Result {
    return wrapErrors(() => {
      const { path: projectAbs, doc } = openProject(input.project);
      const modelAbs = resolveWithinRoots(input.modelPath, { mustExist: true });
      // Echter Parse-Pfad ueber @moodlab/figura-format (Rohdaten bleiben erhalten).
      const parsed = parseBbmodel(fs.readFileSync(modelAbs, 'utf8'));
      const bones = parsed.model.bones.map((b) => ({ uuid: b.uuid, name: b.name, parent: b.parent }));
      const elements = parsed.model.elements.map((e) => ({ uuid: e.uuid, name: e.name }));

      // Verlustfreier Rundum-Lauf: Rohdaten bleiben erhalten.
      doc.modelRef = { source: modelAbs, bones, elements, raw: parsed.raw };

      let importedAnimations = 0;
      if (input.importAnimations !== false && doc.animations.length === 0) {
        doc.animations = parsed.document.clips.map(ensureClipUuid);
        importedAnimations = doc.animations.length;
      }
      saveProject(projectAbs, doc);
      return {
        project: projectAbs,
        modelSource: modelAbs,
        bones: bones.length,
        elements: elements.length,
        importedAnimations,
      };
    });
  },

  list_bones(input: { project: string }): Result {
    return wrapErrors(() => {
      const { doc } = openProject(input.project);
      if (!doc.modelRef) throw new ToolError('Kein Modell importiert (import_model zuerst).');
      const keyframesPerBone: Record<string, number> = {};
      for (const anim of doc.animations) {
        for (const [uuid, animator] of Object.entries(anim.animators)) {
          keyframesPerBone[uuid] = (keyframesPerBone[uuid] ?? 0) + animator.keyframes.length;
        }
      }
      return {
        bones: doc.modelRef.bones.map((b) => ({
          ...b,
          keyframeCount: keyframesPerBone[b.uuid] ?? 0,
        })),
      };
    });
  },

  list_animations(input: { project: string }): Result {
    return wrapErrors(() => {
      const { doc } = openProject(input.project);
      return { animations: doc.animations.map(animSummary) };
    });
  },

  get_animation(input: { project: string; animation: string }): Result {
    return wrapErrors(() => {
      const { doc } = openProject(input.project);
      return { animation: viewAnimation(findAnimation(doc, input.animation)) };
    });
  },

  create_animation(input: {
    project: string;
    name: string;
    length?: number;
    loop?: LoopMode;
  }): Result {
    return wrapErrors(() => {
      const { path: abs, doc } = openProject(input.project);
      if (doc.animations.some((a) => a.name === input.name)) {
        throw new ToolError(`Animation '${input.name}' existiert bereits.`);
      }
      const anim = createClip({
        name: input.name,
        length: input.length ?? 1,
        loop: input.loop ?? 'once',
        uuid: `anim-${randomUUID()}`,
      });
      doc.animations.push(anim);
      saveProject(abs, doc);
      return { project: abs, animation: animSummary(anim), id: anim.uuid };
    });
  },

  add_keyframe(input: {
    project: string;
    animation: string;
    bone: string;
    channel: AnimationClip['animators'][string]['keyframes'][number]['channel'];
    time: number;
    value: Value3;
    interpolation?: Interpolation;
  }): Result {
    return wrapErrors(() => {
      const { path: abs, doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      const bone = resolveBone(doc, input.bone);
      const uuid = `kf-${randomUUID()}`;
      const next = addKeyframe(anim, {
        boneUuid: bone.uuid,
        boneName: bone.name,
        channel: input.channel,
        time: input.time,
        value: valueToVec3(input.value),
        interpolation: input.interpolation ?? 'linear',
        uuid,
      });
      replaceAnimation(doc, next);
      saveProject(abs, doc);
      const created = Object.values(next.animators)
        .flatMap((a) => a.keyframes)
        .find((k) => k.uuid === uuid);
      return {
        project: abs,
        keyframe: created ? viewKeyframe(created) : null,
        animation: animSummary(next),
      };
    });
  },

  update_keyframe(input: {
    project: string;
    animation: string;
    keyframe: string;
    time?: number;
    value?: Value3;
    interpolation?: Interpolation;
    channel?: AnimationClip['animators'][string]['keyframes'][number]['channel'];
  }): Result {
    return wrapErrors(() => {
      const { path: abs, doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      const next = updateKeyframe(anim, {
        keyframeUuid: input.keyframe,
        patch: {
          ...(input.time !== undefined ? { time: input.time } : {}),
          ...(input.value !== undefined ? { value: valueToVec3(input.value) } : {}),
          ...(input.interpolation !== undefined ? { interpolation: input.interpolation } : {}),
          ...(input.channel !== undefined ? { channel: input.channel } : {}),
        },
      });
      replaceAnimation(doc, next);
      saveProject(abs, doc);
      return { project: abs, updated: input.keyframe, animation: animSummary(next) };
    });
  },

  delete_keyframe(input: { project: string; animation: string; keyframe: string }): Result {
    return wrapErrors(() => {
      const { path: abs, doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      const next = deleteKeyframe(anim, input.keyframe);
      replaceAnimation(doc, next);
      saveProject(abs, doc);
      return { project: abs, deleted: input.keyframe, animation: animSummary(next) };
    });
  },

  batch_edit_keyframes(input: {
    project: string;
    animation: string;
    edits: Array<{
      keyframe: string;
      time?: number;
      value?: Value3;
      interpolation?: Interpolation;
    }>;
  }): Result {
    return wrapErrors(() => {
      assertInputLimit(
        Array.isArray(input.edits) && input.edits.length > 0 && input.edits.length <= 1000,
        'batch_edit_keyframes: 1..1000 Edits pro Aufruf.',
      );
      const { path: abs, doc } = openProject(input.project);
      let working = findAnimation(doc, input.animation);
      const results: Array<Result> = [];
      for (const edit of input.edits) {
        try {
          working = updateKeyframe(working, {
            keyframeUuid: edit.keyframe,
            patch: {
              ...(edit.time !== undefined ? { time: edit.time } : {}),
              ...(edit.value !== undefined ? { value: valueToVec3(edit.value) } : {}),
              ...(edit.interpolation !== undefined ? { interpolation: edit.interpolation } : {}),
            },
          });
          results.push({ keyframe: edit.keyframe, ok: true });
        } catch (e) {
          results.push({ keyframe: edit.keyframe, ok: false, error: (e as Error).message });
        }
      }
      replaceAnimation(doc, working);
      saveProject(abs, doc);
      return {
        project: abs,
        applied: results.filter((r) => r.ok).length,
        failed: results.filter((r) => !r.ok).length,
        results,
      };
    });
  },

  set_interpolation(input: {
    project: string;
    animation: string;
    interpolation: Interpolation;
    keyframe?: string;
    bone?: string;
    channel?: AnimationClip['animators'][string]['keyframes'][number]['channel'];
  }): Result {
    return wrapErrors(() => {
      const { path: abs, doc } = openProject(input.project);
      let working = findAnimation(doc, input.animation);
      const boneUuid = input.bone ? resolveBone(doc, input.bone).uuid : undefined;

      const targets: string[] = [];
      for (const [uuid, animator] of Object.entries(working.animators)) {
        if (boneUuid !== undefined && uuid !== boneUuid) continue;
        for (const kf of animator.keyframes) {
          if (input.keyframe && kf.uuid !== input.keyframe) continue;
          if (input.channel && kf.channel !== input.channel) continue;
          targets.push(kf.uuid);
        }
      }
      if (targets.length === 0) {
        throw new ToolError('Keine passenden Keyframes fuer die Filter gefunden.');
      }
      for (const id of targets) {
        working = updateKeyframe(working, {
          keyframeUuid: id,
          patch: { interpolation: input.interpolation },
        });
      }
      replaceAnimation(doc, working);
      saveProject(abs, doc);
      return { project: abs, updated: targets.length, keyframes: targets };
    });
  },

  set_animation_duration(input: {
    project: string;
    animation: string;
    length: number;
  }): Result {
    return wrapErrors(() => {
      const { path: abs, doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      const next = setDuration(anim, input.length);
      replaceAnimation(doc, next);
      saveProject(abs, doc);
      return { project: abs, animation: animSummary(next) };
    });
  },

  set_loop_mode(input: { project: string; animation: string; loop: LoopMode }): Result {
    return wrapErrors(() => {
      const { path: abs, doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      const next = setLoopMode(anim, input.loop);
      replaceAnimation(doc, next);
      saveProject(abs, doc);
      return { project: abs, animation: animSummary(next) };
    });
  },

  mirror_animation(input: {
    project: string;
    animation: string;
    sourceBone: string;
    targetBone: string;
    channels?: Array<AnimationClip['animators'][string]['keyframes'][number]['channel']>;
    mirrorAxes?: Array<'x' | 'y' | 'z'>;
  }): Result {
    return wrapErrors(() => {
      const { path: abs, doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      const next = mirrorClip(anim, {
        sourceBone: resolveBone(doc, input.sourceBone),
        targetBone: resolveBone(doc, input.targetBone),
        channels: input.channels ?? ['rotation', 'position'],
        mirrorAxes: input.mirrorAxes ?? ['x', 'y'],
      });
      replaceAnimation(doc, next);
      saveProject(abs, doc);
      return { project: abs, animation: animSummary(next) };
    });
  },

  generate_procedural_animation(input: {
    project: string;
    name: string;
    preset: string;
    bones: string[];
    duration?: number;
    amplitude?: number;
    axis?: 'x' | 'y' | 'z';
    fps?: number;
  }): Result {
    return wrapErrors(() => {
      if (input.amplitude !== undefined) {
        assertInputLimit(
          Number.isFinite(input.amplitude) && Math.abs(input.amplitude) <= 1e5,
          `generate_procedural_animation: amplitude ${String(input.amplitude)} ausserhalb +/-1e5.`,
        );
      }
      if (input.duration !== undefined) {
        assertInputLimit(
          Number.isFinite(input.duration) && input.duration > 0 && input.duration <= PROJECT_LIMITS.MAX_DURATION,
          `generate_procedural_animation: duration ${String(input.duration)} ausserhalb (0, ${PROJECT_LIMITS.MAX_DURATION}].`,
        );
      }
      const { path: abs, doc } = openProject(input.project);
      const preset = PROCEDURAL_PRESETS.find((p) => p.id === input.preset);
      if (!preset) {
        throw new ToolError(
          `Unbekanntes Preset '${input.preset}'. Bekannt: ${PROCEDURAL_PRESETS.map((p) => p.id).join(', ')}.`,
        );
      }
      if (doc.animations.some((a) => a.name === input.name)) {
        throw new ToolError(`Animation '${input.name}' existiert bereits.`);
      }
      const bones = input.bones.map((b) => resolveBone(doc, b));
      let anim = createClip({
        name: input.name,
        length: input.duration ?? 2,
        loop: preset.loop,
        uuid: `anim-${randomUUID()}`,
      });
      anim = generateProcedural(anim, {
        preset: preset.id,
        bones,
        duration: anim.length,
        amplitude: input.amplitude ?? preset.defaultAmplitude,
        axis: input.axis ?? preset.defaultAxis,
        fps: input.fps ?? 12,
        newId: () => `kf-${randomUUID()}`,
      });
      doc.animations.push(anim);
      saveProject(abs, doc);
      return { project: abs, preset: preset.id, animation: animSummary(anim) };
    });
  },

  list_presets(_input: Record<string, never>): Result {
    return { presets: PROCEDURAL_PRESETS };
  },

  validate_animation(input: { project: string; animation?: string }): Result {
    return wrapErrors(() => {
      const { doc } = openProject(input.project);
      const targets = input.animation ? [findAnimation(doc, input.animation)] : doc.animations;
      const reports = targets.map((anim) => ({
        animation: anim.name,
        ...validateClip(anim, doc.modelRef?.bones ?? []),
      }));
      return {
        ok: reports.every((r) => r.ok),
        animations: reports.length,
        reports,
      };
    });
  },

  evaluate_animation(input: {
    project: string;
    animation: string;
    times: number[];
  }): Result {
    return wrapErrors(() => {
      assertInputLimit(
        Array.isArray(input.times) && input.times.length > 0 && input.times.length <= 2000,
        'evaluate_animation: 1..2000 Zeitpunkte pro Aufruf.',
      );
      for (const t of input.times) {
        assertInputLimit(
          typeof t === 'number' && Number.isFinite(t) && Math.abs(t) <= PROJECT_LIMITS.MAX_DURATION,
          `evaluate_animation: Zeitpunkt ${String(t)} nicht endlich bzw. ausserhalb +/-${PROJECT_LIMITS.MAX_DURATION}s.`,
        );
      }
      const { doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      // Auswertung ausschliesslich ueber @moodlab/animation-core evaluateAt:
      // identischer Auswertungskern wie die Web-Oberflaeche.
      const poses = input.times.map((time) => ({ time, pose: evaluateAt(anim, time) }));
      return {
        animation: anim.name,
        length: anim.length,
        loop: anim.loop,
        poses,
      };
    });
  },

  export_bbmodel(input: {
    project: string;
    outputPath?: string;
    pretty?: boolean;
    /** true: vorhandenes Ziel ersetzen (bewusst). Default: Ueberschreiben wird verweigert. */
    overwrite?: boolean;
  }): Result {
    return wrapErrors(() => {
      const { doc } = openProject(input.project);
      const raw: JsonObject = (doc.modelRef?.raw as JsonObject | undefined) ?? ({
        meta: { model_format: 'figura', box_uv: true },
        name: doc.meta.name,
        elements: [],
        outliner: [],
      } as JsonObject);
      const text = serializeBbmodelJson(
        { meta: DEFAULT_META, clips: doc.animations },
        raw,
        input.pretty !== false,
      );
      const defaultOut = path.join(
        path.dirname(resolveWithinRoots(input.project, { mustExist: true })),
        `${slugify(doc.meta.name)}.bbmodel`,
      );
      // Blindes Ueberschreiben existierender Dateien wird verweigert
      // ([FILE_EXISTS]), sofern overwrite nicht explizit gesetzt ist.
      const abs = atomicWrite(input.outputPath ?? defaultOut, text, {
        overwrite: input.overwrite === true,
      });
      const keyframes = doc.animations.reduce((n, a) => n + countKeyframes(a), 0);
      return {
        outputPath: abs,
        bytes: Buffer.byteLength(text, 'utf8'),
        animations: doc.animations.length,
        keyframes,
        modelBacked: doc.modelRef !== null,
      };
    });
  },

  generate_lua(input: {
    project: string;
    animation: string;
    includeComments?: boolean;
  }): Result {
    return wrapErrors(() => {
      const { doc } = openProject(input.project);
      const anim = viewAnimation(findAnimation(doc, input.animation));
      const comments = input.includeComments !== false;
      const lines: string[] = [];
      lines.push('-- Generated by @moodlab/mcp-server (MoodLab Animation Studio).');
      if (comments) {
        lines.push(
          `-- Animation "${anim.name}" (length ${anim.length}s, loop=${anim.loop}), Keys in Grad/Einheiten.`,
          '-- Nutzung in Figura: Keyframes pro Bone pro Frame interpolieren und auf model parts anwenden.',
        );
      }
      lines.push('local M = {}');
      lines.push(`M.name = ${JSON.stringify(anim.name)}`);
      lines.push(`M.length = ${anim.length}`);
      lines.push(`M.loop = ${JSON.stringify(anim.loop)}`);
      lines.push('M.animators = {');
      for (const animator of Object.values(anim.animators)) {
        lines.push(`  [${JSON.stringify(animator.boneUuid)}] = {`);
        lines.push(`    name = ${JSON.stringify(animator.boneName)},`);
        lines.push('    keyframes = {');
        for (const kf of animator.keyframes) {
          lines.push(
            `      { channel = ${JSON.stringify(kf.channel)}, time = ${kf.time}, value = {${kf.value.join(', ')}}, interpolation = ${JSON.stringify(kf.interpolation)} },`,
          );
        }
        lines.push('    },');
        lines.push('  },');
      }
      lines.push('}');
      lines.push(`
-- einfache lineare Auswertung (Rundlauf) zu Zeit t (Sekunden)
function M.sample(channel, t)
  local out = {}
  for uuid, animator in pairs(M.animators) do
    local frames = {}
    for _, kf in ipairs(animator.keyframes) do
      if kf.channel == channel then frames[#frames + 1] = kf end
    end
    table.sort(frames, function(a, b) return a.time < b.time end)
    if #frames > 0 then
      local t0, t1 = frames[1], frames[#frames]
      local tt = t
      if M.loop == 'loop' and t1.time > t0.time then
        tt = t0.time + ((t - t0.time) % (t1.time - t0.time))
      end
      for i = 1, #frames - 1 do
        local a, b = frames[i], frames[i + 1]
        if tt >= a.time and tt <= b.time then
          local u = (b.time > a.time) and ((tt - a.time) / (b.time - a.time)) or 0
          local v = {}
          for k = 1, 3 do v[k] = a.value[k] + (b.value[k] - a.value[k]) * u end
          out[uuid] = v
          break
        end
      end
    end
  end
  return out
end

return M`);
      return {
        animation: anim.name,
        lua: lines.join('\n'),
        keyframes: countKeyframes(findAnimation(doc, input.animation)),
      };
    });
  },

  get_documentation(_input: Record<string, never>): Result {
    return {
      documentation: TOOL_DOCUMENTATION,
      activeImplementations: ACTIVE_IMPLEMENTATIONS,
    };
  },
};

export type ToolName = keyof typeof toolHandlers;

export const TOOL_NAMES = Object.keys(toolHandlers) as ToolName[];

const TOOL_DOCUMENTATION = [
  '# @moodlab/mcp-server — Tool-Referzeichnis',
  '',
  'Alle Daten liegen in Projekten (.moodlab.json, gemeinsames schemaVersion-1-',
  'Schema aus @moodlab/animation-core) NUR innerhalb der erlaubten',
  'Projektwurzeln (env `MOODLAB_PROJECT_ROOTS`, Trennzeichen `path.delimiter`,',
  'Standard: `./moodlab-projects`). Pfad-Traversierung, absolute Pfade',
  'ausserhalb und Symlink-Escapes werden mit echten Tests abgewiesen.',
  '',
  '## Pflichtfolge fuer einen ersten funktionsfaehigen Pfad',
  '1. `create_project(root, name)`',
  '2. `import_model(project, modelPath)` — liest .bbmodel',
  '3. `create_animation(project, name, length, loop)`',
  '4. `add_keyframe(project, animation, bone, channel, time, value)`',
  '5. `export_bbmodel(project, outputPath?)` — schreibt echte .bbmodel-Datei',
  '',
  '## Tools',
  '- create_project / get_project / save_project — Projektverwaltung',
  '- import_model / list_bones — Modell (.bbmodel) und Bones',
  '- list_animations / get_animation / create_animation',
  '- add_keyframe / update_keyframe / delete_keyframe / batch_edit_keyframes',
  '- set_interpolation / set_animation_duration / set_loop_mode',
  '- mirror_animation / generate_procedural_animation / list_presets',
  '- validate_animation / evaluate_animation / export_bbmodel / generate_lua',
  '- get_documentation',
  '',
  '## Einheiten',
  '- Zeit: Sekunden. Rotation: Grad. Position: Blockbench-Einheiten. Scale: Faktor.',
  '- Interpolation: `linear` | `catmullrom` (Modell-Enum des Shared Core).',
  '- Loop: `once` | `loop` | `hold` (Modell-Enum des Shared Core).',
  '- evaluate_animation wertet ueber denselben Kern (@moodlab/animation-core',
  '  evaluateAt) wie die Web-Oberflaeche aus — identische Posen bei identischen',
  '  Daten.',
  '',
  '## Sicherheit und Validierung (Abschnitt 8)',
  '- Jede Projektdatei wird vor jedem Schreiben tief validiert (Keyframes,',
  '  Animator-Daten, IDs, Referenzen, endliche Zahlen, strenge Maxima);',
  '  strukturierte Fehler `[CODE] message` mit CODE aus SCHEMA_INVALID,',
  '  NON_FINITE_NUMBER, OVER_LIMIT, BAD_ID, DUPLICATE_ID, BAD_REFERENCE,',
  '  BAD_KEYFRAME, TOO_LARGE, LINE_TOO_LONG, FILE_EXISTS, PATH_TRAVERSAL,',
  '  OUTSIDE_ROOT, SYMLINK_IN_PATH, NOT_FOUND.',
  '- Schreibvorgaenge sind atomar (tmp + fsync + rename, Ziel-Symlinks werden',
  '  abgelehnt); export_bbmodel verweigert blindes Ueberschreiben existierender',
  '  Dateien ([FILE_EXISTS]) — bewusstes Ueberschreiben nur mit overwrite=true.',
  '- Eingabegrenzen: Projektdatei max. 32 MiB, max. 500 Animationen, max.',
  '  20000 Keyframes pro Clip, Zeiten in [0, Clip-Laenge], Werte endlich inner-',
  '  halb +/-1e6 (Details: PROJECT_LIMITS in store.ts).',
  '',
  'Implementierungsquelle (Ehrlichkeit): siehe `activeImplementations`.',
  'Es gibt keine Ersatz-Implementierungen: fehlende Pakete sind ein Build-/',
  'Startfehler.',
].join('\n');
