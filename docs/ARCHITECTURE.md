# Architektur — MoodLab Animation Studio

## Prinzipien
1. **Ein Animation Core** (`packages/animation-core`) — reine, UI-freie Logik
   (Datenmodell, Zeit, Interpolation, prozedurale Generatoren, Undo-Stack).
   Editor (Web) UND MCP-Server nutzen exakt diese eine Implementierung.
2. **figura-format** kapselt alles, was `.bbmodel` / Figura betrifft:
   Parso/Serialisieo/Koordinaten/Bone-Mapping/Exportvalidierung.
3. **renderer** (Three.js) bleibt austauschbar und kennt keine Business-Logik —
   er empfängt bereits ausgewertete Pose-Tupeln.
4. **Kein Backend nötig** für die Web-App: GitHub Pages statisch, Projekte im
   Browser (OPFS/localStorage) gepuffert, MCP-Server läuft separat lokal.

## Datenfluss
```
.bbmodel --> figura-format --(parse)--> AnimationDocument
                                          |
                        +-----------------+------------------+
                        v                                    v
                 animation-core (evaluateAt, edit)     mcp-server (tools)
                        |                                    |
                        v                                    v
                   renderer/ (Three.js)                  Export (.bbmodel/.zip)
```

## Projektformat (MoodLab Project `.moodlab.json`, versioniert)
- schemaVersion (int), modelRef (de-inlined bones/elements oder Extern), animations[] analog bbmodel-animators, meta (name, kategorie, dauer, loop, tags).
