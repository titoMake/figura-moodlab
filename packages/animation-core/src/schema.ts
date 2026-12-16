/**
 * Zod-Schemas zur Laufzeitvalidierung der Modellstruktur.
 * Striktes TypeScript: Eingaben sind `unknown`, Typen kommen aus den Schemas.
 */

import { z } from 'zod';
import type { AnimationDocument, AnimationClip, Keyframe } from './types.js';

export const Vec3Schema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  z: z.number().finite(),
});

export const KeyframeSchema = z.object({
  uuid: z.string().min(1),
  time: z.number().finite(),
  channel: z.enum(['rotation', 'position', 'scale']),
  data_points: z.array(Vec3Schema).min(1),
  interpolation: z.enum(['linear', 'catmullrom']),
  color: z.number().finite(),
});

export const AnimatorSchema = z.object({
  name: z.string(),
  type: z.literal('bone'),
  rotation_global: z.boolean(),
  quaternion_interpolation: z.boolean(),
  keyframes: z.array(KeyframeSchema),
});

export const AnimationClipSchema = z.object({
  uuid: z.string().min(1),
  name: z.string().min(1),
  length: z.number().finite().nonnegative(),
  loop: z.enum(['once', 'loop', 'hold']),
  override: z.boolean(),
  snapping: z.number().finite().positive(),
  animators: z.record(z.string(), AnimatorSchema),
});

export const DocumentMetaSchema = z.object({
  format_version: z.string().min(1),
  model_format: z.string().min(1),
  name: z.string().optional(),
});

export const AnimationDocumentSchema = z.object({
  meta: DocumentMetaSchema,
  clips: z.array(AnimationClipSchema),
});

export interface DocumentValidation {
  ok: boolean;
  errors: Array<{ path: string; message: string }>;
}

/** Validiert ein Dokument; Fehler liefern Pfad + Meldung (maschinenlesbar). */
export function validateDocument(value: unknown): DocumentValidation {
  const result = AnimationDocumentSchema.safeParse(value);
  if (result.success) {
    return { ok: true, errors: [] };
  }
  return {
    ok: false,
    errors: result.error.issues.map((issue) => ({
      path: issue.path.map((p) => String(p)).join('.'),
      message: issue.message,
    })),
  };
}

/** Assert-Variante: wirft ZodError bei ungueltigen Dokumenten. */
export function parseDocument(value: unknown): AnimationDocument {
  return AnimationDocumentSchema.parse(value) as AnimationDocument;
}

export function isAnimationClip(value: unknown): value is AnimationClip {
  return AnimationClipSchema.safeParse(value).success;
}

export function isKeyframe(value: unknown): value is Keyframe {
  return KeyframeSchema.safeParse(value).success;
}
