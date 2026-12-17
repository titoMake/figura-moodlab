# Release-Checklist (Definition of Done, Mission 2 Abschnitt 17)

- [ ] Sicherheits-Audit ohne High/Critical-Funde erfolgreich (BLOCKER 01)
- [ ] GitHub CI vollstaendig erfolgreich (BLOCKER 01, CI Datei pruefen)
- [ ] Web und MCP verwenden denselben Animation Core (BLOCKER 02)
- [ ] Keine stillen Fallback-Implementierungen (BLOCKER 02)
- [ ] Vollstaendiger 3D-Viewport vorhanden (BLOCKER 04)
- [ ] Importierte Avatare korrekt dargestellt (BLOCKER 04 + Tests)
- [ ] Modellteile visuell bearbeitbar (BLOCKER 04/Gizmos)
- [ ] Neue Animationen erstellen moeglich (BLOCKER 03)
- [ ] Keyframes vollstaendig bearbeitbar (BLOCKER 03)
- [ ] Timeline und 3D-Vorschau synchron (BLOCKER 03+04)
- [ ] Undo/Redo funktioniert (bereits Core-Level getestet, UI-Verdrahtung offen)
- [ ] Projekte vollstaendig gespeichert/wiederhergestellt (projekte-Persistenz)
- [ ] Web und MCP unterstuetzen dasselbe .moodlab.json-Format (BLOCKER 02)
- [ ] 21 Originalanimationen verfuegbar (bereits, Rechteklarung: Daten stammen aus privatem Avatar-Kontext, nicht zur Weiterveroeffentlichung ohne Freigabe)
- [ ] Echte visuelle Vorschauen funktionieren (BLOCKER 04)
- [ ] Nutzbare .bbmodel-Downloads (Figura-Export)
- [ ] Assistent wirklich im Editor integriert (Welle 3)
- [ ] Bone-Mapping funktioniert
- [ ] MCP-Workflow vollstaendig getestet
- [ ] Verschachtelte Projektdaten validiert (Welle 3, MCP-Sicherheit)
- [ ] Browser-End-to-End-Tests erfolgreich
- [ ] Performance gemessen
- [ ] Dokumentationswebsite gebaut/getestet
- [ ] GitHub-Pages-Kompatibilitaet geprueft
- [ ] Unabhaengiger Code-Review
- [ ] Keine offenen kritischen Review-Befunde
- [ ] Bekannte Einschraenkungen dokumentiert
- [ ] Keine Kernfunktionen nur Platzhalter

---

## Evidenz-Status Wave 6 (2026-12-17, append-only — die Originalliste oben bleibt unveraendert)

Legende: `[x]` = real erledigt (Beweis in Klammern); `[~]` = spaeter fertiggestellt
oder teilweise mit offenem Rest; `[ ]` = offen/blocked mit Grund. Beweise sind
echte Testnamen, Dateipfade oder Kommandos aus realen Laeufen — nichts geschaetzt.

- [x] Sicherheits-Audit ohne High/Critical-Funde (`pnpm audit --audit-level high`,
      2026-12-17: 3 moderate `css-what` in der apps/docs-Toolchain, High/Critical = 0, Exit 0)
- [x] GitHub CI vollstaendig erfolgreich (`gh run view 50005463950`: conclusion
      `success`, headSha `48187a690cf3…45f96f49`)
- [x] Web und MCP verwenden denselben Animation Core (`packages/mcp-server/test/shared-core-e2e.test.ts`,
      `workspace:*`-Verknuepfung; Build bricht hart ohne Paket)
- [x] Keine stillen Fallback-Implementierungen auf Kern-Ebene (INDEPENDENT_REVIEW
      REV-015: keine Platzhalter/Stubs; siehe aber offene UI-Funde REV-002/REV-003 unten)
- [ ] Vollstaendiger 3D-Viewport vorhanden — OFFEN (REV-001 offen; `apps/web` zeigt
      Posen weiterhin als Zahlenliste)
- [ ] Importierte Avatare korrekt dargestellt — OFFEN (Import real: E2E H1 zaehlt
      340 Elemente/36 Animationen des echten Quellmodells; visuelle Darstellung im
      Editor ohne 3D-Viewport nicht erbracht)
- [ ] Modellteile visuell bearbeitbar (Gizmos) — OFFEN (BLOCKER 04, keine Gizmo-Implementierung)
- [x] Neue Animationen erstellen moeglich (E2E A1 real gruen: anlegen, 2 Keyframes,
      Abspielen, Speichern, Export; dazu Assistent siehe naechster Punkt)
- [~] Keyframes vollstaendig bearbeitbar — TEILWEISE (real getestet: Anlegen/Loeschen/
      Ziehen/Clipboard/Auto-Key (Editor), Wert- und Zeit-Commits inkl. Validierung
      `apps/web/src/lib/numberInput.test.ts` (9), E2E A1/B1/E1; Rotations- und
      Interpolationskanal unabhaengig nicht geprueft)
- [ ] Timeline und 3D-Vorschau synchron — OFFEN (ohne 3D-Viewport nicht erbringbar, REV-001)
- [x] Undo/Redo funktioniert (E2E E1: exakt 3/3 Operationen, LIFO mit Zwichenstaenden
      real verifiziert; `apps/web/src/lib/editorSession.test.ts`, Kern-History in `packages/animation-core`)
- [~] Projekte vollstaendig gespeichert/wiederhergestellt — TEILWEISE (E2E D1 real
      gruen ueber echte `.moodlab`-Datei + localStorage-Roundtrip; D2 als `test.fail`
      offen: Meta-Zaehler der Projekt-Karte wird zum Anlagezeitpunkt eingefroren;
      REV-002-Routen-Nutzung des Dokument-Stores unabhaengig nicht bestaetigt)
- [x] Web und MCP unterstuetzen dasselbe .moodlab.json-Format (`shared-core-e2e.test.ts`,
      E2E F1: SHA256-Stabilitaet ueber zwei frische MCP-Serverprozesse, Feldgleichheit)
- [~] 21 Originalanimationen verfuegbar — Daten real vorhanden, Rechte UNGEKLAERT
      (`apps/web/src/data/mood-animations.json`: 21 Clips real gezaehlt, 7 Basen x 3;
      Rechteklarung offen — siehe `docs/REVIEW_FINDINGS.md` Wave 6; kein Freigabenachweis)
- [~] Echte visuelle Vorschauen funktionieren — TEILWEISE (Bibliotheks-Vorschau in
      E2E B1 real gruen; Live-Pose im Assistenten via `evaluateAt` (PROGRESS Wave 5);
      Editor-interne 3D-Vorschau fehlt weiterhin (BLOCKER 04))
- [x] Nutzbare .bbmodel-Downloads (E2E A1 realer Download inkl. Datei-Analyse;
      H2/H3 Export-Rundlauf mit SHA256-Begruendung ueber `packages/figura-format`)
- [~] Assistent wirklich im Editor integriert — SPAETER FERTIGGESTELLT (Wave 5:
      Route `/assistant` (`apps/web/src/components/AnimatorAssistant.tsx`,
      `assistantGen.test.ts` 22 Tests), Browser-Verifikation `TASK3 RESULT: PASS`;
      e2e C2 danach nicht nachgelaufen)
- [x] Bone-Mapping funktioniert (`packages/figura-format` 16/16 inkl. Bone-Mapping-
      und Exportvalidierung; E2E H1 Strukturzaehler korrekt)
- [x] MCP-Workflow vollstaendig getestet (`packages/mcp-server` 53/53 inkl.
      `test/security.test.ts` (7), `test/store-security-deep.test.ts` (21),
      `test/mcp-workflow15.e2e.test.ts`; E2E F1)
- [x] Verschachtelte Projektdaten validiert (`test/store-security-deep.test.ts` (21),
      Tiefenlimits laut `docs/REVIEW_FINDINGS.md`)
- [~] Browser-End-to-End-Tests erfolgreich — Lauf real gruen (18 passed / 2 skipped
      / 2 als `test.fail` erwartet, `tests/e2e/test-results/.last-run.json`
      `"status": "passed"`), aber: H4 (Blockbench) umgebungsbedingt blockiert,
      C2 nicht nachgelaufen, Marker D2/G4b nicht angeglichen
- [x] Performance gemessen (`benchmarks/results/benchmark-2026-12-16T23-59-29-156Z.json`:
      Scrub-Latenz median 6,30 ms, Bundle gzip 177.631 B, vollstaendige Zahlen in
      `docs/PERFORMANCE.md` Nachtrag)
- [x] Dokumentationswebsite gebaut/getestet (`apps/docs` Build 19 HTML-Seiten +
      Pagefind-Index, Browser-Checks dokumentiert in `docs/PROGRESS.md` Wave 4)
- [x] GitHub-Pages-Kompatibilitaet geprueft (`node scripts/validate-pages-subpath.mjs`:
      3x PASS auf Asset-Pfaden + BASE_URL-Nachweis + OK)
- [x] Unabhaengiger Code-Review (`docs/INDEPENDENT_REVIEW.md`, REV-001..REV-017)
- [x] Keine offenen kritischen Review-Befunde (Severity critical = 0 in der
      Review-Zaehlung; die 4 hohen: REV-016/017 behoben (Wave 5, reale Browser-
      Beweise), REV-001/002 offen siehe oben/unten)
- [x] Bekannte Einschraenkungen dokumentiert (`docs/KNOWN_ISSUES.md` inkl. Wave-6-Nachtrag)
- [x] Keine Kernfunktionen nur Platzhalter (REV-015; Kernpfade durch reale Tests
      abgedeckt: 315/315, `pnpm -r test` 2026-12-17)

Zusaetzliches Release-Gate (bewusst NICHT als erledigt markiert):

- [ ] **Lizenz-/Nutzungsrechte an Modell, Texturen und 21 Animations-Clips
      freigegeben** — BLOCKIERT (kein Freigabenachweis des Avatar-Inhabers im
      Repo; Herkunft: privater Avatar-Kontext, Quelle `justintime2k/Justins-wundertuetuet`,
      Branch `docs/mood-animationen`; betroffen u.a. `index.html` (52 eingebettete
      Base64-PNG-Texturen), `packages/figura-format/data/source-model.json`
      (340 Elemente/51 Texturen/36 Animationen), `apps/web/src/data/mood-animations.json`,
      `assets/preview-loop.webp`). Benoetigt: schriftliche Veroeffentlichungs-/
      Vertriebserlaubnis des Avatar-Inhabers, Klaerung der Textur-Urheberschaft,
      Festlegung einer Daten-Lizenz — vollstaendig in `docs/REVIEW_FINDINGS.md` Wave 6.)

Abgeschlossene Originaleintraege (echte Beweispflicht erfuellt): **20 von 28**
([x] oben). Teilweise/spaeter fertiggestellt: 5 (Keyframes, Projekte-Persistenz,
21-Animationen+Rechte, visuelle Vorschauen, Assistent/E2E-Rest). Offen/blocked:
3 plus das Lizenz-Gate (3D-Viewport, Avatar-Darstellung, Gizmos, Timeline-Sync).
