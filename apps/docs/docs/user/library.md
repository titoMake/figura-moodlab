# Bibliothek

Die Bibliothek verwaltet wiederverwendbare Bausteine: Projekte, prozedurale
Presets und (geplant) geteilte Animation-Clips.

## Projekte

Jedes Projekt ist eine versionierte `.moodlab.json` (schemaVersion 1) mit
Modellreferenz, Animationen und Metadaten (Name, Kategorie, Tags):

- **Lokal im Browser** (OPFS): Schnellzugriff im Editor, kein Server nötig.
- **Als Datei** (MCP-Server): dieselbe Struktur, für Git, Backups, Agenten.

Metadaten sind durchsuchbar; Kategorie + Tags sind freie Strings
(`category` z. B. „mobs", „items", „npc").

## Prozedurale Presets

`list_presets` (MCP) bzw. die Preset-Galerie im Editor liefern fünf
ausgelieferte Schablonen:

| Preset | Kanal | Idee | Default-Amplitude |
|---|---|---|---|
| `loop_rotate` | rotation | volle Drehung über die Dauer | 360 |
| `sway` | rotation | Sinus-Schwenk um 0 | 15 |
| `bounce` | position | Hüpfen auf einer Achse | 2 |
| `pulse_scale` | scale | Pulsieren um 1.0 | 0.1 |
| `wave` | rotation | Welle mit Phasenversatz pro Bone | 25 |

Parameter pro Lauf: `bones`, `duration` (s), `amplitude`, `axis`, `fps`.
Presets sind Code in `packages/mcp-server/src/core/procedural.ts` und
gemeinsam für Editor und Assistent gültig.

## Clip-Bibliothek (geplant)

Gemeinsame Animation-Clips (z. B. „idle breathing", „walk cycle standard"),
die auf andere Projekte angewendet werden können. Zielformat: `.moodlab.json`-
Snippet mit Bone-Mapping-Tabelle. **Stand: Konzept, noch nicht umgesetzt.**
