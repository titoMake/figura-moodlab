/**
 * Editor-Session der Web-App: haelt den Bearbeitungszustand (Dokument,
 * Auswahl, Playhead, Wiedergabe, Timeline-View) und fuehrt JEDE inhaltliche
 * Aenderung ueber `@moodlab/animation-core` aus:
 *  - Undo/Redo: `AnimationHistory` (Zustandsbilder, symmetrisch)
 *  - Keyframe-Bearbeitung: `EditOperation`s (`applyOperation` im Kern)
 *  - Auswertung/Vorschau: `evaluateAt` (Pose) bzw. `normalizeTime` (Loop)
 *  - Clip-Anlage: `createClip` (clip-ops des Kerns)
 *
 * Die Klasse ist DOM-frei und laeuft damit im node-Test; die React-Oberflaeche
 * abonnieren den Zustand ueber `subscribe`/`getSnapshot`.
 */
import {
  AnimationHistory,
  evaluateAt,
  normalizeTime,
  setDuration as validateDuration,
  type AnimationClip,
  type AnimationDocument,
  type Channel,
  type EditOperation,
  type Interpolation,
  type LoopMode,
  type Pose,
  type Vec3,
} from '@moodlab/animation-core';
import {
  allKeyframeRefs,
  buildClipboard,
  collectBones,
  keyframeAt,
  newClip,
  planPaste,
  snapTime,
  uniqueAnimationName,
  type BoneInfo,
  type KeyframeClipboard,
  type KeyframeRef,
} from './editorModel';

export const ZOOM_MIN = 24;
export const ZOOM_MAX = 600;
export const ZOOM_DEFAULT = 120;

export interface AddKeyframeResult {
  ok: boolean;
  ref?: KeyframeRef;
  message: string;
}

/** Ergebnis eines Einfuegevorgangs: ehrliche Aufschluesselung statt Summe. */
export interface PasteResult {
  inserted: number;
  replaced: number;
  skipped: number;
}

export class EditorSession {
  private history: AnimationHistory;
  private listeners = new Set<() => void>();
  private selection: KeyframeRef[] = [];
  private idCounter = 0;
  /** Merker: aktive Animation VOR der letzten Aenderung (Undo-Ziel) bzw. nach dem letzten Undo (Redo-Ziel). */
  private activeClipAroundOp: { before: string | null; redoHint: string | null } = { before: null, redoHint: null };

  readonly bones: BoneInfo[];
  activeClipId: string | null;
  playhead = 0;
  playing = false;
  /** Wiedergabetempo (1 = Echtzeit). */
  rate = 1;
  /** Auto-Keyframe: Wert-Aenderung am Playhead legt automatisch Keyframes an. */
  autoKey = false;
  zoom = ZOOM_DEFAULT;
  snapEnabled = true;
  clipboard: KeyframeClipboard | null = null;
  status = '';

  constructor(document: AnimationDocument, options: { bones?: BoneInfo[]; activeClipId?: string } = {}) {
    this.history = new AnimationHistory(document);
    this.bones = collectBones(document, options.bones ?? []);
    this.activeClipId = options.activeClipId ?? document.clips[0]?.uuid ?? null;
    if (this.clip) this.playhead = 0;
  }

  /* ---------------- Zustand/Abonnement ---------------- */

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): number => this.version;
  version = 0;

  private notify(): void {
    this.version += 1;
    for (const listener of [...this.listeners]) listener();
  }

  /** Statuszeile setzen und neu rendern (fuer Meldungen ausserhalb von Operationen). */
  setStatus(text: string): void {
    this.status = text;
    this.notify();
  }

  get document(): AnimationDocument {
    return this.history.document;
  }

  get clip(): AnimationClip | null {
    if (this.activeClipId === null) return null;
    return this.document.clips.find((c) => c.uuid === this.activeClipId) ?? null;
  }

  get canUndo(): boolean {
    return this.history.canUndo;
  }

  get canRedo(): boolean {
    return this.history.canRedo;
  }

  undo(): boolean {
    const after = this.activeClipId;
    const before = this.activeClipAroundOp.before;
    const done = this.history.undo();
    if (done) {
      this.activeClipAroundOp = { before: after, redoHint: after };
      if (before !== null && this.document.clips.some((c) => c.uuid === before)) {
        this.activeClipId = before;
      }
      this.ensureActiveClip();
    }
    this.pruneSelection();
    this.notify();
    return done;
  }

  redo(): boolean {
    const before = this.activeClipId;
    const after = this.activeClipAroundOp.redoHint;
    const done = this.history.redo();
    if (done) {
      this.activeClipAroundOp = { before, redoHint: null };
      if (after !== null && this.document.clips.some((c) => c.uuid === after)) {
        this.activeClipId = after;
      }
      this.ensureActiveClip();
    }
    this.pruneSelection();
    this.notify();
    return done;
  }

  /**
   * Haelt `activeClipId` gueltig: nach Undo/Redo kann die aktive Animation
   * verschwunden sein (z.B. Rueckgaengig von "Animation anlegen"). Dann auf
   * die erste Animation fallen — nie in einen leeren Zustand geraten, obwohl
   * das Dokument Clips hat.
   */
  private ensureActiveClip(): void {
    const exists = this.activeClipId !== null && this.document.clips.some((c) => c.uuid === this.activeClipId);
    if (exists) return;
    this.activeClipId = this.document.clips[0]?.uuid ?? null;
    this.playhead = 0;
    this.playing = false;
  }

  /* ---------------- Animationen (Clips) ---------------- */

  createAnimation(input: { name: string; length?: number; loop?: LoopMode; snapping?: number }): string {
    const name = input.name.trim();
    const clip = newClip({
      name,
      length: input.length && input.length > 0 ? input.length : 1,
      loop: input.loop ?? 'loop',
      uuid: this.nextId('clip'),
      snapping: input.snapping ?? 24,
    });
    this.execute({ type: 'addClip', clip });
    this.setActiveClip(clip.uuid);
    return clip.uuid;
  }

  renameAnimation(clipId: string, name: string): void {
    const trimmed = name.trim();
    if (trimmed === '') throw new Error('[MoodLab] Animationsname darf nicht leer sein.');
    this.execute({ type: 'renameClip', clipId, name: trimmed });
  }

  duplicateAnimation(clipId: string): string {
    const source = this.requireClip(clipId);
    const newUuid = this.nextId('clip');
    const newName = uniqueAnimationName(
      this.document.clips.map((c) => c.name),
      `${source.name} (Kopie)`,
    );
    this.execute({ type: 'duplicateClip', clipId, newUuid, newName });
    this.setActiveClip(newUuid);
    return newUuid;
  }

  deleteAnimation(clipId: string): void {
    this.execute({ type: 'deleteClip', clipId });
    if (this.activeClipId === clipId) {
      this.activeClipId = this.document.clips[0]?.uuid ?? null;
      this.playhead = 0;
      this.selection = [];
      this.playing = false;
    }
  }

  setActiveClip(clipId: string): void {
    if (!this.document.clips.some((c) => c.uuid === clipId)) return;
    this.activeClipId = clipId;
    this.playhead = 0;
    this.selection = [];
    this.playing = false;
    this.notify();
  }

  setAnimationDuration(length: number): void {
    const clip = this.requireClip(this.requireActiveClipId());
    // Kern-Validierung (clip-ops): haelt Keyframe-Abschneiden hart fest.
    validateDuration(clip, length);
    this.execute({ type: 'setDuration', clipId: clip.uuid, length });
    if (this.playhead > length) this.playhead = length;
  }

  setAnimationLoop(loop: LoopMode): void {
    this.requireActiveClipId();
    this.execute({ type: 'setLoopMode', clipId: this.activeClipId as string, loop });
  }

  /* ---------------- Auswahl ---------------- */

  select(ref: KeyframeRef | null, mode: 'replace' | 'add' | 'toggle' = 'replace'): void {
    if (ref === null) {
      this.selection = [];
      this.notify();
      return;
    }
    const key = refKey(ref);
    if (mode === 'replace') {
      this.selection = [ref];
    } else if (mode === 'toggle') {
      this.selection = this.selection.some((r) => refKey(r) === key)
        ? this.selection.filter((r) => refKey(r) !== key)
        : [...this.selection, ref];
    } else if (!this.selection.some((r) => refKey(r) === key)) {
      this.selection = [...this.selection, ref];
    }
    this.notify();
  }

  selectAll(): void {
    const clip = this.clip;
    this.selection = clip ? allKeyframeRefs(clip) : [];
    this.notify();
  }

  selectedRefs(): KeyframeRef[] {
    return [...this.selection];
  }

  private pruneSelection(): void {
    const clip = this.clip;
    if (!clip) {
      this.selection = [];
      return;
    }
    this.selection = this.selection.filter((ref) => findKf(clip, ref) !== null);
  }

  /* ---------------- Keyframes ---------------- */

  /**
   * Legt einen Keyframe fuer Bone/Kanal/Zeit an (Wert aus der aktuellen
   * Auswertung `evaluateAt`) oder waehlt den existierenden am selben Slot.
   */
  addKeyframeAt(boneUuid: string, channel: Channel, time: number, value?: Vec3): AddKeyframeResult {
    const clip = this.requireClip(this.requireActiveClipId());
    const t = this.snap(time, clip);
    const existing = keyframeAt(clip, boneUuid, channel, t);
    if (existing) {
      const ref = { boneUuid, keyframeUuid: existing.uuid };
      this.select(ref, 'replace');
      return { ok: true, ref, message: 'Keyframe existiert bereits an dieser Stelle — ausgewählt.' };
    }
    const pose: Pose = evaluateAt(clip, t);
    const evaluated = pose[boneUuid]?.[channel] ?? { x: 0, y: 0, z: 0 };
    const usedValue = value ?? evaluated;
    const keyframeUuid = this.nextId('kf');
    this.execute({
      type: 'addKeyframe',
      clipId: clip.uuid,
      boneUuid,
      keyframe: {
        uuid: keyframeUuid,
        time: t,
        channel,
        data_points: [{ x: usedValue.x, y: usedValue.y, z: usedValue.z }],
        interpolation: 'linear',
        color: -1,
      },
    });
    const ref = { boneUuid, keyframeUuid };
    this.select(ref, 'replace');
    return { ok: true, ref, message: `Keyframe auf ${boneLabel(this, boneUuid)} / ${channel} bei ${t.toFixed(3)} s.` };
  }

  /**
   * VISUELLE Bearbeitung: setzt den Keyframe am (Bone/Kanal/Zeit)-Slot auf
   * `value` — anlegen, falls dort noch keiner steht, ansonsten aktualisieren.
   * Genau EINE Operation (ein Undo-Schritt). Der 3D-Transform-Gizmo ruft das
   * am Ende eines Ziehvorgangs auf, damit eine ganze Geste ein sauberer
   * Undo/Redo-Schritt bleibt. Die Auswertung bleibt ausschliesslich im Kern
   * (`evaluateAt`) — hier wird nur ein Zielwert persistiert, nie interpoliert.
   */
  upsertKeyframeAt(boneUuid: string, channel: Channel, time: number, value: Vec3): AddKeyframeResult {
    const clip = this.requireClip(this.requireActiveClipId());
    const t = this.snap(time, clip);
    const existing = keyframeAt(clip, boneUuid, channel, t);
    if (existing) {
      const ref = { boneUuid, keyframeUuid: existing.uuid };
      this.execute({
        type: 'updateKeyframe',
        clipId: clip.uuid,
        boneUuid,
        keyframeUuid: existing.uuid,
        patch: { data_points: [{ x: value.x, y: value.y, z: value.z }] },
      });
      this.select(ref, 'replace');
      return { ok: true, ref, message: `Keyframe ${boneLabel(this, boneUuid)} / ${channel} auf ${t.toFixed(3)} s aktualisiert.` };
    }
    const keyframeUuid = this.nextId('kf');
    this.execute({
      type: 'addKeyframe',
      clipId: clip.uuid,
      boneUuid,
      keyframe: {
        uuid: keyframeUuid,
        time: t,
        channel,
        data_points: [{ x: value.x, y: value.y, z: value.z }],
        interpolation: 'linear',
        color: -1,
      },
    });
    const ref = { boneUuid, keyframeUuid };
    this.select(ref, 'replace');
    return { ok: true, ref, message: `Keyframe ${boneLabel(this, boneUuid)} / ${channel} bei ${t.toFixed(3)} s angelegt.` };
  }

  /**
   * Einzelnen Achsenwert (x|y|z) fuer die Auswahl setzen (Batch = 1 Undo).
   * Ohne Auswahl, aber mit Auto-Key: Keyframe am Playhead anlegen/setzen.
   */
  setValueForSelection(axis: 'x' | 'y' | 'z', value: number, fallback?: { boneUuid: string; channel: Channel }): AddKeyframeResult {
    if (!Number.isFinite(value)) {
      return { ok: false, message: `Wert muss endlich sein, empfangen: ${String(value)}.` };
    }
    const clip = this.requireClip(this.requireActiveClipId());
    const refs = this.selectedRefs().filter((ref) => findKf(clip, ref) !== null);
    if (refs.length === 0) {
      if (!this.autoKey) {
        return {
          ok: false,
          message: 'Keine Auswahl — Keyframe wählen, oder Auto-Key (K) einschalten.',
        };
      }
      if (!fallback) {
        return { ok: false, message: 'Ohne Auswahl wird ein Bone/Kanal für Auto-Key benötigt.' };
      }
      const created = this.addKeyframeAt(fallback.boneUuid, fallback.channel, this.playhead);
      if (!created.ok || !created.ref) return created;
      return this.setValueForSelection(axis, value);
    }
    const operations: EditOperation[] = refs.map((ref) => {
      const kf = findKf(clip, ref)!;
      const point = kf.data_points[0] ?? { x: 0, y: 0, z: 0 };
      return {
        type: 'updateKeyframe',
        clipId: clip.uuid,
        boneUuid: ref.boneUuid,
        keyframeUuid: ref.keyframeUuid,
        patch: { data_points: [{ ...point, [axis]: value }] },
      };
    });
    this.execute(operations.length === 1 ? operations[0]! : { type: 'batch', operations });
    return { ok: true, message: `${refs.length} Keyframe(s) aktualisiert.` };
  }

  setInterpolationForSelected(interpolation: Interpolation): number {
    const clip = this.requireClip(this.requireActiveClipId());
    const uuids = this.selectedRefs().map((r) => r.keyframeUuid).filter((uuid) => findKfByUuid(clip, uuid) !== null);
    if (uuids.length === 0) return 0;
    this.execute({ type: 'setInterpolation', clipId: clip.uuid, interpolation, keyframeUuids: uuids });
    return uuids.length;
  }

  /**
   * Verschiebt die Auswahl um `delta` Sekunden (Drag&Drop, Shift-Pfeil).
   * Zeiten werden auf [0, Dauer] geclippt — der Kern validiert hart dagegen.
   */
  moveSelectedBy(delta: number): number {
    const clip = this.requireClip(this.requireActiveClipId());
    const refs = this.selectedRefs();
    const updates = refs
      .map((ref) => ({ ref, kf: findKf(clip, ref) }))
      .filter((entry): entry is { ref: KeyframeRef; kf: NonNullable<ReturnType<typeof findKf>> } => entry.kf !== null)
      .map(({ ref, kf }) => ({
        ref,
        time: Math.min(Math.max(kf.time + delta, 0), clip.length),
      }));
    if (updates.length === 0) return 0;
    const operations: EditOperation[] = updates.map(({ ref, time }) => ({
      type: 'updateKeyframe',
      clipId: clip.uuid,
      boneUuid: ref.boneUuid,
      keyframeUuid: ref.keyframeUuid,
      patch: { time: round6(time) },
    }));
    this.execute(operations.length === 1 ? operations[0]! : { type: 'batch', operations });
    return updates.length;
  }

  deleteSelection(): number {
    const clip = this.requireClip(this.requireActiveClipId());
    const refs = this.selectedRefs().filter((ref) => findKf(clip, ref) !== null);
    if (refs.length === 0) return 0;
    const operations: EditOperation[] = refs.map((ref) => ({
      type: 'deleteKeyframe',
      clipId: clip.uuid,
      boneUuid: ref.boneUuid,
      keyframeUuid: ref.keyframeUuid,
    }));
    this.execute(operations.length === 1 ? operations[0]! : { type: 'batch', operations });
    this.selection = [];
    this.notify();
    return refs.length;
  }

  /* ---------------- Kopieren/Einfuegen ---------------- */

  copySelection(): number {
    const clip = this.requireClip(this.requireActiveClipId());
    const refs = this.selectedRefs().filter((ref) => findKf(clip, ref) !== null);
    if (refs.length === 0) return 0;
    const anchor = Math.min(...refs.map((ref) => findKf(clip, ref)!.time));
    this.clipboard = buildClipboard(clip, refs, anchor);
    this.status = `${refs.length} Keyframe(s) kopiert.`;
    this.notify();
    return refs.length;
  }

  cutSelection(): number {
    const copied = this.copySelection();
    if (copied > 0) this.deleteSelection();
    return copied;
  }

paste(atTime?: number): PasteResult {
    const clip = this.requireClip(this.requireActiveClipId());
    if (!this.clipboard) return { inserted: 0, replaced: 0, skipped: 0 };
    const snapStep = this.snapStepFor(clip);
    const plan = planPaste(this.clipboard, atTime ?? this.playhead, snapStep, clip.length);
    const pastedRefs: KeyframeRef[] = [];
    const operations: EditOperation[] = [];
    let replaced = 0;
    for (const entry of plan.entries) {
      const keyframeUuid = this.nextId('kf');
      const clash = keyframeAt(clip, entry.boneUuid, entry.channel, entry.time, snapStep / 2);
      if (clash) {
        // Belegten Slot ersetzen (wertgleiches Ueberschreiben wie im Kern-Update).
        operations.push({
          type: 'updateKeyframe',
          clipId: clip.uuid,
          boneUuid: entry.boneUuid,
          keyframeUuid: clash.uuid,
          patch: {
            data_points: [{ ...entry.value }],
            interpolation: entry.interpolation,
            color: entry.color,
          },
        });
        pastedRefs.push({ boneUuid: entry.boneUuid, keyframeUuid: clash.uuid });
        replaced += 1;
        continue;
      }
      operations.push({
        type: 'addKeyframe',
        clipId: clip.uuid,
        boneUuid: entry.boneUuid,
        keyframe: {
          uuid: keyframeUuid,
          time: entry.time,
          channel: entry.channel,
          data_points: [{ ...entry.value }],
          interpolation: entry.interpolation,
          color: entry.color,
        },
      });
      pastedRefs.push({ boneUuid: entry.boneUuid, keyframeUuid });
    }
    const inserted = pastedRefs.length - replaced;
    if (operations.length === 0) {
      this.status = plan.skipped > 0 ? 'Nichts eingefügt — alle Clipboard-Zeiten lagen ausserhalb der Dauer.' : 'Clipboard ist leer.';
      this.notify();
      return { inserted: 0, replaced: 0, skipped: plan.skipped };
    }
    this.execute(operations.length === 1 ? operations[0]! : { type: 'batch', operations });
    this.selection = pastedRefs;
    const parts = [`${inserted} Keyframe(s) eingefügt`];
    if (replaced > 0) parts.push(`${replaced} belegte Slots ersetzt`);
    if (plan.skipped > 0) parts.push(`${plan.skipped} ausserhalb der Dauer verworfen`);
    this.status = `${parts.join(', ')}.`;
    this.notify();
    return { inserted, replaced, skipped: plan.skipped };
  }

  duplicateSelection(): number {
    const copied = this.copySelection();
    if (copied === 0) return 0;
    const clip = this.requireClip(this.requireActiveClipId());
    // Kopie um genau ein Rasterbild nach hinten versetzt — die Auswahl bleibt sichtbar doppelt liegen.
    const result = this.paste((this.clipboard?.anchor ?? this.playhead) + this.snapStepFor(clip));
    return result.inserted + result.replaced;
  }

  /* ---------------- Wiedergabe ---------------- */

  play(): void {
    if (!this.clip) return;
    this.playing = true;
    this.notify();
  }

  pause(): void {
    this.playing = false;
    this.notify();
  }

  togglePlay(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  setRate(rate: number): void {
    if (!Number.isFinite(rate) || rate <= 0) return;
    this.rate = rate;
    this.notify();
  }

  seek(time: number): void {
    const clip = this.clip;
    const length = clip?.length ?? 0;
    this.playhead = Math.min(Math.max(Number.isFinite(time) ? time : 0, 0), Math.max(length, 0));
    this.notify();
  }

  /** Scrubbing-Schritt: fuer Maus-Scrub ohne Snapping (direkt setzen). */
  scrub(time: number): void {
    this.seek(time);
  }

  stepFrame(direction: 1 | -1): void {
    const clip = this.clip;
    const step = clip ? this.snapStepFor(clip) : 1 / 24;
    this.seek(round6(this.playhead + direction * step));
  }

  /** Vorwaertstreiber fuer renderloop/rAF; `dt` in Sekunden. */
  tick(dt: number): void {
    if (!this.playing) return;
    const clip = this.clip;
    if (!clip) {
      this.playing = false;
      this.notify();
      return;
    }
    let next = this.playhead + dt * this.rate;
    if (clip.loop === 'loop') {
      next = normalizeTime(clip, next);
    } else if (next >= clip.length) {
      next = clip.length;
      this.playhead = next;
      this.playing = false;
      this.notify();
      return;
    }
    this.playhead = round6(next);
    this.notify();
  }

  /** Pose der aktiven Animation am Playhead (Kern: evaluateAt). */
  poseAtPlayhead(): Pose | null {
    const clip = this.clip;
    return clip ? evaluateAt(clip, this.playhead) : null;
  }

  /* ---------------- Timeline-View ---------------- */

  setZoom(pxPerSecond: number): void {
    this.zoom = Math.min(Math.max(pxPerSecond, ZOOM_MIN), ZOOM_MAX);
    this.notify();
  }

  setSnapEnabled(enabled: boolean): void {
    this.snapEnabled = enabled;
    this.notify();
  }

  toggleSnap(): void {
    this.setSnapEnabled(!this.snapEnabled);
  }

  snap(time: number, clip?: AnimationClip | null): number {
    const active = clip === undefined ? this.clip : clip;
    return snapTime(time, this.snapEnabled ? this.snapStepFor(active) : 0, active?.length ?? 0);
  }

  snapStepFor(clip: AnimationClip | null): number {
    const snapping = clip && Number.isFinite(clip.snapping) && clip.snapping > 0 ? clip.snapping : 24;
    return round6(1 / snapping);
  }

  /* ---------------- intern ---------------- */

  private execute(operation: EditOperation): void {
    this.activeClipAroundOp = { before: this.activeClipId, redoHint: null };
    this.history.execute(operation);
    this.pruneSelection();
    this.notify();
  }

  private requireClip(clipId: string): AnimationClip {
    const clip = this.document.clips.find((c) => c.uuid === clipId);
    if (!clip) throw new Error(`[MoodLab] Keine Animation mit uuid '${clipId}'.`);
    return clip;
  }

  private requireActiveClipId(): string {
    if (this.activeClipId === null) throw new Error('[MoodLab] Keine aktive Animation.');
    return this.activeClipId;
  }

  private nextId(prefix: string): string {
    this.idCounter += 1;
    return `${prefix}-${this.idCounter.toString(36)}-${Date.now().toString(36)}`;
  }
}

function refKey(ref: KeyframeRef): string {
  return `${ref.boneUuid}::${ref.keyframeUuid}`;
}

function findKf(clip: AnimationClip, ref: KeyframeRef) {
  const animator = clip.animators[ref.boneUuid];
  return animator?.keyframes.find((k) => k.uuid === ref.keyframeUuid) ?? null;
}

function findKfByUuid(clip: AnimationClip, uuid: string) {
  for (const animator of Object.values(clip.animators)) {
    const kf = animator.keyframes.find((k) => k.uuid === uuid);
    if (kf) return kf;
  }
  return null;
}

function boneLabel(session: EditorSession, boneUuid: string): string {
  return session.bones.find((b) => b.uuid === boneUuid)?.name ?? boneUuid;
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}
