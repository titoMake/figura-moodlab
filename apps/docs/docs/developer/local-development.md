# Lokale Entwicklung

## Setup

```bash
node -v          # >= 20 (getestet: v26.12.0)
corepack enable  # pnpm 12 (packageManager: pnpm@12.11.2)
pnpm install     # Workspace-Install (alle packages/*, apps/*)
```

## Build & Test (Workspace)

```bash
pnpm build                        # pnpm -r build
pnpm test                         # pnpm -r test
pnpm --filter @moodlab/mcp-server build   # nur MCP-Server
pnpm --filter @moodlab/mcp-server test    # build + 14 echte Tests
pnpm --filter @moodlab/mcp-server smoke   # realer MCP-stdio-Lauf, schreibt .bbmodel
```

## MCP-Server lokal starten

```bash
export MOODLAB_PROJECT_ROOTS="$PWD/../moodlab-projects"
node packages/mcp-server/dist/index.js    # wartet auf MCP über stdio
# Logs gehen ausschliesslich nach stderr (stdout = MCP-Transport)
```

## Projekt-Workflow der Tests

Die Tests legen echte Dateien in `os.tmpdir()` an und setzen
`MOODLAB_PROJECT_ROOTS` dorthin:

1. `test/security.test.ts` — Pfad-Traversierung, Nullbytes, Symlink-Escapes.
2. `test/workflow.e2e.test.ts` — create_project → import_model →
   create_animation → add_keyframe → export_bbmodel liest die geschriebene
   `.bbmodel` wieder ein (echter Dateisystem-Lauf).
3. `test/mcp-stdio.test.ts` — der gebaute `dist/index.js` wird über
   `StdioClientTransport` (echtes MCP-SDK) angestossen; tools/list zeigt
   22 Tools, callTool erzeugt echte Artefakte.

## Debugging

- TypeScript-Fehler: `pnpm --filter @moodlab/mcp-server lint` (tsc --noEmit).
- Tool-Fehler landen als `ERROR: <Klartext>` im MCP-Result (`isError: true`).
- Häufigster Fehler: Pfade außerhalb `MOODLAB_PROJECT_ROOTS` — siehe
  [../agents/security-model.md](../agents/security-model.md).
