# Export nach Figura

## `.bbmodel`-Export

**Export → .bbmodel** (Editor) bzw. Tool `export_bbmodel` (MCP) schreibt eine
echte Blockbench/figura-kompatible JSON-Datei:

- **Modell**: alle importierten Rohdaten unverändert (verlustfreier
  Rundlauf — im E2E-Test wird der Export wieder importiert).
- **Animationen**: im `.bbmodel`-Animator-Format
  (`animations[] → animators{<boneUuid> → keyframes[]}`) mit Kanal,
  `data_points`, `time`, `interpolation`, `loop`, `length`.

### Praktisch prüfen (sofort reproduzierbar)

```bash
pnpm --filter @moodlab/mcp-server smoke
# -> schreibt demo.bbmodel und verifiziert die Keyframes im geschriebenen JSON
```

Danach die Datei in Blockbench öffnen (File → Open Model) — Animationen
erscheinen unter „Animations".

## Lua-Export

`generate_lua` erzeugt ein Figura-Skript-Modul (`return M`) mit:

- `M.name`, `M.length`, `M.loop`
- `M.animators` — Tabelle aller Keyframes pro Bone (uuid + name)
- `M.sample(channel, t)` — einfache lineare Auswertung eines Kanals zum
  Zeitpunkt `t` (Sekunden; `loop`-Modi laufen periodisch)

Einbindung in Figura im `scripts/`-Ordner des Avatars ablegen und die
Rahmenanimation im `events.TICK`/`events.RENDER` mit
`modelpart.setRot/setPos` anwenden. Winkel in Grad wie in `.bbmodel`.

**Hinweis (ehrlich):** `M.sample` interpoliert linear — für `catmullrom`/
`bezier`-Kurven exportieren Sie die `.bbmodel` und lassen Figura/Blockbench
selbst interpolieren, oder erweitern die Kurvenauswertung gezielt.

## Round-Trip-Regel

Wer nur Werte bestehender Keyframes ändert, darf sich auf verlustfreie
Übernahme der übrigen Modelldaten verlassen — die E2E-Tests prüfen genau das
(`test/workflow.e2e.test.ts`).
