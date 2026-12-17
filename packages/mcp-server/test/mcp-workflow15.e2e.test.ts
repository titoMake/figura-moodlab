/**
 * Mission 2, Abschnitt 8 — erweiterter realer MCP-Workflow-Test (15 Schritte)
 * gegen den GEBAUTEN Server (dist/index.js) ueber stdio mit dem echten
 * MCP-SDK-Client, echten Dateien und dem ECHTEN Modell
 * (packages/figura-format/data/source-model.json — 164 Bones, 340 Elemente,
 * 36 reale Animationen), geparst vom echten Parser (@moodlab/figura-format).
 *
 * Die 15 Schritte (je ein `it` = ein verifizierter Schritt ueber den
 * Standard-Transport, echte Tool-Aufrufe, echte Datei-Checks):
 *   1. Projekt erstellen (create_project)
 *   2. Reales .bbmodel importieren (import_model)
 *   3. Hierarchie lesen (list_bones + Elternkette Root->Nack->Head)
 *   4. Animation erstellen (create_animation)
 *   5. Keyframes hinzufuegen (add_keyframe x2)
 *   6. Prozedurale Bewegung ergaenzen (generate_procedural_animation)
 *   7. Animation auswerten (evaluate_animation)
 *   8. Animation validieren (validate_animation)
 *   9. Projekt speichern (get_project -> save_project -> get_project)
 *  10. .bbmodel exportieren (export_bbmodel, echte Datei)
 *  11. Exportiertes Modell erneut importieren (import_model in Projekt 2)
 *  12. Datenvergleich mit dem Web-Konsumenten: die ECHTEN Funktionen aus
 *      apps/web (readProjectDocument/classifyProject/poseAtTime) lesen genau
 *      die Dateien, die der MCP-Server schreibt. Das echte Oeffnen der
 *      Web-Oberflaeche im Browser ist hier NICHT Teil des Laufs (manueller
 *      Nachtest, dokumentiert als Limit).
 *  13. Rundlauf-Treue: identische Posen fuer die erneut importierte Animation
 *  14. Persistenz: Speichern + erneutes Laden von Projekt 2
 *  15. Sicherheits-Regressionschecks ueber den Transport (Traversal, absolute
 *      Pfade, Symlink-Escape, Blind-Ueberschreiben, Tiefvalidierung)
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
// Web-Konsument (lesen-only): dieselben Funktionen, die apps/web beim Oeffnen
// eines Projekts benutzt (Import aus apps/web ist der bestehende, bereits in
// shared-core-e2e.test.ts genutzte Integrationspunkt).
import {
  readProjectDocument,
  classifyProject,
} from '../../../apps/web/src/lib/projectDocument.js';
import { poseAtTime } from '../../../apps/web/src/lib/poseEvaluation.js';

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const realModel = path.resolve(packageDir, '..', 'figura-format', 'data', 'source-model.json');

let workspace: string;
let root: string;
let client: Client;
let project1: string;
let project2: string;
let exportedPath: string;
let step7Poses: Array<{ time: number; pose: Record<string, unknown> }>;
let step7Times = [0, 0.5, 1, 1.5, 2];

type ToolResult = { content: Array<{ type: string; text?: string }>; isError?: boolean };

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const res = (await client.callTool({ name, arguments: args })) as unknown as ToolResult;
  if (res.isError) {
    throw new Error(`${name} -> isError: ${res.content[0]?.text ?? ''}`);
  }
  return JSON.parse(res.content[0]?.text ?? '{}') as T;
}

async function callExpectError(name: string, args: Record<string, unknown>): Promise<string> {
  const res = (await client.callTool({ name, arguments: args })) as unknown as ToolResult;
  expect(res.isError).toBe(true);
  return res.content[0]?.text ?? '';
}

beforeAll(async () => {
  workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'moodlab-w15-'));
  root = path.join(workspace, 'projects');
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(path.join(root, 'export'), { recursive: true });
  // Der "reale" Modell-Import: unveraenderte Kopie des echten Repo-Modells.
  fs.copyFileSync(realModel, path.join(root, 'avatar.bbmodel'));

  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === 'string') env[k] = v;
  }
  env.MOODLAB_PROJECT_ROOTS = root;

  expect(fs.existsSync(path.join(packageDir, 'dist', 'index.js'))).toBe(true);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(packageDir, 'dist', 'index.js')],
    cwd: packageDir,
    env,
    stderr: 'pipe',
  });
  client = new Client({ name: 'moodlab-workflow15', version: '0.0.0' });
  await client.connect(transport);
}, 30_000);

afterAll(async () => {
  await client?.close();
  fs.rmSync(workspace, { recursive: true, force: true });
});

describe('Mission 2 Abschnitt 8: 15-Schritt MCP-Workflow ueber stdio', () => {
  it('Schritt 1 — Projekt erstellen (create_project, echte Datei)', async () => {
    const created = await call<{ project: string; created: boolean }>('create_project', {
      root,
      name: 'Abschnitt 8 Workflow',
    });
    project1 = created.project;
    expect(created.created).toBe(true);
    expect(fs.existsSync(project1)).toBe(true);
  });

  it('Schritt 2 — echtes .bbmodel importieren (164 Bones, 340 Elemente, 36 reale Animationen)', async () => {
    const imported = await call<{ bones: number; elements: number; importedAnimations: number }>(
      'import_model',
      { project: project1, modelPath: path.join(root, 'avatar.bbmodel') },
    );
    expect(imported.bones).toBe(164);
    expect(imported.elements).toBe(340);
    expect(imported.importedAnimations).toBe(36);
  });

  it('Schritt 3 — Hierarchie lesen (list_bones, Elternkette bis Root aufgeloest)', async () => {
    const { bones } = await call<{
      bones: Array<{ uuid: string; name: string; parent: string | null; keyframeCount: number }>;
    }>('list_bones', { project: project1 });
    expect(bones).toHaveLength(164);
    const byName = new Map(bones.map((b) => [b.name, b]));
    const byUuid = new Map(bones.map((b) => [b.uuid, b]));
    const rootBone = byName.get('Root');
    const head = byName.get('Head');
    expect(rootBone && head).toBeTruthy();
    expect(rootBone!.parent).toBeNull();
    // Echte Hierarchie des Modells: die Elternkette von Head muss ueber
    // existierende Bones aufloesbar sein und irgendwann am wurzellosen Root
    // enden (Kette laenger als 2, keine Zyklen).
    const chain: string[] = [];
    let cursor: { uuid: string; parent: string | null } | undefined = head!;
    while (cursor && cursor.parent !== null) {
      chain.push(cursor.uuid);
      expect(chain.length).toBeLessThan(164);
      cursor = byUuid.get(cursor.parent);
      expect(cursor).toBeTruthy();
    }
    chain.push(cursor!.uuid);
    expect(chain.length).toBeGreaterThanOrEqual(3);
    expect(cursor!.uuid).toBe(rootBone!.uuid);
  });

  it('Schritt 4 — Animation erstellen (create_animation)', async () => {
    const anim = await call<{ id: string; animation: { name: string; length: number } }>(
      'create_animation',
      { project: project1, name: 'nicken', length: 2, loop: 'once' },
    );
    expect(anim.id).toMatch(/^anim-/);
    expect(anim.animation.name).toBe('nicken');
    expect(anim.animation.length).toBe(2);
  });

  it('Schritt 5 — Keyframes hinzufuegen (add_keyframe x2)', async () => {
    const first = await call<{ keyframe: { id: string; value: number[] } }>('add_keyframe', {
      project: project1,
      animation: 'nicken',
      bone: 'Head',
      channel: 'rotation',
      time: 0,
      value: [0, 0, 0],
      interpolation: 'linear',
    });
    const second = await call<{ keyframe: { id: string; value: number[] } }>('add_keyframe', {
      project: project1,
      animation: 'nicken',
      bone: 'Head',
      channel: 'rotation',
      time: 1.5,
      value: [-25, 0, 0],
      interpolation: 'catmullrom',
    });
    expect(first.keyframe.value).toEqual([0, 0, 0]);
    expect(second.keyframe.value).toEqual([-25, 0, 0]);
  });

  it('Schritt 6 — prozedurale Bewegung ergaenzen (generate_procedural_animation)', async () => {
    const presets = await call<{ presets: Array<{ id: string }> }>('list_presets', {});
    expect(presets.presets.some((p) => p.id === 'sway')).toBe(true);
    const proc = await call<{ preset: string; animation: { name: string; keyframeCount: number } }>(
      'generate_procedural_animation',
      {
        project: project1,
        name: 'idle-sway',
        preset: 'sway',
        bones: ['Root', 'Nack'],
        duration: 1,
        amplitude: 10,
      },
    );
    expect(proc.preset).toBe('sway');
    expect(proc.animation.name).toBe('idle-sway');
    expect(proc.animation.keyframeCount).toBeGreaterThan(0);
  });

  it('Schritt 7 — Animation auswerten (evaluate_animation, echte Posen)', async () => {
    const evald = await call<{
      animation: string;
      poses: Array<{ time: number; pose: Record<string, unknown> }>;
    }>('evaluate_animation', { project: project1, animation: 'nicken', times: step7Times });
    expect(evald.animation).toBe('nicken');
    expect(evald.poses).toHaveLength(step7Times.length);
    step7Poses = evald.poses;
    // Handgeprueft: Startpose (t=0) ruht, t=1.5 liegt exakt auf dem zweiten Key.
    const pose15 = evald.poses[3]!.pose as Record<string, { rotation?: { x: number } }>;
    const boneKey = Object.keys(pose15)[0]!;
    expect(pose15[boneKey]!.rotation!.x).toBeCloseTo(-25, 10);
  });

  it('Schritt 8 — Animation validieren (validate_animation)', async () => {
    const mine = await call<{ ok: boolean; reports: Array<{ animation: string; ok: boolean }> }>(
      'validate_animation',
      { project: project1, animation: 'nicken' },
    );
    expect(mine.ok).toBe(true);

    // Ehrlich ueber den realen Datenbestand: das echte Modell enthaelt Clips
    // mit Laenge 0 (Schema zulaessig, validateClip meldet 'length' als
    // Fehler). Der Gesamtlauf muss GENAU dieses Fehlerbild zeigen und sonst
    // keines — jede weitere Abweichung waere eine Regression.
    const all = await call<{
      ok: boolean;
      reports: Array<{ animation: string; ok: boolean; issues: Array<{ code: string; severity: string }> }>;
    }>('validate_animation', { project: project1 });
    const failing = all.reports.filter((r) => !r.ok);
    expect(all.ok).toBe(false);
    expect(failing.length).toBeGreaterThan(0);
    for (const report of failing) {
      expect(report.issues.filter((i) => i.severity === 'error').map((i) => i.code)).toEqual(['length']);
    }
    // Alle uebrigen (inkl. eigener Animationen) muessen sauber sein.
    const okNames = all.reports.filter((r) => r.ok).map((r) => r.animation);
    expect(okNames).toContain('nicken');
    expect(okNames).toContain('idle-sway');
  });

  it('Schritt 9 — Projekt speichern (get_project -> save_project -> get_project)', async () => {
    const before = await call<{ document: Record<string, unknown> }>('get_project', {
      project: project1,
    });
    const saved = await call<{ saved: boolean; animations: number }>('save_project', {
      project: project1,
      document: before.document,
    });
    expect(saved.saved).toBe(true);
    expect(saved.animations).toBe(38);
    const after = await call<{ document: { meta: Record<string, unknown> } }>('get_project', {
      project: project1,
    });
    const stripTime = (doc: Record<string, unknown>) => {
      const copy = JSON.parse(JSON.stringify(doc)) as { meta: Record<string, unknown> };
      delete copy.meta.updatedAt;
      return copy;
    };
    expect(stripTime(after.document as Record<string, unknown>)).toEqual(stripTime(before.document));
  });

  it('Schritt 10 — .bbmodel exportieren (echte Datei, 38 Animationen)', async () => {
    exportedPath = path.join(root, 'export', 'avatar-export.bbmodel');
    const exported = await call<{ outputPath: string; bytes: number; animations: number }>(
      'export_bbmodel',
      { project: project1, outputPath: exportedPath, pretty: true },
    );
    // Der Server liefert den realpath-Absolutpfad (macOS /var -> /private/var).
    expect(exported.outputPath).toBe(fs.realpathSync(exportedPath));
    expect(exported.animations).toBe(38);
    expect(fs.existsSync(exportedPath)).toBe(true);
    const doc = JSON.parse(fs.readFileSync(exportedPath, 'utf8')) as {
      animations: Array<{ name: string; animators: Record<string, unknown> }>;
      elements: unknown[];
    };
    expect(doc.animations).toHaveLength(38);
    expect(doc.animations.some((a) => a.name === 'nicken')).toBe(true);
    expect(doc.elements).toHaveLength(340);
  });

  it('Schritt 11 — exportiertes Modell erneut importieren (Projekt 2)', async () => {
    const created = await call<{ project: string }>('create_project', {
      root,
      name: 'Reimport Projekt',
    });
    project2 = created.project;
    const reimported = await call<{
      bones: number;
      elements: number;
      importedAnimations: number;
    }>('import_model', {
      project: project2,
      modelPath: exportedPath,
      importAnimations: true,
    });
    expect(reimported.bones).toBe(164);
    expect(reimported.elements).toBe(340);
    expect(reimported.importedAnimations).toBe(38);
  });

  it('Schritt 12 — Datenvergleich mit dem Web-Konsumenten (apps/web Funktionen)', async () => {
    // a) Projekt-Dokument: die ECHTEN apps/web-Funktionen lesen die vom
    //    MCP-Server geschriebene Datei (identisches schemaVersion-1-Schema).
    const rawDoc = JSON.parse(fs.readFileSync(project1, 'utf8')) as unknown;
    const webDoc = readProjectDocument(rawDoc);
    expect(webDoc.schemaVersion).toBe(1);
    const classified = classifyProject(rawDoc);
    expect(classified.ok).toBe(true);
    expect(classified.animationNames).toContain('nicken');
    expect(classified.animationNames).toContain('idle-sway');

    // b) Posen: die Web-Auswertung (apps/web poseEvaluation.poseAtTime) ueber
    //    die EXPORTIERTE .bbmodel-Datenform gegen die MCP-Auswertung.
    const exportedDoc = JSON.parse(fs.readFileSync(exportedPath, 'utf8')) as {
      animations: Array<Record<string, unknown>>;
    };
    const webAnimation = exportedDoc.animations.find((a) => a['name'] === 'nicken')!;
    expect(webAnimation).toBeTruthy();
    const mcp = await call<{ poses: Array<{ time: number; pose: Record<string, unknown> }> }>(
      'evaluate_animation',
      { project: project1, animation: 'nicken', times: step7Times },
    );
    for (let i = 0; i < step7Times.length; i += 1) {
      const webPose = poseAtTime(webAnimation as never, step7Times[i]!);
      expect(mcp.poses[i]!.pose).toEqual(webPose);
    }
    // Hinweis (ehrlich): das echte Oeffnen der Web-Oberflaeche im Browser
    // gehoert NICHT zu diesem Lauf — siehe docs/REVIEW_FINDINGS.md (MCP-Security).
  });

  it('Schritt 13 — Rundlauf-Treue: reimportierte Animation liefert identische Posen', async () => {
    const rerun = await call<{ poses: Array<{ time: number; pose: Record<string, unknown> }> }>(
      'evaluate_animation',
      { project: project2, animation: 'nicken', times: step7Times },
    );
    expect(rerun.poses).toEqual(step7Poses);
  });

  it('Schritt 14 — Persistenz: Projekt 2 speichern und erneut laden', async () => {
    const before = await call<{ document: Record<string, unknown> }>('get_project', {
      project: project2,
    });
    const saved = await call<{ saved: boolean; animations: number }>('save_project', {
      project: project2,
      document: before.document,
    });
    expect(saved.saved).toBe(true);
    expect(saved.animations).toBe(38);
    const after = await call<{ document: { animations: Array<Record<string, unknown>> } }>(
      'get_project',
      { project: project2 },
    );
    const names = (after.document.animations as Array<{ name: string }>).map((a) => a.name).sort();
    expect(names).toContain('nicken');
    expect(names).toHaveLength(38);
  });

  it('Schritt 15 — Sicherheits-Regressionschecks ueber den Transport', async () => {
    // a) absoluter Pfad ausserhalb der Wurzeln
    const etc = await callExpectError('get_project', { project: '/etc/passwd' });
    expect(etc).toContain('[OUTSIDE_ROOT]');

    // b) Pfad-Traversal per rohem '..'-Segment
    const traversal = await callExpectError('get_project', {
      project: `${root}/../evil.moodlab.json`,
    });
    expect(traversal).toContain('[PATH_TRAVERSAL]');

    // c) Symlink-Escape: Link innerhalb der Wurzel zeigt nach aussen
    const linkPath = path.join(root, 'escape.moodlab.json');
    fs.symlinkSync('/etc/hosts', linkPath);
    const viaLink = await callExpectError('get_project', { project: linkPath });
    expect(viaLink).toMatch(/\[(OUTSIDE_ROOT|SYMLINK_IN_PATH)\]/);
    fs.rmSync(linkPath);

    // d) Blindes Ueberschreiben wird verweigert (strukturierter Fehler)
    const overwrite = await callExpectError('export_bbmodel', {
      project: project1,
      outputPath: exportedPath,
    });
    expect(overwrite).toContain('[FILE_EXISTS]');

    // e) Tiefe Validierung vor dem Schreiben: unbekannter Animator-Bone wird
    //    als BAD_REFERENCE innerhalb SCHEMA_INVALID abgewiesen
    const doc = JSON.parse(fs.readFileSync(project1, 'utf8')) as Record<string, unknown>;
    const tampered = JSON.parse(JSON.stringify(doc)) as {
      animations: Array<{ name: string; animators: Record<string, unknown> }>;
    };
    const nicken = tampered.animations.find((a) => a.name === 'nicken')!;
    nicken.animators['ghost-bone'] = JSON.parse(JSON.stringify(Object.values(nicken.animators)[0]));
    const badRef = await callExpectError('save_project', {
      project: project1,
      document: tampered,
    });
    expect(badRef).toContain('[SCHEMA_INVALID]');
    expect(badRef).toContain('BAD_REFERENCE');

    // f) Ungueltige Keyframe-Zeit (String statt Zahl) wird abgewiesen
    const badTime = JSON.parse(JSON.stringify(doc)) as {
      animations: Array<{ name: string; animators: Record<string, { keyframes: Array<Record<string, unknown>> }> }>;
    };
    const kf = badTime.animations
      .find((a) => a.name === 'nicken')!
      .animators[Object.keys(nicken.animators)[0]!]!.keyframes[0]!;
    kf['time'] = 'boes';
    const badKf = await callExpectError('save_project', { project: project1, document: badTime });
    expect(badKf).toContain('[SCHEMA_INVALID]');
  });
});
