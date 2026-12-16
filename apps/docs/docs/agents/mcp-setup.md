# MCP-Setup (für KI-Agenten & Clients)

## Server bauen und starten

```bash
cd figura-studio
pnpm install
pnpm --filter @moodlab/mcp-server build
# Verifikation: 14 echte Tests inkl. realem stdio-MCP-Lauf
pnpm --filter @moodlab/mcp-server test
```

Start: `node packages/mcp-server/dist/index.js` — **stdio-Transport**,
Anweisungen/Logs ausschließlich auf stderr (stdout gehört dem Protokoll).
Der Start-Log nennt die aktiven Implementierungsquellen
(`animation-core=… figura-format=…`) und die erlaubten Projektwurzeln.

## Konfiguration

| Env | Bedeutung | Default |
|---|---|---|
| `MOODLAB_PROJECT_ROOTS` | erlaubte Wurzelverzeichnisse, getrennt per `path.delimiter` (`:` auf macOS/Linux) | `./moodlab-projects` (wird angelegt) |

## Client-Eintrag (Beispiel Claude Desktop / beliebige MCP-Clients)

```json
{
  "mcpServers": {
    "moodlab": {
      "command": "node",
      "args": ["/abs/pfad/figura-studio/packages/mcp-server/dist/index.js"],
      "env": { "MOODLAB_PROJECT_ROOTS": "/abs/pfad/moodlab-projects" }
    }
  }
}
```

## Smoke-Test ohne Client

```bash
pnpm --filter @moodlab/mcp-server smoke
# erwartete letzte Zeile: SMOKE OK
```

Das Skript (`scripts/smoke.mjs`) startet den gebauten Server über
`StdioClientTransport`, listet die 22 Tools und führt die Werkzeugkette
`create_project → import_model → create_animation → add_keyframe →
export_bbmodel` real aus.

## Troubleshooting

- `Zugriff verweigert …` → Pfad liegt nicht in `MOODLAB_PROJECT_ROOTS`
  (Sicherheitsmodell: [security-model.md](security-model.md)).
- `Projekt existiert bereits` → Name-Slug doppelt; anderes `name` wählen oder
  bestehendes Projekt per `get_project` öffnen.
- Kein Tool sichtbar → Server-Namespace prüfen (`moodlab-mcp`), Build nicht
  vergessen (Tools kommen aus `dist/`, nicht `src/`).
