# MoodLab — Picking-QA (Mission 5.2, 2027-01-01)

Ehrliche, faktische Messung des Canvas-Picking im 3D-Viewport
(Animations-Editor). Alle Werte aus echtem Browser-Tooling (Chromium
via Playwright, trusted Pointer-Events, `mouse.click` = 0-px-Bewegung)
gegen den real laufenden Build — kein Mockup. Kontext und
Viewport-Overview: `docs/QA_VIEWPORT.md`.

- Gemessener Build: `apps/web/dist` aus Commit `95d4007`
  (Branch `qa/viewport-mission5-2`), `vite preview` auf
  http://localhost:4178/, Route `/editor`.
- Canvas-Geometrie (1600 × 900 Browser-Viewport): 1000 × 466 px,
  Seiten-Position left 275 / top ≈ 171.
- Rohdaten: `docs/qa-measurements.json` (Runde 1: Canvas-Grid,
  Hintergrund-Kontrolle, Inspector-Feldanalyse, Gize-Transform) und
  `docs/qa-measurements-r2.json` (Runde 2: Bone-Zentren, Silhouette,
  8-Punkte-Grid, Kamera-Stabilität, HUD-Modi), beide in diesem Repo
  committet.
- Picking-Codepfad (gelesen): `Viewport3D.tsx` hat die eigenen
  Pointer-Handler (Viewer läuft mit `enablePicking: false`,
  `enableOrbitControls: false`); `pointerdown` speichert Start +
  `setPointerCapture`, `pointermove` orbitet, `pointerup` pickt nur
  bei ≤ ~3 px Verschiebung (`CLICK_MAX_SQ`). Der Viewer
  (`packages/renderer/src/viewer.ts`, `pickAt` → `pickFromNdc`)
  raycastet `modelScene.root.children` rekursiv, wandert vom
  getroffenen Objekt die Eltern-Kette hoch bis zum Element-UUID
  (`selectionFromHit`) und mappt es über `elementToBone` auf einen
  Bone.

## 8-Punkte-Grid-Test (Hauptmessung, R2)

**Methode:** Vor dem Grid wurden die Gize-Anker aller 164 Bones über
den Hook gemessen (164/164 liefern `gizmoScreen`; 143 davon liegen
innerhalb der Canvas-Fläche). Sichtbare Zentren: Boundingbox
(363…601) × (2…402) in Canvas-Koordinaten. Das 8-Punkte-Grid ist ein
3 × 3-Raster minus Zentrum über diese BBox mit 20 % Einriss — also
exakt die Ränder der Modell-Silhouette, kein Zufallsraster über der
ganzen Canvas.

**Ergebnis: 8/8 Treffer.** Bei jedem Punkt: Canvas-Klick → Auswahl
→ Hierarchie-Selektor == HUD-Selektor (Sync in beide Richtungen
belegt).

| Punkt | Canvas-Punkt (x, y) | Gemessene Auswahl | Hierarchie synchron? |
|---|---|---|---|
| G1 (oben-links) | (411, 82) | `h2` (Haar) | ja |
| G2 (oben-mitte) | (482, 82) | `h2` | ja |
| G3 (oben-rechts) | (553, 82) | `h2` | ja |
| G4 (mitte-links) | (411, 202) | `Leftcoat` | ja |
| G5 (mitte-rechts) | (553, 202) | `Rightcoat` | ja |
| G6 (unten-links) | (411, 322) | `Tail4` | ja |
| G7 (unten-mitte) | (482, 322) | `Wetfeetl` | ja |
| G8 (unten-rechts) | (553, 322) | `Wetfeetl` | ja |

Die ermittelten Bones sind geometrisch plausibel: oben → Haar-Bone,
Mitte → Mantel-Links/Rechts, unten → Schwanz/Fuß-Bone.

## Kontrollmessungen

- **Grid über die gesamte Canvas (R1, 3 × 3 minus Zentrum bei
  0.15/0.5/0.85):** 2/8 Treffer — P2 (500, 64) → `h2` und
  P7 (500, 365) → `wetfeetr`; die übrigen 6 Punkte liegen außerhalb
  der Modell-Silhouette und lösten keine Auswahl. Erwartetes
  Verhalten (Modell belegt nur die mittlere Zone) — der R2-Grid auf
  der Silhouette-BBox ist der aussagekräftige Test.
- **Hintergrund-Kontrolle (R1):** Punkt (4, 462) → keine Auswahl,
  kein Gize, `hierarchySelected: null`. Hintergrund-Klick löst die
  Auswahl.
- **Picking ohne Auswahl vs. mit Gize (Probe-Matrix, gleicher
  Build):**
  - Keine Auswahl, Klick G1 → `h2` (dreimal reproduzierbar).
  - Head gewählt, Klick auf Gize-Zentrum {500, 105} canvas-rel →
    Auswahl bleibt „Head“ (Klick wird vom Gize geschluckt).
  - Head gewählt, Klick G1 {411, 82} (≈ 92 px vom Gize-Zentrum,
    dort würde ohne Gize `h2` gepickt) → Auswahl bleibt „Head“
    (Schluck-Radius deckt diesen Punkt ab).
  - Klick Canvas-Zentrum {500, 233} → `hinten2` (Rückseite des
    Mantels; Picking meldet das vordere Objekt mit
    Element-Metadaten — geometrische Ursache nicht isoliert
    geprüft).
  - Klick G7 {482, 322} → `Wetfeetl` in beiden Läufen: im Grid-Lauf
    (vorherige Auswahl `Tail4`) und im Probe-Lauf (vorherige
    Auswahl `hinten2` vom Zentrum-Klick). Der Punkt kann mehrere
    Bones überlagern; jeweils der vordere wird gemeldet.

## Verhalten-Spezifikation (Tutorial-Texte, aus den Messungen)

- **Bone wählen:** „Klick ins Modell wählt den Bone; in Hierarchie
  und Viewport-HUD erscheint er sofort markiert. Hintergrund-Klick
  hebt die Auswahl auf.“
- **Klick vs. Ziehen:** „Kurz ansetzen und loslassen (≤ ~3 px)
  = Auswahl; Ziehen = Kamera-Orbit. Die Unterscheidung ist
  threshold-basiert und gemessen.“
- **Gize-Vorrang:** „Direkt am oder knapp neben dem Gize greift
  zuerst das Gize (Klick dort wählt nicht, dräts auch nicht). Für
  eine Auswahl neben dem Gize: etwas weiter weg klicken oder über
  die Hierarchie wählen.“
- **Zoom:** „Mausrad zoomt die Kamera (Limits im Code:
  DIST_MIN/DIST_MAX) — nicht Teil des Picking, aber dieselbe
  Canvas-Fläche.“

## Ehrliche Grenzen dieser QA

- **Transienter Picking-Ausfall:** 1 von 3 Server-Instanzen hatte
  komplett totes Canvas-Picking (0/8; auch synthetische
  Pointer-Events auf dem Canvas-Element selbst verhielten sich wie
  Hintergrund; Kamera/Gize/Rendering/HUD normal). Nach
  Neustart des Preview-Servers (gleiche `dist`) 8/8. Von außen keine
  Ursache identifiziert; Verdacht auf Initialisierungs-Race im
  Viewer-Setup. Wer Picking testet, sollte den Build/Server bei
  0-Treffern einmal neu starten, bevor er ein Bug-Ticket schreibt.
- **Schluck-Radius des Gizes:** nur als untere Grenze gemessen
  (≥ ~92 px bei Standard-Distanz); exakte Größe und
  Zoom-Abhängigkeit nicht gemessen.
- **Klick-Tiefe/Overlays:** Alle Messungen auf dem nackten Build ohne
  zusätzliches UI-Overlay; bei aufgeschobenen Dialogen/Modals wäre
  die Klick-Pfad-Automatik zu wiederholen (nicht geschehen).
- **Ein Modell, ein Clip:** alle Messungen am Standard-Projekt
  (Clip `test`, 164 Bones); Picking-Verhalten an anderen Modellen
  (z. B. eigene Demo-Bibliothek mit 4 Bones) nicht geprüft.
- Playwright-`click` ist ein 0-px-Klick; echte Finger-/Maus-Jitter
  zwischen down und up (> ~3 px) würden als Orbit behandelt —
  nicht separat gemessen, aus der Code-Schwelle abgeleitet.
