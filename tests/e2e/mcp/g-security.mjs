/**
 * Szenario G — Fehlerfaelle auf dem MCP-Pfad: fehlende Bones (Validierung),
 * Dateipfad-Angriffe (Traversal + Pfad ausserhalb der Sandbox),
 * Blind-Ueberschreiben (FILE_EXISTS).
 * Ausgabe: letzte Zeile = JSON mit den rohen Pruefergebnissen.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startMcp } from './mcp-client.mjs';

const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'moodlab-e2e-g-'));
const root = path.join(workspace, 'projects');
fs.mkdirSync(root, { recursive: true });

const mcp = await startMcp(root);
const out = { scenario: 'G-mcp-error-cases' };
try {
  const created = await mcp.call('create_project', { root, name: 'G Fehler' });
  const project = created.project;
  await mcp.call('create_animation', { project, name: 'g-anim', length: 1, loop: 'once' });

  // G6: fehlende Bones — Keyframe auf unbekanntem Bone, dann Validierung
  const missingBoneAdd = await mcp.callRaw('add_keyframe', {
    project, animation: 'g-anim', bone: 'gibtsnicht', channel: 'rotation',
    time: 0, value: [1, 2, 3], interpolation: 'linear',
  });
  out.addKeyframeMissingBoneRejected = missingBoneAdd.isError;
  out.addKeyframeMissingBoneText = missingBoneAdd.text.split('\n')[0].slice(0, 160);
  const validated = await mcp.call('validate_animation', { project, animation: 'g-anim' });
  out.validateMissingBoneOk = validated.ok === true;
  out.validateMissingBoneReport = JSON.stringify(validated).slice(0, 240);

  // G7: Dateipfad-Angriffe
  const traversal = await mcp.callRaw('export_bbmodel', {
    project, outputPath: path.join(root, '..', '..', 'evil-traversal.bbmodel'),
  });
  out.traversalRejected = traversal.isError;
  out.traversalText = traversal.text.split('\n')[0].slice(0, 160);

  const outside = await mcp.callRaw('export_bbmodel', {
    project, outputPath: '/etc/moodlab-evil.bbmodel',
  });
  out.outsideRootRejected = outside.isError;
  out.outsideRootText = outside.text.split('\n')[0].slice(0, 160);

  // Blindes Ueberschreiben muss verweigert werden (FILE_EXISTS)
  const first = await mcp.call('export_bbmodel', { project, outputPath: path.join(root, 'g-export.bbmodel') });
  out.firstExportBytes = first.bytes;
  const overwrite = await mcp.callRaw('export_bbmodel', { project, outputPath: path.join(root, 'g-export.bbmodel') });
  out.overwriteRejected = overwrite.isError && overwrite.text.includes('FILE_EXISTS');
  out.overwriteText = overwrite.text.split('\n')[0].slice(0, 160);

  out.ok =
    out.traversalRejected === true &&
    out.outsideRootRejected === true &&
    out.overwriteRejected === true;
  console.log(JSON.stringify(out));
} finally {
  await mcp.close();
}
