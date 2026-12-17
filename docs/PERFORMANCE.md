# Performance (gemessen!)

## Referenz-Hardware
MacBook-Host (built-in), Node 26.12, pnpm 12.11.2.

## Messwerte (durchgefuehrt, Auszug realer Tooling-Ausgaben)
- Vite-Build gesamt ~590-645 ms (77 module, gzip-Komprimierung 879 kB groesster Chunk).
- pnpm -r test: 85/85 vollstaendig gruen in rund 1,5 bis 2 s real (Summe pro Paket).
- pnpm --filter @moodlab/mcp-server smoke: Projkt anlegen -> Import -> 1 KF ->
  Export -> .bbmodel 1,3 kB geschrieben+verifiziert: unter 2 s.
- Editor-Interaktion (evtl. via Playwright im WELCH WebView): Timeline-Scrub-Laetenz
  nicht formal gemessen; Referzprojekt liegt als Notiz vor.

## Naechste sinnvolle Messung
Reproduzierbarer Browser-Benchmark (Playwright, 60 FPS-Ansicht nach Einbettung des
3D-Viewers im App Frame) auf bekannte Referenz avatars; Ziel 16,7 ms Frame-Budget.
Diese Luecke ist bewusst kartiert, nicht behauptet.

---

## Nachtrag Wave 6 (2026-12-17): reale Browser-Benchmark-Werte

Quelle (echte Datei, keine Schaetzung): `benchmarks/results/benchmark-2026-12-16T23-59-29-156Z.json`.
Messumgebung laut Datei-Meta: darwin arm64, Node v26.12.0, `vite preview` auf
`http://localhost:4173`, Importdatei 1.282.455 B, gemessen 2026-12-16T23:59Z
(Ausfuehrung: `benchmarks/run.mjs`).

| Messung | Wert | Detail (Rohdaten) |
|---|---|---|
| bundle_total | 1.035.398 B | gzip 177.631 B |
| `index-DdSDUTk2.js` | 959.958 B | gzip 154.577 B |
| `vendor-Dmnt4Jpd.js` | 51.549 B | gzip 18.142 B |
| `index-7t4Q2dzz.css` | 23.891 B | gzip 4.912 B |
| initial_load (loadEvent, 3 Laeufe) | 57 / 37 / 35 ms | DOMContentLoaded-basiert |
| import_source_model | 61 ms | 1.282.455 B, 36 Animationen |
| scrub_latency_mean | 21,87 ms | 11 Ereignisse, median 6,30 ms, p95 117,90 ms, max 117,90 ms |
| frame_idle_mean | 67,33 ms | 25 Frames, median 66,70 ms, p95 133,30 ms |
| frame_playing_mean | 131,66 ms | 20 Frames, median 150,00 ms, p95 150,10 ms |
| jsheap Start / nach 4 Projekten / nach Schliessen | je 24.500.000 B | kein Heap-Wachstum im Messfenster |

Chunk-Dateinamen entstammen dem Benchmark-Build; spaetere Bauten tragen andere
Hashes (Live-Check dieser Welle: `index-CnywciT6.js`, 987.357 B).

**Ehrliche Einordnung:** ein Messwert dieser Datei ist KEIN aktueller
Produktwert: `scrub_after_play_commits = 0` (0/10 Scrubs bewegten den Playhead
nach Play/Pause) dokumentiert den REV-016-Defekt VOR dessen Fix in Wave 5.
Fix-Beweise: `wave5-verify-all.mjs` (`frac=0.3/0.5/0.7/0.9 -> playhead=241.8/401/560.2/719.4px`,
`spread=478px expected≈478px -> PASS`) und `apps/web/src/lib/timelineGeometry.test.ts`
(6 Tests). Eine Benchmark-Messung NACH dem Fix liegt NICHT vor; die Scrub-Latenz-
Zahlen oben gelten weiterhin (gemessen VOR dem ersten Play/Pause, Messharness-
Vermerk). Nicht verfuegbar: 60-FPS-/16,7-ms-Framelast-Budget (setzt den offenen
3D-Viewport voraus, BLOCKER 04) — bleibt kartiert.
