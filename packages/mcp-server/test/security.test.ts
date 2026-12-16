/**
 * Echte Dateisystem-Tests der Pfad-Sicherheitsschicht.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PathSecurityError, configuredRoots, resolveWithinRoots } from '../src/security.js';

let workspace: string;
let rootA: string;
let roots: string[];

beforeAll(() => {
  workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'moodlab-sec-'));
  rootA = path.join(workspace, 'root-a');
  fs.mkdirSync(rootA, { recursive: true });
  roots = [fs.realpathSync(rootA)];
});

afterAll(() => {
  fs.rmSync(workspace, { recursive: true, force: true });
});

describe('resolveWithinRoots', () => {
  it('erlaubt Pfade innerhalb der Wurzel (auch fuer noch fehlende Dateien)', () => {
    const abs = resolveWithinRoots(path.join(rootA, 'proj', 'x.moodlab.json'), { roots });
    expect(abs.startsWith(fs.realpathSync(rootA))).toBe(true);
  });

  it('weist Path-Traversal mit .. ab', () => {
    expect(() =>
      resolveWithinRoots(path.join(rootA, '..', 'outside.txt'), { roots }),
    ).toThrow(PathSecurityError);
  });

  it('weist absolute Pfade ausserhalb ab', () => {
    expect(() => resolveWithinRoots('/etc/passwd', { roots })).toThrow(PathSecurityError);
  });

  it('weist Nullbytes ab', () => {
    expect(() => resolveWithinRoots(`${rootA}/a\u0000b`, { roots })).toThrow(PathSecurityError);
  });

  it('verhindert Symlink-Escapes', () => {
    const outside = path.join(workspace, 'outside.txt');
    fs.writeFileSync(outside, 'geheim');
    const link = path.join(rootA, 'escape.txt');
    fs.symlinkSync(outside, link);
    expect(() => resolveWithinRoots(link, { roots })).toThrow(PathSecurityError);
  });

  it('mustExist verlangt existierende Ziele, schlaegt innerhalb der Wurzel aber an', () => {
    const realFile = path.join(rootA, 'real.txt');
    fs.writeFileSync(realFile, 'ok');
    expect(resolveWithinRoots(realFile, { roots, mustExist: true })).toBe(fs.realpathSync(realFile));
    expect(() =>
      resolveWithinRoots(path.join(rootA, 'fehlt.txt'), { roots, mustExist: true }),
    ).toThrow(PathSecurityError);
  });

  it('configuredRoots respektiert MOODLAB_PROJECT_ROOTS und legt Wurzeln an', () => {
    const envRoot = path.join(workspace, 'env-root');
    const list = configuredRoots({ MOODLAB_PROJECT_ROOTS: envRoot }, workspace);
    expect(list).toHaveLength(1);
    expect(fs.existsSync(list[0])).toBe(true);
  });
});
