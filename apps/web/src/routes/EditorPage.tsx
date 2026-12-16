import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button, ButtonLink } from '../components/Button';
import { Badge, Card, MetaItem } from '../components/Card';
import { Icon } from '../components/Icon';
import { findMoodEntry, timelineFor, type MoodEntry } from '../data/library';
import { animationExportFilename, buildAnimationExport, downloadTextFile } from '../lib/download';
import { listProjects, nextProjectId, saveProject } from '../lib/projectStore';
import type { FiguraKeyframe, TimelineBoneRow } from '../types/figura';

interface Selection {
  bone: string;
  keyframe: FiguraKeyframe;
}

function TimelineInspector({ entry }: { entry: MoodEntry }) {
  const timeline = useMemo(() => timelineFor(entry), [entry]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const scale = timeline.durationSeconds > 0 ? timeline.durationSeconds : 1;

  return (
    <>
      <div className="ml-timeline" aria-label={`Keyframe-Timeline für ${entry.name}`}>
        <div className="ml-timeline__ruler">
          <span>0,00 s</span>
          <span>{(scale / 2).toFixed(2).replace('.', ',')} s</span>
          <span>{scale.toFixed(2).replace('.', ',')} s</span>
        </div>
        {timeline.rows.map((row: TimelineBoneRow) => (
          <div className="ml-timeline__row" key={row.bone}>
            <span className="ml-timeline__bone" title={row.bone}>
              {row.bone}
            </span>
            <div className="ml-timeline__track">
              {row.keyframes.map((keyframe, index) => {
                const position = (keyframe.time / scale) * 100;
                const isSelected =
                  selection !== null && selection.bone === row.bone && selection.keyframe.uuid === keyframe.uuid;
                return (
                  <button
                    key={keyframe.uuid ?? `${row.bone}-${index}`}
                    type="button"
                    className="ml-timeline__tick"
                    data-channel={keyframe.channel}
                    style={{ left: `${position}%` }}
                    aria-pressed={isSelected}
                    title={`${row.bone} · ${keyframe.channel} · t=${keyframe.time.toFixed(3)} · ${keyframe.interpolation}`}
                    onClick={() => setSelection({ bone: row.bone, keyframe })}
                  >
                    <span className="ml-visually-hidden">
                      {row.bone} {keyframe.channel} bei {keyframe.time} Sekunden
                    </span>
                  </button>
                );
              })}
            </div>
            <span className="ml-timeline__channels">{row.channels.join(' + ')}</span>
          </div>
        ))}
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
          <span>{timeline.rows.length} animierte Bones · ticks anklicken für Detailwerte</span>
        </div>
      </div>

      {selection ? (
        <div className="ml-kf-panel" aria-live="polite">
          <strong>
            {selection.bone} · {selection.keyframe.channel} · t = {selection.keyframe.time.toFixed(3).replace('.', ',')} s
          </strong>
          <span className="ml-muted">Interpolation: {selection.keyframe.interpolation}</span>
          {selection.keyframe.data_points.map((point, index) => (
            <span className="ml-kf-panel__axis" key={index}>
              <span>x: {point.x}</span>
              <span>y: {point.y}</span>
              <span>z: {point.z}</span>
            </span>
          ))}
          {selection.keyframe.uuid ? (
            <span className="ml-muted ml-mono">keyframe-uuid: {selection.keyframe.uuid}</span>
          ) : null}
        </div>
      ) : (
        <div className="ml-kf-panel">
          <span className="ml-muted">
            Kein Keyframe gewählt — ticks in der Timeline antippen, um die Original-Datenpunkte (x/y/z, Interpolation)
            zu sehen.
          </span>
        </div>
      )}
    </>
  );
}

function AnimationEditor({ entry }: { entry: MoodEntry }) {
  const [exported, setExported] = useState(false);

  function exportAnimation(): void {
    downloadTextFile(animationExportFilename(entry), buildAnimationExport(entry));
    setExported(true);
  }

  return (
    <>
      <header className="ml-page-head">
        <p className="ml-eyebrow">
          Editor · {entry.categoryLabel} · {entry.variantLabel}
        </p>
        <div className="ml-page-head__row">
          <h1 className="ml-page-title ml-mono">{entry.name}</h1>
          <Badge tone="accent" mono>
            {entry.loopLabel}
          </Badge>
          <Badge mono>{entry.durationLabel}</Badge>
          <Badge mono>Snapping {entry.source.snapping}</Badge>
        </div>
        <p className="ml-subtle">{entry.description}</p>
      </header>

      <div className="ml-stats">
        <div className="ml-stat">
          <span className="ml-stat__value">{entry.keyframeCount}</span>
          <span className="ml-stat__label">Keyframes</span>
        </div>
        <div className="ml-stat">
          <span className="ml-stat__value">{entry.animatedBoneCount}</span>
          <span className="ml-stat__label">animierte Bones</span>
        </div>
        <div className="ml-stat">
          <span className="ml-stat__value">{Object.keys(entry.source.animators).length}</span>
          <span className="ml-stat__label">Bone-Animatoren im Keyframe-Set</span>
        </div>
        <div className="ml-stat">
          <span className="ml-stat__value">{entry.channels.join(' · ')}</span>
          <span className="ml-stat__label">animierte Kanäle</span>
        </div>
      </div>

      <TimelineInspector entry={entry} />

      <div className="ml-note">
        <span className="ml-note__icon">
          <Icon name="info" />
        </span>
        <div className="ml-note__body">
          <strong>3D-Viewport &amp; Pose-Vorschau: in Vorbereitung</strong>
          <span>
            Der Timeline-Editor zeigt bereits die echten Keyframes aus dem Modell; Rendering, Skin-Preview und
            Pose-Sliders folgen. Den aktuellen Ausbaustand siehst du im{' '}
            <ButtonLink to="/status" variant="quiet" size="sm" iconAfter="chevron-right">
              Status-Board
            </ButtonLink>
            .
          </span>
        </div>
      </div>

      <div className="ml-page-head__row">
        <Button variant="primary" icon="download" onClick={exportAnimation}>
          JSON exportieren
        </Button>
        <ButtonLink to="/library" variant="secondary" iconAfter="chevron-right">
          Zurück zur Bibliothek
        </ButtonLink>
        {exported ? (
          <span role="status" className="ml-muted">
            {entry.name}.animation.json heruntergeladen.
          </span>
        ) : null}
      </div>
    </>
  );
}

export function EditorPage() {
  const { animationName } = useParams<{ animationName?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const projectId = searchParams.get('project');
  const project = projectId ? listProjects().find((p) => p.id === projectId) : undefined;

  const entry = animationName ? findMoodEntry(animationName) : undefined;

  if (animationName) {
    return (
      <div className="ml-page">
        {entry ? (
          <AnimationEditor entry={entry} />
        ) : (
          <div className="ml-empty">
            <Icon name="alert" size={20} />
            <strong>Unbekannte Animation „{animationName}“</strong>
            <span>Der Katalog kennt nur die 21 Mood-Einträge aus source-model.json.</span>
            <ButtonLink to="/library" variant="secondary" size="sm">
              Zur Bibliothek
            </ButtonLink>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="ml-page">
      <header className="ml-page-head">
        <p className="ml-eyebrow">Projekt-Editor</p>
        <h1 className="ml-page-title">{project ? project.name : 'Projekt'}</h1>
        <p className="ml-subtle">
          {project
            ? `Angelegt am ${new Date(project.createdAt).toLocaleString('de-DE')}${project.fileName ? ` · Quelle: ${project.fileName}` : ''}`
            : 'Kein Projekt ausgewählt — du kannst direkt ein neues anlegen oder in die Animationsbibliothek wechseln.'}
        </p>
      </header>

      <div className="ml-page-head__row">
        <Button
          variant="primary"
          icon="plus"
          onClick={() => {
            const created = saveProject({
              id: nextProjectId(),
              name: `Projekt ${new Date().toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}`,
              createdAt: new Date().toISOString(),
              source: 'neu',
              animationNames: [],
            });
            navigate(`/editor?project=${created.id}`);
          }}
        >
          Neues Projekt anlegen
        </Button>
        <ButtonLink to="/library" variant="secondary">
          Animationsbibliothek
        </ButtonLink>
      </div>

      <Card
        title="Projekt-Bibliothek"
        description="Alle 21 Mood-Animationen dieses Arbeitsbereichs — jede Animation öffnet ihren eigenen Timeline-Editor."
        meta={
          <>
            <Badge tone="accent" mono>
              21 Animationen
            </Badge>
            {project && project.animationNames.length > 0 ? (
              <MetaItem title="Aus der geöffneten Projektdatei">
                {project.animationNames.length} in der Projektdatei referenziert
              </MetaItem>
            ) : null}
          </>
        }
      >
        <div className="ml-page-head__row">
          {['Fearbase', 'glarefear1', 'Tensebase', 'Happybase', 'Annoybase', 'Exhaustbase', 'Energybase', 'Madbase'].map(
            (name) => (
              <ButtonLink key={name} to={`/editor/${name.toLowerCase()}`} variant="quiet" size="sm" iconAfter="chevron-right">
                <span className="ml-mono">{name}</span>
              </ButtonLink>
            ),
          )}
          <ButtonLink to="/library" variant="quiet" size="sm" iconAfter="chevron-right">
            alle 21 anzeigen
          </ButtonLink>
        </div>
      </Card>

      <div className="ml-note ml-note--neutral">
        <span className="ml-note__icon">
          <Icon name="info" />
        </span>
        <div className="ml-note__body">
          <strong>Skinned-Pose-Adaption und 3D-Vorschau: in Vorbereitung</strong>
          <span>
            Bis dahin arbeitet der Editor mit echten Keyframe-Daten (siehe Timeline-Ansicht jeder Animation). Stand:{' '}
            <ButtonLink to="/status" variant="quiet" size="sm">
              Status-Board
            </ButtonLink>
          </span>
        </div>
      </div>
    </div>
  );
}
