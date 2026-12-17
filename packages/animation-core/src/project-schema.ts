/**
 * Gemeinsames, versioniertes Projektschema fuer `.moodlab.json`.
 *
 * Dieses Modul ist die EINE Wahrheit ueber das Projektschema: `@moodlab/mcp-server`
 * (store.ts/tools.ts) und die Web-App (apps/web) lesen und schreiben Projekte
 * ausschliesslich ueber diese Definition. `schemaVersion` ist der
 * Versionsschluessel; die erste veroeffentlichte Version ist 1.
 *
 * Modellstruktur:
 *  - `animations[]` sind vollstaendige AnimationClip-Objekte im
 *    .bbmodel-Feldformat (siehe `types.ts` — genau das Format, das
 *    `@moodlab/figura-format` parst und serialisiert).
 *  - `modelRef.raw` haelt die Modellrohdaten verlustfrei (wird von der
 *    Validierung nicht angetastet).
 *
 * Validierungstriebwerk: zod (Laufzeit), Typen werden daraus abgeleitet.
 * Unbekannte Felder auf Projekt-/Meta-/modelRef-Ebene bleiben erhalten;
 * innerhalb der Clip-Struktur gilt das Schema normativ (Rohdaten liegen
 * gesichert in `modelRef.raw`).
 */

import { z } from 'zod';
import type { AnimationClip } from './types.js';
import { AnimationClipSchema } from './schema.js';

/** Erste (und aktuell einzige) Version des .moodlab.json-Schemas. */
export const MOODLAB_SCHEMA_VERSION = 1;

export const BoneRefSchema = z.object({
  uuid: z.string().min(1),
  name: z.string(),
  parent: z.string().nullable(),
});

export const ElementRefSchema = z.object({
  uuid: z.string().min(1),
  name: z.string(),
});

export const ModelRefSchema = z.looseObject({
  source: z.string(),
  bones: z.array(BoneRefSchema),
  elements: z.array(ElementRefSchema),
  /** Originaldokument (.bbmodel-Rohdaten), verlustfrei; bleibt unangetastet. */
  raw: z.unknown(),
});

const DEFAULT_META_VALUES = {
  name: '',
  description: '',
  category: 'allgemein',
  tags: [] as string[],
  createdAt: '',
  updatedAt: '',
} as const;

export const ProjectMetaSchema = z.looseObject({
  name: z.string().default(DEFAULT_META_VALUES.name),
  description: z.string().default(DEFAULT_META_VALUES.description),
  category: z.string().default(DEFAULT_META_VALUES.category),
  tags: z.array(z.string()).default([...DEFAULT_META_VALUES.tags]),
  createdAt: z.string().default(DEFAULT_META_VALUES.createdAt),
  updatedAt: z.string().default(DEFAULT_META_VALUES.updatedAt),
});

export const MoodLabProjectSchema = z.looseObject({
  schemaVersion: z.literal(MOODLAB_SCHEMA_VERSION),
  modelRef: ModelRefSchema.nullable().default(null),
  animations: z.array(AnimationClipSchema).default([]),
  meta: ProjectMetaSchema.default({ ...DEFAULT_META_VALUES, tags: [] }),
});

export interface BoneRef {
  uuid: string;
  name: string;
  parent: string | null;
}

export interface ElementRef {
  uuid: string;
  name: string;
}

export interface ModelRef {
  source: string;
  bones: BoneRef[];
  elements: ElementRef[];
  raw: unknown;
}

export interface ProjectMeta {
  name: string;
  description: string;
  category: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

/** Das gemeinsame Projekt-Dokument (`.moodlab.json`, schemaVersion 1). */
export interface MoodLabProjectDocument {
  schemaVersion: number;
  modelRef: ModelRef | null;
  animations: AnimationClip[];
  meta: ProjectMeta;
}

export interface ProjectValidation {
  ok: boolean;
  errors: Array<{ path: string; message: string }>;
}

export class ProjectSchemaError extends Error {
  readonly issues: Array<{ path: string; message: string }>;

  constructor(message: string, issues: Array<{ path: string; message: string }> = []) {
    super(message);
    this.name = 'ProjectSchemaError';
    this.issues = issues;
  }
}

/** Validiert ein Projekt gegen das gemeinsame Schema (maschinenlesbare Fehler). */
export function validateMoodLabProject(value: unknown): ProjectValidation {
  const result = MoodLabProjectSchema.safeParse(value);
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

/**
 * Parst und validiert ein Projekt; wirft `ProjectSchemaError` mit
 * Pfad+Meldung je Fehler. Eine fehlende oder unbekannte `schemaVersion`
 * ist ein klarer Fehler (kein stiller Weiterlauf).
 */
export function parseMoodLabProject(value: unknown): MoodLabProjectDocument {
  const result = MoodLabProjectSchema.safeParse(value);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => ({
      path: issue.path.map((p) => String(p)).join('.'),
      message: issue.message,
    }));
    const detail = issues.map((i) => `${i.path || '(root)'}: ${i.message}`).join('; ');
    throw new ProjectSchemaError(
      `Ungueltiges .moodlab.json-Projekt (schemaVersion ${MOODLAB_SCHEMA_VERSION}): ${detail}`,
      issues,
    );
  }
  return result.data as MoodLabProjectDocument;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  category?: string;
  tags?: string[];
  /** ISO-Zeitstempel fuer createdAt/updatedAt (Default: jetzt). */
  now?: string;
}

/** Erzeugt ein gueltiges neues Projekt-Dokument (schemaVersion 1). */
export function createMoodLabProject(input: CreateProjectInput): MoodLabProjectDocument {
  if (typeof input.name !== 'string' || input.name.trim() === '') {
    throw new ProjectSchemaError('Projektname darf nicht leer sein.');
  }
  const now = input.now ?? new Date().toISOString();
  const doc: MoodLabProjectDocument = {
    schemaVersion: MOODLAB_SCHEMA_VERSION,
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
  return parseMoodLabProject(doc);
}
