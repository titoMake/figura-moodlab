import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, ButtonLink } from '../components/Button';
import { Badge, Card, MetaItem } from '../components/Card';
import { Icon } from '../components/Icon';
import { ProgressBar } from '../components/ProgressBar';
import { LIBRARY_STATS, MOOD_CATEGORIES } from '../data/library';
import { formatBytes } from '../lib/format';
import { readJsonFileWithProgress, type ReadProgress } from '../lib/fileRead';
import { buildParsedImport } from '../lib/importReport';
import {
  listProjects,
  nextProjectId,
  saveImportReport,
  saveProject,
  type MoodLabProject,
} from '../lib/projectStore';

interface ReadState {
  kind: 'projekt' | 'avatar';
  fileName: string;
  progress: ReadProgress;
}

function animationNamesFrom(data: unknown): string[] {
  if (!data || typeof data !== 'object') return [];
  const record = data as Record<string, unknown>;
  if (record.format === 'figura-animation' && record.animation && typeof record.animation === 'object') {
    const name = (record.animation as { name?: unknown }).name;
    return typeof name === 'string' && name.length > 0 ? [name] : [];
  }
  if (Array.isArray(record.animations)) {
    return record.animations
      .map((entry) => (entry && typeof entry === 'object' ? String((entry as { name?: unknown }).name ?? '') : ''))
      .filter((name) => name.length > 0);
  }
  return [];
}

function looksLikeProject(data: unknown): boolean {
  return animationNamesFrom(data).length > 0;
}

export function HomePage() {
  const navigate = useNavigate();
  const projectInput = useRef<HTMLInputElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const [read, setRead] = useState<ReadState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [projects, setProjects] = useState<MoodLabProject[]>([]);

  useEffect(() => {
    setProjects(listProjects());
  }, []);

  function createNewProject(): void {
    const project = saveProject({
      id: nextProjectId(),
      name: `Neues Projekt ${new Date().toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}`,
      createdAt: new Date().toISOString(),
      source: 'neu',
      animationNames: [],
    });
    navigate(`/editor?project=${project.id}`);
  }

  async function handleProjectFile(file: File): Promise<void> {
    setError(null);
    setRead({ kind: 'projekt', fileName: file.name, progress: { loaded: 0, total: file.size } });
    try {
      const data = await readJsonFileWithProgress(file, (progress) =>
        setRead({ kind: 'projekt', fileName: file.name, progress }),
      );
      if (!looksLikeProject(data)) {
        throw new Error('Keine Figura- oder MoodLab-Animationsdaten gefunden (erwartet: .json mit "animations" oder "figura-animation"-Export).');
      }
      const project = saveProject({
        id: nextProjectId(),
        name: file.name.replace(/\.(json|bbmodel)$/i, ''),
        createdAt: new Date().toISOString(),
        source: 'datei',
        fileName: file.name,
        animationNames: animationNamesFrom(data),
      });
      setRead(null);
      navigate(`/editor?project=${project.id}`);
    } catch (err) {
      setRead(null);
      setError(err instanceof Error ? `Öffnen fehlgeschlagen: ${err.message}` : 'Öffnen fehlgeschlagen (unbekannter Fehler).');
    }
  }

  async function handleAvatarFile(file: File): Promise<void> {
    setError(null);
    setRead({ kind: 'avatar', fileName: file.name, progress: { loaded: 0, total: file.size } });
    try {
      const data = await readJsonFileWithProgress(file, (progress) =>
        setRead({ kind: 'avatar', fileName: file.name, progress }),
      );
      const report = buildParsedImport(file.name, file.size, data);
      saveImportReport(report);
      setRead(null);
      navigate('/import');
    } catch (err) {
      setRead(null);
      setError(err instanceof Error ? `Import fehlgeschlagen: ${err.message}` : 'Import fehlgeschlagen (unbekannter Fehler).');
    }
  }

  const readPercent = read && read.progress.total > 0 ? (read.progress.loaded / read.progress.total) * 100 : 0;

  return (
    <div className="ml-page">
      <section className="ml-hero">
        <p className="ml-eyebrow">Figura Animation Studio</p>
        <h1 className="ml-hero__title">
          Mood<span>Lab</span>
        </h1>
        <p className="ml-hero__lead">
          Arbeitsbereich für Mood-Animationen: {LIBRARY_STATS.animationCount} getrackte Animationen aus{' '}
          {MOOD_CATEGORIES.length} Kategorien, echte Keyframe-Daten aus dem Figura-Export, reproduzierbare
          JSON-Downloads und ein Timeline-Editor pro Animation.
        </p>
        <div className="ml-hero__actions">
          <Button variant="primary" size="lg" icon="plus" onClick={createNewProject}>
            Neues Projekt
          </Button>
          <Button variant="secondary" size="lg" icon="folder" onClick={() => projectInput.current?.click()}>
            Bestehendes Projekt öffnen
          </Button>
          <Button variant="secondary" size="lg" icon="upload" onClick={() => avatarInput.current?.click()}>
            Avatar importieren
          </Button>
          <ButtonLink to="/library" variant="quiet" iconAfter="chevron-right">
            Schnellstart: Animationsbibliothek
          </ButtonLink>
        </div>

        <input
          ref={projectInput}
          type="file"
          accept=".json,.bbmodel,application/json"
          className="ml-visually-hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void handleProjectFile(file);
          }}
        />
        <input
          ref={avatarInput}
          type="file"
          accept=".json,.bbmodel,application/json"
          className="ml-visually-hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void handleAvatarFile(file);
          }}
        />

        {read ? (
          <Card title={read.kind === 'projekt' ? 'Projekt wird geöffnet' : 'Avatar wird importiert'} interactive>
            <ProgressBar
              label={`${read.fileName} · ${formatBytes(read.progress.loaded)} von ${formatBytes(read.progress.total)}`}
              value={readPercent}
              valueText={`${Math.round(readPercent)} %`}
            />
          </Card>
        ) : null}

        {error ? (
          <div className="ml-note ml-note--neutral" role="alert">
            <span className="ml-note__icon">
              <Icon name="alert" />
            </span>
            <div className="ml-note__body">{error}</div>
          </div>
        ) : null}
      </section>

      <div className="ml-stats">
        <div className="ml-stat">
          <span className="ml-stat__value">{LIBRARY_STATS.animationCount}</span>
          <span className="ml-stat__label">Animationen im Katalog</span>
        </div>
        <div className="ml-stat">
          <span className="ml-stat__value">{LIBRARY_STATS.categoryCount}</span>
          <span className="ml-stat__label">Mood-Kategorien</span>
        </div>
        <div className="ml-stat">
          <span className="ml-stat__value">{LIBRARY_STATS.keyframeTotal}</span>
          <span className="ml-stat__label">Keyframes gesamt</span>
        </div>
        <div className="ml-stat">
          <span className="ml-stat__value">{LIBRARY_STATS.boneTotal}</span>
          <span className="ml-stat__label">animierte Bone-Tracks</span>
        </div>
      </div>

      <div className="ml-grid ml-grid--two">
        <Card
          title="MCP-Hinweis"
          description={
            'Der MoodLab MCP-Server (packages/mcp-server) ist noch in Arbeit: Sobald er live ist, lassen sich ' +
            'Animationen direkt per Tool-Call aus dem Editor und von Agenten aus aufrufen.'
          }
          meta={
            <>
              <Badge tone="warn" dot>
                In Vorbereitung
              </Badge>
              <MetaItem icon={<Icon name="terminal" size={13} />}>geplantes Tool: export_animation</MetaItem>
            </>
          }
          actions={
            <>
              <ButtonLink to="/mcp" variant="secondary" size="sm">
                MCP-Status ansehen
              </ButtonLink>
              <ButtonLink to="/status" variant="quiet" size="sm" iconAfter="chevron-right">
                Gesamt-Status
              </ButtonLink>
            </>
          }
        />

        <Card
          title="Arbeitsablauf"
          description={
            'MoodLab kapselt das vorhandene Animationsset: eine Kategorie-Basis-Loop plus zwei Glare-Varianten je ' +
            'Mood. Jeder Eintrag verlinkt in den Editor und exportiert die Original-Keyframes als JSON.'
          }
          meta={
            <>
              <MetaItem icon={<Icon name="timeline" size={13} />}>24er-Snapping</MetaItem>
              <MetaItem icon={<Icon name="cube" size={13} />}>164 Bone-Animatoren</MetaItem>
              <MetaItem icon={<Icon name="loop" size={13} />}>Loop &amp; One-shot</MetaItem>
            </>
          }
          actions={
            <ButtonLink to="/library" variant="secondary" size="sm" icon="play">
              Bibliothek öffnen
            </ButtonLink>
          }
        />
      </div>

      <section className="ml-page-head">
        <div className="ml-page-head__row">
          <h2 className="ml-page-title">Zuletzt angelegt</h2>
          <Badge mono>{projects.length} Projekte lokal</Badge>
        </div>
        {projects.length === 0 ? (
          <div className="ml-empty">
            <Icon name="folder" size={20} />
            <strong>Noch keine Projekte</strong>
            <span>Starte mit „Neues Projekt“ oder öffne eine vorhandene JSON-Datei.</span>
          </div>
        ) : (
          <div className="ml-grid">
            {projects.slice(0, 6).map((project) => (
              <Card
                key={project.id}
                title={project.name}
                interactive
                meta={
                  <>
                    <MetaItem icon={<Icon name="clock" size={13} />}>
                      {new Date(project.createdAt).toLocaleString('de-DE')}
                    </MetaItem>
                    <Badge>{project.source === 'neu' ? 'Neu angelegt' : `Quelle: ${project.fileName ?? 'Datei'}`}</Badge>
                    <MetaItem title="Im Projekt referenzierte Animationen">
                      {project.animationNames.length > 0
                        ? `${project.animationNames.length} Animationen`
                        : 'Leeres Projekt'}
                    </MetaItem>
                  </>
                }
                actions={
                  <ButtonLink to={`/editor?project=${project.id}`} variant="secondary" size="sm">
                    Öffnen
                  </ButtonLink>
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
