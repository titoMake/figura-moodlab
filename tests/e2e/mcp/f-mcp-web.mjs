/**
 * Szenario F — MCP und Web verbinden.
 *   prepare: Projekt via MCP anlegen, Animation generieren (Keyframes), Posen
 *            auswerten; gibt Projektdatei + Kontrollwerte + SHA256 aus.
 *   verify:  NEUER MCP-Server-Prozess oeffnet dasselbe Projekt erneut,
 *            Datenvergleich (Posen + SHA256 der Datei).
 * Nutzung: node f-mcp-web.mjs prepare [projektDatei]   (ohne Datei: read-only verify)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMcp } from './mcp-client.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const demoAvatar = path.join(here, '..', 'fixtures', 'avatar-demo.bbmodel.json');

const mode = process.argv[2] ?? 'prepare';
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const evalTimes = [0, 0.25, 0.5, 0.75, 1];

async function readPhase(projectFile) {
  const root = path.dirname(projectFile);
  const mcp = await startMcp(root); // frischer Server-Prozess
  try {
    const list = await mcp.call('list_animations', { project: projectFile });
    const anim = await mcp.call('get_animation', { project: projectFile, animation: 'phase-f' });
    const evaluated = await mcp.call('evaluate_animation', {
      project: projectFile,
      animation: 'phase-f',
      times: evalTimes,
    });
    return {
      names: list.animations.map((a) => a.name),
      keyframes: Object.values(anim.animation.animators ?? {}).reduce((n, a) => n + (a.keyframes?.length ?? 0), 0),
      poses: evaluated.poses.map((p) => p.pose),
    };
  } finally {
    await mcp.close();
  }
}

if (mode === 'prepare') {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'moodlab-e2e-f-'));
  const root = path.join(workspace, 'projects');
  fs.mkdirSync(root, { recursive: true });
  const mcp = await startMcp(root);
  try {
    const created = await mcp.call('create_project', { root, name: 'F Demo' });
    const project = created.project;
    // Avatar-Modell importieren (add_keyframe braucht reale Bones)
    const modelInRoot = path.join(root, 'avatar.bbmodel');
    fs.copyFileSync(demoAvatar, modelInRoot);
    await mcp.call('import_model', { project, modelPath: modelInRoot, importAnimations: false });
    await mcp.call('create_animation', { project, name: 'phase-f', length: 1, loop: 'once' });
    const kf1 = await mcp.call('add_keyframe', {
      project, animation: 'phase-f', bone: 'head', channel: 'rotation',
      time: 0, value: [0, 0, 0], interpolation: 'catmullrom',
    });
    const kf2 = await mcp.call('add_keyframe', {
      project, animation: 'phase-f', bone: 'head', channel: 'rotation',
      time: 0.5, value: [15, 0, 0], interpolation: 'catmullrom',
    });
    const evaluated = await mcp.call('evaluate_animation', {
      project, animation: 'phase-f', times: evalTimes,
    });
    console.log(JSON.stringify({
      scenario: 'F-prepare',
      projectFile: project,
      names: ['phase-f'],
      keyframeIds: [kf1.keyframe.id, kf2.keyframe.id],
      keyframes: 2,
      poses: evaluated.poses.map((p) => p.pose),
      sha256: sha256(project),
    }));
  } finally {
    await mcp.close();
  }
} else {
  const projectFile = process.argv[3];
  const data = await readPhase(projectFile);
  console.log(JSON.stringify({ scenario: 'F-verify', projectFile, ...data, sha256: sha256(projectFile) }));
}
