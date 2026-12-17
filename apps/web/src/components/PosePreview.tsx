/**
 * Pose-Vorschau: wertet die aktuellen Animationsdaten ueber den gemeinsamen
 * Animationskern `@moodlab/animation-core` (evaluateAt) aus — die Web-App
 * besitzt dafuer keine eigene Interpolationslogik.
 *
 * `ClipPosePanel` ist dieselbe Zahlen-Vorschau fuer den Editor: live am
 * Playhead, fuer einen Kern-Clip (BLOCKER 03; die 3D-Vorschau folgt in
 * BLOCKER 04 und kann dieselbe Pose-Schnittstelle benutzen).
 */

import { useMemo, useState } from 'react';
import { evaluateAt, type AnimationClip, type Pose, type Vec3 } from '@moodlab/animation-core';
import type { MoodEntry } from '../data/library';
import { poseAtTime } from '../lib/poseEvaluation';
import { poseAtClip } from '../lib/editorModel';

function formatVec(v: Vec3 | undefined): string {
  if (!v) return '—';
  return `(${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`;
}

export function PosePreview({ entry }: { entry: MoodEntry }) {
  const duration = entry.durationSeconds > 0 ? entry.durationSeconds : 1;
  const [time, setTime] = useState(0);
  const pose = useMemo(() => poseAtTime(entry.source, time), [entry, time]);
  const rows = useMemo(
    () =>
      Object.entries(pose)
        .map(([boneUuid, channels]) => ({
          boneUuid,
          bone: entry.source.animators[boneUuid]?.name ?? boneUuid,
          channels,
        }))
        .slice(0, 8),
    [pose, entry],
  );

  return (
    <section className="ml-kf-panel" aria-label={`Pose-Vorschau für ${entry.name}`}>
      <strong>Pose bei t = {time.toFixed(2).replace('.', ',')} s</strong>
      <span className="ml-muted">
        Auswertung über @moodlab/animation-core (evaluateAt) — gleicher Kern wie der MCP-Pfad
      </span>
      <label className="ml-muted">
        Zeitpunkt:{' '}
        <input
          type="range"
          min={0}
          max={duration}
          step={duration / 100}
          value={time}
          onChange={(event) => setTime(Number(event.target.value))}
          aria-label={`Zeitpunkt in Sekunden (0 bis ${duration})`}
        />
      </label>
      {rows.length === 0 ? (
        <span className="ml-muted">Keine animierten Bones — Pose ist leer.</span>
      ) : (
        rows.map((row) => (
          <div key={row.boneUuid} className="ml-kf-panel__axis">
            <span className="ml-mono">{row.bone}</span>
            <span>rot {formatVec(row.channels.rotation)}</span>
            <span>pos {formatVec(row.channels.position)}</span>
            <span>scale {formatVec(row.channels.scale)}</span>
          </div>
        ))
      )}
    </section>
  );
}

interface PoseRow {
  boneUuid: string;
  bone: string;
  channels: Pose[string];
}

function rowsOf(pose: Pose, clip: AnimationClip): PoseRow[] {
  return Object.entries(pose)
    .map(([boneUuid, channels]) => ({
      boneUuid,
      bone: clip.animators[boneUuid]?.name ?? boneUuid,
      channels,
    }))
    .sort((a, b) => a.bone.localeCompare(b.bone));
}

/**
 * Live-Pose-Zahlen fuer den Editor: wertet ausschliesslich ueber
 * `evaluateAt` (Kern) am uebergebenen Zeitpunkt aus.
 */
export function ClipPosePanel({ clip, time }: { clip: AnimationClip; time: number }) {
  const pose = useMemo(() => poseAtClip(clip, time), [clip, time]);
  const rows = useMemo(() => rowsOf(pose, clip), [pose, clip]);
  return (
    <section className="ml-kf-panel" aria-label={`Live-Pose für ${clip.name}`}>
      <strong>
        Live-Pose · t = {time.toFixed(3).replace('.', ',')} s · {rows.length} Bones
      </strong>
      <span className="ml-muted">
        Auswertung über @moodlab/animation-core (evaluateAt) — dieselbe Pose bekommt später der 3D-Viewport
      </span>
      {rows.length === 0 ? (
        <span className="ml-muted">Keine animierten Bones — Pose ist leer.</span>
      ) : (
        rows.slice(0, 12).map((row) => (
          <div key={row.boneUuid} className="ml-kf-panel__axis">
            <span className="ml-mono">{row.bone}</span>
            <span>rot {formatVec(row.channels.rotation)}</span>
            <span>pos {formatVec(row.channels.position)}</span>
            <span>scale {formatVec(row.channels.scale)}</span>
          </div>
        ))
      )}
      {rows.length > 12 ? <span className="ml-muted">… {rows.length - 12} weitere Bones</span> : null}
    </section>
  );
}

/** Export-Hilfsfunktion: Pose direkt aus einem Kern-Clip (fuer Tests/Export). */
export function clipPose(clip: AnimationClip, time: number): Pose {
  return evaluateAt(clip, time);
}
