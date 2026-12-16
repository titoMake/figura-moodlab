# Bekannte Einschraenkungen (ehrlich, Pflicht Abschnitt 13)

## Sicherheit / Bauproduktion
- pnpm audit --audit-level high faellt auf 3 moderate + 1 high + 2 critical an:
  ausschliesslich ueber apps/web (zod@3, vitest@3>tinypool). MCP-Server mit zod@4.6.7
  + vitest@4.1.12 ist ohne Fund. Nachziehen zod ^4.6.7 / vitest ^4.1.12 beim naechsten
  Refactor auf apps/web, bevor Produktiv-Push.
- Pages-Deploy bevorzugt apps/web/build, weicht aktuell ehrlich auf dist/ aus,
  da Vite bisher dorthin schreibt. Artefakt-Auswahl geprueft (ohne Verzeichnis: bricht ab).

## Funktional
- generate_lua nutzt lineare Interpolation in M.sample; Sonfaellen (bezier/catmullrom)
  werden originalgetreu fuer Figura/Blockbench uebergeben, dort selbst gerendert.
- Projektdatei-Format .moodlab.json ist v1, noch keine Migration definiert.
- Web-Editor verlinkt (Status inorbereitung) statt zuweilen falsch konstruierter
  Instanz-Ansicht 3D-Kamera wie im Lean/MoodLab-Viewer - bewusst nicht agte um als
  fertig verkaufte Atreappe gelten zu duerfen (Vorgabe Abschnitt 13).
