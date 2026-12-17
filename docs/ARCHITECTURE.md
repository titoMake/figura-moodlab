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

## Daten-Assets und Lizenzschicht (Nachtrag Wave 6, 2026-12-17)

Die Architektur trennt Software-Komponenten (lizenziert MIT, `LICENSE`) von den
Daten-Assets, die NICHT unter dieser Lizenz stehen und aus einem privaten
Avatar-Kontext stammen (Herkunft: `justintime2k/Justins-wundertuetuet`, Branch
`docs/mood-animationen`; Details `docs/REVIEW_FINDINGS.md` Wave 6). Diese Trennung
ist architektonisch relevant, weil die Assets ueber mehrere Auslieferungspfade
mitverteilt werden:

```
Daten-Assets (Rechte UNGEKLAERT):
  index.html (Root)          -- eingebettetes Modell + 52 Base64-PNG-Texturen -> Pages-Deploy
  packages/figura-format/data/source-model.json -- 1.28MB Quellmodell (Tests/H1/Benchmark)
  apps/web/src/data/mood-animations.json        -- 21 Clips (Katalog/logische Quelle im Web-UI)
  assets/preview-loop.webp   -- Bewegtbild-Ableitung

Auslieferungspfade, die Assets mitverteilen:
  GitHub Pages (main)        -> index.html (Live-URL der Root-README)
  Web-Export (.bbmodel/.zip) -> eingebettete Modell-/Animationskopien
  tests/e2e/artifacts/*      -> abgeleitete Projekt-/Animationsdateien (nicht committed)
```

Folge fuer die Architektur: ein zukuenftiger Schritt sollte die realen Assets
hinter einem austauschbaren Daten-Provider kapseln (Katalog + Modell-Referenz
sind bereits getrennt von der Logik — `@moodlab/animation-core` kennt keine
Assets), damit bei fehlender Freigabe ein nicht-reales Test-Asset (z.B.
`tests/e2e/fixtures/avatar-demo.bbmodel.json`, synthetisch, 2.237 B) eingesetzt
werden kann, ohne Codepfade zu aendern. Bis zur Lizenzklaerung bleibt die
Verteilung der realen Assets ein offenes Release-Gate (siehe
`docs/FINAL_RELEASE_REPORT.md`, Abschnitt 11).
