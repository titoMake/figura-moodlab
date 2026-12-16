/**
 * Projektspeicher (.moodlab.json): Laden/Schreiben, atomar, ausschliesslich
 * innerhalb der erlaubten Projektwurzeln (via `security.ts`).
 */

import fs from 'node:fs';
import path from 'node:path';
import type { ProjectDocument } from './contracts/index.js';
import { resolveWithinRoots } from './security.js';

export class ProjectError extends Error {}

export function loadProject(projectPath: string, roots?: string[]): { path: string; doc: ProjectDocument } {
  const abs = resolveWithinRoots(projectPath, { mustExist: true, roots });
  const text = fs.readFileSync(abs, 'utf8');
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch (e) {
    throw new ProjectError(`Projektdatei ist kein gueltiges JSON: ${(e as Error).message}`);
  }
  assertProjectShape(doc);
  return { path: abs, doc: doc as ProjectDocument };
}

export function assertProjectShape(doc: unknown): void {
  const d = doc as Partial<ProjectDocument> | null;
  if (!d || typeof d !== 'object') throw new ProjectError('Projekt muss ein JSON-Objekt sein.');
  if (typeof d.schemaVersion !== 'number' || d.schemaVersion < 1) {
    throw new ProjectError('schemaVersion (Zahl >= 1) fehlt.');
  }
  if (!Array.isArray(d.animations)) throw new ProjectError('animations (Array) fehlt.');
  if (!d.meta || typeof d.meta !== 'object') throw new ProjectError('meta (Objekt) fehlt.');
  for (const anim of d.animations) {
    const a = anim as unknown as Record<string, unknown>;
    if (typeof a.id !== 'string' || typeof a.name !== 'string') {
      throw new ProjectError('Jede Animation braucht id und name.');
    }
    if (typeof a.length !== 'number' || a.length <= 0) {
      throw new ProjectError(`Animation '${a.name}': length muss > 0 sein.`);
    }
    if (!['once', 'loop', 'pingpong'].includes(String(a.loop))) {
      throw new ProjectError(`Animation '${a.name}': loop muss once|loop|pingpong sein.`);
    }
    if (!a.animators || typeof a.animators !== 'object') {
      throw new ProjectError(`Animation '${a.name}': animators (Objekt) fehlt.`);
    }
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
  doc: ProjectDocument,
  roots?: string[],
): string {
  assertProjectShape(doc);
  const stamped: ProjectDocument = {
    ...doc,
    meta: { ...doc.meta, updatedAt: new Date().toISOString() },
  };
  return atomicWrite(projectPath, `${JSON.stringify(stamped, null, 2)}\n`, roots);
}

export function projectDir(projectAbsPath: string): string {
  return path.dirname(projectAbsPath);
}
