/**
 * Projektspeicher (.moodlab.json): Laden/Schreiben, atomar, ausschliesslich
 * innerhalb der erlaubten Projektwurzeln (via `security.ts`).
 *
 * Die Dokumentstruktur kommt IMMER ueber das gemeinsame, versionierte
 * Schema aus `@moodlab/animation-core` (schemaVersion 1). Ein fehlendes
 * oder inkompatibles Schema ist ein klarer Lesefehler — kein stoler
 * Weiterlauf mit Ersatzdaten.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  parseMoodLabProject,
  type MoodLabProjectDocument,
  ProjectSchemaError,
} from '@moodlab/animation-core';
import { resolveWithinRoots } from './security.js';

export class ProjectError extends Error {}

export function loadProject(projectPath: string, roots?: string[]): { path: string; doc: MoodLabProjectDocument } {
  const abs = resolveWithinRoots(projectPath, { mustExist: true, roots });
  const text = fs.readFileSync(abs, 'utf8');
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch (e) {
    throw new ProjectError(`Projektdatei ist kein gueltiges JSON: ${(e as Error).message}`);
  }
  try {
    return { path: abs, doc: parseMoodLabProject(doc) };
  } catch (e) {
    if (e instanceof ProjectSchemaError) {
      throw new ProjectError(e.message);
    }
    throw e;
  }
}

/** Atomarer Schreibvorgang (tmp + rename) innerhalb der erlaubten Wurzeln. */
export function atomicWrite(filePath: string, text: string, roots?: string[]): string {
  const abs = resolveWithinRoots(filePath, { roots });
  const tmp = `${abs}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, abs);
  return abs;
}

export function saveProject(
  projectPath: string,
  doc: MoodLabProjectDocument | Record<string, unknown>,
  roots?: string[],
): string {
  const valid = parseMoodLabProject(doc);
  const stamped: MoodLabProjectDocument = {
    ...valid,
    meta: { ...valid.meta, updatedAt: new Date().toISOString() },
  };
  return atomicWrite(projectPath, `${JSON.stringify(stamped, null, 2)}\n`, roots);
}

export function projectDir(projectAbsPath: string): string {
  return path.dirname(projectAbsPath);
}
