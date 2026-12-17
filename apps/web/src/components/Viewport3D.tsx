/**
 * 3D-Viewport fuer die Web-Editor-Ansicht.
 *
 * Integriert das bestehende Renderer-Paket `@moodlab/renderer` EINS-zu-EINS in
 * den Editor, ohne einen zweiten Renderer oder eine zweite Animation-Core-Logik:
 *
 *  - Die Pose wird ausschliesslich ueber `viewer.setTime(session.playhead)` aus
 *    der EINEN Editor-Session gespiegelt. Die eigentliche Bewertung bleibt bei
 *    `evaluateAt` aus `@moodlab/animation-core` (die Renderer-Instanz ist nur
 *    der Zeiger).
 *  - Orbit (Ziehen = drehen, Mausrad = zoomen) und Raycast-Selektion werden hier
 *    selbst verdrahtet, damit sie mit dem Transform-Gizmo koexistieren: ein
 *    Gize-Druck unterdrueckt Orbit und Pick, ein Klick auf ein Element waehlt
 *    den dazugehoerenden Bone.
 *  - Das Transform-Gizmo (Position/Rotation/Skalierung) schreibt per Drag ein
 *    Keyframe ueber `session.upsertKeyframeAt` zurueck (ein Drag = ein Undo-Schritt).
 *
 * Die FPS-Anzeige ist eine ehrliche, laufzeitvermessene Angabe (2x/s), keine
 * feste Behauptung.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import {
  createMoodlabViewer,
  type BoneRest,
  type MoodlabViewer,
} from '@moodlab/renderer';
import type { ParsedBbmodel } from '@moodlab/figura-format';
import type { Channel, Vec3 } from '@moodlab/animation-core';
import type { EditorSession } from '../lib/editorSession';

/** Orbit-Parameter (identisch zu attachOrbitControls in renderer/camera.ts). */
const YAW_SPEED = 0.35;
const PITCH_SPEED = 0.28;
const PITCH_LIMIT = 82;
const DIST_MIN = 18;
const DIST_MAX = 140;
const WHEEL_ZOOM = 0.0012;
const R2D = 180 / Math.PI;
const EPS = 1e-4;

/** Klick-/Dragschwelle in px^2 (wie im Renderer-Picking). */
const CLICK_MAX_SQ = 9;

const MODES: { channel: Channel; gizmo: 'translate' | 'rotate' | 'scale'; label: string; test: string }[] = [
  { channel: 'position', gizmo: 'translate', label: 'Position', test: 'mode-position' },
  { channel: 'rotation', gizmo: 'rotate', label: 'Rotation', test: 'mode-rotation' },
  { channel: 'scale', gizmo: 'scale', label: 'Skalierung', test: 'mode-scale' },
];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Delta eines Kanals relativ zu den Renderer-Ruhewerten. Das ist exakt die
 * Korrespondenz, die `applyPose` beim Wiederaufbauen der Pose verwendet, sodass
 * ein Gize-Endwert nahtlos in ein Keyframe-Wert uebertragbar ist.
 */
function readChannelDelta(group: THREE.Object3D, rest: BoneRest | undefined, channel: Channel): Vec3 {
  if (channel === 'position') {
    const bx = rest?.basePosition.x ?? 0;
    const by = rest?.basePosition.y ?? 0;
    const bz = rest?.basePosition.z ?? 0;
    return { x: group.position.x - bx, y: group.position.y - by, z: group.position.z - bz };
  }
  if (channel === 'rotation') {
    const rx = rest?.rotation.x ?? 0;
    const ry = rest?.rotation.y ?? 0;
    const rz = rest?.rotation.z ?? 0;
    return {
      x: group.rotation.x * R2D - rx,
      y: group.rotation.y * R2D - ry,
      z: group.rotation.z * R2D - rz,
    };
  }
  return { x: group.scale.x, y: group.scale.y, z: group.scale.z };
}

function vecChanged(a: Vec3 | null, b: Vec3): boolean {
  if (!a) return true;
  return Math.abs(a.x - b.x) > EPS || Math.abs(a.y - b.y) > EPS || Math.abs(a.z - b.z) > EPS;
}

export interface Viewport3DProps {
  session: EditorSession;
  parsed: ParsedBbmodel;
  /** Element-UUID -> Bone-UUID (aus buildElementToBoneMap). */
  elementToBone: Map<string, string>;
  selectedBoneUuid: string | null;
  onSelectBone: (boneUuid: string | null) => void;
  onVisualEdit: (message: string) => void;
}

export function Viewport3D(props: Viewport3DProps) {
  const { session, parsed, elementToBone, selectedBoneUuid, onSelectBone, onVisualEdit } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<MoodlabViewer | null>(null);
  const gizmoRef = useRef<TransformControls | null>(null);

  const [transformMode, setTransformMode] = useState<Channel>('rotation');
  const [fps, setFps] = useState(0);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Refs: stabile Werte fuer native Handler / rAF-Loop (kein stale closure).
  const gizmoDraggingRef = useRef(false);
  const gizmoTouchedRef = useRef(false);
  const orbitStartRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const clipIndexRef = useRef<Map<string, number>>(new Map());
  const fpsRef = useRef({ frames: 0, last: 0 });
  const onSelectBoneRef = useRef(onSelectBone);
  const onVisualEditRef = useRef(onVisualEdit);
  const transformModeRef = useRef<Channel>(transformMode);

  // Aktuelle Handler/Modi nach jedem Render in die Refs spiegeln.
  useEffect(() => {
    onSelectBoneRef.current = onSelectBone;
  }, [onSelectBone]);
  useEffect(() => {
    onVisualEditRef.current = onVisualEdit;
  }, [onVisualEdit]);
  useEffect(() => {
    transformModeRef.current = transformMode;
  }, [transformMode]);

  const clipSignature = useMemo(
    () => session.document.clips.map((c) => c.uuid).join('|'),
    [session, session.document.clips.length],
  );

  const boneName = useMemo(() => {
    if (!selectedBoneUuid) return null;
    return session.bones.find((b) => b.uuid === selectedBoneUuid)?.name ?? null;
  }, [selectedBoneUuid, session]);

  // --- Effect 1: Viewer-Lebenszyklus + rAF + Orbit/Picking + Resize -----------------
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas) return;

    let viewer: MoodlabViewer;
    try {
      viewer = createMoodlabViewer({
        canvas,
        parsed,
        clips: session.document.clips,
        background: '#0d1017',
        autoPlay: false,
        enableOrbitControls: false, // Orbit wird hier selbst verdrahtet (koexistiert mit Gize)
        enablePicking: false, // Pick wird hier selbst verdrahtet (Gize-tauglich)
      });
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL-Initialisierung fehlgeschlagen');
      return;
    }
    viewerRef.current = viewer;
    clipIndexRef.current = new Map(session.document.clips.map((c, i) => [c.uuid, i]));

    if (session.activeClipId) {
      const idx = clipIndexRef.current.get(session.activeClipId);
      if (idx !== undefined) viewer.setClip(idx);
    }
    viewer.resize();
    // E2E-/Debug-Hook (nur fuer Browser-Tests): WebGL-Status + Gize-Bildschirmanker.
    {
      const w = window as unknown as Record<string, unknown>;
      w.__moodlabViewport = {
        webglOk: () => (viewer.modelScene?.root?.children?.length ?? 0) > 0,
        gizmoScreen: (): { x: number; y: number } | null => {
          const c = canvasRef.current;
          const g = gizmoRef.current;
          if (!c || !g || !g.object) return null;
          const p = new THREE.Vector3();
          g.object.getWorldPosition(p);
          p.project(viewer.camera);
          const rect = c.getBoundingClientRect();
          return {
            x: rect.left + (p.x * 0.5 + 0.5) * rect.width,
            y: rect.top + (-p.y * 0.5 + 0.5) * rect.height,
          };
        },
      };
    }
    fpsRef.current = { frames: 0, last: performance.now() };

    // rAF-Loop: aktive Animation + Playhead aus der EINEN Session in den Viewer spiegeln.
    let raf = 0;
    let lastClip: string | null = session.activeClipId;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (viewerRef.current !== viewer) return;
      const clipUuid = session.activeClipId;
      if (clipUuid && clipUuid !== lastClip) {
        const idx = clipIndexRef.current.get(clipUuid);
        if (idx !== undefined) viewer.setClip(idx);
        lastClip = clipUuid;
      }
      // Pose spiegeln; waehrend eines Gize-Drags ausgesetzt (sonst fuechtets der Loop).
      if (!gizmoDraggingRef.current) {
        viewer.setTime(session.playhead);
      }
      // Ehrliche FPS-Messung (2x/s).
      fpsRef.current.frames += 1;
      const now = performance.now();
      const dt = now - fpsRef.current.last;
      if (dt >= 500) {
        setFps(Math.round((fpsRef.current.frames / dt) * 1000));
        fpsRef.current.frames = 0;
        fpsRef.current.last = now;
      }
    };
    raf = requestAnimationFrame(loop);

    // Orbit + Picking (eigene Handler).
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const cam = viewer.getCameraState();
      orbitStartRef.current = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* optional */
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const start = orbitStartRef.current;
      if (!start || gizmoDraggingRef.current) return;
      const yaw = start.yaw - (e.clientX - start.x) * YAW_SPEED;
      const pitch = clamp(start.pitch + (e.clientY - start.y) * PITCH_SPEED, -PITCH_LIMIT, PITCH_LIMIT);
      viewer.setCameraState({ yaw, pitch });
    };
    const onPointerUp = (e: PointerEvent) => {
      const start = orbitStartRef.current;
      orbitStartRef.current = null;
      if (!start) return;
      // War es ein Gize-Druck? -> keinen Pick loesen.
      if (gizmoTouchedRef.current) {
        gizmoTouchedRef.current = false;
        return;
      }
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (dx * dx + dy * dy > CLICK_MAX_SQ) return; // Orbit-Druck
      const sel = viewer.pickAt(e.clientX, e.clientY);
      if (sel) {
        onSelectBoneRef.current(elementToBone.get(sel.elementUuid) ?? null);
      } else {
        onSelectBoneRef.current(null);
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cam = viewer.getCameraState();
      const dist = clamp(cam.dist * (1 + e.deltaY * WHEEL_ZOOM), DIST_MIN, DIST_MAX);
      viewer.setCameraState({ dist });
    };
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      viewer.resize();
    });
    if (container) ro.observe(container);

    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      ro.disconnect();
      viewer.dispose();
      if (viewerRef.current === viewer) viewerRef.current = null;
    };
    // clipSignature triggert Neu-Anlage, wenn sich der Clip-Satz aendert.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, clipSignature, session]);

  // --- Effect 2: Transform-Gizmo am gewaehlten Bone ---------------------------------
  useEffect(() => {
    const viewer = viewerRef.current;
    const canvas = canvasRef.current;
    // Altes Gize loeschen.
    if (gizmoRef.current && viewer) {
      viewer.scene.remove(gizmoRef.current.getHelper());
      gizmoRef.current.dispose();
      gizmoRef.current = null;
    }
    if (!viewer || !canvas || !selectedBoneUuid) return;
    const group = viewer.modelScene.groupObjs[selectedBoneUuid];
    const rest = viewer.modelScene.boneRest[selectedBoneUuid];
    if (!group) return;

    const mode = transformMode === 'rotation' ? 'rotate' : transformMode === 'position' ? 'translate' : 'scale';
    const controls = new TransformControls(viewer.camera, canvas);
    controls.setMode(mode);
    controls.attach(group);

    let dragBefore: Vec3 | null = null;
    const onDragging = (ev: { value: unknown }) => {
      const dragging = ev.value === true;
      gizmoDraggingRef.current = dragging;
      if (dragging) {
        gizmoTouchedRef.current = true;
        dragBefore = readChannelDelta(group, rest, transformModeRef.current);
      } else {
        const after = readChannelDelta(group, rest, transformModeRef.current);
        if (vecChanged(dragBefore, after)) {
          const res = session.upsertKeyframeAt(selectedBoneUuid, transformModeRef.current, session.playhead, after);
          if (res.ok) onVisualEditRef.current(res.message);
        }
        // Pose erneut spiegeln, damit die neue Keyframe-Werte exakt im Viewport landen.
        viewer.setTime(session.playhead);
      }
    };
    controls.addEventListener('dragging-changed', onDragging);
    viewer.scene.add(controls.getHelper());
    viewer.render();
    gizmoRef.current = controls;

    return () => {
      controls.removeEventListener('dragging-changed', onDragging);
      viewer.scene.remove(controls.getHelper());
      controls.dispose();
      if (gizmoRef.current === controls) gizmoRef.current = null;
      gizmoDraggingRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBoneUuid, transformMode, clipSignature, session]);

  return (
    <div className="ml-viewport" ref={containerRef} data-test="viewport">
      <div className="ml-viewport__frame">
        <canvas ref={canvasRef} className="ml-viewport__canvas" data-test="viewport-canvas" aria-label="3D-Viewport" />
        <div className="ml-viewport__hud ml-viewport__hud--tl">
          <span className="ml-viewport__fps" data-test="viewport-fps">
            {fps} fps
          </span>
          {boneName && (
            <span className="ml-viewport__sel" data-test="viewport-selected">
              {boneName}
            </span>
          )}
        </div>
        {webglError && (
          <div className="ml-viewport__error" data-test="viewport-error">
            {webglError}
          </div>
        )}
      </div>
      {selectedBoneUuid && (
        <div className="ml-viewport__modes" role="group" aria-label="Transform-Kanal">
          {MODES.map((m) => (
            <button
              key={m.channel}
              type="button"
              className={`ml-viewport__mode${transformMode === m.channel ? ' is-active' : ''}`}
              data-test={m.test}
              aria-pressed={transformMode === m.channel}
              onClick={() => setTransformMode(m.channel)}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
