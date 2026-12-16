/**
 * Tool-Implementierungen (22 Tools). Jeder Handler ist eine reine Funktion
 * auf Dateiebene — das MCP-Register in `server.ts` kapselt sie nur. Tests
 * rufen diese Funktionen direkt auf.
 *
 * Konventionen:
 *  - Pfade: nur innerhalb der erlaubten Projektwurzeln (security.ts).
 *  - Logik: AnimationCoreScope / FiguraFormatScope via bridge.ts
 *    (Vertrag: src/contracts/index.ts).
 *  - Fehler: `ToolError` mit Klartext; der Server meldet sie als Tool-Error.
 */

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type {
  Animation,
  BoneInfo,
  Channel,
  InterpolationMode,
  LoopMode,
  ProjectDocument,
  Value3,
} from './contracts/index.js';
import { getAnimationCore, getFiguraFormat, describeActiveImplementations } from './bridge.js';
import { configuredRoots, resolveWithinRoots } from './security.js';
import { atomicWrite, loadProject, saveProject } from './store.js';
import { PROCEDURAL_PRESETS } from './core/procedural.js';
import { animationsFromBbmodel, buildExportDocument } from './core/bbmodel.js';

export class ToolError extends Error {}

type Result = Record<string, unknown>;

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

function countKeyframes(anim: Animation): number {
  return Object.values(anim.animators).reduce((n, a) => n + a.keyframes.length, 0);
}

function animSummary(anim: Animation): Result {
  return {
    id: anim.id,
    name: anim.name,
    length: anim.length,
    loop: anim.loop,
    boneCount: Object.keys(anim.animators).length,
    keyframeCount: countKeyframes(anim),
  };
}

function findAnimation(doc: ProjectDocument, idOrName: string): Animation {
  const anim = doc.animations.find((a) => a.id === idOrName) ??
    doc.animations.find((a) => a.name === idOrName);
  if (!anim) {
    throw new ToolError(
      `Animation '${idOrName}' nicht gefunden (vorhanden: ${doc.animations.map((a) => a.name).join(', ') || '-'}).`,
    );
  }
  return anim;
}

function replaceAnimation(doc: ProjectDocument, anim: Animation): void {
  const idx = doc.animations.findIndex((a) => a.id === anim.id);
  if (idx < 0) throw new ToolError(`Animation '${anim.id}' nicht im Projekt.`);
  doc.animations[idx] = anim;
}

function resolveBone(doc: ProjectDocument, bone: string): BoneInfo {
  const bones = doc.modelRef?.bones ?? [];
  const found = bones.find((b) => b.uuid === bone) ?? bones.find((b) => b.name === bone);
  if (!found) {
    throw new ToolError(
      `Bone '${bone}' nicht im Modell (import_model noetig? Bones: ${bones.map((b) => b.name).join(', ') || '-'}).`,
    );
  }
  return found;
}

function openProject(project: string): { path: string; doc: ProjectDocument } {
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
    // Tool-Grenze: jeder Fehler wird als ToolError mit Klartext gemeldet
    // (auch PathSecurityError/ProjectError/FormatError aus den Fachschichten).
    if (e instanceof ToolError) throw e;
    if (e instanceof Error) throw new ToolError(e.message);
    throw e;
  }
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
      const core = getAnimationCore();
      void core; // Projektlogik ist dokumentenbasiert, Core deckt Animationen ab
      const rootAbs = resolveWithinRoots(input.root);
      fs.mkdirSync(rootAbs, { recursive: true });
      if (!fs.statSync(rootAbs).isDirectory()) {
        throw new ToolError(`root ist kein Verzeichnis: ${input.root}`);
      }
      if (!input.name.trim()) throw new ToolError('name darf nicht leer sein.');
      const projectFile = path.join(rootAbs, `${slugify(input.name)}.moodlab.json`);
      if (fs.existsSync(projectFile)) {
        throw new ToolError(`Projekt existiert bereits: ${projectFile}`);
      }
      const now = new Date().toISOString();
      const doc: ProjectDocument = {
        schemaVersion: 1,
        modelRef: null,
        animations: [],
        meta: {
          name: input.name,
          description: input.description ?? '',
          category: input.category ?? 'allgemein',
          tags: input.tags ?? [],
          createdAt: now,
          updatedAt: now,
        },
      };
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
      const doc = input.document as unknown as ProjectDocument;
      const abs = saveProject(input.project, doc);
      return { project: abs, saved: true, animations: doc.animations.length };
    });
  },

  import_model(input: { project: string; modelPath: string; importAnimations?: boolean }): Result {
    return wrapErrors(() => {
      const fmt = getFiguraFormat();
      const { path: projectAbs, doc } = openProject(input.project);
      const modelAbs = resolveWithinRoots(input.modelPath, { mustExist: true });
      const raw = fmt.parseBbmodel(fs.readFileSync(modelAbs, 'utf8'));
      const bones = fmt.extractBones(raw);
      const elements = (raw.elements as Array<Record<string, unknown>>)
        .filter((el) => typeof el.uuid === 'string')
        .map((el) => ({ uuid: String(el.uuid), name: String(el.name ?? el.uuid) }));

      // Verlustfreier Rundum-Lauf: Rohdaten bleiben erhalten.
      doc.modelRef = { source: modelAbs, bones, elements, raw };

      let importedAnimations = 0;
      if (input.importAnimations !== false && doc.animations.length === 0) {
        const parsed = animationsFromBbmodel(raw);
        doc.animations = parsed;
        importedAnimations = parsed.length;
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
      return { animation: findAnimation(doc, input.animation) };
    });
  },

  create_animation(input: {
    project: string;
    name: string;
    length?: number;
    loop?: LoopMode;
  }): Result {
    return wrapErrors(() => {
      const core = getAnimationCore();
      const { path: abs, doc } = openProject(input.project);
      if (doc.animations.some((a) => a.name === input.name)) {
        throw new ToolError(`Animation '${input.name}' existiert bereits.`);
      }
      const anim = core.createAnimation({
        name: input.name,
        length: input.length ?? 1,
        loop: input.loop ?? 'once',
      });
      // stabile, im Projekt eindeutige id
      anim.id = `anim-${randomUUID()}`;
      doc.animations.push(anim);
      saveProject(abs, doc);
      return { project: abs, animation: animSummary(anim), id: anim.id };
    });
  },

  add_keyframe(input: {
    project: string;
    animation: string;
    bone: string;
    channel: Channel;
    time: number;
    value: Value3;
    interpolation?: InterpolationMode;
  }): Result {
    return wrapErrors(() => {
      const core = getAnimationCore();
      const { path: abs, doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      const bone = resolveBone(doc, input.bone);
      const next = core.addKeyframe(anim, {
        bone,
        channel: input.channel,
        time: input.time,
        value: input.value,
        interpolation: input.interpolation ?? 'normal',
        newId: () => `kf-${randomUUID()}`,
      });
      replaceAnimation(doc, next);
      saveProject(abs, doc);
      const created = Object.values(next.animators)
        .flatMap((a) => a.keyframes)
        .filter((k) => k.time === input.time && k.channel === input.channel)
        .at(-1);
      return { project: abs, keyframe: created, animation: animSummary(next) };
    });
  },

  update_keyframe(input: {
    project: string;
    animation: string;
    keyframe: string;
    time?: number;
    value?: Value3;
    interpolation?: InterpolationMode;
    channel?: Channel;
  }): Result {
    return wrapErrors(() => {
      const core = getAnimationCore();
      const { path: abs, doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      const next = core.updateKeyframe(anim, {
        keyframeId: input.keyframe,
        patch: {
          ...(input.time !== undefined ? { time: input.time } : {}),
          ...(input.value !== undefined ? { value: input.value } : {}),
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
      const core = getAnimationCore();
      const { path: abs, doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      const next = core.deleteKeyframe(anim, input.keyframe);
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
      interpolation?: InterpolationMode;
    }>;
  }): Result {
    return wrapErrors(() => {
      const core = getAnimationCore();
      const { path: abs, doc } = openProject(input.project);
      let working = findAnimation(doc, input.animation);
      const results: Array<Result> = [];
      for (const edit of input.edits) {
        try {
          working = core.updateKeyframe(working, {
            keyframeId: edit.keyframe,
            patch: {
              ...(edit.time !== undefined ? { time: edit.time } : {}),
              ...(edit.value !== undefined ? { value: edit.value } : {}),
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
    interpolation: InterpolationMode;
    keyframe?: string;
    bone?: string;
    channel?: Channel;
  }): Result {
    return wrapErrors(() => {
      const core = getAnimationCore();
      const { path: abs, doc } = openProject(input.project);
      let working = findAnimation(doc, input.animation);
      const boneUuid = input.bone ? resolveBone(doc, input.bone).uuid : undefined;

      const targets: string[] = [];
      for (const [uuid, animator] of Object.entries(working.animators)) {
        if (boneUuid !== undefined && uuid !== boneUuid) continue;
        for (const kf of animator.keyframes) {
          if (input.keyframe && kf.id !== input.keyframe) continue;
          if (input.channel && kf.channel !== input.channel) continue;
          targets.push(kf.id);
        }
      }
      if (targets.length === 0) {
        throw new ToolError('Keine passenden Keyframes fuer die Filter gefunden.');
      }
      for (const id of targets) {
        working = core.updateKeyframe(working, {
          keyframeId: id,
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
      const core = getAnimationCore();
      const { path: abs, doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      const next = core.setAnimationDuration(anim, input.length);
      replaceAnimation(doc, next);
      saveProject(abs, doc);
      return { project: abs, animation: animSummary(next) };
    });
  },

  set_loop_mode(input: { project: string; animation: string; loop: LoopMode }): Result {
    return wrapErrors(() => {
      const core = getAnimationCore();
      const { path: abs, doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      const next = core.setLoopMode(anim, input.loop);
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
    channels?: Channel[];
    mirrorAxes?: Array<'x' | 'y' | 'z'>;
  }): Result {
    return wrapErrors(() => {
      const core = getAnimationCore();
      const { path: abs, doc } = openProject(input.project);
      const anim = findAnimation(doc, input.animation);
      const next = core.mirrorAnimation(anim, {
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
      const core = getAnimationCore();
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
      let anim = core.createAnimation({
        name: input.name,
        length: input.duration ?? 2,
        loop: preset.loop,
      });
      anim.id = `anim-${randomUUID()}`;
      anim = core.generateProcedural(anim, {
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
      const core = getAnimationCore();
      const { doc } = openProject(input.project);
      const targets = input.animation ? [findAnimation(doc, input.animation)] : doc.animations;
      const reports = targets.map((anim) => ({
        animation: anim.name,
        ...core.validateAnimation(anim, doc.modelRef?.bones ?? []),
      }));
      return {
        ok: reports.every((r) => r.ok),
        animations: reports.length,
        reports,
      };
    });
  },

  export_bbmodel(input: {
    project: string;
    outputPath?: string;
    pretty?: boolean;
  }): Result {
    return wrapErrors(() => {
      const fmt = getFiguraFormat();
      const { doc } = openProject(input.project);
      const exportDoc = buildExportDocument(
        doc.modelRef?.raw ?? null,
        doc.animations,
        doc.meta.name,
      );
      const text = fmt.serializeBbmodel(exportDoc);
      const defaultOut = path.join(
        path.dirname(resolveWithinRoots(input.project, { mustExist: true })),
        `${slugify(doc.meta.name)}.bbmodel`,
      );
      const abs = atomicWrite(input.outputPath ?? defaultOut, text);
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
      const anim = findAnimation(doc, input.animation);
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
        keyframes: countKeyframes(anim),
      };
    });
  },

  get_documentation(_input: Record<string, never>): Result {
    return {
      documentation: TOOL_DOCUMENTATION,
      activeImplementations: describeActiveImplementations(),
    };
  },
};

export type ToolName = keyof typeof toolHandlers;

export const TOOL_NAMES = Object.keys(toolHandlers) as ToolName[];

const TOOL_DOCUMENTATION = [
  '# @moodlab/mcp-server — Tool-Referzeichnis',
  '',
  'Alle Daten liegen in Projekten (.moodlab.json) NUR innerhalb der erlaubten',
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
  '- validate_animation / export_bbmodel / generate_lua / get_documentation',
  '',
  '## Einheiten',
  '- Zeit: Sekunden. Rotation: Grad. Position: Blockbench-Einheiten. Scale: Faktor.',
  '',
  'Implementierungsquelle (Ehrlichkeit): siehe `activeImplementations`.',
].join('\n');
