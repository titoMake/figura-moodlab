# Review-Befunde (Mission 2, Stand: wird laufend gepflegt)

Statusleiste je Befund: Offen / In Bearbeitung / Implementiert / Getestet / Unabhaengig geprueft / Blockiert.

| ID | Problem | Betroffene Dateien | Verantwortlich | Status |
|----|---------|---------------------|----------------|--------|
| BLOCKER 01 | 3 moderate + 1 high + 2 critical Advisories (zod@3, vitest@3-tinypool, ausschliesslich apps/web), CI faellt auf audit-Schritt durch | apps/web/package.json, apps/web/src/** (typkompatibilitaet), pnpm-lock.yaml | Security-Agent |
| BLOCKER 02 | Kein echter gemeinsamer Animation Core; mcp-server hat Referenzimplementierungen mit stillen Fallbacks, web nutzt Daten-Duplikat statt workspace-dependency | packages/mcp-server/src/bridge.ts, packages/mcp-server/src/core/*, packages/mcp-server/package.json, apps/web/package.json | Architektur-Agent (nach BLOCKER 01, wegen geteiltem pnpm-lock) |
| BLOCKER 03 | Editor ist bisher nur Keyframe-Inspktor, keine reale Erstellung/Bearbeitung | apps/web/src/routes/EditorPage.tsx | Editor-Agent (Welle 2) |
| BLOCKER 04 | 3D-Viewport fehlt komplett; bisheriger funktionierender Viewer (index.html/moodlab-moods.html) nicht migriert | apps/web/src/... (Wallet fuer renderer), ggf. packages/renderer | 3D-Agent (Welle 2) |

Ergaenzend:
| ITEM | Inhalt | Status |
| PROJECT-MGMT | Vollstaendige Projektverwaltung (export/import von Modell+Textur+Animation) bisher nur Metadaten-Store | Offen (Welle 3) |
| DOWNLOADS | Echte .bbmodel-Downloads fehlen, nur eigens .animation.json | Offen (Welle 3) |
| ASSISTENT | 11 Generatoren existieren als Core-Modul, nicht als UI-Assistent eingebunden | Offen (Welle 3) |
| MCP-SECURITY | Validierung verschachtelter Projektdaten oberflaechlich, atomare/symlink-sichere Schreibvorgaenge nicht geprueft | Offen (Welle 3) |
| DOCS-SITE | Markdown vorhanden, aber keine gebaute durchsuchbare Web-Doku | Offen (Welle 3/4) |
| E2E-TESTS | Nur Unit-Tests vorhanden, Szenarien A-H aus Mission 2 nicht abgedeckt | Offen (Welle 4) |
| PERF-MESSUNG | Keine realen Browser-Benchmarks dokumentiert | Offen (Welle 4) |
