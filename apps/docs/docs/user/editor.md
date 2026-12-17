# Editor

Der Editor ist die Web-Oberfläche (`apps/web`) rund um den 3D-Viewport.

## Bereiche

- **Viewport** (Mitte): Modell, Transform-Gizmos für ausgewählte Bones.
  Rendert bereits ausgewertete Pose-Tupel (keine Business-Logik im Renderer —
  siehe [Architektur](../developer/architecture.md)).
- **Scene/Bone-Liste** (links): Outliner-Hierarchie des importierten
  Modells; `list_bones` liefert strukturell dieselben Daten.
- **Properties** (rechts): Werte des aktuellen Keyframes (Rotation in Grad,
  Position in Blockbench-Einheiten, Scale als Faktor).
- **Timeline** (unten): siehe [Timeline](timeline.md).

## Interaktionen

| Aktion | Ergebnis |
|---|---|
| Bone anklicken | Auswahl + Anzeige seiner Keyframes |
| Gizmo ziehen | Ändert den Wert des Keyframes am aktuellen Zeitpunkt (oder legt neuen an, je nach Modus) |
| Doppelklick auf Zeitachse | Zeitpunkt springen (scrubbing) |
| Strg/Cmd+Z | Undo (Undo-Stack aus `animation-core`) |

## Hintergrundprinzip

Der Editor führt keine eigene Animationslogik — jede Aktion geht über dieselben
Operationen (`AnimationCoreScope`) wie die MCP-Tools. Was im Editor per Klick
passiert, kann der Assistent per Tool-Aufruf tun und umgekehrt; beide Seiten
sehen dieselben Projektdaten.

> **Stand:** Viewport/Editor-Features werden in `apps/web` umgesetzt; die
> Datenoperationen selbst sind über den MCP-Server bereits real verfügbar.
