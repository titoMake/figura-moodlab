/**
 * Figura-MoodLab Animations-Editor (BLOCKER 03).
 *
 * Echte Bearbeitung: Animationen anlegen/umbenennen/duplizieren/loeschen,
 * Dauer+Loop, Keyframes (anlegen/loeschen/verschieben per Drag&Drop),
 * Mehrfachauswahl, Kopieren/Einfuegen, X/Y/Z-Werte je Kanal, Interpolation,
 * Timeline-Zoom+Snapping, Playhead+Scrubbing, Play/Pause+Tempo, Undo/Redo,
 * Auto-Keyframes und Tastenkuerzel.
 *
 * Saemtliche inhaltliche Operationen laufen ueber `EditorSession`, die sie
 * ausschliesslich ueber `@moodlab/animation-core` (AnimationHistory,
 * EditOperation, evaluateAt, createClip) ausfuehrt. Diese Komponente rendert
 * nur Zustand und bindet DOM-Events.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { AnimationDocument, Channel, Interpolation, LoopMode, Vec3 } from '@moodlab/animation-core';
import { serializeBbmodel, type ParsedBbmodel } from '@moodlab/figura-format';
import { Button, ButtonLink } from './Button';
import { Icon } from './Icon';
import { ClipPosePanel } from './PosePreview';
import { TextField } from './TextField';
import {
  KEYBOARD_SHORTCUTS,
  buildClipExport,
  buildProjectExport,
  matchShortcut,
  type BoneInfo,
  type KeyframeRef,
} from '../lib/editorModel';
import { EditorSession, ZOOM_MAX, ZOOM_MIN } from '../lib/editorSession';
import { effectiveTimelineScale, renderedSpanPx, timeToTrackX, trackXToTime, TRACK_LABEL_W } from '../lib/timelineGeometry';
import { parseKeyframeNumber } from '../lib/numberInput';
import { downloadTextFile } from '../lib/download';
import { Viewport3D } from './Viewport3D';
import { ModelHierarchy } from './ModelHierarchy';
import { getDemoModel, buildElementToBoneMap } from '../lib/demoModel';

const CHANNELS_UI: readonly Channel[] = ['rotation', 'position', 'scale'];
const RATES: readonly number[] = [0.25, 0.5, 1, 1.5, 2];

function seconds(value: number): string {
  return value.toFixed(3).replace('.', ',');
}

function vecLine(v: Vec3 | undefined): string {
  return v ? `${v.x}, ${v.y}, ${v.z}` : '–';
}

interface DragState {
  startX: number;
  anchorTime: number;
  moved: boolean;
}

export interface AnimationEditorProps {
  document: AnimationDocument;
  model?: ParsedBbmodel;
  bones?: BoneInfo[];
  activeClipId?: string;
  title: string;
  subtitle?: string;
  backTo?: string;
  backLabel?: string;
  /** Optionaler Hook: meldet das aktuelle Dokument nach jeder Aenderung (fuer Autosave). */
  onDocumentChange?: (document: AnimationDocument) => void;
}

export function AnimationEditor({ document: initialDocument, model, bones, activeClipId, title, subtitle, backTo = '/library', backLabel = 'Zur Bibliothek', onDocumentChange }: AnimationEditorProps) {
  const [session] = useState(() => new EditorSession(initialDocument, { bones, activeClipId }));
  useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);

  const clip = session.clip;
  const selection = session.selectedRefs();
  const selectionKeys = useMemo(() => new Set(selection.map((r) => r.keyframeUuid)), [selection]);
  const selId = selection.map((r) => r.keyframeUuid).join('|');

  const [activeChannel, setActiveChannel] = useState<Channel>('rotation');
  const [boneFocus, setBoneFocus] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [confirmClipDelete, setConfirmClipDelete] = useState(false);
  const [newName, setNewName] = useState('Neue Animation');
  const [newLength, setNewLength] = useState('1');
  const [newLoop, setNewLoop] = useState<LoopMode>('loop');
  const [renameDraft, setRenameDraft] = useState<string | null>(null);
  const [axisDraft, setAxisDraft] = useState<Partial<Record<'x' | 'y' | 'z', string>>>({});
  const [timeDraft, setTimeDraft] = useState<string | null>(null);
  /** Ablehnung einer Zahleneingabe — haengt an EINZELNEM Feld (REV-017). */
  const [fieldError, setFieldError] = useState<{ field: 'x' | 'y' | 'z' | 'time'; message: string } | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const dragRef = useRef<DragState | null>(null);
  const laneRef = useRef<HTMLDivElement | null>(null);
  /** Erste Lane = Zeit-Ursprung fuer alle Zeit<->Pixel-Umrechnungen (REV-016). */
  const laneAnchorRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  /** Sichtbare Spurbreite und gemessener Label-Versatz (live aus dem DOM). */
  const [trackWidth, setTrackWidth] = useState(0);
  const [laneOffset, setLaneOffset] = useState(TRACK_LABEL_W);

  const focusedBone = boneFocus || session.bones[0]?.uuid || '';

  /* ---------------- 3D-Viewport (BLOCKER 04) ---------------- */
  /** Bone, den das Transform-Gizmo im Viewport anspricht (aus Hierarchie/Pick). */
  const [selectedBoneUuid, setSelectedBoneUuid] = useState<string | null>(null);
  /** Letzte visuell editierte Keyframe (Feedback + Autosave). */
  const [visualEditMessage, setVisualEditMessage] = useState<string | null>(null);
  const demoModel = useMemo(() => model ?? getDemoModel(), [model]);
  const elementToBone = useMemo(() => buildElementToBoneMap(demoModel.model), [demoModel]);
  const handleVisualEdit = useCallback(
    (message: string) => {
      setVisualEditMessage(message);
      onDocumentChange?.(session.document);
    },
    [onDocumentChange, session],
  );

  /* ---------------- Laufzeit (Wiedergabe ueber rAF) ---------------- */
  useEffect(() => {
    if (!session.playing) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.25);
      last = now;
      session.tick(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [session, session.playing]);

  /* ---------------- Tastenkuerzel ---------------- */
  const run = useCallback(
    (fn: () => void) => {
      setError(null);
      try {
        fn();
        onDocumentChange?.(session.document);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [onDocumentChange, session],
  );

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      const action = matchShortcut(event);
      if (!action) return;
      event.preventDefault();
      run(() => {
        switch (action) {
          case 'toggle-play':
            session.togglePlay();
            break;
          case 'toggle-autokey': {
            session.autoKey = !session.autoKey;
            session.setStatus(session.autoKey ? 'Auto-Key ein — Wert-Aenderungen erzeugen Keyframes.' : 'Auto-Key aus.');
            break;
          }
          case 'insert-keyframe':
            session.addKeyframeAt(focusedBone, activeChannel, session.playhead);
            break;
          case 'delete':
            session.deleteSelection();
            break;
          case 'copy':
            session.copySelection();
            break;
          case 'cut':
            session.cutSelection();
            break;
          case 'paste':
            session.paste();
            break;
          case 'duplicate':
            session.duplicateSelection();
            break;
          case 'undo':
            session.undo();
            break;
          case 'redo':
            session.redo();
            break;
          case 'select-all':
            session.selectAll();
            break;
          case 'frame-back':
            session.stepFrame(-1);
            break;
          case 'frame-forward':
            session.stepFrame(1);
            break;
          case 'nudge-back':
            session.moveSelectedBy(-session.snapStepFor(session.clip));
            break;
          case 'nudge-forward':
            session.moveSelectedBy(session.snapStepFor(session.clip));
            break;
          case 'goto-start':
            session.seek(0);
            break;
          case 'goto-end':
            session.seek(session.clip?.length ?? 0);
            break;
          case 'zoom-in':
            session.setZoom(session.zoom * 1.25);
            break;
          case 'zoom-out':
            session.setZoom(session.zoom / 1.25);
            break;
        }
      });
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, run, focusedBone, activeChannel]);

  /* ---------------- Timeline-Geometrie ---------------- */
  const duration = clip && clip.length > 0 ? clip.length : 1;
  const scale = effectiveTimelineScale(session.zoom, duration, trackWidth);
  const widthPx = laneOffset + renderedSpanPx(duration, scale);

  /**
   * Spur-Masse live nachfuehren (REV-016): die effektive Skala und der
   * Label-Versatz MUESSEN mit dem gerenderten DOM uebereinstimmen, sonst
   * landen Klicks neben dem darstellbaren Zeitbereich und clippen stumm
   * auf das Clip-Ende.
   */
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll || typeof ResizeObserver === 'undefined') return;
    const measure = (): void => {
      const anchor = laneAnchorRef.current;
      const rows = laneRef.current;
      let offset = TRACK_LABEL_W;
      if (anchor && rows) {
        const measured = anchor.getBoundingClientRect().left - rows.getBoundingClientRect().left;
        if (Number.isFinite(measured) && measured > 0) offset = measured;
      }
      setLaneOffset(offset);
      setTrackWidth(Math.max(scroll.clientWidth - offset, 1));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroll);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip?.uuid]);

  const timeAtClientX = useCallback(
    (clientX: number): number => {
      const anchor = laneAnchorRef.current ?? laneRef.current;
      const rows = laneRef.current;
      if (!anchor) return 0;
      const rect = anchor.getBoundingClientRect();
      const origin = anchor === rows ? rect.left + laneOffset : rect.left;
      return trackXToTime(clientX - origin, scale);
    },
    [scale, laneOffset, session],
  );

  function onLanePointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    if (event.button !== 0) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* synthetische/abgebrochene Pointer duerfen das Scrubbing nicht stoppen */
    }
    run(() => session.scrub(timeAtClientX(event.clientX)));
  }

  function onLanePointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    if (event.buttons !== 1 || dragRef.current) return;
    const pType = (event as { pointerType?: string }).pointerType ?? 'mouse';
    if (event.currentTarget.hasPointerCapture?.(event.pointerId) !== true && pType !== '') return;
    run(() => session.scrub(timeAtClientX(event.clientX)));
  }

  /* ---------------- Keyframe-Drag&Drop ---------------- */
  function onMarkerPointerDown(event: ReactPointerEvent<HTMLButtonElement>, ref: KeyframeRef, kfTime: number): void {
    event.stopPropagation();
    const isMacMeta = event.ctrlKey || event.metaKey;
    run(() => {
      if (isMacMeta) session.select(ref, 'toggle');
      else if (event.shiftKey) session.select(ref, 'add');
      else if (!selectionKeys.has(ref.keyframeUuid)) session.select(ref, 'replace');
    });
    dragRef.current = { startX: event.clientX, anchorTime: kfTime, moved: false };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* synthetische Pointer: Drag laeuft ueber die Events, nicht ueber Capture */
    }
  }

  function onMarkerPointerMove(event: ReactPointerEvent<HTMLButtonElement>): void {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 3) {
      drag.moved = true;
    }
    if (drag.moved) setDragOffset(dx / session.zoom);
  }

  function onMarkerPointerUp(event: ReactPointerEvent<HTMLButtonElement>): void {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragOffset(0);
    if (!drag) return;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      /* siehe setPointerCapture */
    }
    if (!drag.moved) return;
    const dx = event.clientX - drag.startX;
    const target = session.snap(drag.anchorTime + dx / session.zoom, session.clip);
    run(() => session.moveSelectedBy(target - drag.anchorTime));
  }

  function onLaneDoubleClick(event: ReactMouseEvent<HTMLDivElement>): void {
    const t = session.snap(timeAtClientX(event.clientX), session.clip);
    run(() => session.addKeyframeAt(focusedBone, activeChannel, t));
  }

  /* ---------------- Inspector-Eingaben ---------------- */
  const firstSelected = useMemo(() => {
    if (!clip || selection.length === 0) return null;
    const ref = selection[0]!;
    const kf = clip.animators[ref.boneUuid]?.keyframes.find((k) => k.uuid === ref.keyframeUuid) ?? null;
    return kf ? { ref, kf } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip, selId]);

  useEffect(() => {
    setAxisDraft({});
    setTimeDraft(null);
    setFieldError(null);
    setConfirmClipDelete(false);
  }, [selId, clip?.uuid]);

  /**
   * Achsenwert aus dem Inspector (REV-017): leere/ueberlaufende Eingaben
   * werden MIT Fehlermeldung am Feld abgelehnt — `Number('') === 0` coerced
   * hier NICHT mehr still auf 0; die bestehenden Keyframe-Daten bleiben
   * unangetastet (kein setValueForSelection-Aufruf bei Ablehnung).
   */
  function commitAxis(axis: 'x' | 'y' | 'z', raw: string): void {
    const parsed = parseKeyframeNumber(raw, { label: `Wert ${raw.trim() === '' ? '(leer)' : raw}` });
    if (!parsed.ok) {
      setFieldError({ field: axis, message: parsed.error });
      setAxisDraft((draft) => {
        const next = { ...draft };
        delete next[axis];
        return next;
      });
      return;
    }
    setFieldError(null);
    run(() => session.setValueForSelection(axis, parsed.value, { boneUuid: focusedBone, channel: activeChannel }));
    setAxisDraft((draft) => {
      const next = { ...draft };
      delete next[axis];
      return next;
    });
  }

  /** Keyframe-Zeit — dieselbe harte Validierung wie die Achsenwerte (REV-017). */
  function commitTime(raw: string): void {
    const parsed = parseKeyframeNumber(raw, { label: `Zeit ${raw.trim() === '' ? '(leer)' : raw}`, min: 0, max: clip?.length ?? 0 });
    if (!parsed.ok) {
      setFieldError({ field: 'time', message: parsed.error });
      setTimeDraft(null);
      return;
    }
    setFieldError(null);
    if (firstSelected) {
      run(() => session.moveSelectedBy(parsed.value - firstSelected.kf.time));
    }
    setTimeDraft(null);
  }

  function commitRename(raw: string): void {
    if (!clip) return;
    run(() => session.renameAnimation(clip.uuid, raw));
    setRenameDraft(null);
  }

  const axisValue = (axis: 'x' | 'y' | 'z'): string => {
    const draft = axisDraft[axis];
    if (draft !== undefined) return draft;
    const point = firstSelected?.kf.data_points[0];
    return point ? String(point[axis]) : '';
  };

  const exportClip = (): void => {
    if (!clip) return;
    downloadTextFile(`${clip.name}.animation.json`, buildClipExport(clip));
    session.setStatus(`${clip.name}.animation.json heruntergeladen.`);
  };

  const exportModel = (): void => {
    if (!model) return;
    run(() => {
      const current = session.document;
      const ids = new Set(current.clips.map((c) => c.uuid));
      const raw = structuredClone(model.raw);
      if (Array.isArray(raw['animations'])) {
        raw['animations'] = raw['animations'].filter((a) =>
          a !== null && typeof a === 'object' && !Array.isArray(a) &&
          typeof a['uuid'] === 'string' && ids.has(a['uuid']));
      }
      const result = serializeBbmodel(current, raw);
      // The shared serializer preserves original UUIDs; give new clips their IDs too.
      if (Array.isArray(result.json['animations'])) {
        const byName = new Map(current.clips.map((c) => [c.name, c.uuid]));
        for (const a of result.json['animations']) {
          if (a !== null && typeof a === 'object' && !Array.isArray(a) && typeof a['name'] === 'string') {
            a['uuid'] = byName.get(a['name']) ?? a['uuid'] ?? '';
          }
        }
      }
      downloadTextFile('MoodLab-avatar.bbmodel', JSON.stringify(result.json, null, 2));
      session.setStatus('Modell inklusive Animationen exportiert.');
    });
  };

  const exportProject = (): void => {
    downloadTextFile(`${title}.moodlab.json`, buildProjectExport(session.document.clips, title, model));
    session.setStatus(`${title}.moodlab.json heruntergeladen.`);
  };

  /* ---------------- Render ---------------- */
  if (!session.document.clips.length) {
    return (
      <div className="ml-page">
        <header className="ml-page-head">
          <p className="ml-eyebrow">Editor</p>
          <h1 className="ml-page-title">{title}</h1>
          <p className="ml-subtle">Keine Animation im Dokument — lege links die erste Animation an.</p>
        </header>
      </div>
    );
  }
  if (!clip) {
    return (
      <div className="ml-page">
        <header className="ml-page-head">
          <p className="ml-eyebrow">Editor</p>
          <h1 className="ml-page-title">{title}</h1>
          <p className="ml-subtle">Keine Animation aktiv — waehle links eine der Animationen aus.</p>
        </header>
      </div>
    );
  }

  const rows = Object.entries(clip.animators)
    .filter(([, animator]) => animator.keyframes.length > 0)
    .sort((a, b) => a[1].name.localeCompare(b[1].name));

  return (
    <div className="ml-page ml-editor">
      <header className="ml-page-head">
        <p className="ml-eyebrow">Animations-Editor{subtitle ? ` · ${subtitle}` : ''}</p>
        <div className="ml-page-head__row">
          <h1 className="ml-page-title ml-mono">{title}</h1>
          <span className="ml-badge ml-badge--accent ml-badge--mono">{clip.loop}</span>
          <span className="ml-badge ml-badge--mono">{seconds(clip.length)} s</span>
          <span className="ml-badge ml-badge--mono">
            {Object.values(clip.animators).reduce((n, a) => n + a.keyframes.length, 0)} Keyframes
          </span>
        </div>
        <p className="ml-subtle">
          Modell auswählen, Pose bearbeiten und Keyframes auf der Timeline setzen.
        </p>
      </header>

      {error ? (
        <div className="ml-note" role="alert">
          <span className="ml-note__icon">
            <Icon name="alert" />
          </span>
          <div className="ml-note__body">
            <strong>Aktion nicht ausgefuehrt</strong>
            <span>{error}</span>
          </div>
        </div>
      ) : null}

      <div className="ml-editor__grid">
        {/* -------- Linke Spalte: Animationen + Transport -------- */}
        <aside className="ml-editor__side">
          <ModelHierarchy
            parsed={demoModel}
            selectedBoneUuid={selectedBoneUuid}
            onSelectBone={setSelectedBoneUuid}
          />

          <section className="ml-card ml-card--quiet" aria-label="Animationen">
            <h3 className="ml-card__title">Animationen ({session.document.clips.length})</h3>
            <div className="ml-animlist">
              {session.document.clips.map((c) => (
                <button
                  key={c.uuid}
                  type="button"
                  className="ml-animlist__item"
                  aria-current={c.uuid === clip.uuid}
                  onClick={() => run(() => session.setActiveClip(c.uuid))}
                >
                  <span className="ml-mono">{c.name}</span>
                  <span className="ml-muted">{Object.values(c.animators).reduce((n, a) => n + a.keyframes.length, 0)} kf</span>
                </button>
              ))}
            </div>
            <div className="ml-editor__col">
              <TextField
                label="Neue Animation"
                value={newName}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setNewName(e.target.value)}
              />
              <div className="ml-editor__row">
                <TextField
                  label="Dauer (s)"
                  type="number"
                  min={0.042}
                  step={0.25}
                  value={newLength}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setNewLength(e.target.value)}
                />
                <label className="ml-field">
                  <span className="ml-field__label">Loop</span>
                  <select
                    className="ml-field__input"
                    value={newLoop}
                    onChange={(e: ChangeEvent<HTMLSelectElement>) => setNewLoop(e.target.value as LoopMode)}
                  >
                    <option value="loop">loop</option>
                    <option value="once">once</option>
                    <option value="hold">hold</option>
                  </select>
                </label>
              </div>
              <Button
                variant="secondary"
                size="sm"
                icon="plus"
                onClick={() =>
                  run(() =>
                    session.createAnimation({
                      name: newName,
                      length: Number(newLength.replace(',', '.')),
                      loop: newLoop,
                    }),
                  )
                }
              >
                Animation anlegen
              </Button>
              <div className="ml-editor__row">
                <Button variant="quiet" size="sm" icon="copy" onClick={() => run(() => session.duplicateAnimation(clip.uuid))}>
                  Duplizieren
                </Button>
                {confirmClipDelete ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="trash"
                    onClick={() => {
                      run(() => session.deleteAnimation(clip.uuid));
                      setConfirmClipDelete(false);
                    }}
                  >
                    Wirklich loeschen?
                  </Button>
                ) : (
                  <Button variant="quiet" size="sm" icon="trash" onClick={() => setConfirmClipDelete(true)}>
                    Loeschen
                  </Button>
                )}
              </div>
            </div>
          </section>

          <section className="ml-card ml-card--quiet" aria-label="Wiedergabe">
            <h3 className="ml-card__title">Wiedergabe</h3>
            <div className="ml-transport">
              <Button
                variant="primary"
                size="sm"
                icon={session.playing ? 'pause' : 'play'}
                onClick={() => run(() => session.togglePlay())}
                aria-pressed={session.playing}
              >
                {session.playing ? 'Pause' : 'Play'}
              </Button>
              <Button variant="quiet" size="sm" onClick={() => run(() => session.stepFrame(-1))} title="Ein Bild zurueck">
                ◀
              </Button>
              <Button variant="quiet" size="sm" onClick={() => run(() => session.stepFrame(1))} title="Ein Bild vor">
                ▶
              </Button>
              <label className="ml-field">
                <span className="ml-field__label">Tempo</span>
                <select
                  className="ml-field__input"
                  value={String(session.rate)}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => run(() => session.setRate(Number(e.target.value)))}
                >
                  {RATES.map((rate) => (
                    <option key={rate} value={String(rate)}>
                      {rate}×
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="ml-transport">
              <span className="ml-mono ml-transport__time">
                {seconds(session.playhead)} / {seconds(clip.length)} s
              </span>
            </div>
            <div className="ml-editor__row">
              <TextField
                label="Dauer (s)"
                type="number"
                min={0.042}
                step={0.25}
                defaultValue={String(clip.length)}
                key={`dur-${clip.uuid}-${clip.length}`}
                onBlur={(e) => run(() => session.setAnimationDuration(Number(e.target.value.replace(',', '.'))))}
              />
              <label className="ml-field">
                <span className="ml-field__label">Loop-Modus</span>
                <select
                  className="ml-field__input"
                  value={clip.loop}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                    run(() => session.setAnimationLoop(e.target.value as LoopMode))
                  }
                >
                  <option value="loop">loop</option>
                  <option value="once">once</option>
                  <option value="hold">hold</option>
                </select>
              </label>
            </div>
          </section>

          <section className="ml-card ml-card--quiet" aria-label="Timeline-Einstellungen">
            <h3 className="ml-card__title">Timeline</h3>
            <div className="ml-editor__col">
              <label className="ml-field">
                <span className="ml-field__label">
                  Zoom ({Math.round(scale)} px/s{scale > session.zoom ? ', fuer kurze Clips angepasst' : ''})
                </span>
                <input
                  type="range"
                  min={ZOOM_MIN}
                  max={ZOOM_MAX}
                  step={12}
                  value={session.zoom}
                  onChange={(e) => run(() => session.setZoom(Number(e.target.value)))}
                  aria-label="Timeline-Zoom"
                />
              </label>
              <div className="ml-editor__row">
                <Button
                  variant={session.snapEnabled ? 'secondary' : 'quiet'}
                  size="sm"
                  aria-pressed={session.snapEnabled}
                  onClick={() => run(() => session.toggleSnap())}
                >
                  Snapping {session.snapEnabled ? 'an' : 'aus'}
                </Button>
                <span className="ml-muted ml-mono">Raster {seconds(session.snapStepFor(clip))} s</span>
              </div>
              <div className="ml-editor__row">
                <Button
                  variant={session.autoKey ? 'primary' : 'quiet'}
                  size="sm"
                  icon="bolt"
                  aria-pressed={session.autoKey}
                  title="Auto-Keyframes (Taste K)"
                  onClick={() => {
                    session.autoKey = !session.autoKey;
                    session.seek(session.playhead);
                  }}
                >
                  Auto-Key {session.autoKey ? 'an' : 'aus'}
                </Button>
              </div>
              <div className="ml-editor__row">
                <Button
                  variant="quiet"
                  size="sm"
                  icon="undo"
                  disabled={!session.canUndo}
                  onClick={() => run(() => session.undo())}
                >
                  Undo
                </Button>
                <Button
                  variant="quiet"
                  size="sm"
                  icon="redo"
                  disabled={!session.canRedo}
                  onClick={() => run(() => session.redo())}
                >
                  Redo
                </Button>
              </div>
            </div>
          </section>
        </aside>

        {/* -------- Rechte Spalte: Timeline + Inspector -------- */}
        <div className="ml-editor__main">
          <div className="ml-editor__viewport-block">
            <Viewport3D
              session={session}
              parsed={demoModel}
              elementToBone={elementToBone}
              selectedBoneUuid={selectedBoneUuid}
              onSelectBone={setSelectedBoneUuid}
              onVisualEdit={handleVisualEdit}
            />
            {visualEditMessage && (
              <p className="ml-viewport__status" data-test="viewport-status" role="status">
                {visualEditMessage}
              </p>
            )}
          </div>
          <section className="ml-card ml-card--quiet" aria-label="Keyframe-Timeline">
            <h3 className="ml-card__title">
              Timeline · <span className="ml-mono">{clip.name}</span>
            </h3>
            <div className="ml-etimeline">
              <div className="ml-etimeline__scroll" ref={scrollRef}>
                <div className="ml-etimeline__inner" style={{ width: `${widthPx}px` }}>
                  <div
                    className="ml-etimeline__ruler"
                    onPointerDown={(e) => {
                      try {
                        (e.currentTarget as Element).setPointerCapture(e.pointerId);
                      } catch {
                        /* synthetische/abgebrochene Pointer duerfen das Scrubbing nicht stoppen */
                      }
                      run(() => session.scrub(timeAtClientX(e.clientX)));
                    }}
                    onPointerMove={(e) => {
                      if (e.buttons === 1) run(() => session.scrub(timeAtClientX(e.clientX)));
                    }}
                  >
                    {Array.from({ length: Math.floor(duration * 4) + 1 }, (_, i) => {
                      const t = i / 4;
                      return (
                        <span key={i} className="ml-etimeline__tick" style={{ left: `${laneOffset + timeToTrackX(t, scale)}px` }}>
                          {i % 4 === 0 ? <b>{seconds(t)}s</b> : null}
                        </span>
                      );
                    })}
                  </div>
                  <div
                    className="ml-etimeline__rows"
                    ref={laneRef}
                    onPointerDown={onLanePointerDown}
                    onPointerMove={onLanePointerMove}
                    onDoubleClick={onLaneDoubleClick}
                  >
                    {rows.map(([boneUuid, animator], rowIndex) => (
                      <div className="ml-etimeline__row" key={boneUuid}>
                        <span className="ml-etimeline__bone" title={animator.name}>
                          {animator.name}
                        </span>
                        <div className="ml-etimeline__lane" ref={rowIndex === 0 ? laneAnchorRef : undefined}>
                          {animator.keyframes.map((kf) => {
                            const ref: KeyframeRef = { boneUuid, keyframeUuid: kf.uuid };
                            const selected = selectionKeys.has(kf.uuid);
                            const left = (kf.time + (selected ? dragOffset : 0)) * scale;
                            return (
                              <button
                                key={kf.uuid}
                                type="button"
                                className="ml-etimeline__kf"
                                data-channel={kf.channel}
                                aria-pressed={selected}
                                style={{ left: `${left}px` }}
                                title={`${animator.name} · ${kf.channel} · t=${seconds(kf.time)} · ${kf.interpolation} · ${vecLine(kf.data_points[0])}`}
                                onPointerDown={(e) => onMarkerPointerDown(e, ref, kf.time)}
                                onPointerMove={onMarkerPointerMove}
                                onPointerUp={onMarkerPointerUp}
                                onClick={(e) => {
                                  e.preventDefault();
                                }}
                              >
                                <span className="ml-visually-hidden">
                                  {animator.name} {kf.channel} bei {seconds(kf.time)} Sekunden
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                    <div className="ml-etimeline__playhead" style={{ left: `${laneOffset + session.playhead * scale}px` }} aria-hidden>
                      <span className="ml-etimeline__playhead-cap">{seconds(session.playhead)}s</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="ml-timeline__legend">
              <span>
                <i data-channel="rotation" /> Rotation
              </span>
              <span>
                <i data-channel="position" /> Position
              </span>
              <span>
                <i data-channel="scale" /> Scale
              </span>
              <span>
                {rows.length} animierte Bones · Doppelklick in die Spur: Keyframe am Playhead/Zeitpunkt ·
                Ziehen verschiebt (mit Snapping)
              </span>
            </div>
          </section>

          <div className="ml-editor__properties">
            {/* -------- Inspector -------- */}
            <section className="ml-card ml-card--quiet ml-editor__inspector" aria-label="Keyframe-Inspector">
              <h3 className="ml-card__title">Eigenschaften</h3>
              <div className="ml-editor__col">
                <TextField
                  label="Animationsname"
                  value={renameDraft ?? clip.name}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setRenameDraft(e.target.value)}
                  onBlur={(e) => (renameDraft !== null ? commitRename(e.target.value) : undefined)}
                  onKeyDown={(e: ReactKeyboardEvent<HTMLInputElement>) => {
                    if (e.key === 'Enter') commitRename((e.target as HTMLInputElement).value);
                  }}
                  hint="Enter oder Feld verlassen speichert (Undo-faehig)"
                />
                <div className="ml-editor__row">
                  <label className="ml-field">
                    <span className="ml-field__label">Bone (fuer neue Keyframes)</span>
                    <select
                      className="ml-field__input"
                      value={focusedBone}
                      onChange={(e: ChangeEvent<HTMLSelectElement>) => setBoneFocus(e.target.value)}
                    >
                      {session.bones.map((bone) => (
                        <option key={bone.uuid} value={bone.uuid}>
                          {bone.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="ml-field">
                    <span className="ml-field__label">Kanal</span>
                    <div className="ml-segmented" role="tablist">
                      {CHANNELS_UI.map((channel) => (
                        <button
                          key={channel}
                          type="button"
                          role="tab"
                          className="ml-segmented__option"
                          aria-selected={activeChannel === channel}
                          onClick={() => setActiveChannel(channel)}
                        >
                          {channel}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="ml-editor__row">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="plus"
                    onClick={() => run(() => session.addKeyframeAt(focusedBone, activeChannel, session.playhead))}
                  >
                    Keyframe bei {seconds(session.playhead)} s
                  </Button>
                </div>

                {firstSelected ? (
                  <>
                    <div className="ml-editor__row">
                      <TextField
                        label="Zeit (s)"
                        type="number"
                        step={0.042}
                        value={timeDraft ?? String(firstSelected.kf.time)}
                        error={fieldError?.field === 'time' ? fieldError.message : undefined}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setTimeDraft(e.target.value)}
                        onBlur={(e) => (timeDraft !== null ? commitTime(e.target.value) : undefined)}
                        onKeyDown={(e: ReactKeyboardEvent<HTMLInputElement>) => {
                          if (e.key === 'Enter') commitTime((e.target as HTMLInputElement).value);
                        }}
                      />
                      <span className="ml-muted">
                        {firstSelected.kf.channel} · {selection.length} ausgewaehlt
                      </span>
                    </div>
                    <div className="ml-editor__row">
                      {(['x', 'y', 'z'] as const).map((axis) => (
                        <TextField
                          key={axis}
                          label={axis.toUpperCase()}
                          type="number"
                          step={0.5}
                          value={axisValue(axis)}
                          error={fieldError?.field === axis ? fieldError.message : undefined}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            setAxisDraft((draft) => ({ ...draft, [axis]: e.target.value }))
                          }
                          onBlur={(e) => commitAxis(axis, e.target.value)}
                          onKeyDown={(e: ReactKeyboardEvent<HTMLInputElement>) => {
                            if (e.key === 'Enter') commitAxis(axis, (e.target as HTMLInputElement).value);
                          }}
                        />
                      ))}
                    </div>
                    <div className="ml-field">
                      <span className="ml-field__label">Interpolation (Auswahl)</span>
                      <div className="ml-segmented">
                        {(['linear', 'catmullrom'] as Interpolation[]).map((ipol) => (
                          <button
                            key={ipol}
                            type="button"
                            className="ml-segmented__option"
                            aria-pressed={firstSelected.kf.interpolation === ipol}
                            onClick={() => run(() => session.setInterpolationForSelected(ipol))}
                          >
                            {ipol}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="ml-editor__row ml-editor__row--wrap">
                      <Button variant="quiet" size="sm" icon="copy" onClick={() => run(() => session.copySelection())}>
                        Kopieren
                      </Button>
                      <Button variant="quiet" size="sm" onClick={() => run(() => session.cutSelection())}>
                        Ausschneiden
                      </Button>
                      <Button variant="quiet" size="sm" onClick={() => run(() => session.paste())}>
                        Einfuegen
                      </Button>
                      <Button variant="quiet" size="sm" onClick={() => run(() => session.duplicateSelection())}>
                        Duplizieren
                      </Button>
                      <Button variant="ghost" size="sm" icon="trash" onClick={() => run(() => session.deleteSelection())}>
                        Auswahl loeschen
                      </Button>
                    </div>
                    <span className="ml-muted ml-mono">keyframe: {firstSelected.kf.uuid}</span>
                  </>
                ) : (
                  <p className="ml-muted">
                    Keine Auswahl — Keyframes in der Timeline anklicken (Shift/Strg+Klick fuer Mehrfachauswahl),
                    oder mit Auto-Key beim Bearbeiten automatisch anlegen.
                  </p>
                )}
              </div>
            </section>

            {/* -------- Pose-Vorschau (Zahlen, live) -------- */}
            <ClipPosePanel clip={clip} time={session.playhead} />
          </div>

          <section className="ml-card ml-card--quiet" aria-label="Status und Export">
            <div className="ml-editor__row ml-editor__row--wrap">
              <Button variant="primary" icon="download" onClick={exportClip}>
                Animation exportieren
              </Button>
              {model && <Button variant="primary" icon="download" onClick={exportModel}>Modell exportieren (.bbmodel)</Button>}
              <Button variant="secondary" icon="download" onClick={exportProject}>
                Projekt exportieren (.moodlab.json)
              </Button>
              <ButtonLink to={backTo} variant="quiet" iconAfter="chevron-right">
                {backLabel}
              </ButtonLink>
              <span role="status" className="ml-muted">
                {session.status}
              </span>
            </div>
            <details className="ml-shortcuts">
              <summary>Tastenkuerzel</summary>
              <ul>
                {KEYBOARD_SHORTCUTS.map((spec) => (
                  <li key={spec.combo}>
                    <span className="ml-mono">{spec.combo}</span>
                    <span>{spec.label}</span>
                  </li>
                ))}
              </ul>
            </details>
          </section>
        </div>
      </div>
    </div>
  );
}
