# Architektur

Die verbindliche Architektur-Beschreibung liegt im Projektwurz-Ordner:
**[`docs/ARCHITECTURE.md`](../../../../docs/ARCHITECTURE.md)** — diese Seite
ist der Einstieg aus der Doku heraus und fasst zusammen, was für
`packages/mcp-server` und `apps/docs` verbindlich ist (Widersprüche bitte dort
lösen, `docs/ARCHITECTURE.md` führt).

## Kernprinzipien (aus docs/ARCHITECTURE.md)

1. **Ein Animation Core** (`packages/animation-core`) — reine, UI-freie Logik:
   Datenmodell, Zeit, Interpolation, prozedurale Generatoren, Undo-Stack.
   Editor (Web) UND MCP-Server nutzen exakt diese eine Implementierung.
2. **figura-format** kapselt `.bbmodel`/Figura: Parsen, Serialisieren,
   Koordinaten, Bone-Mapping, Exportvalidierung.
3. **Renderer (Three.js)** bleibt austauschbar, empfängt ausgewertete
   Pose-Tupel, kennt keine Business-Logik.
4. **Kein Backend**: Web-App statisch auf GitHub Pages, Projekte im Browser
   gepuffert; MCP-Server läuft separat lokal.

## Datenfluss

```
.bbmodel --> figura-format --(parse)--> AnimationDocument
                                          |
                        +-----------------+------------------+
                        v                                        v
                 animation-core (evaluateAt, edit)     mcp-server (tools)
                        |                                        |
                        v                                        v
                   renderer (Three.js)                    Export (.bbmodel/.zip)
```

## Vertragsnaht für parallele Pakete

`packages/mcp-server/src/contracts/index.ts` ist der typisierte
Interface-Kompatibilitätsscope zu `animation-core` und `figura-format`. Solange
diese Pakete noch im Bau sind, hält `src/bridge.ts` beide Wahrheitsquellen
austauschbar: zur Laufzeit werden die echten Pakete gesucht, per Duck-Typing
gegen die Scopes geprüft und nur bei Konformität eingesetzt; sonst bleibt die
Referenz-Implementierung (`src/core/*`) aktiv. Das ist der dokumentierte
Vertrag — Details und Regeln: [data-model.md](data-model.md) und die
Langfassung in `packages/mcp-server/src/contracts/index.ts`.

## Paketverantwortung

| Paket | darf ändern | darf NICHT ändern |
|---|---|---|
| `packages/animation-core` | Animationslogik, Interpolation | UI, Exportformate |
| `packages/figura-format` | .bbmodel-Codecs | UI, Tool-Oberflächen |
| `packages/mcp-server` | Tools, Contracts, Security | Kernlogik der Nachbarpakete |
| `apps/web` | UI, Rendering | Dateiformate, Kernlogik |
| `apps/docs`, `.github`, `AGENTS.md` | Doku, CI | Produktcode |

Siehe auch [`../developer/contributing.md`](contributing.md).
