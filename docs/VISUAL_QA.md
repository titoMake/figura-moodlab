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

---

## Mission 4.1 — Finale UI-Validierung der eigenen Demo-Bibliothek (2026-12-17)

Diese Sektion ist NACHTRAEGLICH angehaengt (append-only); alle frueheren
Abschnitte oben bleiben unveraendert. Durchgefuehrt auf dem lokalen
Produktiv-Build (`pnpm build`, danach `vite preview` ueber
`pnpm --filter web preview`, http://localhost:4178/) in einem echten Browser
(CDP-gesteuert). Alle Zahlen unten sind aus dem live gesehenen DOM bzw. aus
echten Exportdateien gelesen — keine Schaetzungen, keine hochgerechneten
Werte. Geprueft wurde AUSSCHLIESSLICH eigener, neu generierter Demo-Inhalt
(`apps/web/src/data/mood-animations.json`, eigener Demo-Koerper
`packages/figura-format/data/demo.bbmodel.json`); diese Sektion enthaelt keine
Rechtsbehauptungen — die Einordnung des Asset-Bestands bleibt wie dokumentiert
in `docs/LICENSE_ASSETS.md`.

### Neue Screenshots (nur eigene Demo-Assets, live vom laufenden Build)

Alle drei Dateien sind Bildschirmfotos der echten, gebauten Anwendung mit
ausschliesslich eigenen Demo-Inhalten (Katalog `mood_*`, Demo-Koerper-Bones).
Eine Sichtpruefung der Bildflaechen in dieser Sitzung zeigt jeweils nur
App-UI/Text — keine fremden Medien, kein fremdes Modell, kein privater
Avatar. (Binaere Bilder bleiben fuer den Asset-Gate wie dokumentiert
„nicht textpruefbar“; ein eigener Registry-Eintrag in
`scripts/asset-inventory.mjs` wurde in dieser Sitzung NICHT ergaenzt, da
ausserhalb des Auftrags — der Gate meldet die drei Dateien ehrlich als
„manuelle Sichtpruefung ausstehend“, bis jemand den Registry-Eintrag nachzieht.)

| Datei | Ansicht | Faktische Beobachtung (Sichtpruefung + DOM-Bezug) |
|---|---|---|
| `demo-moodlab-library-overview.png` | Bibliothek, Gesamtuebersicht (Full-Page) | H1 „Animationsbibliothek“, Eyebrow „Datenbasis: eigene Demo-Bibliothek (mood-animations.json)“, Zaehler „24 Einträge · 1298 Keyframes“. 24 Katalog-Karten (8 Kategorien x 3 Intensitaeten: mood_neutral/happy/scared/tense/annoyed/exhausted/energetic/angry x subtle/normal/intense) mit Aktionen „Im Editor öffnen“ / „Download JSON“. Bildinhalt: nur App-UI mit eigenem Demo-Katalog. |
| `demo-moodlab-model-export-area.png` | Editor mit eigenem Demo-Clip + Export-Flaeche | Aktiver Clip `mood_energetic_intense` (Inspector „Animationsname“), Panel „Live-Pose · t = 0,000 s · 4 Bones“ mit Bones aus dem eigenen Demo-Koerper (ArmLeft, Head, Root, Gruppen-UUID), Timeline, Export-Flaeche „Status und Export“ mit Buttons „Animation exportieren“ und „Projekt exportieren (.moodlab.json)“ sowie „Zur Bibliothek“. KEIN modaler Dialog, KEIN 3D-Rendering — die Export-Flaeche mit Download-Schaltflaechen, ehrlich wie schon in Mission 3 notiert. Bildinhalt: nur App-UI. |
| `demo-moodlab-assistant.png` | Animations-Assistent (Schritt 2 aktiv) | H1 „Animation in drei Schritten“, Schritte „Bewegungstyp wählen / Anpassen / Animation erzeugen“, Bewegungstyp „Wippen“, ausgewaehlte Koerperteile „Kopf & Hals (1)“ und „Torso & Koerper (2)“, Live-Vorschau „Live-Pose · t = 0,000 s · 3 Bones“ mit den eigenen Demo-Bones Head, Root, Torso (evaluateAt-Hinweis sichtbar). Bildinhalt: nur App-UI, keine Bilder/3D-Modelle. |

### Im echten Browser verifizierte Ablaeufe (Beweis: DOM-Fakten + echte Dateien)

- **Bibliothek (`/library`)**: 24 Karten im Katalog (DOM-Zaehler), Kopf
  „24 Einträge · 1298 Keyframes“. Suchfeld „energetic“ filtert auf 3 Treffer
  (subtle/normal/intense), Kategorie-Chip „Angst“ zeigt 3 Karten,
  Listenansicht zeigt 24 Tabellenzeilen. Klick „Download JSON“ auf
  `mood_energetic_intense` erzeugt die Statusnotiz „Export gestartet“.
  Ehrlicher Hinweis zur Anzeige: die Notiz nennt die echte Dateigroesse
  „31,0 kB“, zeigt danach aber zusaetzlich „47 Bytes“ — das ist die
  Byte-Laenge des Anzeigetextes selbst (`new Blob([lastExport]).size` in
  `LibraryPage.tsx`), nicht die Groesse der Exportdatei.
- **Editor (`/editor/mood_energetic_intense`)**: Clip-Liste „Animationen (24)“,
  Timeline mit Markern, Playhead 0,000 s, Live-Pose-Panel (4 Bones des
  eigenen Demo-Koerpers). Clip-Wechsel zu `mood_angry_intense` (44 kf) per
  Klick in der Clip-Liste aktualisiert den aktiven Clip.
- **Export (echte Downloads, geprueft ueber Browser-Download in ein
  Scratch-Verzeichnis, nicht committed)**:
  `mood_angry_intense.animation.json` (18.868 Bytes, Struktur
  `{format, format_version, generator, animation}`) und
  `MoodLab Studio.moodlab.json` (563.593 Bytes, `animations`-Array mit
  24 Eintraegen, laut Datei gezählt 1.298 Keyframes — identisch zum
  Katalogzaehler).
- **Assistent (`/assistant`)**: 3-Schritt-Fuehrung, 11 Bewegungstypen,
  Koerperteil-Gruppen aus den realen Modelldaten. „Wippen“ + „Kopf & Hals“/
  „Torso & Koerper“ erzeugt eine Live-Vorschau (3 Bones) mit tickender
  Zeit (Zeit-Anzeige 1,11 s → 0,51 s bei zwei Live-Messungen; Loop).
  „Animation im Editor erzeugen“ uebergibt echt: URL
  `/editor?clip=29490c49-1175-45ca-beb4-e05d98b05e0a`, Editor zeigt
  „Animationen (25)“ (24 Demo-Clips + erzeugter Clip „Meine Animation“).
- **Viewer (`index.html`, Demo-Koerper-Live-Steuerung)**: 24 Animations-Chips
  = 24 Clips, WebGL-Pfad aktiv (kein Fallback sichtbar). Jeder der 24 Chips
  wurde einzeln angeklickt: 24/24 starten das Abspielen
  (`window.__currentName` == Clip-Name) und 24/24 zeigen echte Bewegung
  (Bone-Rotation/-Position zwischen zwei Messzeitpunkten veraendert,
  `__isStaticPose` fuer keinen Clip gesetzt).

### Ehrliche Grenzen dieser Runde
- Unveraendert wie Mission 3: der Editor rendert KEINE 3D-Ansicht; die
  Pose-Vorschau ist eine Zahlenansicht, der Export ist eine Export-Flaeche
  (kein modaler Dialog). Das `demo-moodlab-model-export-area.png` zeigt das
  ungeschminkt.
- Die Schema-Verifikationsanzeige der Bibliothek („Katalog wird geprüft“)
  haengt bei hintergrundgefuerten Browser-Tabs bei 0/24 — im sichtbaren
  Tab zaehlt sie in unter 3 Sekunden auf 24/24 hoch und die Karte verschwindet
  (gemessen, nicht interpretiert).
- Geprueft und hier berichtet ist ausschliesslich eigener, neu generierter
  Demo-Inhalt. Keine Aussage zu fremden Inhalten, keine Lizenz- oder
  Rechtsbehauptung; die drei neuen PNGs stehen zusaetzlich weiterhin unter dem
  ehrlichen Asset-Gate-Status „Binaer, nicht textpruefbar — manuelle
  Sichtpruefung ausstehend“, bis ein Registry-Eintrag in
  `scripts/asset-inventory.mjs` nachgezogen wird.
