/**
 * Szenario H — Figura-Kompatibilitaet auf dem MCP/Echtmodell-Pfad:
 * echtes Modell (packages/figura-format/data/source-model.json) importieren,
 * eine reale Animation bearbeiten (update_keyframe), als .bbmodel exportieren,
 * den Export in ein FRISCHES Projekt re-importieren und die Strukturzahlen
 * vergleichen (strukturreeller Rundlauf — Blockbench-GUI ist auf diesem Host
 * nicht installiert, siehe Szenario-H-Skip im Spec).
 * Ausgabe: letzte Zeile = JSON.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REAL_MODEL, startMcp } from './mcp-client.mjs';

const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'moodlab-e2e-h-'));
const root = path.join(workspace, 'projects');
fs.mkdirSync(root, { recursive: true });

// Das reale Modell muss innerhalb der Sandbox-Wurzel liegen (OUTSIDE_ROOT-Schutz)
const realModelInRoot = path.join(root, 'source-model.json');
fs.copyFileSync(REAL_MODEL, realModelInRoot);

const mcp = await startMcp(root);
const out = { scenario: 'H-real-model' };
try {
  const created = await mcp.call('create_project', { root, name: 'H Echtmodell' });
  const project = created.project;
  const imported = await mcp.call('import_model', {
    project,
    modelPath: realModelInRoot,
    importAnimations: true,
  });
  out.imported = { bones: imported.bones, elements: imported.elements, animations: imported.importedAnimations };
  if (imported.bones !== 164 || imported.elements !== 340 || imported.importedAnimations !== 36) {
    throw new Error(`Echtmodell-Zahlen weichen ab: ${JSON.stringify(imported)}`);
  }

  // Reale Animation bearbeiten: ersten Keyframe der ersten Animation verschieben
  const list = await mcp.call('list_animations', { project });
  const animName = list.animations[0].name;
  const anim = await mcp.call('get_animation', { project, animation: animName });
  const animator = Object.values(anim.animation.animators ?? {}).find((a) => (a.keyframes?.length ?? 0) > 0);
  const kf = animator?.keyframes?.[0];
  out.editedAnimation = animName;
  if (kf?.id) {
    const updated = await mcp.call('update_keyframe', {
      project, animation: animName, keyframe: kf.id, time: Number((kf.time + 0.083).toFixed(3)),
    });
    out.editPath = 'update_keyframe';
    out.newTime = updated.animation ? undefined : undefined;
  } else {
    await mcp.call('add_keyframe', {
      project, animation: animName, bone: animator.name, channel: 'rotation',
      time: 0.083, value: [4, 4, 4], interpolation: 'linear',
    });
    out.editPath = 'add_keyframe (get_animation liefert keine Keyframe-IDs)';
  }

  // Als .bbmodel exportieren
  const exported = await mcp.call('export_bbmodel', {
    project, outputPath: path.join(root, 'h-export.bbmodel'),
  });
  out.exported = { path: exported.outputPath, bytes: exported.bytes, animations: exported.animations };
  const written = JSON.parse(fs.readFileSync(exported.outputPath, 'utf8'));
  out.writtenAnimationNames = (written.animations ?? []).map((a) => a.name).slice(0, 5);
  out.writtenKeyframeCount =
    (written.animations ?? []).reduce(
      (n, a) => n + Object.values(a.animators ?? {}).reduce((m, an) => m + (an.keyframes?.length ?? 0), 0),
      0,
    );

  // Reimport in frisches Projekt (Rundlauf statt Blockbench-OC)
  const mcp2 = await startMcp(root);
  try {
    const reCreated = await mcp2.call('create_project', { root, name: 'H Reimport' });
    const re = await mcp2.call('import_model', {
      project: reCreated.project,
      modelPath: exported.outputPath,
      importAnimations: true,
    });
    out.reimport = { bones: re.bones, elements: re.elements, animations: re.importedAnimations };
  } finally {
    await mcp2.close();
  }

  out.ok =
    out.imported.bones === 164 &&
    out.reimport.bones === imported.bones &&
    out.reimport.elements === imported.elements &&
    out.reimport.animations === imported.importedAnimations;
  console.log(JSON.stringify(out));
} finally {
  await mcp.close();
}
