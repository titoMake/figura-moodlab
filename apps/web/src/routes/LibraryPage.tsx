import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, ButtonLink } from '../components/Button';
import { Badge, Card, MetaItem } from '../components/Card';
import { Icon } from '../components/Icon';
import { ProgressBar } from '../components/ProgressBar';
import { TextField } from '../components/TextField';
import {
  LIBRARY_STATS,
  MOOD_CATEGORIES,
  MOOD_LIBRARY,
  buildMoodEntry,
  type MoodCategoryId,
  type MoodEntry,
} from '../data/library';
import { animationExportFilename, buildAnimationExport, downloadTextFile } from '../lib/download';
import { formatBytes } from '../lib/format';

type ViewMode = 'karten' | 'liste';

interface VerificationState {
  checked: number;
  total: number;
}

/**
 * Prueft die Katalog-Eintraege einzeln gegen das zod-Schema und meldet
 * echten Fortschritt (eine ProgressBar je Verifikationsrunde).
 */
function useVerifiedLibrary(): { verified: boolean; verification: VerificationState } {
  const [verification, setVerification] = useState<VerificationState>({ checked: 0, total: MOOD_LIBRARY.length });
  const raf = useRef<number | null>(null);

  useEffect(() => {
    let index = 0;
    const step = (): void => {
      if (index < MOOD_LIBRARY.length) {
        // Ein Eintrag je Frame: echte Verifikationsarbeit, kein Fake-Timer.
        buildMoodEntry(MOOD_LIBRARY[index].source, MOOD_LIBRARY[index].name);
        index += 1;
        setVerification({ checked: index, total: MOOD_LIBRARY.length });
        raf.current = requestAnimationFrame(step);
      }
    };
    raf.current = requestAnimationFrame(step);
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
  }, []);

  return { verified: verification.checked >= verification.total, verification };
}

function matchesFilter(entry: MoodEntry, query: string, category: MoodCategoryId | 'alle'): boolean {
  const queryOk =
    query.trim().length === 0 ||
    entry.name.toLowerCase().includes(query.trim().toLowerCase()) ||
    entry.description.toLowerCase().includes(query.trim().toLowerCase());
  const categoryOk = category === 'alle' || entry.category === category;
  return queryOk && categoryOk;
}

export function LibraryPage() {
  const { verified, verification } = useVerifiedLibrary();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<MoodCategoryId | 'alle'>('alle');
  const [view, setView] = useState<ViewMode>('karten');
  const [lastExport, setLastExport] = useState<string | null>(null);

  const visible = useMemo(
    () => MOOD_LIBRARY.filter((entry) => matchesFilter(entry, query, category)),
    [query, category],
  );

  const lastExportBytes = useMemo(() => (lastExport ? new Blob([lastExport]).size : 0), [lastExport]);

  function exportEntry(entry: MoodEntry): void {
    const text = buildAnimationExport(entry);
    downloadTextFile(animationExportFilename(entry), text);
    setLastExport(`${entry.name}.animation.json (${formatBytes(new Blob([text]).size)})`);
  }

  return (
    <div className="ml-page">
      <header className="ml-page-head">
        <p className="ml-eyebrow">Datenbasis: eigene Demo-Bibliothek (mood-animations.json)</p>
        <div className="ml-page-head__row">
          <h1 className="ml-page-title">Animationsbibliothek</h1>
          <Badge tone="accent" mono>
            {LIBRARY_STATS.animationCount} Einträge
          </Badge>
          <Badge mono>{LIBRARY_STATS.keyframeTotal} Keyframes</Badge>
        </div>
        <p className="ml-subtle">
          Alle Einträge stammen aus der <strong>eigenständig generierten</strong> Demo-Bibliothek{' '}
          <code>apps/web/src/data/mood-animations.json</code> (eigener Demo-Körper{' '}
          <code>packages/figura-format/data/demo.bbmodel.json</code>, 24 Clips, 8 Kategorien × 3 Intensitäten) und werden
          zur Build-Zeit statisch eingebettet — Kategorie, Dauer, Loop-Modus und Beschreibung sind aus den echten
          Animationsdaten abgeleitet. Keine fremden übernommenen Animationsdaten.
        </p>
      </header>

      <Card title="Originalavatar" description="Das freigegebene Figura-Originalmodell enthält seine eigenen 18 Animationen. Die folgenden 24 Demo-Clips gehören weiterhin zum separaten Demo-Rig.">
        <div className="ml-card__actions">
          <ButtonLink to="/editor" variant="primary">Originalmodell im Studio öffnen</ButtonLink>
          <a className="ml-btn ml-btn--secondary" href={import.meta.env.BASE_URL + 'models/COPYBaseModel.bbmodel'} download>Originalmodell herunterladen</a>
        </div>
      </Card>

      {!verified ? (
        <Card title="Katalog wird geprüft">
          <ProgressBar
            label={`Schema-Verifikation: ${verification.checked} von ${verification.total} Animationen`}
            value={(verification.checked / verification.total) * 100}
          />
        </Card>
      ) : null}

      <div className="ml-page-head__row" role="search">
        <div style={{ minWidth: 260, flex: '1 1 260px' }}>
          <TextField
            label="Animation suchen"
            placeholder="z. B. mood_energetic_intense"
            hint="Filtert Name und Beschreibung"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="ml-segmented" role="group" aria-label="Ansicht">
          <button type="button" className="ml-segmented__option" aria-pressed={view === 'karten'} onClick={() => setView('karten')}>
            Karten
          </button>
          <button type="button" className="ml-segmented__option" aria-pressed={view === 'liste'} onClick={() => setView('liste')}>
            Liste
          </button>
        </div>
      </div>

      <div className="ml-page-head__row" role="group" aria-label="Kategoriefilter">
        <button type="button" className="ml-chip" aria-pressed={category === 'alle'} onClick={() => setCategory('alle')}>
          Alle
        </button>
        {MOOD_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className="ml-chip"
            title={cat.summary}
            aria-pressed={category === cat.id}
            onClick={() => setCategory(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {lastExport ? (
        <div className="ml-note" role="status">
          <span className="ml-note__icon">
            <Icon name="check" />
          </span>
          <div className="ml-note__body">
            <strong>Export gestartet</strong>
            <span>
              {lastExport} enthält die Original-Keyframes; {lastExportBytes} Bytes, identisch bei jedem Download.
            </span>
          </div>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <div className="ml-empty">
          <Icon name="search" size={20} />
          <strong>Keine Animation gefunden</strong>
          <span>Andere Suche versuchen oder Filter zurücksetzen.</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setQuery('');
              setCategory('alle');
            }}
          >
            Filter zurücksetzen
          </Button>
        </div>
      ) : view === 'karten' ? (
        <div className="ml-grid">
          {visible.map((entry) => (
            <Card
              key={entry.id}
              interactive
              title={entry.name}
              description={entry.description}
              meta={
                <>
                  <Badge tone="accent">{entry.categoryLabel}</Badge>
                  <Badge>{entry.variantLabel}</Badge>
                  <MetaItem icon={<Icon name="clock" size={13} />} title="Dauer aus Animation length">
                    {entry.durationLabel}
                  </MetaItem>
                  <MetaItem icon={<Icon name="loop" size={13} />} title={entry.loopLabel}>
                    {entry.loop === 'loop' ? 'Loop' : 'One-shot'}
                  </MetaItem>
                  <MetaItem icon={<Icon name="timeline" size={13} />} title="Keyframes über alle Kanäle">
                    {entry.keyframeCount} Keyframes · {entry.animatedBoneCount} Bones
                  </MetaItem>
                </>
              }
              actions={
                <>
                  <ButtonLink to={`/editor/${entry.id}`} variant="secondary" size="sm" icon="play">
                    Im Editor öffnen
                  </ButtonLink>
                  <Button variant="ghost" size="sm" icon="download" onClick={() => exportEntry(entry)}>
                    Download JSON
                  </Button>
                </>
              }
            />
          ))}
        </div>
      ) : (
        <div className="ml-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Animation</th>
                <th scope="col">Kategorie</th>
                <th scope="col">Variante</th>
                <th scope="col">Dauer</th>
                <th scope="col">Loop</th>
                <th scope="col">Keyframes</th>
                <th scope="col">Bones</th>
                <th scope="col">Aktionen</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <span className="ml-mono">{entry.name}</span>
                  </td>
                  <td>{entry.categoryLabel}</td>
                  <td>{entry.variantLabel}</td>
                  <td>{entry.durationLabel}</td>
                  <td>{entry.loopLabel}</td>
                  <td>{entry.keyframeCount}</td>
                  <td>{entry.animatedBoneCount}</td>
                  <td>
                    <div className="ml-page-head__row">
                      <ButtonLink to={`/editor/${entry.id}`} variant="quiet" size="sm">
                        Editor
                      </ButtonLink>
                      <Button variant="quiet" size="sm" icon="download" onClick={() => exportEntry(entry)}>
                        JSON
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
