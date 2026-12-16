#!/usr/bin/env node
/**
 * Einstiegspunkt: MCP-Server ueber stdio. Logs gehen ausschliesslich nach
 * stderr (stdout gehoert dem MCP-Transport).
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { buildServer } from './server.js';
import { tryLoadSharedLibraries, describeActiveImplementations } from './bridge.js';
import { configuredRoots } from './security.js';

async function main(): Promise<void> {
  await tryLoadSharedLibraries();
  const impls = describeActiveImplementations();
  const server = buildServer();
  await server.connect(new StdioServerTransport());
  console.error(
    `[moodlab-mcp] bereit (stdio). animation-core=${impls.animationCore} figura-format=${impls.figuraFormat}`,
  );
  console.error(`[moodlab-mcp] erlaubte Projektwurzeln: ${configuredRoots().join(', ')}`);
}

main().catch((err) => {
  console.error(`[moodlab-mcp] Startfehler: ${(err as Error).message}`);
  process.exit(1);
});
