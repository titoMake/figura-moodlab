# Beispiel-Workflows

Alle Ketten unten sind dieselben, die die E2E-Tests real ausführen
(`packages/mcp-server/test/workflow.e2e.test.ts`, `test/mcp-stdio.test.ts`).

## 1. Erster funktionsfähiger Pfad (die Pflichtkette)

```
create_project { root, name: "Held Laufen" }
  → { project: "<root>/held-laufen.moodlab.json" }

import_model { project, modelPath: "<root>/hero.bbmodel" }
  → { bones: 12, elements: 34, importedAnimations: 1 }

create_animation { project, name: "walk", length: 2, loop: "loop" }
  → { id: "anim-…" }

add_keyframe { project, animation: "walk", bone: "arm_left",
               channel: "rotation", time: 0,   value: [0,0,0] }
add_keyframe { project, animation: "walk", bone: "arm_left",
               channel: "rotation", time: 1, value: [0,45,0],
               interpolation: "catmullrom" }

export_bbmodel { project }
  → { outputPath: "<root>/held-laufen.bbmodel", bytes: 1335, … }
```

Ergebnis: echte `.bbmodel` mit den Keyframes im Animator-Format — in
Blockbench und Figura öffnbar.

## 2. Symmetrische Bewegung

```
mirror_animation {
  project, animation: "walk",
  sourceBone: "arm_left", targetBone: "arm_right",
  channels: ["rotation"], mirrorAxes: ["y"]
}
```

## 3. Prozeduraler Loop auf mehrere Bones

```
list_presets {}
generate_procedural_animation {
  project, name: "sway-proc", preset: "sway",
  bones: ["root", "arm_left"], duration: 1, amplitude: 10
}
```

## 4. Aufräumen + Qualitätssicherung

```
batch_edit_keyframes {
  project, animation: "walk",
  edits: [ { keyframe: "kf-…", time: 1.25 }, { keyframe: "kf-…", value: [0,40,0] } ]
}
set_interpolation { project, animation: "walk", interpolation: "linear", bone: "arm_left" }
set_animation_duration { project, animation: "walk", length: 2.5 }
validate_animation { project }
export_bbmodel { project, outputPath: "<root>/final.bbmodel" }
```

## 5. Fehlerkultur

Erwartete Fehler sind Teil des Workflows — z. B.:
`add_keyframe … time: 3` bei Dauer 2 → `ERROR: Zeit 3s liegt ausserhalb der
Animationsdauer 2s.`; unbekannte Bones, doppelte Zeitpunkte, Pfade
ausserhalb der Wurzel werden genauso ehrlich abgewiesen. Nichts wird
„erfolgreich gemeldet", ohne dass die Datei existiert.
