/**
 * Gemeinsames `.moodlab.json`-Projektschema (`schemaVersion` 1) in der
 * Web-App: identisches Modul zu `@moodlab/mcp-server` — beide Konsumenten
 * validieren und erzeugen Projektdokumente ausschliesslich ueber
 * `@moodlab/animation-core` (`parseMoodLabProject`/`validateMoodLabProject`/
 * `createMoodLabProject`). Diese Schicht ist nur die Web-taugliche Fassade.
 */

import {
  createMoodLabProject,
  parseMoodLabProject,
  validateMoodLabProject,
  type CreateProjectInput,
  type MoodLabProjectDocument,
} from '@moodlab/animation-core';

export type { MoodLabProjectDocument };

export function isMoodLabProject(data: unknown): boolean {
  return validateMoodLabProject(data).ok;
}

/** Erstellt ein gueltiges Projekt-Dokument ueber das gemeinsame Schema. */
export function newProjectDocument(input: CreateProjectInput): MoodLabProjectDocument {
  return createMoodLabProject(input);
}

/** Validiert/parsst ein Projekt; wirft bei Schemafehlern mit Pfad+Meldung. */
export function readProjectDocument(data: unknown): MoodLabProjectDocument {
  return parseMoodLabProject(data);
}

/** Klassifikationsergebnis fuer Import-Analysen. */
export function classifyProject(data: unknown): {
  ok: boolean;
  schemaVersion: number | null;
  animationNames: string[];
  errors: Array<{ path: string; message: string }>;
} {
  const validation = validateMoodLabProject(data);
  if (!validation.ok) {
    return { ok: false, schemaVersion: null, animationNames: [], errors: validation.errors };
  }
  const doc = parseMoodLabProject(data);
  return {
    ok: true,
    schemaVersion: doc.schemaVersion,
    animationNames: doc.animations.map((a) => a.name),
    errors: [],
  };
}
