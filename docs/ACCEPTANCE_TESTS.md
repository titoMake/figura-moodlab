# Akzeptanztests (Szenarien A-H, Mission 2 Abschnitt 13)

Status: OFFEN bis durchgefuehrt. Keine behaupteten Eauffullungen.

| Szenario | Schritte (verdichtet) | Status |
| A Erste Animation | Oeffnen, Avatar importieren, Animation anlegen, Modellteil waehlen, 2 Keyframes, abspielen, speichern, exportieren | offen |
| B Bibliothek | Bibliothek oeffnen, Mood-Animation, Vorschau, im Editor oeffnen, 1 KF aendern, bearbeitete Animation exportieren | offen |
| C Assistent | Bewegung waehlen, Intensitaet/Dauer einstellen, Vorschau, generieren, generierte KFs im Editor bearbeiten | offen |
| D Persistenz | Projekt bearbeiten, reload, wieder oeffnen, Modell+Animationen vergleichen | offen |
| E Undo/Redo | Mehrere Aenderungen, undo/redo, Ergebnis vergleichen | offen |
| F MCP und Web | Projekt via MCP, Animation generieren, im Web oeffnen, per MCP erneut oeffnen, Datenvergleich | offen |
| G Fehlerfaelle | Ungueltige Modelldatei, fehlende Bones, beschaedigte Projektdatei, ungueltige KF-Werte, Dateipfad-Angriffe, Speicherfehler, Rieseneingaben | offen |
| H Figura-Kompatiblitat | Echtes Modell importieren, Animation bearbeiten, .bbmodel exportieren, in Blockbench oeffnen pruefen. KEINE Behauptung Minecraft/Blockbench-laufend zuverlaesslich moeglich ist, ist nicht real ausgefuehrt | offen (Umgebung ggf. blockiert) |

Erst nach realem Durchlauf einer Zeile wird deren Status auf `getestet` gesetzt (Abgleich mit Definition of Done).

---

## Nachtrag Wave 6 (2026-12-17, append-only): Status je Szenario mit echten Beweisen

Basis sind reale Durchlaeufe, nicht Behauptungen: die Playwright-Suite
`tests/e2e/` (letzter dokumentierter Voll-Lauf: `tests/e2e/test-results/.last-run.json`
`"status": "passed"`, Artefakte von 2026-12-17 01:01; Status-Tabelle dort in
`tests/e2e/README.md`: 18 passed, 2 skipped, 2 als `test.fail` erwartete Fehler),
plus die Unit-/Integrationstests (`pnpm -r test` 2026-12-17: 315/315).

| Szenario | Status (evidenzbasiert) | Beweis |
|---|---|---|
| A Erste Animation | getestet | E2E A1 real gruen: Import -> Editor -> Marker -> Undo/Redo -> Export inkl. echtem Download des Figura/BB-JSON (`tests/e2e/artifacts/scenario-a-animation.json`, `scenario-a-project.moodlab.json`) |
| B Bibliothek | getestet | E2E B1 real gruen: reale Katalog-ID `glareannoy`, X-Aenderung, Export, SHA256-Differenz gegen Deserialisierungs-Ursprung (`scenario-b-edited-animation.json`) |
| C Assistent | getestet (MCP-Pfad) / teilweise (UI) | E2E C1 real gruen ueber MCP-stdio (`list_presets`/`generate_procedural_animation`/`evaluate_animation`, generierte KFs im Export). UI-Pfad spaeter fertiggestellt (Wave 5, `/assistant`, `TASK3 RESULT: PASS`, `assistantGen.test.ts` 22) — Szenario-C-Tastaturpfad C2 jedoch nicht nachgelaufen |
| D Persistenz | getestet (Rundlauf), 1 Abweichung offen | E2E D1 real gruen (anlegen -> reload -> ueber echte `.moodlab`-Datei wieder oeffnen, Inhalte erhalten); D2 als `test.fail` offen: Meta-Zaehler der Projekt-Karte aus dem Anlagezeitpunkt |
| E Undo/Redo | getestet | E2E E1 real gruen: exakt 3 Operationen fuer 3 Aenderungen, 3x/3x mit Zwischenstaenden (LIFO) |
| F MCP und Web | getestet | E2E F1 real gruen: Projekt via MCP erzeugt, im Browser geoeffnet, Feldgleichheit + SHA256-Stabilitaet ueber zwei frische MCP-Prozesse; `packages/mcp-server/test/shared-core-e2e.test.ts` |
| G Fehlerfaelle | getestet (bis auf G4b-Marker) | E2E G1/G2/G3/G4/G5/G6+/G8 real gruen (ungueltige Modelle/Projekte, ~10-MB-Rieseneingabe ohne Absturz, fehlende Bones, Pfadangriffe ueber MCP, Speicherfehler). G4b laeuft als `test.fail`: REV-017 wurde Wave 5 real behoben (`apps/web/src/lib/numberInput.test.ts`, Browser-Beweis in PROGRESS.md), Marker dort bewusst nicht angehoben |
| H Figura-Kompatibilitaet | getestet ausser Blockbench-Pruefung | E2E H1/H2/H3 real gruen mit echtem Quellmodell (340 Elemente/36 Animationen, Import ueber UI, Bearbeitung, Export mit SHA256-Begruendung, Reimport-Rundlauf ueber Parser). H4 "in Blockbench oeffnen" bleibt ehrlich BLOCKIERT: Blockbench-Runtime in dieser Umgebung nicht installiert — laut Kopf-Vorgabe dieser Datei weiterhin "nicht real ausgefuehrt" |

Konsequenz fuer die Tabelle oben: die Spalte "offen" der Ursprungstabelle wird
damit fuer A-G durch reale Durchlaeufe abgeloest (Details/Luecken wie angegeben),
H bleibt mit der Blockbench-Luecke offen. Nicht angefasst wurden in dieser Welle
Quellcode, Tests und die Tabelle selbst (append-only Auftrag).
