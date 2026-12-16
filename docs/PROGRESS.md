# Projektstand (Ledgers, kein Marketing)

Aktueller Branch: feat/moodlab-studio (lokal im Entwicklungsordner figura-studio).

## Fertig implementiert und real verifiziert (Tests gruen)
- packages/renderer (BLOCKER 04, @moodlab/renderer): 3D-Rendering-Modul als
  Migration des verifizierten Standalone-Viewers (moodlab-moods.html /
  moodlab_gen.py). Orbit-Kamera (Drag-Rotation, Scrollrad-Zoom, fov 30 wie
  Original), Play/Seek-Transport mit nahtlosem Loop + Vorschau-Periode fuer
  reine Posen, Live-Blenden aller 36 realen Animationen, Szenenaufbau fuer
  164 Gruppen + 340 Elemente (265 Cubes mit Textur-Quads, 75 Meshes mit
  Vertices inkl. eingerechneter Element-Rotation/Pivot-Backen, 51
  Pixel-Texturen), Raycast-Auswahl mit
  Box-Outline-Highlight, cube/mesh-Sichtbarkeit. Bewusst Logik-frei:
  Modell via parseBbmodel (@moodlab/figura-format), Pose-Auswertung via
  evaluateAt (@moodlab/animation-core) — keine Animations-Dublette, kein
  React (framework-agnostischer Bootstrap fuer apps/web). 21/21 Tests gegen
  das echte Modell (source-model.json) mit ungemocktem Three.js. Ehrliche
  Grenze: WebGL-Rasterisierung/Textur-Bild-Loading/Pointer-Ereignisse sind
  Browser-only — "unit-testlich abgeprueft, Browser-Rendering manuell/
  Nachtest offen" (siehe packages/renderer/README.md "Testabdeckung").
- packages/animation-core: evaluateAt/Interpolation (linear + catmullrom),
  11 prozedurale Generatoren, Undo-Redo-Stack. 41/41 Tests.
- packages/figura-format: parseBbmodel/serializeBbmodel (Roundtrip stabil fuer
  unberuehrte Clips), Bone-Mapping (tolerant), Exportvalidierung mit Fehlercodes.
  16/16 Tests.
- packages/mcp-server: 22 Tools (Mission Abschnitt 6 Liste erfuellt),
  path-traversal-sicher, echter MCP-stdio-Testlauf schreibt/liest echte .bbmodel.
  14/14 Tests.
- apps/web: Vite+React+TS, Designsystem (Graphit/Petrol, Dark+Light),
  Startseite / Bibliothek (21 Mood+Anger-Clips mit echten Daten, Download funktioniert
  real) / Editor-Timeline mit echtem Keyframe-Inspktor / Import (echter FileReader-
  Fortschritt + Struktur-Analyse) / Status mit ehrlichem live-vs-vorbereitung Board.
  14/14 Tests, Vite-Build real gruen.
- apps/docs + .github/workflows/ci.yml: Doku-Rahmen (User/Debondev/Agents),
  CI fuer install/build/test/audit + Pages-Deploy.

## Startbefehle (real)
```bash
cd /Users/tito/.hermes/cache/scratch/figura-studio
pnpm install
pnpm -r build && pnpm -r test      # aktuell 85/85 gruen
pnpm --filter @moodlab/mcp-server smoke   # MCP-E2E gegen echte .bbmodel
pnpm --filter web dev                # Editor lokal
```

## Noch offen (transparent, nicht versteckt)
- 3D-Viewport/Timeline-Transport in apps/web ist Vorbereitungs-Stand mit echtem
  Keyframe-Inspktor, aber noch kein voller Orbit-Transform-Editor wie im Viewer.
- Shader-Kurven-Editor (Bezier) fuer Bewegungs-Interpolation liegt in Planung
  (bezier in Rohdaten ist dokumentiert auf linear/catmullrom abgebildet).
- Direkte Anbindung apps/web an @moodlab/animation-core statt Daten-Duplikat
  mood-animations.json (wuerde direkt am Sort-by-Text ansetzen).
- Sichtbare 3D-Vorschau wie im aktuell deployed Viewer V3 als App-Mode.
- Pages-Deploy-Job aktiv ab erstem push zu main.
- AGENTS.md wanlicrpt Datenschutzrecht nicht als eigenstaendige Datei; stattdessen
  liegt der gesamte Inhalt unter apps/docs/docs/agents/repo-rules.md.
