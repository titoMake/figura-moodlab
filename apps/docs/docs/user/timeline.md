# Timeline

Die Timeline ist das Herzstück: hier entstehen Animationen aus Keyframes.

## Konzepte

- **Animation** hat Name, **Dauer in Sekunden** und Loop-Modus
  (`once` | `loop` | `pingpong`).
- **Keyframe** = Wert `[x, y, z]` auf genau einem Bone und einem Kanal
  (`rotation` | `position` | `scale`) zu einem Zeitpunkt (Sekunden,
  0 ≤ t ≤ Dauer).
- **Animator** = alle Keyframes eines Bones in einer Animation.

## Interpolation

| Modus | Verhalten |
|---|---|
| `normal` | Standard-Kurve (Blockbench-kompatibel) |
| `linear` | gleichmäßig zwischen Keyframes |
| `catmullrom` | weiche Kurve durch die Keyframes |
| `bezier` | fein steuerbare Kurve (Blockbench-Bezier) |

Gesetzt pro Keyframe (Reiter Properties) global pro Bone — spiegelbildlich
zum MCP-Tool `set_interpolation` (Einzeln-Keyframe, Bone-Filter,
Channel-Filter, alles).

## Operationen

- **Keyframe setzen/verschieben/loeschen** — Maus oder numerisch.
- **Dauer ändern** — darf keinen Keyframe abschneiden (gleiche Regel wie
  `set_animation_duration`).
- **Mirror** — Keyframes eines Bones auf einen anderen spiegeln
  (`mirror_animation`), Achsen-Vorzeichen wählbar.
- **Prozedurale Clips** — Schablonen (`sway`, `bounce`, `loop_rotate`,
  `pulse_scale`, `wave`) über ausgewählte Bones strecken
  (`generate_procedural_animation`, Parameter siehe `list_presets`).
- **Batch-Edit** — mehrere Keyframes gleichzeitig verschieben/ändern
  (`batch_edit_keyframes`).

## Validierung

`validate_animation` prüft: Zeiten innerhalb der Dauer, numerische Werte,
Bones existieren im Modell, keine Doppel-Keyframes. Ampel in der Timeline
zeigt Fehler (rot) und Warnungen (gelb).

## Rhythmus-Tipp

Bei Loops den ersten und letzten Keyframe identisch halten (oder Loop-Modus
`loop` nutzen, der nahtlos schließt) — sonst sieht man einen Sprung.
