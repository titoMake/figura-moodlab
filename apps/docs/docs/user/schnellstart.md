# Schnellstart

In fünf Minuten vom Modell zur ersten animierten `.bbmodel`.

## 1. Projekt anlegen

Im Editor: **Neues Projekt** → Name, optional Kategorie/Tags. Projekte sind
`.moodlab.json`-Dateien und liegen im Browser-Speicher (OPFS); über den
MCP-Server liegen dieselben Projekte als Dateien in der konfigurierten
Projektwurzel (siehe [Assistent](assistant.md)).

## 2. Modell importieren

**Import → .bbmodel** — die Datei wird verlustfrei eingebettet: alle
unberührten Modell-Elemente überleben den Export unverändert. Bones
(Outliner-Gruppen) und vorhandene Animationen werden automatisch erkannt.

## 3. Animation anlegen

In der [Timeline](timeline.md) **+ Animation**: Name, Dauer (Sekunden),
Loop-Modus (`once` | `loop` | `pingpong`).

## 4. Keyframes setzen

Bone im Viewport oder in der Bone-Liste wählen → Zeitpunkt in der Timeline
wählen → Wert eintragen (Rotation/Position/Scale) oder im Viewport
transformieren → **Keyframe setzen**. Zwischen Keyframes wird interpoliert
(`linear`, `catmullrom`, `bezier`, `normal`).

## 5. Exportieren

**Export → .bbmodel** (für Blockbench/Figura) oder **Export → Lua** (direktes
Playback-Skript für Figura-Animationen). Details:
[Export nach Figura](export-figura.md).

## Alternative: mit dem Assistenten (MCP)

Wer den MCP-Server angesteckt hat (siehe [Assistent](assistant.md)), kann
denselben Weg in einem Satz gehen:

> „Erstelle Projekt *Held Laufen*, importiere `hero.bbmodel`, baue eine
> 2-Sekunden-Loop-Animation *walk* mit einer rotierenden Armschwingung und
> exportiere die .bbmodel."

Die E2E-Kette `create_project → import_model → create_animation →
add_keyframe → export_bbmodel` ist real getestet
(`test/workflow.e2e.test.ts`, `test/mcp-stdio.test.ts`).
