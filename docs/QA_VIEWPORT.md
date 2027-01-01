# MoodLab — Viewport-QA (Mission 5.2, 2027-01-01)

Ehrliche, faktische Beobachtungen zum 3D-Viewport im Animations-Editor.
Alle Messwerte stammen aus echtem Browser-Tooling (Chromium via
Playwright, trusted Pointer-Events) gegen den real laufenden Build —
kein Mockup, kein Entwurf. Fakten wurden aus dem DOM und über den
E2E-Hook `window.__moodlabViewport` (`webglOk`, `gizmoScreen`) gelesen,
nicht aus der Bildfläche interpretiert.

- Gemessener Build: `apps/web/dist` aus `pnpm --filter web build`,
  Tree-Stand Commit `95d4007` (Branch `qa/viewport-mission5-2`).
- Auslieferung: `pnpm --filter web preview` (`vite preview`,
  http://localhost:4178/, Route `/editor`).
- Rohdaten: Mess-JSONs `docs/qa-measurements.json` (Runde 1) und
  `docs/qa-measurements-r2.json` (Runde 2), beide in diesem Repo
  committet; Screenshots in `docs/screenshots/` (Tabelle unten).
- Picking im Detail: eigene Dokumentation `docs/QA_PICKING.md`.

## Facts beim Startup (gemessen)

| Messung | Wert (aus DOM/Hook) |
|---|---|
| `document.title` | „MoodLab — Figura Animation Studio“ |
| WebGL-Status (`webglOk()`) | `true` |
| Canvas-Größe | 1000 × 466 px (CSS-px, `getBoundingClientRect`) |
| Canvas-Position im Viewport (Seite) | left 275, top ≈ 171 (1600 × 900 Viewport) |
| HUD-FPS-Badge (`[data-test="viewport-fps"]`) | „9 fps“ bei Startup, später 10–11 fps (SwiftShader, Headless) |
| HUD-Fehler (`[data-test="viewport-error"]`) | nicht vorhanden |
| Hierarchie-Metazeile | „164 Bones · 340 Elemente“ |
| Bone-Knoten im DOM (`[data-test="hierarchy-bone"]`) | 164 (z. B. Root, Body, Nack, Head, bone3, Wet, …, ItemPipe) |
| Clip-Badges im Editor-Kopf | „once“, „1,042 s“, „8 Keyframes“ (Clip `test`) |
| Transform-Modus-Gruppe (`.ml-viewport__modes`) | initial NICHT gerendert (kein Bone gewählt); erscheint erst mit Auswahl |

## Funktions-Übersicht mit Tutorial-Spezifikation

Je Funktion: gemessenes Verhalten + kurze Bedien-Spezifikation
(Tutorial-Text, aus den Messungen abgeleitet).

### 1. Bone-Picking (Klick)

- Klick auf ein Modell-Element wählt den dazugehörigen Bone; Auswahl
  wird synchron in Hierarchie (`.is-selected`, `aria-current="true"`)
  und HUD (`[data-test="viewport-selected"]`) gespiegelt — 8/8
  Grid-Punkte, siehe `docs/QA_PICKING.md`.
- Klick auf leeren Hintergrund löst die Auswahl (Befund R1:
  Hintergrund-Kontrollpunkt (4, 462) → keine Auswahl, kein Gize,
  `hierarchySelected: null`).
- **Tutorial:** „Klicke auf eine Körperteil des Modells, um den Bone
  auszuwählen. Klick auf den Hintergrund entfernt die Auswahl.“

### 2. Kamera-Orbit (Drag) und Zoom (Wheel)

- Eigene Pointer-Handler auf dem Canvas (`Viewport3D.tsx`):
  `pointerdown` speichert Startposition und Kamerazustand (Yaw/Pitch),
  `pointermove` setzt die neue Kamera, `pointerup` löst nur dann ein
  Picking, wenn die Maus ≤ ~3 px bewegt war (Schwelle
  `CLICK_MAX_SQ`); Wheel zoomt (`WHEEL_ZOOM`, Limits `DIST_MIN`/`DIST_MAX`).
- Gemessen: 0-px-Klicks (Playwright `mouse.click`) lösten ausschließlich
  Picking, keine Kamerafahrt; Kamera-Stabilität über Gize-Anker belegt
  (Abschnitt „Kamera-Stabilität“).
- **Tutorial:** „Ziehe mit gedrückter linker Maustaste, um die Kamera
  um das Modell zu drehen. Scrolle (Mausrad), um zu zoomen.“

### 3. Transform-Gizmo

- Erscheint mit der Bone-Auswahl am Bone (Gize-Anker über
  `gizmoScreen()` lesbar; Head → Seite-Koordinaten {x: 775, y: 276.32},
  identisch in allen Messrunden → stabile Projektion).
- Modus-Wechsel über Button-Gruppe `.ml-viewport__modes`
  (`role="group"`, `aria-label="Transform-Kanal"`), nur bei Auswahl
  gerendert. Gemessen (R2 Phase D, Auswahl Head):
  - `mode-position` („Position“): `aria-pressed="false"`, nicht aktiv
  - `mode-rotation` („Rotation“): `aria-pressed="true"`, aktiv (Default-Modus)
  - `mode-scale` („Skalierung“): `aria-pressed="false"`, nicht aktiv
- Gize-Drage erstellt Keyframes (Auto-Key): 30 px rechts / 10 px unten,
  5 Stufen → Keyframe-Marker in der Timeline 8 → 9, Statuszeile
  „Keyframe Head / rotation bei 0.000 s angelegt.“, Playhead
  „0,000 / 1,042 s“.
- **Eingeschränkt gemessen:** Klicks in ca. 92 px Radius um den
  Gize-Anker werden vom Gize geschluckt (Klick auf Gize-Zentrum und
  Punkt G1: Auswahl blieb unverändert, weder Pick noch Deselect).
  Der Raycast auf das Modell findet unter dem Gize in diesem Radius
  also nicht statt — für das Tutorial relevant: nahe dem Gize erst
  loslassen/dann wählen, oder per Hierarchie wählen.
- **Tutorial:** „Wähle einen Bone. Wechsle den Kanal (Position /
  Rotation / Skalierung) über die drei Buttons am Viewport. Ziehe am
  Gize, um den gewählten Kanal zu transformieren — beim Loslassen wird
  ein Keyframe am Playhead angelegt.“

### 4. HUD

- FPS-Badge `[data-test="viewport-fps"]` ist immer gerendert
  (Format „N fps“).
- Auswahl-Badge `[data-test="viewport-selected"]` erscheint nur mit
  Auswahl (Head → Badge-Text „Head“).
- Fehler-Element `[data-test="viewport-error"]` war in allen Runden
  nicht vorhanden.
- **Tutorial:** „Oben links zeigt das Viewport-HUD die aktuelle
  Framerate; bei einer Auswahl erscheint zusätzlich der Name des
  gewählten Bones.“

### 5. Hierarchie ↔ Viewport-Sync (Beweis)

- A → B (Hierarchie → Viewport): Klick auf „Head“ in der
  Hierarchie-Liste → Element erhält `ml-hierarchy__item is-selected`
  + `aria-current="true"`; Gize-Anker erscheint bei {775, 276.32};
  HUD zeigt „Head“.
- B → A (Viewport → Hierarchie): 8/8 Canvas-Grid-Punkte — für jeden
  Pick war `hudCurrent == hierarchySelected` (R2, Tabelle in
  `docs/QA_PICKING.md`). Beide Richtungen sind damit mit echten
  Events belegt.
- Beide Komponenten bauen die Bone-Liste aus derselben Quelle
  (`buildViewportBones`), der Sync ist strukturell erklärt und
  funktional gemessen.
- **Tutorial:** „Die Baum-Liste „Modell-Hierarchie“ und der Viewport
  zeigen dieselbe Auswahl: anklickst du einen Bone in der Liste,
  erscheint dort das Gize; klickst du im Viewport, wird der
  entsprechende Eintrag in der Liste markiert.“

### 6. Inspector — Feldanalyse (R1, ausgewählter Keyframe)

Gemessen am ausgewählten Keyframe (Statuszeile „position · 1
ausgewählt", Keyframe-Zeile
`keyframe: c6eceaf4-440a-384a-6a23-ee500c0d1b74`):

| Feld | Typ | Wert beim Auslesen |
|---|---|---|
| Animationname | Text | „test“ |
| Bone-Select | Select, 164 Optionen | Bone-UUID `aeecd7c6-51a7-ea13-52de-81e95cb683b4` (Blingears) |
| Kanal-Segmentierung | Button-Gruppe | rotation aktiv, position/scale inaktiv |
| Interpolation-Segmentierung | Button-Gruppe | linear aktiv, catmullrom inaktiv |
| Time | Number, step 0,042 | 0 |
| X / Y / Z | Number, step 0,5 | 0 / 0 / 0 |
| Keyframe-UUID-Zeile | Text | wie oben |
| Feldfehler | — | keine |

Verhaltenstests am selben Keyframe (gemessen):

- **Commit:** X auf 42 setzen und committen → X-Feld zeigt 42,
  Timeline-Marker-Title aktualisiert auf „Blingears · position ·
  t=0,000 · linear · 42, 0, 0", Statuszeile unverändert.
- **Undo:** X-Feld geht zurück auf 0. Beobachtung, nicht weiter
  untersucht: der Marker-Title zeigt nach dem Undo weiterhin
  „42, 0, 0".
- **Ungültige Eingabe:** X-Feld leeren → Feldfehler „Wert (leer) ist
  keine Zahl — leere Eingabe wird abgelehnt." (role=alert); der
  Marker behält den letzten gültigen Wert („42, 0, 0").
- **Offene Beobachtung, nicht weiter untersucht:** Die
  Kanal-Segmentierung zeigte beim Auslesen „rotation aktiv", während
  der ausgewählte Keyframe den Kanal position trägt (Marker-Title
  und Statuszeile belegen position). Ob die Buttons den zuletzt
  bearbeiteten Kanal oder den Kanal des ausgewählten Keyframes
  abbilden, ist aus dieser Messung nicht ableitbar.

- **Tutorial:** „Wähle einen Keyframe in der Timeline aus, um ihn im
  Inspector rechts zu bearbeiten: Bone, Kanal (Rotation / Position /
  Skalierung), Interpolation (linear / catmullrom), Zeit und die
  Werte X / Y / Z. Eingaben werden per Commit übernommen — der
  Keyframe-Marker in der Timeline aktualisiert sich. Leere Eingaben
  werden mit einer Fehlermeldung abgelehnt; der Keyframe behält den
  letzten gültigen Wert. Undo stellt den alten Feldwert wieder her."

## Kamera-Stabilität (R2 Phase C)

- Gemessen: Head gewählt → Gize-Anker {775, 276}; Canvas-Klick im
  G1-Punkt (411, 82) → Auswahl bleibt „Head“ (Klick wurde vom Gize
  geschluckt, siehe Abschnitt 3); Gize-Anker danach {775, 276},
  **Delta 0 px**. Während dieser Interaktion fand keine
  Kamera-Bewegung statt.
- Ehrlich: direkt ablesbare Kamerawerte (Yaw/Pitch/Dist) gibt der
  E2E-Hook nicht aus; Stabilität ist hier über die invariante
  Gize-Projektion belegt, nicht über einen Kamerazustands-Readout.

## Neue Screenshots (diese Runde)

Alle PNGs sind Bildschirmfotos des oben benannten realen Builds
(1600 × 900 Viewport, Headless-Chromium mit SwiftShader).

| Datei | Ansicht | Faktische Beobachtung (Sichtprüfung + DOM-Bezug) |
|---|---|---|
| `qa-viewport-editor-full.png` | Editor-Gesamtansicht bei Startup | 3-Spalten-Layout: Hierarchie („164 Bones · 340 Elemente“) + Animationen-Liste links, Viewport mit gerendertem Modell + FPS-Badge in der Mitte, Inspector („Eigenschaften“, Live-Pose-Panel) rechts; Timeline mit 8 Keyframe-Markern; Export-Leiste unten. |
| `qa-viewport-hierarchy-selected.png` | Head per Hierarchie gewählt | Hierarchie-Eintrag „Head“ markiert (`is-selected`), Viewport-HUD zeigt „Head“ + Modus-Gruppe (Position/Rotation/Skalierung), Gize sichtbar. |
| `qa-picking-grid-after.png` | Nach 8-Punkte-Grid-Picking | Auswahl „Wetfeetl“ (letzter Grid-Punkt G8), HUD und Hierarchie synchron, Gize am Fuß-Bone. |
| `qa-inspector-selected-kf.png` | Inspector mit ausgewähltem Keyframe | Felder Animationname („test“), Bone-Select (164 Optionen), Kanal-Segmentierung (rotation aktiv), Time/X/Y/Z-Zahlenfelder, Keyframe-UUID-Zeile, Statuszeile „position · 1 ausgewählt“. |
| `qa-gizmo-transform-after.png` | Nach Gize-Drage | Timeline mit 9 Markern (vorher 8), Statuszeile „Keyframe Head / rotation bei 0.000 s angelegt.“, Playhead „0,000 / 1,042 s“. |

## Ehrliche Grenzen dieser QA

- **Transienter Picking-Ausfall (wichtig):** Bei 1 von 3
  Server-Instanzen (`vite preview`) war das Canvas-Picking komplett
  tot: alle Klicks (auch auf klar modellbehaftete Punkte, auch
  synthetisch auf dem Canvas-Element dispatched) verhielten sich wie
  Hintergrund-Klicks, Picking 0/8 — während Rendering, Kamera,
  Gize-Projektion, Hierarchie, Inspector und HUD normal funktionierten.
  Neuer Server-Prozess (gleiche `dist`-Inhalte) → Picking 8/8
  wiederhergestellt. Ursache von außen nicht identifiziert; Kandidat
  ist ein Initialisierungs-Race im Viewer/Scene-Setup. Reproduktions-
 bedingungen: nicht deterministisch; 2 von 3 Instanzen gesund.
- **Gize-Schluckradius:** gemessener Befund (Klick ≤ ~92 px vom
  Gize-Anker ohne Auswahlwechsel) ist eine untere Grenze des
  Schluck-Radius, nicht seine exakte Größe; der Radius skaliert
  vermutlich mit Zoom (nicht gemessen).
- **Kamera-Stabilität** nur über Gize-Anker-Varianz belegt
  (Delta 0 px), kein direkter Kamerazustands-Readout (Hook begrenzt
  auf `webglOk`/`gizmoScreen`).
- **FPS 9–11** ist der Headless-SwiftShader-Wert dieser Umgebung,
  keine Aussage über GPU-Leistung.
- Alle Messungen betreffen den Demo-Clip `test` (8 Keyframes, Loop
  „once“, 1,042 s) des Standard-Projekts; anderes Modell/Clip nicht
  geprüft.
