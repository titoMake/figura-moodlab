#!/usr/bin/env node
/**
 * Einstiegspunkt: MCP-Server ueber stdio. Logs gehen ausschliesslich nach
 * stderr (stdout gehoert dem MCP-Transport).
 *
 * Die gemeinsamen Pakete sind statische Abhaengigkeiten: fehlt eines davon
 * (oder ist es inkompatibel), endet der Start mit einem klaren Fehler —
 * es existiert kein Ersatz-Implementierungsweg mehr.
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { buildServer } from './server.js';
import { ACTIVE_IMPLEMENTATIONS } from './tools.js';
import { configuredRoots } from './security.js';

async function main(): Promise<void> {
  const server = buildServer();
  await server.connect(new StdioServerTransport());
  console.error(
    `[moodlab-mcp] bereit (stdio). animation-core=${ACTIVE_IMPLEMENTATIONS.animationCore} figura-format=${ACTIVE_IMPLEMENTATIONS.figuraFormat}`,
  );
  console.error(`[moodlab-mcp] erlaubte Projektwurzeln: ${configuredRoots().join(', ')}`);
}

main().catch((err) => {
  console.error(`[moodlab-mcp] Startfehler: ${(err as Error).message}`);
  process.exit(1);
});
