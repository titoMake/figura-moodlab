# Figura Mood-Animationen · Vorschau

> **Stand Dezember 2026 (Mission 4.1):** Diese App zeigt ausschliesslich
> **eigene Demo-Daten** — einen eigenständig modellierten Demo-Koerper
> (`packages/figura-format/data/demo.bbmodel.json`, MIT) und **24 eigenständig
> generierte Animationen** (8 Kategorien x 3 Intensitaeten, `mood_*`) aus
> `tests/own-animation-fixtures` / `apps/web/src/data/mood-animations.json`.
> Die frueher hier beschriebenen Animationsdaten des privaten Avatars sind aus
> Anwendungsdarstellung und Auslieferung entfernt (Bestandsaufnahme und
> Restklaerung: `docs/LICENSE_ASSETS.md`).

Interaktive 3D-Vorschau der Mood-Animationen (Angst, Angespannt, Fröhlich, Genervt, Ausgelaugt, Energetisch, Wut, Neutral) auf dem eigenen Demo-Koerper.

**Live:** https://titoMake.github.io/figura-moodlab/

Bedienung: Animation wählen, Play/Pause, Zeitregler zum Frame-genauen Scrubben. Alles läuft offline im Browser (kein Server nötig), das Modell samt Textur ist eingebettet.

Technisch: `.bbmodel`-Animationen, in Three.js gerendert (1/24-Raster, Keyframes `catmullrom`/`linear`). *Historischer Kontext:* das Projekt begann mit Mood-Animationen fuer einen privaten Figura-Avatar (Branch `docs/mood-animationen` von `justintime2k/Justins-wundertuetuet`); diese fremden Animationsdaten sind nicht Teil der Anwendung mehr (Status: `docs/LICENSE_ASSETS.md`).

## Monorepo und gemeinsamer Animations-Kern

Arbeits-Checkout: `apps/web` (Vite/React-Bibliotheks- und Editor-UI), `packages/animation-core` (gemeinsamer Animations-Kern), `packages/figura-format` (bbmodel-Parse/Serialisierung), `packages/mcp-server` (Werkzeug-Oberfläche), `index.html` (separater Three.js-Viewer, inzwischen ebenfalls auf dem eigenen Demo-Koerper).

Der Animations-Kern (`@moodlab/animation-core`) ist die einzige Wahrheit für Auswertung (`evaluateAt`), Interpolation (`linear`/`catmullrom`), Edit-Operationen (`clip-ops`) und das gemeinsame, versionierte Projektformat `.moodlab.json` (`schemaVersion` 1, siehe `project-schema.ts`). Web-App und MCP-Server binden ihn statisch über `workspace:*` ein. Fehlt das Paket, endet Build/Start hart — es gibt bewusst keine stummen Ersatz-Implementierungen mehr. Gemeinsame Auswertung beider Pfade ist per Integrationstest bewiesen (`packages/mcp-server/test/shared-core-e2e.test.ts`).

Befehle: `pnpm install --frozen-lockfile && pnpm -r build && pnpm -r test` (Wurzel-`package.json`), `pnpm audit --audit-level high`.

## Grenzen und offene Punkte (Stand: BLOCKER 02, ehrlich gerechnet)

1. **Kein 3D-Viewport in apps/web** (BLOCKER 04 bleibt offen). Die berechnete Pose wird aktuell nur als Zahlenliste angezeigt (`PosePreview` im Editor); die vorhandene Three.js-Darstellung (`index.html`) ist kein Teil des React-Setups und wurde nicht migriert.
2. **Editor bleibt Keyframe-Inspizierer** (BLOCKER 03 bleibt offen). Bearbeitung von Keyframes/Clips gibt es als Kern-Funktionen und über die MCP-Werkzeuge, aber noch nicht als interaktive Web-Oberfläche.
3. **Undo/Redo ist nicht exponiert.** `AnimationHistory` liegt als Kern-Funktion vor, wird aber weder vom MCP-Server noch vom Web-UI benutzt.
4. **Der Katalog `mood-animations.json` bleibt Daten, keine Logikquelle.** Er speichert Koordinaten als Strings (Figura-Exportform) und wird zur Nutzung über den Kern konvertiert; die Konvertierung ist hart validierend (klarer Fehler statt stiller Null).
5. **`evaluate_animation` nimmt höchstens 128 Zeitpunkte pro Aufruf** an.
6. **Loop-Wrap ist IEEE-Modulo.** `2.3 % 1` ist `0.2999…`, nicht exakt `0.3`; beide Pfade verhalten sich identisch, gerundete Zwischenzeiten sind aber nicht exakt gleich (im Paritäts-Test als Grenze hinterlegt).
7. **Persistenz:** Projektdateien liegen unter `MOODLAB_PROJECT_ROOTS` (Werkzeuge brauchen eine freigegebene Wurzel), die Web-App speichert Projekte zusätzlich im Browser-`localStorage`.

---

## Status-Ergaenzung Dezember 2026 (Release-Vorbereitung, append-only)

Ehrliche Aktualisierung ohne Aenderung der Abschnitte oben (deren
"Grenzen"-Liste ist teilweise aelter als die spaeteren Wellen — offen
dokumentiert in `docs/REVIEW_FINDINGS.md`, Befunde REV-004/REV-005).

- **Finaler Bericht:** `docs/FINAL_RELEASE_REPORT.md` — Commit, PR-Link,
  CI-Link, Testzahlen, Audit, E2E, Performance, Preview-Befehle, offene
  Punkte, Lizenz-Status und befuellte Release-Checklist mit Quellen.
- **Teststand (2026-12-17, realer Lauf `pnpm -r test`):** 315/315 ueber
  5 Pakete (animation-core 62, figura-format 16, renderer 21, mcp-server 53,
  apps/web 163). CI auf `48187a6` gruen.
- **21 Clips statt der 18 oben:** `apps/web/src/data/mood-animations.json`
  enthaelt 21 Animationen = 18 Mood-Clips (6 Kategorien x 3) + die 3
  Wut-Clips `Madbase`/`glaremad1`/`glaremad2`; beide Zaehlweisen sind real
  verschieden abgegrenzt.
- **WICHTIG — Lizenz/Rechte ungeklaert (Release-Gate):** Modell, Texturen und
  die Animationsdaten stammen aus dem privaten Avatar-Kontext (oben Zeilen 1-9)
  und duerfen laut Repo-Checkliste "nicht zur Weiterveroeffentlichung ohne
  Freigabe" verteilt werden. Eine schriftliche Freigabe des Avatar-Inhabers ist
  im Repo NICHT nachweisbar; die MIT-Lizenz dieses Repos deckt die Daten nicht
  ab. Betroffen u.a. `index.html` (52 eingebettete Base64-PNG-Texturen),
  `packages/figura-format/data/source-model.json`, `apps/web/src/data/mood-animations.json`,
  `assets/preview-loop.webp` — Details und benoetigte Freigaben:
  `docs/REVIEW_FINDINGS.md` (Wave 6). Bis dahin kein Produktiv-Release/Merge
  nach `main` mit Datenverteilung (die Live-URL oben verteilt bereits).
- **Audit-Stand aktuell:** `pnpm audit --audit-level high` zeigt nur noch
  3 moderate (`css-what` in der Doku-Toolchain `apps/docs > astro > svgo`),
  High/Critical = 0 (zod/vitest in `apps/web` sind auf ^4.6.7/^4.1.12).
- **Preview real geprueft (2026-12-17):** `pnpm -r build` gefolgt von
  `pnpm --filter web preview --port 4173` — HTTP 200 fuer Seite und
  JS-Asset bestaetigt; Ablaufsiehe `docs/FINAL_RELEASE_REPORT.md`, Abschnitt 9.
