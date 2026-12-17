# MoodLab Doku — Übersicht

Markdown-first, renderer-agnostisch: die Seiten laufen als reines Markdown,
unter Nextra (Sidebar aus dieser Navigation) oder Astro Starlight
(`mdx` + `_sidebar`-Konvention) ohne Umbau. Die Reihenfolge unten ist die
empfohlene Lese- und Sidebar-Reihenfolge.

## Benutzerhandbuch (`docs/user/`)

1. [Schnellstart](user/schnellstart.md) — erstes Projekt in 5 Minuten
2. [Editor](user/editor.md) — Viewport, Modellansicht, Auswahl
3. [Timeline](user/timeline.md) — Keyframes, Interpolation, Loop
4. [Assistent](user/assistant.md) — KI-Werkzeuge über den MCP-Server
5. [Bibliothek](user/library.md) — Projekte, Presets, wiederverwendbare Clips
6. [Export nach Figura](user/export-figura.md) — .bbmodel & Lua
7. [FAQ](user/faq.md)

## Entwicklerdoku (`docs/developer/`)

1. [Architektur](developer/architecture.md) — verweist auf `docs/ARCHITECTURE.md`
2. [Lokale Entwicklung](developer/local-development.md)
3. [Datenmodell](developer/data-model.md)
4. [Contributing](developer/contributing.md)

## Doku für KI-Agenten (`docs/agents/`)

1. [MCP-Setup](agents/mcp-setup.md)
2. [Tool-Referenz](agents/tool-reference.md)
3. [Beispiel-Workflows](agents/example-workflows.md)
4. [Sicherheitsmodell](agents/security-model.md)

## Konventionen

- Sprache: Deutsch für Doku-Texte, Englisch für Code, APIs, Tool-Namen.
- Einheiten immer explizit: Zeit in **Sekunden**, Rotation in **Grad**,
  Position in Blockbench-Einheiten, Scale als Faktor (1 = neutral).
- Stand-Kennzeichnung: alles, was nicht real getestet ist, wird als Plan /
  „Ziel" markiert (siehe README-Standshinweis).
