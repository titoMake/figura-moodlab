/**
 * Export-Validierung mit maschinenlesbaren Fehlerdiagnosen.
 *
 * Jedes Issue hat: code (stabiler Fehlercode), severity ('error'|'warning'),
 * path (JSON-Pfad im Modell), message (lesbar) und optionale details.
 * ok === true genau dann, wenn keine Fehler (severity 'error') vorliegen.
 */

import type { AnimationDocument, Keyframe, Vec3 } from '@moodlab/animation-core';
import { validateDocument } from '@moodlab/animation-core';

import { createBoneLookup, mapAnimatorsToBones } from './boneMap.js';
import { serializeBbmodel } from './serialize.js';
import { parseBbmodel } from './parse.js';
import type { JsonObject, ModelStructure } from './types.js';

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  path: string;
  message: string;
  details?: JsonObject;
}

export interface ValidationResult {
  ok: boolean;
  issues: ValidationIssue[];
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  /** Maschinenlesbare Zusammenfassung. */
  summary: {
    clips: number;
    bones: number;
    elements: number;
    textures: number;
    errorCount: number;
    warningCount: number;
  };
}

export interface ValidateExportOptions {
  /** Rohe .bbmodel-Daten fuer Round-Trip-Stabilitaetspruefung. */
  raw?: JsonObject;
  /** Keyframe-Zeiten duerfen ausserhalb [0, length] liegen (sonst warning). */
  allowOutOfRangeKeyframes?: boolean;
}

function finite(v: Vec3): boolean {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

function checkKeyframe(kf: Keyframe, path: string, length: number, issues: ValidationIssue[], allowOOR: boolean): void {
  if (!Number.isFinite(kf.time)) {
    issues.push({
      code: 'invalid_keyframe_time',
      severity: 'error',
      path: `${path}.time`,
      message: `Keyframe-Zeit ist nicht endlich: ${String(kf.time)}`,
    });
    return;
  }
  if (kf.time < 0 || (length > 0 && kf.time > length + 1e-6)) {
    issues.push({
      code: 'keyframe_out_of_range',
      severity: allowOOR ? 'warning' : 'error',
      path: `${path}.time`,
      message: `Keyframe-Zeit ${kf.time} liegt ausserhalb [0, ${length}]`,
      details: { time: kf.time, length },
    });
  }
  if (kf.channel !== 'rotation' && kf.channel !== 'position' && kf.channel !== 'scale') {
    issues.push({
      code: 'invalid_channel',
      severity: 'error',
      path: `${path}.channel`,
      message: `Unbekannter channel '${String(kf.channel)}'`,
    });
  }
  if (kf.data_points.length === 0) {
    issues.push({
      code: 'empty_data_points',
      severity: 'error',
      path: `${path}.data_points`,
      message: 'Keyframe ohne data_points',
    });
  }
  kf.data_points.forEach((p, i) => {
    if (!finite(p)) {
      issues.push({
        code: 'invalid_data_point',
        severity: 'error',
        path: `${path}.data_points[${i}]`,
        message: 'Datenpunkt enthaelt nicht endliche Komponenten',
        details: { point: p as unknown as JsonObject },
      });
    }
  });
  if (kf.interpolation !== 'linear' && kf.interpolation !== 'catmullrom') {
    issues.push({
      code: 'invalid_interpolation',
      severity: 'error',
      path: `${path}.interpolation`,
      message: `Unbekannte interpolation '${String(kf.interpolation)}'`,
    });
  }
  if (!Number.isFinite(kf.color)) {
    issues.push({
      code: 'invalid_color',
      severity: 'error',
      path: `${path}.color`,
      message: `color muss endlich sein: ${String(kf.color)}`,
    });
  }
}

/**
 * Validiert Dokument + Modellstruktur (+ optional Rohdaten) fuer den Export.
 */
export function validateExport(
  document: AnimationDocument,
  model: ModelStructure,
  options: ValidateExportOptions = {},
): ValidationResult {
  const issues: ValidationIssue[] = [];

  const schema = validateDocument(document);
  for (const err of schema.errors) {
    issues.push({
      code: 'schema_invalid',
      severity: 'error',
      path: err.path,
      message: err.message,
    });
  }

  const seenClipUuids = new Set<string>();
  const seenClipNames = new Set<string>();
  for (const [ci, clip] of document.clips.entries()) {
    const clipPath = `clips[${ci}]`;
    if (clip.uuid !== '') {
      if (seenClipUuids.has(clip.uuid)) {
        issues.push({
          code: 'duplicate_clip_uuid',
          severity: 'error',
          path: `${clipPath}.uuid`,
          message: `Doppelte Animations-UUID '${clip.uuid}'`,
        });
      }
      seenClipUuids.add(clip.uuid);
    }
    if (clip.name === '') {
      issues.push({
        code: 'empty_clip_name',
        severity: 'error',
        path: `${clipPath}.name`,
        message: 'Animation ohne Namen',
      });
    } else if (seenClipNames.has(clip.name)) {
      issues.push({
        code: 'duplicate_clip_name',
        severity: 'error',
        path: `${clipPath}.name`,
        message: `Doppelter Animationsname '${clip.name}'`,
      });
    }
    seenClipNames.add(clip.name);

    if (!Number.isFinite(clip.length) || clip.length < 0) {
      issues.push({
        code: 'invalid_length',
        severity: 'error',
        path: `${clipPath}.length`,
        message: `Animationslaenge ungueltig: ${String(clip.length)}`,
      });
    }
    if (!Number.isFinite(clip.snapping) || clip.snapping <= 0) {
      issues.push({
        code: 'invalid_snapping',
        severity: 'error',
        path: `${clipPath}.snapping`,
        message: `Snapping ungueltig: ${String(clip.snapping)}`,
      });
    }

    for (const [boneUuid, animator] of Object.entries(clip.animators)) {
      const animatorPath = `${clipPath}.animators.${boneUuid}`;
      if (!model.bonesByUuid[boneUuid]) {
        const lookup = createBoneLookup(model);
        const fallback = lookup.resolve(animator.name);
        issues.push({
          code: 'unknown_bone_ref',
          severity: 'error',
          path: animatorPath,
          message: `Animator verweist auf unbekannten Bone '${boneUuid}'`,
          details: {
            boneUuid,
            animatorName: animator.name,
            fallbackUuid: fallback.uuid,
            fallbackMatchedBy: fallback.matchedBy,
          },
        });
      }
      animator.keyframes.forEach((kf, ki) => {
        checkKeyframe(kf, `${animatorPath}.keyframes[${ki}]`, clip.length, issues, options.allowOutOfRangeKeyframes ?? false);
      });
      const times = animator.keyframes.map((k) => k.time);
      for (let i = 1; i < times.length; i += 1) {
        if (times[i]! < times[i - 1]!) {
          issues.push({
            code: 'unsorted_keyframes',
            severity: 'warning',
            path: `${animatorPath}.keyframes`,
            message: 'Keyframes sind nicht aufsteigend sortiert',
          });
          break;
        }
      }
      const uuids = animator.keyframes.map((k) => k.uuid);
      if (new Set(uuids).size !== uuids.length) {
        issues.push({
          code: 'duplicate_keyframe_uuid',
          severity: 'error',
          path: `${animatorPath}.keyframes`,
          message: 'Doppelte Keyframe-UUIDs in einem animator',
        });
      }
    }
  }

  // Modellstruktur: Texturen inkl. d20_*/Bling-Referenzen duerfen nicht
  // auf nicht-existente Texturen zeigen; Gruppen-UUIDs muessen eindeutig sein.
  const seenBoneUuids = new Set<string>();
  model.bones.forEach((bone, i) => {
    if (seenBoneUuids.has(bone.uuid)) {
      issues.push({
        code: 'duplicate_bone_uuid',
        severity: 'error',
        path: `groups[${i}].uuid`,
        message: `Doppelte Bone-UUID '${bone.uuid}'`,
      });
    }
    seenBoneUuids.add(bone.uuid);
    if (bone.parent !== null && !model.bonesByUuid[bone.parent]) {
      issues.push({
        code: 'unknown_parent_ref',
        severity: 'warning',
        path: `groups[${i}]`,
        message: `Eltern-Bone '${bone.parent}' nicht im Modell`,
      });
    }
  });
  model.elements.forEach((element, i) => {
    for (const [side, face] of Object.entries(element.faces)) {
      if (face.texture !== null && (face.texture < 0 || face.texture >= model.textures.length)) {
        issues.push({
          code: 'unknown_texture_ref',
          severity: 'error',
          path: `elements[${i}].faces.${side}.texture`,
          message: `Textur-Index ${face.texture} existiert nicht (${model.textures.length} Texturen)`,
          details: { texture: face.texture, textureCount: model.textures.length },
        });
      }
      if (element.type === 'cube') {
        if (face.uv.length !== 4) {
          issues.push({
            code: 'invalid_face_uv',
            severity: 'error',
            path: `elements[${i}].faces.${side}.uv`,
            message: `Cube-Face-UV muss 4 Werte haben, hat ${face.uv.length}`,
          });
        }
      } else if (element.type === 'mesh') {
        const entries = Object.entries(face.meshUv ?? {});
        if (entries.length === 0) {
          issues.push({
            code: 'invalid_face_uv',
            severity: 'error',
            path: `elements[${i}].faces.${side}.meshUv`,
            message: 'Mesh-Face ohne Vertex-UVs',
          });
        } else if (entries.some(([, pair]) => pair.some((n) => !Number.isFinite(n)))) {
          issues.push({
            code: 'invalid_face_uv',
            severity: 'error',
            path: `elements[${i}].faces.${side}.meshUv`,
            message: 'Mesh-Vertex-UVs enthalten nicht endliche Werte',
          });
        }
      }
    }
  });

  // Round-Trip-Stabilitaet: unberuehrte Felder muessen strukturell
  // identisch bleiben (nur pruefbar, wenn Rohdaten uebergeben wurden).
  if (options.raw) {
    try {
      const { json } = serializeBbmodel(document, options.raw);
      const reParsed = parseBbmodel(json);
      const rawAnimations = Array.isArray(options.raw['animations']) ? (options.raw['animations'] as unknown[]) : [];
      const outAnimations = Array.isArray(json['animations']) ? (json['animations'] as unknown[]) : [];
      if (rawAnimations.length !== document.clips.length && outAnimations.length !== rawAnimations.length) {
        issues.push({
          code: 'serialization_unstable',
          severity: 'warning',
          path: 'animations',
          message: 'Animationsanzahl veraendert sich bei der Serialisierung',
          details: { before: rawAnimations.length, after: outAnimations.length },
        });
      }
      if (reParsed.model.bones.length !== model.bones.length || reParsed.model.elements.length !== model.elements.length) {
        issues.push({
          code: 'serialization_unstable',
          severity: 'error',
          path: 'model',
          message: 'Modellstruktur bleibt beim Round-Trip nicht identisch',
          details: {
            bonesBefore: model.bones.length,
            bonesAfter: reParsed.model.bones.length,
            elementsBefore: model.elements.length,
            elementsAfter: reParsed.model.elements.length,
          },
        });
      }
    } catch (err) {
      issues.push({
        code: 'serialization_unstable',
        severity: 'error',
        path: 'animations',
        message: `Serialisierungs-Round-Trip schlaegt fehl: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  return {
    ok: errors.length === 0,
    issues,
    errors,
    warnings,
    summary: {
      clips: document.clips.length,
      bones: model.bones.length,
      elements: model.elements.length,
      textures: model.textures.length,
      errorCount: errors.length,
      warningCount: warnings.length,
    },
  };
}

/** Formatiert Issues als JSON-Text (z.B. fuer CI-Ausgabe). */
export function formatIssues(issues: readonly ValidationIssue[]): string {
  return issues.map((issue) => JSON.stringify(issue)).join('\n');
}

/** Mappt animators eines Clips auf Modell-Bones (Fehlerdiagnostik-Export). */
export function boneMappingReport(model: ModelStructure, document: AnimationDocument): JsonObject {
  const report: JsonObject = {};
  for (const clip of document.clips) {
    report[clip.name] = mapAnimatorsToBones(model, clip).map((m) => ({
      boneUuid: m.boneUuid,
      animatorName: m.animatorName,
      resolvedUuid: m.resolution.uuid,
      matchedBy: m.resolution.matchedBy,
    })) as unknown as JsonObject;
  }
  return report;
}
