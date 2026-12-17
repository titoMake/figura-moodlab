#!/usr/bin/env node
/**
 * Realer MCP-Smoke-Lauf gegen den gebauten Server (dist/index.js) ueber stdio.
 * Aufruf: node scripts/smoke.mjs   (nach `pnpm run build`)
 * bzw.     pnpm --filter @moodlab/mcp-server smoke
 *
 * Deckt ab (Abschnitt 8): kompletten Funktionspfad inkl. echtem Modell-Import
 * (packages/figura-format/data/source-model.json — 164 Bones/340 Elemente/
 * 36 reale Animationen), Export, Reimport, Auswertung/Validierung, atomares
 * Speichern sowie die Sicherheits-Regressionschecks (Traversal, absolute
 * Pfade, Symlink-Escape, Blind-Ueberschreiben, Tiefvalidierung).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const realModel = path.resolve(packageDir, '..', 'figura-format', 'data', 'source-model.json');
const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'moodlab-smoke-'));
const root = path.join(workspace, 'projects');
fs.mkdirSync(root, { recursive: true });
fs.writeFileSync(
  path.join(root, 'demo.bbmodel'),
  JSON.stringify({
    meta: { model_format: 'figura' },
    name: 'demo',
    elements: [{ name: 'cube', uuid: 'elem-1', from: [0, 0, 0], to: [1, 1, 1] }],
    groups: [
      { name: 'root', uuid: 'bone-root', origin: [0, 0, 0], children: ['bone-head'] },
      { name: 'head', uuid: 'bone-head', origin: [0, 2, 0], children: ['elem-1'] },
    ],
    outliner: [
      {
        name: 'root',
        uuid: 'bone-root',
        origin: [0, 0, 0],
        children: [{ name: 'head', uuid: 'bone-head', origin: [0, 2, 0], children: ['elem-1'] }],
      },
    ],
    animations: [],
  }),
);

const env = { ...process.env, MOODLAB_PROJECT_ROOTS: root };
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.join(packageDir, 'dist', 'index.js')],
  cwd: packageDir,
  env,
  stderr: 'pipe',
});
const client = new Client({ name: 'moodlab-smoke', version: '0.0.0' });
await client.connect(transport);

const { tools } = await client.listTools();
console.log(`tools/list -> ${tools.length} Tools: ${tools.map((t) => t.name).join(', ')}`);

const call = async (name, args) => {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content[0].text;
  if (res.isError) throw new Error(`${name}: ${text}`);
  return JSON.parse(text);
};
const expectError = async (name, args, code) => {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content[0].text;
  if (!res.isError) throw new Error(`${name}: erwartete Ablehnung ${code}, bekam Erfolg`);
  if (!text.includes(code)) throw new Error(`${name}: erwartete [${code}] in: ${text.slice(0, 200)}`);
  console.log(`${name} -> korrekt abgewiesen: ${text.split('\n')[0].slice(0, 100)}`);
};

// ---------------------------------------------------------------------------
// 1) Kleiner Funktionspfad
// ---------------------------------------------------------------------------
const created = await call('create_project', { root, name: 'Smoke Demo' });
console.log('create_project ->', created.project);
await call('import_model', { project: created.project, modelPath: path.join(root, 'demo.bbmodel') });
const anim = await call('create_animation', { project: created.project, name: 'nod', length: 1, loop: 'once' });
console.log('create_animation ->', anim.id);
const kf = await call('add_keyframe', {
  project: created.project, animation: 'nod', bone: 'head',
  channel: 'rotation', time: 0.5, value: [15, 0, 0], interpolation: 'catmullrom',
});
console.log('add_keyframe ->', kf.keyframe.id, JSON.stringify(kf.keyframe.value));
const evaluated = await call('evaluate_animation', {
  project: created.project, animation: 'nod', times: [0, 0.25, 0.5],
});
console.log('evaluate_animation ->', evaluated.poses.length, 'Posen');
const validated = await call('validate_animation', { project: created.project, animation: 'nod' });
console.log('validate_animation -> ok =', validated.ok);

// ---------------------------------------------------------------------------
// 2) ECHTES Modell importieren (realer Parser, echte Grenzmengen) — eigenes
//    Projekt, weil ein Projekt genau EIN Modell (modelRef) fuehrt.
// ---------------------------------------------------------------------------
fs.copyFileSync(realModel, path.join(root, 'avatar.bbmodel'));
const realProject = await call('create_project', { root, name: 'Smoke Real Model' });
const real = await call('import_model', {
  project: realProject.project,
  modelPath: path.join(root, 'avatar.bbmodel'),
  importAnimations: true,
});
console.log(
  `import_model (echtes Modell) -> ${real.bones} Bones, ${real.elements} Elemente, ${real.importedAnimations} reale Animationen`,
);
if (real.bones !== 164 || real.elements !== 340 || real.importedAnimations !== 36) {
  throw new Error(`unerwartete reale Modellzahlen: ${JSON.stringify(real)}`);
}
const realBones = await call('list_bones', { project: realProject.project });
console.log('list_bones (echtes Modell) ->', realBones.bones.length, 'Bones');

// ---------------------------------------------------------------------------
// 3) Export, Blind-Ueberschreiben verweigert, Reimport + Posen-Rundlauf
// ---------------------------------------------------------------------------
const exported = await call('export_bbmodel', { project: created.project, outputPath: path.join(root, 'export1.bbmodel') });
console.log(`export_bbmodel -> ${exported.outputPath} (${exported.bytes} bytes, ${exported.animations} animations)`);
const written = JSON.parse(fs.readFileSync(exported.outputPath, 'utf8'));
console.log('geschriebene .bbmodel verifiziert:', written.animations[0].name, '->', written.animations[0].animators['bone-head'].keyframes.length, 'Keyframes auf bone-head');
await expectError('export_bbmodel', { project: created.project, outputPath: path.join(root, 'export1.bbmodel') }, 'FILE_EXISTS');

const reProject = await call('create_project', { root, name: 'Smoke Reimport' });
const reimport = await call('import_model', {
  project: reProject.project,
  modelPath: exported.outputPath,
  importAnimations: true,
});
console.log(`Reimport -> ${reimport.bones} Bones, ${reimport.importedAnimations} Animationen`);
const rerun = await call('evaluate_animation', {
  project: reProject.project, animation: 'nod', times: [0, 0.25, 0.5],
});
if (JSON.stringify(rerun.poses.map((p) => p.pose)) !== JSON.stringify(evaluated.poses.map((p) => p.pose))) {
  throw new Error('Rundlauf nicht poses-identisch');
}
console.log('Rundlauf -> Posen identisch nach Export + Reimport');

// ---------------------------------------------------------------------------
// 4) Sicherheits-Regressionschecks ueber den Transport
// ---------------------------------------------------------------------------
await expectError('get_project', { project: '/etc/passwd' }, 'OUTSIDE_ROOT');
await expectError('get_project', { project: `${root}/../evil.moodlab.json` }, 'PATH_TRAVERSAL');
fs.symlinkSync('/etc/hosts', path.join(root, 'escape.moodlab.json'));
await expectError('get_project', { project: path.join(root, 'escape.moodlab.json') }, 'OUTSIDE_ROOT');
fs.rmSync(path.join(root, 'escape.moodlab.json'));

// Tiefvalidierung: kaputter Keyframe (String-Zeit) wird vor dem Schreiben abgewiesen
const doc = JSON.parse(fs.readFileSync(created.project, 'utf8'));
const broken = JSON.parse(JSON.stringify(doc));
const target = broken.animations.find((a) => a.name === 'nod');
const firstAnimator = target.animators[Object.keys(target.animators)[0]];
firstAnimator.keyframes[0].time = 'boes';
await expectError('save_project', { project: created.project, document: broken }, 'SCHEMA_INVALID');

// Tiefvalidierung: unbekannter Bone-Referenz-Key wird abgewiesen
const broken2 = JSON.parse(JSON.stringify(doc));
const target2 = broken2.animations.find((a) => a.name === 'nod');
target2.animators['ghost-bone'] = JSON.parse(JSON.stringify(Object.values(target2.animators)[0]));
await expectError('save_project', { project: created.project, document: broken2 }, 'BAD_REFERENCE');

await client.close();
fs.rmSync(workspace, { recursive: true, force: true });
console.log('SMOKE OK');
