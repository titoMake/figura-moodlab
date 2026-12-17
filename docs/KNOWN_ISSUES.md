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

---

## Nachtrag Wave 6 — Docs-Finalisierung (2026-12-17, append-only, nichts geloescht)

- **Sicherheits-Audit (aktueller Stand, ehrlich korrigiert):** Live-Lauf
  `pnpm audit --audit-level high` am 2026-12-17 liefert "3 vulnerabilities found,
  Severity: 3 moderate" (Exit 0) — ausschliesslich `css-what`
  (GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff) ueber Pfade der
  `apps/docs > @astrojs/starlight > astro > svgo`-Build-Toolchain, kein
  Runtime-Pfad des ausgelieferten Web- oder MCP-Produkts. Die weiter oben
  genannten "1 high + 2 critical" (zod@3 / vitest@3>tinypool ueber apps/web)
  treffen nicht mehr zu: `apps/web/package.json` fuehrt inzwischen
  zod ^4.6.7 / vitest ^4.1.12. Die 3 moderate css-what-Funde bleiben offen.
- **Lizenz/Rechte an Daten-Assets UNGEKLAERT (Release-Gate):** Modell, Texturen
  und die 21 Animations-Clips stammen aus privatem Avatar-Kontext (Root-README,
  RELEASE_CHECKLIST.md Zeile 16). Keine Asset-Lizenz und keine schriftliche
  Freigabe im Repo nachweisbar. Konkrete betroffene Dateien und benoetigte
  Freigaben: `docs/REVIEW_FINDINGS.md`, Wave-6-Abschnitt "Lizenz-/Nutzungsrechte-
  Review". Bis zur Freigabe kein Produktiv-Release / kein Merge nach `main` mit
  Datenverteilung (die Pages-Live-URL verteilt `index.html` inkl. eingebetteter
  Texturen bereits).
- **E2E-Marker nicht am Wave-5-Fixstand:** `tests/e2e/specs/scenario-g.spec.ts`
  (G4b, `test.fail`) bildet REV-017 vor dem Fix ab; `scenario-d` (D2, `test.fail`)
  die Meta-Zaehler-Abweichung der Projekt-Karte. Beide Marker wurden laut
  `docs/PROGRESS.md` (Wave 5, Scope-Grenze) bewusst nicht angehoben. Ein frischer
  Suite-Lauf vor Release sollte sie angleichen.
- **C2 (UI-Assistent) nicht nachgelaufen:** beim letzten Voll-Lauf fehlte ein
  UI-Assistent (SKIP-Vermerk in `tests/e2e/README.md`); seit Wave 5 existiert
  `/assistant` (Browser-Beweis `TASK3 RESULT: PASS` in `docs/PROGRESS.md`), aber
  kein neuer C2-Durchlauf.
- **H4 (Figura-/Blockbench-Kompatibilitaet) bleibt umgebungsbedingt blockiert:**
  Blockbench-Runtime ist in dieser Umgebung nicht installiert; der Pruefschritt
  "in Blockbench oeffnen" ist laut `docs/ACCEPTANCE_TESTS.md` "nicht real
  ausgefuehrt" und hier nicht erbringbar.
- **Kein `docs/screenshots/` zum Berichtszeitpunkt (2026-12-17):** Verzeichnis
  existiert nicht; es wurden keine echten Screenshot-Dateien vorgefunden
  (Repo-weite `find`-Kontrolle). Einzige reale visuelle Datei:
  `assets/preview-loop.webp` (unterliegt dem Lizenz-Gate oben).
- **Benchmark-Datierung beachten:** `benchmarks/results/benchmark-2026-12-16T23-59-29-156Z.json`
  ist VOR dem REV-016-Fix gemessen; `scrub_after_play_commits = 0` dokumentiert
  den damaligen Defekt, nicht den heutigen Stand (Fix-Beweise:
  `wave5-verify-all.mjs`, `apps/web/src/lib/timelineGeometry.test.ts`). Eine
  Messung nach dem Fix liegt nicht vor.
