#!/usr/bin/env node
/**
 * Realer MCP-Smoke-Lauf gegen den gebauten Server (dist/index.js) ueber stdio.
 * Aufruf: node scripts/smoke.mjs   (nach `pnpm run build`)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'moodlab-smoke-'));
const root = path.join(workspace, 'projects');
fs.mkdirSync(root, { recursive: true });
fs.writeFileSync(
  path.join(root, 'demo.bbmodel'),
  JSON.stringify({
    meta: { model_format: 'figura' },
    name: 'demo',
    elements: [{ name: 'cube', uuid: 'elem-1', from: [0, 0, 0], to: [1, 1, 1] }],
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
const exported = await call('export_bbmodel', { project: created.project });
console.log(`export_bbmodel -> ${exported.outputPath} (${exported.bytes} bytes, ${exported.animations} animations)`);
const written = JSON.parse(fs.readFileSync(exported.outputPath, 'utf8'));
console.log('geschriebene .bbmodel verifiziert:', written.animations[0].name, '->', written.animations[0].animators['bone-head'].keyframes.length, 'Keyframes auf bone-head');

const evil = await client.callTool({ name: 'get_project', arguments: { project: '/etc/passwd' } });
console.log('Sicherheits-Check /etc/passwd -> isError =', Boolean(evil.isError), '|', evil.content[0].text.slice(0, 80));

await client.close();
fs.rmSync(workspace, { recursive: true, force: true });
console.log('SMOKE OK');
