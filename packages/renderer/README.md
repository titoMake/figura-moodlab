# @moodlab/renderer

Framework-agnostischer Three.js-Renderer fuer `.bbmodel`/figura-Modelle —
die Migration des verifizierten Standalone-Viewers (`moodlab-moods.html`,
erzeugt durch `render/moodlab_gen.py`) in ein wiederverwendbares TypeScript-
Workspace-Paket.

## Rollenverteilung (keine Logik-Dubletten)

| Paket | Aufgabe | Nutzung hier |
|-------|---------|--------------|
| `@moodlab/figura-format` | `parseBbmodel` (Modellstruktur, Texturen, Clips) | KONSUMENT |
| `@moodlab/animation-core` | `evaluateAt` (Interpolation, Clip-Zeitregeln) | KONSUMENT |
| `@moodlab/renderer` | Szenenaufbau, Pose-Darstellung, Orbit-Kamera, Play/Seek-Transport, Selektion | Implementierung |

Die Komponente rendert ausschliesslich **bereits ausgewertete Pose-Zustaende**
(`applyPose`) oder wertet selbst nur ueber `evaluateAt` aus (`setTime`). Es
gibt keine eigene Interpolations-/Animationslogik. Sie ist **nicht** an React
oder ein anderes UI-Framework gekoppelt — apps/web bindet sie als
Vanilla-Engine an und baut UI (Chips, Timeline) selbst.

## Kern-API

```ts
import { parseBbmodel } from '@moodlab/figura-format';
import { createMoodlabViewer } from '@moodlab/renderer';

const parsed = parseBbmodel(await (await fetch('/model.bbmodel')).json());
const viewer = createMoodlabViewer({ canvas, parsed });

viewer.getClips();                       // 36 Clips inkl. loop/isStatic
viewer.setClip('Happybase', { autoplay: true });  // Live-Blenden
viewer.setTime(0.5);                     // Seek (werten via evaluateAt, rendert Pose)
viewer.setPose(somePose);                // extern ausgewertete Pose rendern
viewer.pickAt(clientX, clientY);         // Raycast-Auswahl (Modellteil)
viewer.setCameraState({ yaw: 90 });      // Orbit-Kamera
viewer.dispose();
```

Untere Module (`buildModelScene`, `applyPose`, `OrbitCamera`,
`attachOrbitControls`, `SelectionHighlight`, `createTextureMaterialCache`)
sind ebenfalls exportiert — z. B. fuer Tests oder eigene Transportschleifen.

## Feature-Paritaet zum Standalone-Viewer (migriert, nicht neu erfunden)

- Orbit-Kamera: Drag = drehen (Yaw 0.35°/px, Pitch 0.28°/px, ±82°),
  Scrollrad = Zoom (Faktor 1 + Δ·0.0012, Grenzen 18..140), fov 30 —
  Formeln 1:1 aus `placeCamera`/Orbit-Abschnitt des Standalone-Viewers.
- Play/Seek/Timeline-Transport: alle Clips laufen nahtlos im Loop
  (`forceLoop`, auch Original-"once"-Clips), reine Posen erhalten eine
  Vorschau-Periode (Std. 2 s), Geschwindigkeit frei skalierbar.
- Szenenaufbau: 164 Gruppen + 340 Elemente (265 Cubes, 75 Meshes) mit
  echter Hierarchie (Positions-/Rotations-Relativierung wie `walk`/
  `attachElement`), Cube-Quads (`cubeQuads`/`addQuad`), Mesh-Vertices mit
  Pivot-Backen (`buildElement`), Pixel-Texturen (NearestFilter, SRGB,
  alphaTest 0.02, DoubleSide).
- Live-Blenden aller Clips (Mood-/Wut-/Basis-Sets) ueber `setClip`.
- Sichtbarkeit nach Elementtyp (`setVisibility('cube'|'mesh', ...)`).
- Auswahl: Raycast + einfacher Highlight-Outline (BoxHelper — bewusst
  einfacher Start, spater erweiterbar).
- Vorschau-Atmung bei statischen Posen existiert als **Opt-in**
  (`idleBreathing`), standardmaessig aus — der Kern rendert die Pose exakt.

Zwei kleine, dokumentierte Korrekturen gegenueber dem Standalone-Viewer:
`resetPose` setzt auch `scale` zurueck (im Original konnten Skalierungs-Werte
beim Clip-Wechsel kleben bleiben) und die Ruhelage wird beim Bau gespeichert
(im Original erst spaeter — fuer reine Render-Faelle identisch).

## Testabdeckung (ehrlich)

`pnpm --filter @moodlab/renderer test` = `tsc`-Build + `tsc`-Typcheck +
21 Vitest-Tests. Geprueft wird mit dem **echten** Modell
(`packages/figura-format/data/source-model.json`, 36 Animationen, 340
Elemente, 164 Gruppen) und **ungemocktem** Three.js:

- Szenenaufbau: echte BufferGeometrien (position/uv/index) aller 340
  Elemente, Hierarchie-Positionen/Rotationen, UV-Formeln, Mesh-Pivot-Backen.
- Pose-Anwendung: Formel (Ruhe + Delta)·Grad exakt gegen `evaluateAt`-Posen
  nachgerechnet, Scale-Multiplikatoren, Reset/Live-Blenden ohne Skalierungs-
  Rueckstaende, `isStaticClip` ueber alle 36 realen Clips.
- Bootstrap: laedt ohne Exception, Play/Seek/Pause-Transport, Clip-Wechsel,
  Raycast-Auswahl echter Modellteile + Highlight-Outline, Orbit-Kameraformel,
  Sichtbarkeits-Toggles, dispose idempotent.

**Unit-testlich abgeprueft, Browser-Rendering manuell/Nachtest offen:**
WebGL-Rasterisierung (`THREE.WebGLRenderer`), Textur-Bild-Loading (DOM
`Image`) sowie Pointer-/Wheel-Ereignisse laufen nur im Browser. Im Test
uebernehmen ein Canvas-Stub und eine Renderer-Nahtstelle (`createRenderer`)
nur diese GPU/DOM-Rollen — alle Three-Szenen-, Geometrie-, Kamera- und
Raycast-Operationen sind echt. Ein visueller Abgleich gegen den
Standalone-Viewer im Browser steht noch aus.

## Grenzen (bewusst)

- Kein UI: keine Chips/Timeline/Buttons — reine Engine.
- Kein Shader-/Bezier-Interpolations-Editor (gemeinsamer Kern thematisiert).
- Highlight ist eine Box-Outline, kein Kanten-/Shader-Outline.
- `figura-format`-Beobachtung: `ModelElement.parent` ist im Parser-Output
  fuer Blatt-Elemente null (nur Gruppen-UUIDs landen in der Parent-Map);
  der Renderer leitet Parents aus dem outliner ab und braucht das Feld nicht.
