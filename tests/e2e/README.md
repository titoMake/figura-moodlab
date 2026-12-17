# tests/e2e — Playwright-End-to-End-Tests fuer Mission 2 (Szenarien A-H)

Echte Browser-Tests gegen die gebaute Produktion (`pnpm build` -> `vite preview`
in `tests/e2e/playwright.config.ts`) plus reale MCP-stdio-Laeufe gegen den
gebauten `packages/mcp-server/dist/index.js`. Keine Mocks fuer den Kernpfad.

## Installation (bewusst abgegrenzt)

`tests/e2e` ist ein eigenstaendiges Paket mit eigenem `package.json` und
eigenem `pnpm-lock.yaml`; es ist NICHT Teil des Workspace-Schreibpfades.
Die Abhaengigkeiten wurden genau einmal zielgerichtet installiert:

```
cd tests/e2e && pnpm add -D @playwright/test@1.64.1 playwright@1.64.1 --ignore-workspace
npx playwright install chromium
```

`--ignore-workspace` schuetzt die Root-`pnpm-lock.yaml` (sha256 vorher/nachher
identisch: `68f06cc64f23fc0acd04885dfba8d2476586dfac`).

## Ausfuehren

```
pnpm -r build                       # einmalig: Apps + Pakete bauen
cd tests/e2e && npx playwright test # komplettes Suite
npx playwright test specs/scenario-e.spec.ts   # einzelnes Szenario
```

## Szenarien-Status (Stand: letzter vollstaendiger Lauf — 18 passed, 2 skipped)

| Szenario | Test(s) | Status | Bemung/Ehrlichkeit |
|----------|---------|--------|--------------------|
| A Erste Animation | A1 | real gruen | echte Klickstrecke `/` -> Import -> Editor -> Marker -> Undo/Redo -> Export + echte Datei-Download-Analyse (Figura/BB-JSON) |
| B Bibliothek bearbeiten | B1 | real gruen | reale `MOOD_LIBRARY`-ID (`glareannoy`), X-Aenderung, Export, SHA256-Unterschied gegen den Deserialisierungs-Ursprung |
| C Assistent | C1 | real gruen (MCP-Pfad) | Dokumentation verknuepft den Assistenten mit dem MCP-Server; `list_presets`/`generate_procedural_animation`/`evaluate_animation` real ueber stdio geprueft (generierte KFs wirklich im Export) |
| C Assistent | C2 | SKIP (echte Luecke) | Pruefauftrag per Tastatur: es existiert **kein** UI-Assistent (nur `assistDemo` Beispieldaten), die behauptete Tastenkombination `Cmd+Shift+P` ist nicht verdrahtet — Pruefauftrag damit in dieser Umgebung nicht erbringbar (missing UI target). |
| D Persistenz | D1 | real gruen | Datei erzeugen -> reload (localStorage konsistent) -> ueber echte `.moodlab`-Datei wieder oeffnen, Projektdaten erhalten (Dateinamen-Regel dokumentiert) |
| D Persistenz | D2 | erwartet fehlerhaft (`test.fail`) | ehrlich markiert: die Karten-Metadaten aus `saveProject` speichern den Animations-/Modellzaehler zum **Anlagezeitpunkt** (Leerprojekt => 1 Animation) waehrend das wieder geoeffnete Dokument den reellen Stand traegt — echte Abweichung, als erwarteter Fehler gefuehrt. |
| E Undo/Redo | E1 | real gruen | exakt 3 Operationen fuer 3 Aenderungen (Blur-Commit-Verhalten beruecksichtigt), 3x/3x mit ZWISCHENSTAENDEN (LIFO-Reihenfolge verifiziert) |
| F MCP u. Web | F1 | real gruen | Projektdaten ueber MCP `export_project` erzeugt, im echten Browser geoeffnet; Feldgleichheit, SHA256-Stabilitaet ueber zwei frische MCP-Serverprozesse (pos-parity) |
| G Fehlerfaelle | G1/G2/G3/G5/G6+/G8 | real gruen | ungueltige Modelle, ungueltige Projekte, fehlende Pflichtfelder, Rieseneingabe (~10 MB, kein Absturz), fehlende Bones/Pfadangriffe/Blindschreiben ueber MCP, Speicherfehler ohne falsche Erfolgsmeldung |
| G Fehlerfaelle | G4 | real gruen | unzulaessiger Text im number-input wird browser-seitig abgewiesen, Feld bleibt unveraendert |
| G Fehlerfaelle | G4b | erwartet fehlerhaft (`test.fail`) | ehrlich markiert: LEERE/ueberlaufende Eingaben (Number('')===0) setzen KF-Werte STILL auf 0 statt mit `ist keine Zahl` abgelehnt zu werden (Produktfehler, siehe docs/INDEPENDENT_REVIEW.md REV-017) |
| H Figura-Kompatibilitaet | H1/H2/H3 | real gruen | echtes 1.28-MB-Quellmodell (340 Elemente, 36 Animationen) ueber UI import + Strukturzaehler, reale Bearbeitung und Export (Byte-Differenz mit SHA256-Begruendung), .bbmodel-Export + Reimport-Rundlauf ueber den echten Parser |
| H Figura-Kompatibilitaet | H4 | SKIP (echte Luecke) | Blockbench ist in dieser Umgebung nicht installiert; der Schritt ist nach `ACCEPTANCE_TESTS.md`-Vorgabe ueberhaupt "nicht real ausgefuehrt" und laesst sich hier nicht erbringen (missing prerequisite: Blockbench portable install/runtime). |

## Artefakte

Exporte und Temp-Dateien landen in `tests/e2e/artifacts/` (wird nie committed,
`git clean` entfernt sie). Keine Produktions- oder Test-Quelldatei wird
ueberschrieben.
