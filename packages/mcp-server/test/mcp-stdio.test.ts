/**
 * Realer MCP-Testlauf: der gebaute Server (dist/index.js) wird ueber stdio
 * mit dem echten MCP-SDK-Client angestossen und Tools werden aufgerufen.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let workspace: string;
let root: string;
let client: Client;
let transport: StdioClientTransport;

const env: Record<string, string> = {};
for (const [k, v] of Object.entries(process.env)) {
  if (typeof v === 'string') env[k] = v;
}

beforeAll(async () => {
  workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'moodlab-mcp-'));
  root = path.join(workspace, 'projects');
  fs.mkdirSync(root, { recursive: true });
  env.MOODLAB_PROJECT_ROOTS = root;
  fs.writeFileSync(
    path.join(root, 'fixture.bbmodel'),
    JSON.stringify({
      meta: { model_format: 'figura' },
      name: 'fixture',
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

  expect(fs.existsSync(path.join(packageDir, 'dist', 'index.js'))).toBe(true);

  transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(packageDir, 'dist', 'index.js')],
    cwd: packageDir,
    env,
    stderr: 'pipe',
  });
  client = new Client({ name: 'moodlab-e2e-test', version: '0.0.0' });
  await client.connect(transport);
}, 30_000);

afterAll(async () => {
  await client?.close();
  fs.rmSync(workspace, { recursive: true, force: true });
});

function parse<T>(result: { content: Array<{ type: string; text?: string }> }): T {
  const text = result.content[0]?.text ?? '{}';
  return JSON.parse(text) as T;
}

describe('MCP stdio Testlauf', () => {
  it('listet alle 23 Tools', async () => {
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(23);
    const names = tools.map((t) => t.name);
    for (const expected of ['create_project', 'import_model', 'create_animation', 'add_keyframe', 'evaluate_animation', 'export_bbmodel']) {
      expect(names).toContain(expected);
    }
  });

  it('erzeugt ueber MCP das komplette Artefakt inkl. .bbmodel-Export', async () => {
    const createRes = await client.callTool({
      name: 'create_project',
      arguments: { root, name: 'MCP Demo' },
    });
    const created = parse<{ project: string }>(createRes as never);
    expect(fs.existsSync(created.project)).toBe(true);

    await client.callTool({
      name: 'import_model',
      arguments: { project: created.project, modelPath: path.join(root, 'fixture.bbmodel') },
    });

    const animRes = await client.callTool({
      name: 'create_animation',
      arguments: { project: created.project, name: 'nod', length: 1, loop: 'once' },
    });
    const anim = parse<{ id: string }>(animRes as never);
    expect(anim.id).toMatch(/^anim-/);

    const kfRes = await client.callTool({
      name: 'add_keyframe',
      arguments: {
        project: created.project,
        animation: 'nod',
        bone: 'head',
        channel: 'rotation',
        time: 0.5,
        value: [15, 0, 0],
        interpolation: 'catmullrom',
      },
    });
    const kf = parse<{ keyframe: { id: string; value: number[] } }>(kfRes as never);
    expect(kf.keyframe.value).toEqual([15, 0, 0]);

    const exportRes = await client.callTool({
      name: 'export_bbmodel',
      arguments: { project: created.project },
    });
    const exported = parse<{ outputPath: string; bytes: number }>(exportRes as never);
    expect(exported.bytes).toBeGreaterThan(100);
    const doc = JSON.parse(fs.readFileSync(exported.outputPath, 'utf8'));
    expect(doc.animations[0].name).toBe('nod');
    expect(doc.animations[0].animators['bone-head'].keyframes[0].channel).toBe('rotation');

    // Sicherheit auch ueber den Transport: Tool meldet Fehler, kein Crash
    const evil = await client.callTool({
      name: 'get_project',
      arguments: { project: '/etc/passwd' },
    });
    expect((evil as { isError?: boolean }).isError).toBe(true);
  }, 30_000);

  it('get_documentation liefert die Referenz', async () => {
    const res = await client.callTool({ name: 'get_documentation', arguments: {} });
    const doc = parse<{ documentation: string }>(res as never);
    expect(doc.documentation).toContain('Pflichtfolge');
  });
});
