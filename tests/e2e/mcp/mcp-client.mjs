/**
 * MCP-Client-Helfer fuer die E2E-Szenarien C, F, G, H.
 * Startet den GEBAUTEN MoodLab-MCP-Server (packages/mcp-server/dist/index.js)
 * ueber den echten stdio-Transport — derselbe Pfad wie packages/mcp-server/scripts/smoke.mjs.
 * Freigabe-Wurzel: MOODLAB_PROJECT_ROOTS (Sandbox).
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..', '..');
const pkgDir = path.join(repoRoot, 'packages', 'mcp-server');

// SDK aus der Abhaengigkeit des MCP-Servers selbst aufloesen (kein eigener Install).
const require = createRequire(path.join(pkgDir, 'package.json'));
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');

export const REAL_MODEL = path.join(repoRoot, 'packages', 'figura-format', 'data', 'source-model.json');

export async function startMcp(projectRoot, { fresh = true } = {}) {
  void fresh; // jeder Aufruf startet bewusst einen eigenen Server-Prozess
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(pkgDir, 'dist', 'index.js')],
    cwd: pkgDir,
    env: { ...process.env, MOODLAB_PROJECT_ROOTS: projectRoot },
    stderr: 'pipe',
  });
  const client = new Client({ name: 'moodlab-e2e', version: '0.1.0' });
  await client.connect(transport);
  return {
    async call(name, args) {
      const res = await client.callTool({ name, arguments: args });
      const text = res.content[0].text;
      if (res.isError) throw new Error(`${name}: ${text}`);
      return JSON.parse(text);
    },
    async callRaw(name, args) {
      const res = await client.callTool({ name, arguments: args });
      return { isError: !!res.isError, text: res.content[0].text };
    },
    async close() {
      await client.close();
    },
  };
}
