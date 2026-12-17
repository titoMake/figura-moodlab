# MoodLab — Visuelle QA

Ehrliche, faktische Beobachtungen zur echten laufenden Web-Oberflaeche. Jeder
Screenshot wurde mit echtem Browser-Tooling (Browser-Use / CDP) von einem WIRKLICH
laufenden Build aufgenommen — kein Mockup, kein Entwurf.

- Web-App: `apps/web/dist`, ausgeliefert ueber `pnpm --filter web preview`
  (`vite preview`, http://localhost:4178/).
- Dokumentation: `apps/docs/dist` (Astro Starlight), ausgeliefert ueber
  `pnpm --filter @moodlab/docs preview` (`astro preview`, http://localhost:4321/).
- Screenshots: `docs/screenshots/` (PNG, Originalaufloesung der echten Seite).

---

## Mission 3 — Welle 1 · Visuelle QA (2026-12-17)

Aufgenommen vom echten Produktiv-Build (`vite build` bzw. `astro build`), im
echten Browser, mit aus dem DOM gelesenen Fakten (keine Interpretation der
Bildflaeche allein).

| Datei | Ansicht | Faktische Beobachtung (aus echtem DOM) |
|---|---|---|
| `moodlab-home.png` | Startseite (Home) | Titel „MoodLab — Figura Animation Studio“, H1 „MoodLab“. Kennzahlen: 21 Animationen im Katalog, 7 Mood-Kategorien, 724 Keyframes gesamt, 205 animierte Bone-Tracks. Karten „MCP-Hinweis“ (Vorbereitung) und „Arbeitsablauf“. Buttons: Neues Projekt / Bestehendes Projekt öffnen / Avatar importieren. |
| `moodlab-library.png` | Animationsbibliothek | H1 „Animationsbibliothek“. Kopfzeile: „21 Einträge · 724 Keyframes“. Katalog-Karten pro Animation (u. a. Fearbase, glarefear1, glarefear2, Tensebase, glaretense1 …) mit Keyframe-Anzahl. |
| `moodlab-editor-viewport.png` | 3D-/Pose-Editorseite (Editor-Gesamtansicht) | Eyebrow „Animations-Editor · alle 21 Mood-Animationen“, Titel „MoodLab Studio“. Links Panel „Animationen (21)“ (Liste mit Keyframe-Zahlen, Fearbase ausgewaehlt). Rechts Keyframe-Timeline des aktiven Clips (Time-Axis, Playhead 0,000 s, Keyframe-Marker pro Bone). Hinweis: aktuell KEINE WebGL-3D-Viewport — die Seitenstruktur zeigt Editor-Kopf + Animationsliste + Timeline. |
| `moodlab-editor-pose-preview.png` | Pose-Vorschau (Editor) | Panel „Live-Pose für Fearbase“ (`ml-kf-panel`): „Live-Pose · t = 0,000 s · 22 Bones — Auswertung ueber @moodlab/animation-core (evaluateAt) — dieselbe Pose bekommt spaeter der 3D-Viewport“. Numerische rot/pos/scale-Werte je Bone (z. B. Body rot (-8.00, 0.00, 0.00)). Ehrlich: reine Zahlen-Pose-Vorschau, noch kein gerenderter 3D-Viewport (laut App-Hinweis geplant). |
| `moodlab-editor-timeline.png` | Editor-Timeline | Section „Keyframe-Timeline“ (`ml-etimeline`): Zeitlineal (0,000 s … 2 s), 22 Bone-Zeilen, blaue Keyframe-Marker, roter Playhead bei 0,000 s. Scrub-Leiste vorhanden. |
| `moodlab-editor-export.png` | Export-Bereich | Section „Status und Export“ mit Buttons „Animation exportieren“ und „Projekt exportieren (.moodlab.json)“ plus „Zur Bibliothek“. Kein modaler Dialog — der Export ist eine Export-Flaeche mit Download-Schaltflaechen (lokal, reproduzierbarer JSON-Download). |
| `moodlab-assistant.png` | Animations-Assistent | H1 „Animation in drei Schritten“. Gefuehrter Assistent (Mission 2, Abschnitt 7). |
| `moodlab-editor-project-22.png` | Editor mit wiederhergestelltem 22-Animations-Projekt (Task A + Szenario D) | Ein echtes Projekt mit 22 Animationen wurde in die reale IndexedDB des laufenden Builds gespeichert (`moodlab-projects`/`kv`) und ueber `/editor?project=szenario-d-22` vom echten `ProjectStore` geladen. Eyebrow „Animations-Editor · 22 Animationen im Projekt“, Titel „Szenario D (22 Animationen)“, Panel „Animationen (22)“ mit 22 Eintraegen — KEIN Fehlertext. Belegt: (a) echte Wiederherstellung aus IndexedDB (Task A), (b) Anzeigezaehler == Dateizaehler 22/22 statt der 21 statischen Bibliotheks-Clips (Szenario D). |
| `docs-home.png` | Dokumentations-Website (Start) | Astro-Starlight-Doku. Titel „MoodLab Doku — Übersicht“, H1 „MoodLab Doku — Übersicht“. Navigation: Übersicht, Schnellstart, Editor, Timeline, Assistent, Bibliothek, Export nach Figura, FAQ, Architektur, Lokale Entwicklung, Datenmodell. Lead: „Markdown-first, renderer-agnostisch …“. |

### Ehrliche Grenzen dieser QA
- Die Editor-Seite enthaelt derzeit KEINE gerenderte WebGL-3D-Ansicht; die
  „3D-Editor-Seite“ zeigt Editor-Kopf + Animationsliste + Timeline, und die
  Pose-Vorschau ist ein numerisches Live-Pose-Panel (s. `moodlab-editor-pose-preview.png`).
  Der App-interne Hinweis bestaetigt, dass die Pose spaeter in einen 3D-Viewport
  gefuehrt wird — das ist Stand heute ehrlich als reine Zahlenansicht markiert.
- Der Export ist eine Export-Flaeche mit Download-Buttons, kein modaler Dialog
  (s. `moodlab-editor-export.png`).
- Szenario-D-/Persistenz-Nachweis (`moodlab-editor-project-22.png`) nutzt
  22 im Browser generierte, schemakonforme Clips als Testprojekt — Modell-/
  Textur-Rohdaten liegen im gespeicherten Dokument als `modelRef.raw` vor; fuer
  die strukturelle Volltreue-Pruefung decken die Unit-Tests
  (`projectPersistence.test.ts`) echte `source-model.json`-Modellrohdaten
  inkl. Texturen ueber einen echten Sitzungs-Reload ab.
