# MoodLab Design-System

Zweck: Graphit/Anthrazit/Grau/Weiß mit dezenter Petrol/Türkis-Akzentfarbe —
ruhig und tool-typisch wie Blockbench/Linear. Keine Verläufe, keine Fotos,
keine violetten Flächen (die alte Lila-Akzentfarbe der Vorgänger-App ist
konsequent ersetzt).

## Token-Layer (src/styles/tokens.css)

| Layer | Inhalt |
| --- | --- |
| Primitives | Typo-Skala, Abstände (2px-Raster), Radien (3/4/6/10px), Motion (90/140/220 ms, ease `cubic-bezier(0.2,0,0,1)`) |
| Light-Palette (`:root`) | Flächen `#f1f3f5 → #ffffff`, Rahmen `#dde2e6/#bfc7cd`, Text `#191f24 → #7e8892`, Akzent Petrol `#0c6e74` |
| Dark-Palette (`html[data-theme="dark"]`) | Flächen `#12161a → #252c33`, Rahmen `#2a3138/#3c454e`, Text `#e4e9ec → #6f7a83`, Akzent Türkis `#37b2b9` |

Der Theme-Toggle schreibt `data-theme` auf `<html>`, persistiert die Wahl in
`localStorage['moodlab.theme']` und wird in `index.html` vor dem ersten Paint
ausgeführt (kein Flash). Semantik: `--ml-c-accent{,-hover,-active,-soft,-line}`,
`--ml-c-on-accent`, Statusfarben `--ml-c-ok/-warn/-danger` inkl. Soft-Varianten.

## Komponenten (src/styles/components.css)

`Button` (primary/secondary/ghost/quiet × sm/md/lg, Hover/Focus/Active/Disabled),
`ButtonLink` (Navigation), `Card`, `Badge` (neutral/accent/ok/warn, mono, dot),
`ProgressBar` (determinate/indeterminate, accent/neutral, aria-*),
`TextField` (hint/error/disabled), `ThemeToggle`, `Icon` (19 zweckgebaute
16px-Linien-Icons), Timeline-Inspector (Tracks, Ticks, Legende), Tabellen,
Notiz-Bausteine, Leerzustände, Key/Value-Zeilen, Token-Swatches.

## Tonfall

UI-Sprache Deutsch, informell-neutral; Datenfelder (`Head`, `Tail4`,
`glareenergy2`) bleiben bewusst im Original, damit das Layout nach echtem
Figura-Arbeitsmaterial aussieht. Motion ist kurz und reduziert, Zustände
ändern Farbe/Rahmen statt zu springen.

## Verifikation

* `pnpm test` — 14 Vitest-Tests: Katalog-Reihenfolge (exakt 21 Einträge),
  Kategorie/Dauer/Loop aus den echten Quelldaten, Keyframe-Zählwerte,
  Timeline-Ableitung, harte Schema-Grenze, Export-Reproduzierbarkeit.
* `pnpm build` — `tsc --noEmit` (strict) + `vite build`.
* Browser-Smoke-Tests: 21 Bibliothekskarten, Filter/Suche/Listenansicht,
  Tick-Detailwerte mit Original-UUIDs, echter JSON-Download, echte
  Projektanlage via localStorage.
