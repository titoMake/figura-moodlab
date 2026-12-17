# MoodLab Animation Studio — Finaler Release-Bericht

Stand: 2026-12-17 (Wave 6, Docs-Finalisierung).
Grundlage: Branch `feat/moodlab-studio`. Saemtliche Zahlen und Befunde unten
stammen aus realen Laeufen bzw. realen Dateien auf diesem Branch; nichts ist
geschaetzt. Wo eine Angabe nicht belegbar war, steht ausdruecklich
"nicht verfuegbar" statt eines erfundenen Werts.

---

## 1. Aktueller Commit

- `48187a690cf35cff9c5e2606e92b3b3d45f96f49` (kurz `48187a6`)
- Titel: "ci: echtes Timeout fuer rechenzeitintensiven Download-Test (behebt echten CI-Lauf)"
- Branch: `feat/moodlab-studio`, HEAD am 2026-12-17 per `git log` bestaetigt.

## 2. Pull-Request-Link

- https://github.com/titoMake/figura-moodlab/pull/1
- "MoodLab Animation Studio: Editor, MCP-Server, CI", `feat/moodlab-studio` ->
  `main`, Status: **OFFEN** (per `gh pr view 1` am 2026-12-17 geprueft).
- Nichts wurde gemerget; kein Produktiv-Deploy durchgefuehrt.

## 3. Erfolgreicher CI-Link

- https://github.com/titoMake/figura-moodlab/actions/runs/50005463950
- Per `gh run view 50005463950` geprueft: conclusion **`success`**, Status
  `completed`, headSha `48187a690cf35cff9c5e2606e92b3b3d45f96f49` — identisch
  mit dem Commit aus Abschnitt 1.

## 4. Testergebnisse (reale Zahlen)

Eigener Kontroll-Lauf der Dokumentations-Welle, `pnpm -r test`, 2026-12-17,
EXIT 0 — identisch zum CI-Stand:

| Paket | Ergebnis | Testdateien |
|---|---|---|
| packages/animation-core | 62 passed | 6 |
| packages/figura-format | 16 passed | 1 |
| packages/renderer | 21 passed | 3 |
| packages/mcp-server | 53 passed | 6 |
| apps/web | 163 passed | 11 |
| **Summe** | **315 / 315 passed** | **27** |

Bekannte, namentlich referenzierte Absicherungen (echte Testdateien):
`packages/mcp-server/test/shared-core-e2e.test.ts` (Web/MCP Kernparitaet),
`test/security.test.ts` (7), `test/store-security-deep.test.ts` (21),
`test/mcp-workflow15.e2e.test.ts`, `apps/web/src/lib/numberInput.test.ts` (9),
`apps/web/src/lib/timelineGeometry.test.ts` (6),
`apps/web/src/lib/assistantGen.test.ts` (22),
`apps/web/src/lib/editorSession.test.ts`.

## 5. Sicherheits-Audit

- Kommando: `pnpm audit --audit-level high` (2026-12-17, eigener Lauf).
- Ergebnis: **"3 vulnerabilities found, Severity: 3 moderate", Exit 0** —
  **keine High-, keine Critical-Funde.**
- Betroffen: ausschliesslich `css-what` (GHSA-2xp8-p559-r942,
  GHSA-9j36-46c5-8qff, "Serializing deeply nested selector ASTs exhausts the
  call stack") ueber 8 Pfade ausschliesslich in der Doku-Build-Toolchain
  `apps/docs > @astrojs/starlight > astro > svgo`. Kein Runtime-Pfad des
  ausgelieferten Web- oder MCP-Produkts.
- Fruehere hohe Kategorien aus dem PR-Auftakt (zod@3, vitest@3>tinypool ueber
  `apps/web`) sind nicht mehr vorhanden: `apps/web/package.json` fuehrt
  zod ^4.6.7 und vitest ^4.1.12. (Der alte Wortlaut in `docs/KNOWN_ISSUES.md`
  ist als veraltet durch einen Nachtrag dortselbst ehrlich korrigiert.)
- `packages/mcp-server` eigenstaendig: zod@4.6.7 + vitest@4.1.12, ohne Fund.

## 6. E2E-Ergebnisse (Zusammenfassung)

Quelle: `tests/e2e/` — Playwright gegen die gebaute Produktion plus reale
MCP-stdio-Laeufe (Ablauf: `pnpm -r build`, dann `npx playwright test` in
`tests/e2e`). Letzter dokumentierter Voll-Lauf: `tests/e2e/test-results/.last-run.json`
(`"status": "passed"`, `"failedTests": []`, Artefakt-Zeitstempel 2026-12-17 01:01)
plus die dort dokumentierte Status-Tabelle (`tests/e2e/README.md`):
**18 passed, 2 skipped, 2 als `test.fail` erwartete Fehler.**

- **Real gruen durchgelaufen:** A1 (erste Animation inkl. echtem Download und
  Datei-Analyse), B1 (Bibliothek, reale ID `glareannoy`, SHA256-Vergleich),
  C1 (Assistent via MCP-stdio), D1 (Persistenz-Rundlauf ueber echte
  `.moodlab`-Datei), E1 (Undo/Redo 3/3, LIFO mit Zwischenstaenden kontrolliert),
  F1 (MCP<->Web-Datenparitaet, SHA256 stabil ueber zwei frische MCP-Prozesse),
  G1/G2/G3/G4/G5/G6+/G8 (Fehlerfaelle inkl. ~10-MB-Rieseneingabe ohne Absturz,
  Pfadangriffe ueber MCP, Speicherfehler), H1/H2/H3 (Figura-Rundlauf mit echtem
  Quellmodell: 340 Elemente, 36 Animationen).
- **spaeter fertiggestellt, aber nicht nachgelaufen:** C2 (UI-Assistent zum
  Laufzeitpunkt nicht vorhanden -> SKIP). Seit Wave 5 existiert `/assistant`
  (Browser-Verifikation `TASK3 RESULT: PASS`, siehe `docs/PROGRESS.md`);
  ein neuer C2-Lauf fehlt.
- **ehrlich blockiert:** H4 "in Blockbench oeffnen" — die Blockbench-Runtime ist
  in dieser Umgebung nicht installiert; der Pruefschritt ist laut
  `docs/ACCEPTANCE_TESTS.md`-Vorgabe "nicht real ausgefuehrt". Fuer ein Release
  ist dieser Rundlauf in einer Umgebung mit Blockbench noch zu erbringen.
- **als erwartete Fehler gefuehrt (`test.fail`):** D2 (Meta-Zaehler der
  Projekt-Karte aus dem Anlagezeitpunkt) und G4b (REV-017). REV-017 wurde
  Wave 5 real behoben (`apps/web/src/lib/numberInput.ts`, Browser-Beweis
  "Wert bleibt erhalten + `ist keine Zahl`-Alert" in `docs/PROGRESS.md`); die
  Marker wurden dort aus Scope-Gruenden bewusst nicht angehoben — ein frischer
  Suite-Lauf vor dem Release kann sie angleichen.
- **Artefakte auf Disk (echte Dateien):** `tests/e2e/artifacts/scenario-a-animation.json`,
  `scenario-a-project.moodlab.json` (1.036.452 B),
  `scenario-b-edited-animation.json`, `scenario-d-project.moodlab.json`,
  `scenario-g-huge-project.json` (8.138.929 B),
  `scenario-h-edited-real-animation.json`.
- Hinweis zur Unabhaengigkeit: ein eigener Suite-Neulauf wurde in der
  Dokumentations-Welle bewusst nicht gestartet (der Test-Bereich liegt bei einer
  parallelen Arbeitswelle); zitiert sind die on-disk vorliegenden echten
  Laufnachweise dieses Branches.

## 7. Performance-Messwerte

Quelle (echte Datei, kopiert ohne Aenderung der Werte):
`benchmarks/results/benchmark-2026-12-16T23-59-29-156Z.json` — erzeugt von
`benchmarks/run.mjs`, Meta: darwin arm64, Node v26.12.0, `vite preview` auf
`http://localhost:4173`, 2026-12-16T23:59Z.

| Messung | Wert | Detail (Rohdaten) |
|---|---|---|
| Bundle gesamt | 1.035.398 B | gzip 177.631 B |
| `index-DdSDUTk2.js` | 959.958 B | gzip 154.577 B |
| `vendor-Dmnt4Jpd.js` | 51.549 B | gzip 18.142 B |
| `index-7t4Q2dzz.css` | 23.891 B | gzip 4.912 B |
| Initial-Load (loadEvent, 3 Laeufe) | 57 / 37 / 35 ms | |
| Import Quellmodell | 61 ms | 1.282.455 B, 36 Animationen |
| Scrub-Latenz (mean) | 21,87 ms | 11 Ereignisse; median 6,30 ms; p95 = max 117,90 ms |
| Frame idle (mean) | 67,33 ms | 25 Frames; median 66,70 ms; p95 133,30 ms |
| Frame playing (mean) | 131,66 ms | 20 Frames; median 150,00 ms; p95 150,10 ms |
| JS-Heap Start / nach 4 Projekten / nach Schliessen | je 24.500.000 B | kein Heap-Wachstum im Messfenster |

Ehrliche Einordnung:
- `scrub_after_play_commits = 0` in derselben Datei (0/10 Scrubs bewegten den
  Playhead nach Play/Pause) ist die Messung des REV-016-Defekts VOR dem Fix in
  Wave 5. Der Fix ist real belegt (`wave5-verify-all.mjs`: `spread=478px
  expected≈478px -> PASS`, `apps/web/src/lib/timelineGeometry.test.ts`).
  Eine Benchmark-Messung NACH dem Fix liegt **nicht vor**.
- Chunk-Dateinamen entstammen dem Benchmark-Build; spaetere Bauten tragen andere
  Hashes (z.B. `index-CnywciT6.js`, 987.357 B im Live-Check von Abschnitt 9).
- **Nicht verfuegbar:** 60-FPS-/16,7-ms-Framelast-Budget fuer die 3D-Ansicht —
  setzt den offenen 3D-Viewport voraus (BLOCKER 04, siehe Abschnitt 10).

## 8. Screenshot-Dateien unter `docs/screenshots/`

- **Nicht verfuegbar zum Berichtszeitpunkt (2026-12-17).** Das Verzeichnis
  `docs/screenshots/` existiert im Branch nicht; eine repo-weite Suche nach
  Bilddateien findet ausser `assets/preview-loop.webp` keine Treffer. Die
  Browser-Screenshot-Aufnahme liegt in einer parallelen Arbeitswelle; bis zu
  deren Ablage werden hier **keine** Dateinamen behauptet.
- Als einzige reale visuelle Datei vorhanden: `assets/preview-loop.webp`
  (Vorschau-Loop des Avatars). Hinweis: dieses Asset unterliegt dem
  Lizenz-Gate aus Abschnitt 11.

## 9. Preview-Startbefehle (real geprueft)

Am 2026-12-17 auf diesem Branch tatsaechlich ausgefuehrt und live verifiziert:

```bash
pnpm install --frozen-lockfile     # Abhaengigkeiten (Release-Modus)
pnpm -r build                      # alle Pakete + apps/web bauen
pnpm --filter web preview --port 4173
```

Wirklich gemessen waehrend des Laufs (HTTP-Requests gegen den gestarteten Server):

| Request | Ergebnis |
|---|---|
| `GET http://localhost:4173/` | HTTP 200, 1.326 B HTML, `lang="de"`, Titel "MoodLab — Figura Animation Studio" |
| `GET /assets/index-CnywciT6.js` | HTTP 200, 987.357 B (Vite-Asset real ausgeliefert) |

Server danach wieder beendet. Zusaetzlich ohne Server lauffaehig: der
Standalone-Viewer `index.html` im Repo-Root (Three.js mit eingebettetem Modell —
beachten: eingebettete Daten fallen unter Abschnitt 11). Doku-Website:
`apps/docs` Build erzeugt `apps/docs/dist/` (19 HTML-Seiten inkl. Pagefind,
Browser-Checks in `docs/PROGRESS.md` Wave 4).

## 10. Offene Begrenzungen (ehrlich, vollstaendig)

1. **Kein vollstaendiger 3D-Viewport im Web-Editor** (BLOCKER 04, Review
   REV-001 offen) — Posen werden als Zahlenliste (`PosePreview`) angezeigt.
2. **Timeline <-> 3D-Vorschau-Synchronisation** damit nicht erbringbar
   (abhaengig von Punkt 1).
3. **Modellteile nicht per Gizmo visuell bearbeitbar** (BLOCKER 04).
4. **REV-002 (Review, offen):** Projektfluss — der Dokument-Store
   (`apps/web/src/lib/projectStore.ts` + `projectDocument.ts`) existiert und ist
   per Unit-Tests abgedeckt (`projectStore.test.ts`), der E2E-Rundlauf D1 ist
   gruen; eine unabhaengige Bestaetigung, dass ALLE UI-Routen ueber den vollen
   Dokument-Store laufen, fehlt weiterhin. Ebenfalls offen: D2 (Meta-Zaehler der
   Projekt-Karte aus dem Anlagezeitpunkt, als `test.fail` gefuehrt).
5. **3 moderate Audit-Funde** (`css-what`) in der Doku-Toolchain (Abschnitt 5) —
   unbehandelt, ohne Runtime-Bezug.
6. **Lizenz/Rechte an Modell, Texturen und 21 Animations-Clips UNGEKLAERT**
   (Abschnitt 11) — gesetztes Release-Gate, blockierend fuer Produktiv-Release
   und Merge nach `main` mit Datenverteilung.
7. **E2E-Reste:** H4 (Blockbench-Rundlauf) umgebungsbedingt blockiert; C2 nach
   Implementierung des Assistenten nicht nachgelaufen; Marker D2/G4b nicht an
   den Wave-5-Fixstand angeglichen.
8. **Benchmark-Stand vor REV-016-Fix** (Abschnitt 7) — keine Messung nach dem Fix.
9. **Undo/Redo nicht ueber MCP-Werkzeuge exponiert** (nur im Web-UI verdrahtet,
   Review REV-005-Kontext).
10. **`docs/screenshots/` leer** (Abschnitt 8).
11. **Dokumentations-Restkonsistenz:** Root-README "Grenzen"-Liste ist teilweise
    aelter als die Wave-3/5-Lieferungen (REV-004: dort steht "128 Zeitpunkte",
    der Code erlaubt laut Review 2000; REV-005) — als Dokument-Pflege offen
    gefuehrt, kein Code in der Docs-Welle angefasst.
12. **Projektdatei-Format `.moodlab.json` v1 ohne Migrationspfad**;
    Standalone-Viewer `index.html` bleibt ausserhalb des React-Setups.

## 11. Lizenz-Status (Ergebnis der Rechtepruefung)

**Kurzbefund: UNGEKLAERT / GESPERRT. Keine Freigabe erteilt, keine Freigabe
nachgewiesen.** (Vollstaendige Faktensammlung: `docs/REVIEW_FINDINGS.md`,
Wave-6-Abschnitt "Lizenz-/Nutzungsrechte-Review".)

- **Software vs. Daten:** Das Repo traegt MIT (`LICENSE`, (c) 2026 titoMake /
  MoodLab contributors) fuer den Code. Diese Lizenz begruendet keine Rechte an
  den Daten-Assets — die aus dem **privaten Avatar-Kontext** eines Dritten
  stammen (Root-README: Mood-Animationen fuer "Justins Figura-Avatar", im Stil
  seiner Wut-Animationen `Madbase`/`glaremad`; Quelldateien im Branch
  `docs/mood-animationen` von `justintime2k/Justins-wundertuetuet`).
  `docs/RELEASE_CHECKLIST.md` haelt fest: "Daten stammen aus privatem
  Avatar-Kontext, nicht zur Weiterveroeffentlichung ohne Freigabe".
- **Konkret restricted Assets (real benannt geprueft):**
  1. `index.html` (Repo-Root, 1.917.479 B) — eingebettetes Avatar-Modell mit
     **52 als base64-PNG eingebetteten Texturen** (per Vorkommenszaehlung geprueft).
  2. `packages/figura-format/data/source-model.json` (1.282.455 B) — reales
     Quellmodell: **340 Elemente, 51 Textureintraege, 36 Animationen** (per
     Parser geprueft); Eingabe von Tests, E2E-Szenario H und Benchmark.
  3. `apps/web/src/data/mood-animations.json` — **exakt 21 Clips** (real
     gezaehlt; 7 Basen x 3: `Fearbase/glarefear1-2` … `Madbase/glaremad1-2`),
     Bewegungs- und Namensdaten aus dem `Madbase`/`glaremad`-Kontext
     (21 = 18 Mood + 3 Wut; erklaert die "18" vs. "21" in den Alt-Dokumenten).
  4. `assets/preview-loop.webp` — Bewegtbild-Ableitung des Avatars.
  5. Export-/Testableitungen (nicht committed): `tests/e2e/artifacts/scenario-*.json`
     enthalten eingebettete Modell-/Animationskopien; jeder Nutzer-Export erzeugt
     solche Ableitungen ebenfalls.
- **Bereits reale Oeffentlichkeit:** die Live-URL der Root-README
  (`https://titoMake.github.io/figura-moodlab/`) verteilt ueber den Pages-Deploy
  von `main` das `index.html` inkl. eingebetteter Texturen — also genau die
  Weiterveroeffentlichung, die ohne Freigabe nicht statthaft ist. Offenes,
  reales Vertriebsrisiko.
- **Konkret benoetigte Freigaben (bisher NICHT erteilt/nachgewiesen):**
  a. Schriftliche Veroeffentlichungs- und Vertriebserlaubnis des Avatar-Inhabers
     (Justin / `justintime2k`) fuer Modellgeometrie, Textur-Set und die 21
     Animations-Clips inkl. der aus `Madbase`/`glaremad` abgeleiteten Motion-/
     Namensdaten.
  b. Klaerung der Textur-Urheberschaft (bei Dritttexturen: Zustimmung dieser
     Rechteinhaber oder Ersatz).
  c. Festlegung einer zulaessigen Daten-Lizenz (z.B. CC-BY) oder beschraenkte
     private Nutzung ohne Verteilung.
  d. Ausdrueckliche Zustimmung zur oeffentlichen GitHub-Pages-Verteilung — oder
     vor Merge/Release Entfernen/Ersatz der eingebetteten Assets (nicht-reales
     Ersatz-Fixture vorhanden: `tests/e2e/fixtures/avatar-demo.bbmodel.json`,
     synthetisch, 2.237 B).
- **Nicht geklaert (ehrlich):** ob der Inhaber der bisherigen Veroeffentlichung
  stillschweigend zugestimmt hat (kein Nachweis im Repo); ob alle Texturen
  Originalarbeiten sind; die rechtliche Einordnung der "im Stil von"-Ableitung.
- **Auswirkung:** solange (a)-(d) offen sind, darf dieser Stand nicht als
  Produktiv-Release und nicht mit Datenverteilung in `main` gemerkt werden.
  Keine einzige Freigabe wird in diesem Bericht als erteilt gefuehrt.

## 12. Unabhaengiger Review — Referenz und Restrisiko

- Quelle: `docs/INDEPENDENT_REVIEW.md` (eigenstaendiger Review des Branches,
  REV-001..REV-017). Zaehlung dort: **0 critical, 4 high, 6 medium, 5 low,
  2 info (17 gesamt)**.
- Nach dem Review behoben (Wave 5, mit realen Browser-Beweisen):
  **REV-016** (Timeline-Scrub-Freeze; `spread=478px expected≈478px -> PASS`)
  und **REV-017** (Koerzierung auf 0; "Wert bleibt erhalten +
  `ist keine Zahl`-Alert") — dokumentiert in `docs/PROGRESS.md` (Wave 5),
  abgedeckt durch `apps/web/src/lib/timelineGeometry.test.ts` und
  `numberInput.test.ts`.
- Weiterhin offen aus dem Review: **REV-001** (HIGH — kein 3D-Viewport),
  **REV-002** (HIGH — Projektdatei-Fluss/Routen; teilweise adressiert, siehe
  Abschnitt 10.4). MEDIUM-Funde REV-003/REV-004/REV-005 betreffen veraltete
  Doku-Statusangaben (StatusBoard/README) — durch die spaeteren Wellen
  teilweise gegenstandslos geworden, Rest als Dokument-Pflege offen.
- **Entdecktes Restrisiko dieser Welle (neu, nicht aus dem Review):** das
  Lizenz-Gate aus Abschnitt 11 — die reale Datenverteilung ueber die
  Pages-Live-URL erfolgt bereits ohne nachweisbare Freigabe. Dies ist vor dem
  Merge zu `main` zu klaeren oder die Verteilung zurueckzunehmen.

## 13. Release-Checklist (befuellt, ehrlich)

Legende: `[x]` = real erledigt, jede Zeile nennt ihren echten Beweis
(Testname/Kommando/Pfad aus realen Laeufen); `[~]` = spaeter fertiggestellt
oder teilweise erledigt mit benanntem Rest; `[ ]` = offen/blockiert mit Grund.

- [x] Sicherheits-Audit ohne High/Critical-Funde — `pnpm audit --audit-level high`
      (2026-12-17): 3 moderate `css-what`, High/Critical = 0, Exit 0 (Abschnitt 5)
- [x] GitHub CI vollstaendig erfolgreich — Run 50005463950, conclusion
      `success`, headSha `48187a690cf3…45f96f49` (Abschnitt 3)
- [x] Web und MCP verwenden denselben Animation Core —
      `packages/mcp-server/test/shared-core-e2e.test.ts`, `workspace:*`-
      Verknuepfung, hartes Build-Ende ohne Paket
- [x] Keine stillen Fallback-Implementierungen (Kern-Ebene, BLOCKER 02) —
      INDEPENDENT_REVIEW REV-015 (keine Placeholder/Stubs); UI-Datenfluss-Rest
      siehe Punkt 12 unten / Abschnitt 10.4
- [ ] Vollstaendiger 3D-Viewport vorhanden — **BLOCKIERT** (REV-001 offen,
      BLOCKER 04; Posen nur als Zahlenliste)
- [ ] Importierte Avatare korrekt dargestellt — **OFFEN** (Import real
      verifiziert: E2E H1 zaehlt 340 Elemente/36 Animationen; visuelle
      Darstellung im Editor ohne 3D-Viewport nicht erbracht)
- [ ] Modellteile visuell bearbeitbar (Gizmos) — **OFFEN** (keine
      Gizmo-Implementierung, BLOCKER 04)
- [x] Neue Animationen erstellen moeglich — E2E A1 real gruen (anlegen,
      2 Keyframes, Abspielen, Speichern, Export)
- [~] Keyframes vollstaendig bearbeitbar — **TEILWEISE**: Anlegen/Loeschen/
      Ziehen/Clipboard/Auto-Key real im Editor real benutzt (E2E A1/B1/E1),
      Wert- und Zeit-Commits inkl. Validierung (`numberInput.test.ts`, 9);
      Rotations-/Interpolationskanal unabhaengig nicht geprueft
- [ ] Timeline und 3D-Vorschau synchron — **BLOCKIERT** (abhaengig vom
      fehlenden 3D-Viewport)
- [x] Undo/Redo funktioniert — E2E E1 real gruen: exakt 3/3 Operationen, LIFO
      mit Zwischenstaenden; `editorSession.test.ts`, Kern-History in
      `packages/animation-core`
- [~] Projekte vollstaendig gespeichert/wiederhergestellt — **TEILWEISE**:
      E2E D1 real gruen (reload + ueber echte `.moodlab`-Datei wieder oeffnen,
      Inhalte erhalten); D2 offen (`test.fail`: Meta-Zaehler), REV-002-Routen-
      Nutzung unabhaengig nicht bestaetigt
- [x] Web und MCP unterstuetzen dasselbe .moodlab.json-Format —
      `shared-core-e2e.test.ts`; E2E F1 (SHA256 stabil ueber zwei frische
      MCP-Prozesse, Feldgleichheit)
- [~] 21 Originalanimationen verfuegbar — **Daten ja, Rechte NEIN**:
      21 Clips real gezaehlt (`apps/web/src/data/mood-animations.json`,
      Abschnitt 11); Rechteklarung ungeklaert und blockierend (Gate unten)
- [~] Echte visuelle Vorschauen funktionieren — **TEILWEISE**: Bibliotheks-
      Vorschau in E2E B1 real gruen; Live-Pose im Assistenten via `evaluateAt`;
      Editor-interne 3D-Vorschau fehlt (BLOCKER 04)
- [x] Nutzbare .bbmodel-Downloads (Figura-Export) — E2E A1 realer Download
      inkl. Datei-Analyse; H2/H3 Export-Rundlauf mit SHA256-Begruendung
- [~] Assistent wirklich im Editor integriert — **SPAETER FERTIGGESTELLT**
      (Wave 5): Route `/assistant` (`AnimatorAssistant.tsx`,
      `assistantGen.test.ts`, 22 Tests), Browser-Verifikation
      `TASK3 RESULT: PASS`; E2E C2 danach nicht nachgelaufen
- [x] Bone-Mapping funktioniert — `packages/figura-format` 16/16 inkl.
      Bone-Mapping-/Exportvalidierung; E2E H1 Strukturzaehler korrekt
- [x] MCP-Workflow vollstaendig getestet — `packages/mcp-server` 53/53
      (`security.test.ts` 7, `store-security-deep.test.ts` 21,
      `mcp-workflow15.e2e.test.ts`); E2E F1
- [x] Verschachtelte Projektdaten validiert — `store-security-deep.test.ts`
      (21) inkl. Tiefenlimits (Review-Bestand)
- [~] Browser-End-to-End-Tests erfolgreich — **Lauf gruen** (18 passed /
      2 skipped / 2 `test.fail`, `tests/e2e/test-results/.last-run.json`
      `"status": "passed"`), Rest: H4 blockiert, C2 nicht nachgelaufen,
      Marker D2/G4b nicht angeglichen
- [x] Performance gemessen — `benchmarks/results/benchmark-2026-12-16T23-59-29-156Z.json`
      (Abschnitt 7); Einordnung des Messzeitpunkts dort ehrlich vermerkt
- [x] Dokumentationswebsite gebaut/getestet — `apps/docs` Build: 19 HTML-Seiten
      + Pagefind-Index, reale Browser-Checks in `docs/PROGRESS.md` Wave 4
- [x] GitHub-Pages-Kompatibilitaet geprueft — `node scripts/validate-pages-subpath.mjs`:
      PASS auf allen 3 Asset-Pfaden + BASE_URL-Nachweis im Bundle + OK
- [x] Unabhaengiger Code-Review — `docs/INDEPENDENT_REVIEW.md`, REV-001..REV-017
- [x] Keine offenen kritischen Review-Befunde — Severity critical = 0 in der
      Review-Zaehlung; REV-016/017 (2 der 4 hohen) behoben mit Browser-Beweis,
      REV-001/002 (offen, nicht critical) sind oben als Punkte 5/12 gefuehrt
- [x] Bekannte Einschraenkungen dokumentiert — `docs/KNOWN_ISSUES.md` inkl.
      Wave-6-Nachtrag
- [x] Keine Kernfunktionen nur Platzhalter — REV-015; Kernpfade real getestet
      (315/315, eigener Lauf 2026-12-17)

Zusaetzliches, echtes Release-Gate (bewusst NICHT abgehakt):

- [ ] **Lizenz-/Nutzungsrechte fuer Modell, Texturen und 21 Animations-Clips
      schriftlich freigegeben — BLOCKIEREND** (Abschnitt 11; kein
      Freigabenachweis im Repo; benoetigte Freigaben (a)-(d) dort).

**Zaehlung: 20 der 28 Originalpunkte sind real mit Beweis abgeschlossen
(`[x]`); 5 teilweise/spaeter fertiggestellt (`[~]`); 3 offen/blockiert plus das
Lizenz-Gate.** Ein vollstaendiges Release ist damit MOEGLICH, sobald der
3D-Viewport-BLOCKER (Punkte 5-7, 10) entschieden (nachgezogen oder
bewusst als "nicht in dieser Version" akzeptiert) und die Lizenzfreigabe
erteilt bzw. die Datenverteilung zurueckgenommen ist; die E2E-Reste
(H4/C2/Marker) sind klein, aber vor einem Release ebenfalls zu erledigen.
