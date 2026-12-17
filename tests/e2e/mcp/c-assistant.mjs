/**
 * Szenario C1 — Assistent-Schritte ueber den MCP-Pfad (laut Doku ist der
 * Assistent an den MCP-Server angebunden): Bewegung/Preset waehlen,
 * Intensitaet (amplitude) + Dauer einstellen, Vorschau (evaluate_animation)
 * und Generierung (generate_procedural_animation).
 * Ausgabe: letzte Zeile = JSON mit rohen Werten.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMcp } from './mcp-client.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const demoAvatar = path.join(here, '..', 'fixtures', 'avatar-demo.bbmodel.json');

const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'moodlab-e2e-c-'));
const root = path.join(workspace, 'projects');
fs.mkdirSync(root, { recursive: true });

const mcp = await startMcp(root);
try {
  const presets = await mcp.call('list_presets', {});
  const presetIds = (presets.presets ?? presets).map((p) => p.id ?? p.name ?? p);
  if (!presetIds.includes('bounce')) throw new Error(`Preset 'bounce' fehlt: ${JSON.stringify(presetIds)}`);

  const created = await mcp.call('create_project', { root, name: 'C Assistent' });
  const project = created.project;

  // Avatar-Modell importieren (Assistent braucht reale Bones)
  const modelInRoot = path.join(root, 'avatar.bbmodel');
  fs.copyFileSync(demoAvatar, modelInRoot);
  await mcp.call('import_model', { project, modelPath: modelInRoot, importAnimations: true });

  // Bewegung 'bounce', Intensitaet (amplitude) 12, Dauer 2 s, 24 fps
  const generated = await mcp.call('generate_procedural_animation', {
    project,
    name: 'assist-bounce',
    preset: 'bounce',
    bones: ['head'],
    duration: 2,
    amplitude: 12,
    axis: 'y',
    fps: 24,
  });

  // Vorschau: Poseevaluation auf realen Zeitpunkten
  const previewTimes = [0, 0.5, 1, 1.5, 2];
  const preview = await mcp.call('evaluate_animation', {
    project,
    animation: 'assist-bounce',
    times: previewTimes,
  });

  const anim = await mcp.call('get_animation', { project, animation: 'assist-bounce' });
  const keyframeCount = Object.values(anim.animation.animators ?? {}).reduce(
    (n, a) => n + (a.keyframes?.length ?? 0),
    0,
  );
  if (keyframeCount < 10) throw new Error(`Generierung zu duenn: ${keyframeCount} Keyframes`);
  if (preview.poses?.length !== previewTimes.length) throw new Error(`Vorschau unvollstaendig: ${JSON.stringify(preview).slice(0, 200)}`);

  console.log(
    JSON.stringify({
      scenario: 'C1-assistant-over-mcp',
      presets: presetIds,
      generated: { name: generated.animation?.name ?? 'assist-bounce', keyframeCount },
      previewTimes,
      previewPoses: preview.poses.length,
      samplePoseAt0: preview.poses[0]?.pose ?? null,
      ok: true,
    }),
  );
} finally {
  await mcp.close();
}
