# Review-Befunde (Mission 2, Stand: wird laufend gepflegt)

Statusleiste je Befund: Offen / In Bearbeitung / Implementiert / Getestet / Unabhaengig geprueft / Blockiert.

| ID | Problem | Betroffene Dateien | Verantwortlich | Status |
|----|---------|---------------------|----------------|--------|
| BLOCKER 01 | 3 moderate + 1 high + 2 critical Advisories (zod@3, vitest@3-tinypool, ausschliesslich apps/web), CI faellt auf audit-Schritt durch | apps/web/package.json, apps/web/src/** (typkompatibilitaet), pnpm-lock.yaml | Security-Agent | Getestet (zod@4.6.7, vitest@4.1.12; GHSA-mrhx-c7xc-m3w5, GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr + 3 vitest-moderates gefixt; `pnpm audit --audit-level high` = "No known vulnerabilities found"; 85/85 Tests gruen, tinypool komplett aus pnpm-lock.yaml verschwunden) |
| BLOCKER 02 | Kein echter gemeinsamer Animation Core; mcp-server hat Referenzimplementierungen mit stillen Fallbacks, web nutzt Daten-Duplikat statt workspace-dependency | packages/mcp-server/src/bridge.ts, packages/mcp-server/src/core/*, packages/mcp-server/package.json, apps/web/package.json | Architektur-Agent (nach BLOCKER 01, wegen geteiltem pnpm-lock) | Implementiert + getestet (Fallbacks geloescht, statische workspace:*-Imports auf @moodlab/animation-core/@moodlab/figura-format; fehlendes Paket = harter Startfehler; Edit-/Prozedural-Logik + gemeinsames .moodlab.json-Schema schemaVersion 1 in animation-core; web: poseEvaluation/evaluateAt statt eigener Logik, PosePreview gemountet; Paritaet via packages/mcp-server/test/shared-core-e2e.test.ts bewiesen). Offene Reste ehrlich in README „Grenzen und offene Punkte": kein Viewport-Rendering der Pose, kein Editor-UI fuer Bearbeitung, Undo/Redo ungenutzt. |
| BLOCKER 03 | Editor ist bisher nur Keyframe-Inspktor, keine reale Erstellung/Bearbeitung | apps/web/src/routes/EditorPage.tsx | Editor-Agent (Welle 2) |
| BLOCKER 04 | 3D-Viewport fehlt komplett; bisheriger funktionierender Viewer (index.html/moodlab-moods.html) nicht migriert | packages/renderer (neu), docs/PROGRESS.md, docs/REVIEW_FINDINGS.md | 3D-Agent (Welle 2) | Implementiert + getestet (Neues workspace-Paket `@moodlab/renderer` als Migration des verifizierten Standalone-Viewers moodlab_gen.py/moodlab-moods.html: Orbit-Kamera mit Drag-Rotation + Scrollrad-Zoom, Play/Seek/Live-Blenden aller 36 realen Animationen, 164 Gruppen/340 Elemente inkl. Cube-Quads + Mesh-Pivot-Backen + Pixel-Texturen, Raycast-Auswahl mit Box-Outline-Highlight, Sichtbarkeits-Toggles. KONSUMIERT parseBbmodel (@moodlab/figura-format) und evaluateAt (@moodlab/animation-core) ohne eigene Animations-Logik; framework-agnostisch, kein React. 21/21 Tests gegen das echte Modell mit ungemocktem Three.js; Gesamtlauf `pnpm -r build && pnpm -r test` real gruen (198/198). Ehrliche Grenze: WebGL-Rasterisierung + Textur-Bild-Loading + Pointer-Ereignisse sind Browser-only, "unit-testlich geprueft, Browser-Rendering manuell/Nachtest offen" — Details in packages/renderer/README.md. apps/web-Viewport-Anbindung bewusst nicht angeruehrt (paralleler Editor-Agent, BLOCKER 03).). |

Ergaenzend:
| ITEM | Inhalt | Status |
| PROJECT-MGMT | Vollstaendige Projektverwaltung (export/import von Modell+Textur+Animation) bisher nur Metadaten-Store | Offen (Welle 3) |
| DOWNLOADS | Echte .bbmodel-Downloads fehlen, nur eigens .animation.json | Offen (Welle 3) |
| ASSISTENT | 11 Generatoren existieren als Core-Modul, nicht als UI-Assistent eingebunden | Offen (Welle 3) |
| MCP-SECURITY | Validierung verschachtelter Projektdaten oberflaechlich, atomare/symlink-sichere Schreibvorgaenge nicht geprueft | Offen (Welle 3) |
| DOCS-SITE | Markdown vorhanden, aber keine gebaute durchsuchbare Web-Doku | Offen (Welle 3/4) |
| E2E-TESTS | Nur Unit-Tests vorhanden, Szenarien A-H aus Mission 2 nicht abgedeckt | Offen (Welle 4) |
| PERF-MESSUNG | Keine realen Browser-Benchmarks dokumentiert | Offen (Welle 4) |
