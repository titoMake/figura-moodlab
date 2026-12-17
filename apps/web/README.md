# MoodLab Web (apps/web)

Figura Animation Studio — Vite + React + TypeScript (strict). Die Web-App
arbeitet ausschließlich mit den echten Animationsdaten aus
`packages/figura-format/data/source-model.json` (21 Mood/Wut-Einträge, zur
Build-Zeit als `src/data/mood-animations.json` statisch eingebettet und per
zod-Schema validiert).

## Befehle

```bash
pnpm install     # Dependencies (react 19, react-router-dom 7, zod 3, vite 6, vitest 3)
pnpm test        # 14 Vitest-Tests ueber Katalogdaten, Export, Import-Analyse
pnpm build       # tsc --noEmit (strict) + vite build -> dist/
pnpm dev         # Dev-Server auf http://localhost:5178
pnpm preview     # Prod-Build auf http://localhost:4178
```

## Routen

| Route | Inhalt |
| --- | --- |
| `/` | Startseite: Neues Projekt, Bestehendes Projekt öffnen, Avatar importieren, Schnellstart, MCP-Hinweis-Karte, echte Projektliste |
| `/library` | Animationsbibliothek: 21 Karten mit Kategorie/Dauer/Loop/Beschreibung, Suche, Kategoriefilter, Karten-/Listenansicht, JSON-Download, Editor-Links |
| `/editor/:name` | Timeline-Editor mit echten Bone-Tracks, Keyframe-Ticks und Detailwerten (x/y/z, Interpolation, UUID) |
| `/editor` | Projekt-Editor (Projektübersicht, Bibliotheks-Einstieg) |
| `/import` | Avatar-Strukturanalyse mit echtem Lesefortschritt |
| `/mcp` | MCP-Status + Referenz-Konfiguration (Kopier-Aktion) |
| `/status` | Ehrlicher Ausbaustand (live vs. Vorbereitung) |
| `/design` | Design-System-Referenz beider Paletten mit allen Komponentenzuständen |

## Design

Graphit/Anthrazit/Grau/Weiß + Petrol/Türkis-Akzent, Dark- und Light-Mode,
Tokens in `src/styles/tokens.css` — Details in `design/DESIGN.md`.
