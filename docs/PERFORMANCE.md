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
