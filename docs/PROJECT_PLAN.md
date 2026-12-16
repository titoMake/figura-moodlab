# Projektplan — MoodLab Animation Studio

Stand: Phase 0/1 (Bestandsaufnahme abgeschlossen, Fundament im Aufbau)

## Rollenverteilung (echt umgesetzt, kein Fake)

| Rolle | Verantwortung | Zuständig für |
|---|---|---|
| Lead / Architect | Repo-Analyse, Paketarchitektur, Verträge | dies Repo, `docs/ARCHITECTURE.md` |
| 3D & Animation Engineer | Animation Core, Interpolation, Prozeduren | `packages/animation-core` |
| Figura Specialist | Import/Export, Schema, Datenmodell | `packages/figura-format` |
| UI/UX + Frontend | Designsystem, Web-App, Editor | `apps/web` |
| MCP Engineer | MCP-Server, Tools, Schemas | `packages/mcp-server` |
| Docs / DevOps | Doku, AGENTS.md, CI | `apps/docs`, `.github` |


## Akzeptanzkriterien (Auszug aus Mission, verifizierbar)

- .bbmodel Import/Export verlustfrei für unberührte Modelldaten
- Keyframes + Interpolation (linear/catmullrom) korrekt auswertbar
- Export nach Figura-kompatiblem Format, praktisch geprüft
- MCP-Server: `create_animation`, `add_keyframe`, `export_bbmodel` real nutzbar
- Editor und MCP teilen denselben Animation Core (eine Wahrheitsquelle)
- 60-FPS-Vorschau auf Referenz-Hardware, Benchmark reproduzierbar
- Design: Graphit/Petrol, kein Violett, Dark+Light, Tokens
