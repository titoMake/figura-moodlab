# Figura Mood-Animationen · Vorschau

Interaktive 3D-Vorschau der 18 Mood-Animationen (Angst, Angespannt, Fröhlich, Genervt, Ausgelaugt, Energetisch) für Justins Figura-Avatar — im Stil seiner Wut-Animationen (`Madbase`/`glaremad`).

**Live:** https://titoMake.github.io/figura-moodlab/

Bedienung: Animation wählen, Play/Pause, Zeitregler zum Frame-genauen Scrubben. Alles läuft offline im Browser (kein Server nötig), das Modell samt Texturen ist eingebettet.

Technisch: `.bbmodel`-Animationen, in Three.js gerendert (1/24-Raster, Keyframes `catmullrom`/`linear`) — gleiche Struktur wie die Original-Animationen im Modell. Die Quelldateien Animationen, Generator und Doku liegen im Branch `docs/mood-animationen` von `justintime2k/Justins-wundertuetuet`.

## Monorepo und gemeinsamer Animations-Kern

Arbeits-Checkout: `apps/web` (Vite/React-Bibliotheks- und Editor-UI), `packages/animation-core` (gemeinsamer Animations-Kern), `packages/figura-format` (bbmodel-Parse/Serialisierung), `packages/mcp-server` (Werkzeug-Oberfläche), `index.html` (separater Three.js-Viewer, unverändert).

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
