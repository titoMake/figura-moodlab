# Tool-Referenz (22 Tools)

Alle Tools hängen am Server `moodlab-mcp`. Gemeinsame Parameter:

- `project` — Pfad zur `.moodlab.json` **innerhalb** der erlaubten
  Projektwurzeln (Standard: Autocomplete-fähig über `create_project`-Antwort).
- `animation` — Animations-`id` **oder** `-name`.
- `bone` — Bone-`uuid` **oder** `-name` (aus `list_bones`).
- Zeiten in Sekunden, Rotation in Grad. Fehler → `isError:true` mit
  Klartext-`ERROR:`-Meldung.

| Tool | Zweck | Wesentliche Parameter |
|---|---|---|
| `create_project` | neues Projekt anlegen | `root`, `name`, `description?`, `category?`, `tags?` |
| `get_project` | Projekt lesen + Zusammenfassung | `project` |
| `save_project` | komplettes Dokument atomar speichern (validiert) | `project`, `document` |
| `import_model` | `.bbmodel` importieren (Rohdaten verlustfrei, Bones, Animationen) | `project`, `modelPath`, `importAnimations?` |
| `list_bones` | Bones + Keyframe-Anzahl | `project` |
| `list_animations` | Animationsübersicht | `project` |
| `get_animation` | eine Animation komplett | `project`, `animation` |
| `create_animation` | leere Animation | `project`, `name`, `length?` (s), `loop?` |
| `add_keyframe` | Keyframe setzen | `project`, `animation`, `bone`, `channel`, `time`, `value[3]`, `interpolation?` |
| `update_keyframe` | Keyframe ändern | `project`, `animation`, `keyframe`, `time?`, `value?`, `interpolation?`, `channel?` |
| `delete_keyframe` | Keyframe löschen | `project`, `animation`, `keyframe` |
| `batch_edit_keyframes` | viele Keyframes ändern (pro Edit-Ergebnis) | `project`, `animation`, `edits[]` |
| `set_interpolation` | Interpolation: einzelner Keyframe / Bone / Channel / alle | `project`, `animation`, `interpolation`, `keyframe?`, `bone?`, `channel?` |
| `set_animation_duration` | Dauer ändern (schneidet keine Keyframes ab) | `project`, `animation`, `length` |
| `set_loop_mode` | `once`/`loop`/`pingpong` | `project`, `animation`, `loop` |
| `mirror_animation` | Keyframes spiegeln (Achsen-Vorzeichen) | `project`, `animation`, `sourceBone`, `targetBone`, `channels?`, `mirrorAxes?` |
| `generate_procedural_animation` | Preset-Animation erzeugen | `project`, `name`, `preset`, `bones[]`, `duration?`, `amplitude?`, `axis?`, `fps?` |
| `list_presets` | Preset-Katalog | — |
| `validate_animation` | Validierung (Zeiten/Werte/Bones/Duplikate) | `project`, `animation?` |
| `export_bbmodel` | echte `.bbmodel`-Datei schreiben | `project`, `outputPath?`, `pretty?` |
| `generate_lua` | Figura-Lua-Playback-Modul | `project`, `animation`, `includeComments?` |
| `get_documentation` | Selbstbeschreibung + aktive Implementierungen | — |

`channel` ∈ `rotation | position | scale`; `interpolation` ∈
`normal | linear | catmullrom | bezier`; `value` = `[x, y, z]`.

## Antworten

Erfolgsantworten sind JSON (`type: 'text'`); z. B. `export_bbmodel` →
`{ outputPath, bytes, animations, keyframes, modelBacked }`. Der
Wahrheitsgehalt ist maschinell prüfbar: `outputPath` zeigt auf die real
geschriebene Datei (`bytes` = tatsächliche Größe).
