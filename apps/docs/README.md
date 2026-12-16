# MoodLab — Animation Studio für Figura

MoodLab ist ein Browser-basierter Animations-Editor für Figura-Modelle
(Blockbench `.bbmodel`): Keyframes, Interpolation (linear/catmullrom),
prozedurale Animationen, Export zurück nach `.bbmodel` und Figura-Lua — plus
ein MCP-Server, der dem KI-Assistenten dieselben Operationen über natürliche
Sprache ermöglicht. Editor und MCP-Server teilen **eine** Logik-Quelle
(`packages/animation-core`), das Dateiformat lebt in `packages/figura-format`.

> **Stand (ehrlich):** Der MCP-Server (`packages/mcp-server`) ist implementiert,
> gebaut und mit echten Tests inkl. realem stdio-MCP-Testlauf verifiziert.
> Editor/Renderer (`apps/web`) entstehen parallel — die Bedienungs-Doku unter
> `docs/user/` beschreibt die Zielfunktionen dieses Editors.

## Struktur

```
figura-studio/
├── apps/
│   ├── web/            # Editor (Web-App, statisch, GitHub Pages)
│   └── docs/           # Diese Dokumentation (Markdown, renderer-agnostisch)
├── packages/
│   ├── animation-core/ # Datenmodell, Interpolation, prozedurale Generatoren
│   ├── figura-format/  # .bbmodel: Parsen, Serialisieren, Bone-Mapping
│   └── mcp-server/     # MCP-Server (stdio) mit 22 Tools — VERIFIZIERT
├── docs/               # Projektpläne (ARCHITECTURE.md, PROJECT_PLAN.md)
├── AGENTS.md           # Instruktionen für KI-Agenten
└── .github/workflows/  # CI: Build, Tests, Audit, GitHub Pages
```

## Installation

Voraussetzungen: Node ≥ 20 (getestet: v26.12.0), pnpm 12 (`corepack enable`).

```bash
git clone <repo> && cd figura-studio
pnpm install
pnpm --filter @moodlab/mcp-server build
```

## Quickstart (MCP-Server, sofort lauffähig)

```bash
# 1. Projektwurzel wählen (Pfadschutz: alles außerhalb wird abgewiesen)
export MOODLAB_PROJECT_ROOTS="$HOME/moodlab-projects"

# 2. Smoke-Test: erzeugt Projekt + Animation + echte .bbmodel-Datei
pnpm --filter @moodlab/mcp-server smoke

# 3. Komplette Testsuite (Security, E2E-Workflow, MCP-stdio-Lauf)
pnpm --filter @moodlab/mcp-server test
```

MCP-Client (z. B. Claude Desktop) eintragen:

```json
{
  "mcpServers": {
    "moodlab": {
      "command": "node",
      "args": ["/pfad/zu/figura-studio/packages/mcp-server/dist/index.js"],
      "env": { "MOODLAB_PROJECT_ROOTS": "/pfad/zu/moodlab-projects" }
    }
  }
}
```

Mehr: [`docs/user/schnellstart.md`](docs/user/schnellstart.md) ·
[`docs/agents/mcp-setup.md`](docs/agents/mcp-setup.md) ·
[`docs/developer/local-development.md`](docs/developer/local-development.md)

## Dokumentation

| Bereich | Startpunkt |
|---|---|
| Benutzer (Editor, Timeline, Export) | [`docs/user/schnellstart.md`](docs/user/schnellstart.md) |
| Entwickler (Architektur, Datenmodell) | [`docs/developer/architecture.md`](docs/developer/architecture.md) |
| KI-Agenten (MCP, Workflows, Security) | [`docs/agents/mcp-setup.md`](docs/agents/mcp-setup.md) |
| Agenten-Regeln des Repos | [`AGENTS.md`](../../AGENTS.md) |
