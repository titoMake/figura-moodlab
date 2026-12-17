# Benchmarks — MoodLab (Mission 2)

Reproduzierbarer Performance-Harness. Alle Zahlen sind reale Messwerte auf der
dokumentierten Hardware; nichts ist geschaetzt oder interpoliert.

## Ausfuehren

```bash
# Voraussetzung: Repo gebaut (pnpm -r build), Playwright-Chromium installiert
node benchmarks/run.mjs            # startet vite preview (:4173) selbst
node benchmarks/run.mjs --url http://localhost:4173   # gegen laufenden Server
```

Rohdaten (JSON) landen in `benchmarks/results/benchmark-<zeitstempel>.json`,
eine Zeile je Messwert (`name`, `value`, `unit`, `detail`) — direkt vergleichbar
zwischen Laeufen.

## Gemessene Groessen

| Messung | Methode |
|---|---|
| `bundle_total`, `bundle:<datei>` | Dateigröße aus `apps/web/dist/assets` inkl. gzip (level 9) |
| `initial_load_dcl_run1..3` | `PerformanceNavigationTiming` (domContentLoaded/loadEvent) auf `/`, Produktions-Bundle, je neuer Page |
| `import_source_model` | `performance.now()` um `setInputFiles(packages/figura-format/data/source-model.json)` bis Importbericht sichtbar (340 Elemente, 36 Animationen) |
| `frame_idle_mean`, `frame_playing_mean` | rAF-Deltas ueber 3 s im Editor (`/editor/glareenergy2`) ohne/mit Wiedergabe: mean/median/p95/max |
| `scrub_latency_mean` | 20 echte Mausscrubs (down, 3px move, up) ueber dem Timeline-Ruler, VOR der ersten Wiedergabe gemessen; Latenz vom Pointer-Event bis zur sichtbaren `style.left`-Aenderung des Playheads (1ms-Polling auf den aktuellen DOM-Knoten). Warum davor: siehe `scrub_after_play_commits` — reproduzierbarer Produktdefekt (docs/INDEPENDENT_REVIEW.md REV-016). |
| `scrub_after_play_commits` | Selbe Scrub-Geste NACH einem Play/Pause-Zyklus: Anzahl der Playhead-Bewegungen (erwartbar 0/10 lt. REV-016; dokumentiert den Defekt als ehrlichen Messwert) |
| `jsheap_start`, `jsheap_nach_4_projekten`, `jsheap_nach_schliessen` | `performance.memory.usedJSHeapSize` (Chromium-spezifisch, dort auf 0.5-MB-Schritte quantisiert) beim Oeffnen/Schliessen von 4 Projekten inkl. Keyframe- und Animations-Anlage pro Projekt |

## Grenzen ehrlich benannt

- `frame_*` misst die Browser-Frame-Schleife der UI (rAF) — die Vorschau
  rendert Posewerte als Zahlenpanel (keine 3D-Ansicht in apps/web), die
  Messung bildet die UI-Fluessigkeit ab, nicht ein Three.js-Rendering.
- `scrub_latency` misst die Zeit bis zum naechsten Frame nach dem Scrub-
  Event (die Aktualisierung selbst ist eine React-State-Aenderung im selben
  Frame); die Playhead-Position wird ueber die DOM-Kappe verifiziert.
- `performance.memory` ist Chromium-spezifisch (nicht standardisiert); unter
  Firefox/Safari waere der Wert `-1`. Die Werte sind in Chromium auf 0.5-MB-
  Schritte quantisiert — drei identische 23.5-MB-Vergleiche bedeuten also
  "kein nachweisbarer Zuwachs", nicht "bitte ueberall gleich".
- Frames werden im Chrome *Headless Shell* gemessen (kein Compositing wie am
  sichtbaren Desktop); Dauern pendeln zwischen ~35 und ~150 ms je nach
  Throttling der Headless-Session (Viewport 1280x720, macOS 26.2,
  Apple Silicon). Vergleiche innerhalb EINES Laufs sind belastbar,
  Absolutwerte zwischen Maschinen nicht.
- `scrub_latency_mean` umfasst die approximative Polling-Granularitaet von 1 ms
  (Genauigkeit also grober als die reinen Ereignis-Laufzeiten).
