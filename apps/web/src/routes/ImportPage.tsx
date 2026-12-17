import { useRef, useState } from 'react';
import { Button, ButtonLink } from '../components/Button';
import { Badge, Card, MetaItem } from '../components/Card';
import { Icon } from '../components/Icon';
import { ProgressBar } from '../components/ProgressBar';
import { readJsonFileWithProgress, type ReadProgress } from '../lib/fileRead';
import { buildParsedImport, type ParsedImport } from '../lib/importReport';
import { formatBytes } from '../lib/format';
import { readImportReport, saveImportReport } from '../lib/projectStore';
import { getProjectPersistence, type OpenedProject } from '../lib/projectPersistence';

export function ImportPage() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<ParsedImport | null>(() => {
    // Der vollstaendige (inkl. kind/kindLabel gespeicherte) Bericht liegt in
    // sessionStorage und wird unveraendert wiederhergestellt.
    const stored = readImportReport();
    return stored ? (stored as ParsedImport) : null;
  });
  const [read, setRead] = useState<{ fileName: string; progress: ReadProgress } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Persistenz (Mission 3): importierte Modelle/Animationen werden als echtes
  // Projekt im IndexedDB-Store abgelegt und sind damit wiederherstellbar.
  const [savedProject, setSavedProject] = useState<OpenedProject | null>(null);

  async function handleFile(file: File): Promise<void> {
    setError(null);
    setSavedProject(null);
    setRead({ fileName: file.name, progress: { loaded: 0, total: file.size } });
    try {
      const data = await readJsonFileWithProgress(file, (progress) =>
        setRead({ fileName: file.name, progress }),
      );
      const parsed = buildParsedImport(file.name, file.size, data);
      saveImportReport(parsed);
      setReport(parsed);
      setRead(null);
      // Enthaelt die Datei echte Animationen/Modellrohdaten, wird sie als
      // vollstaendiges Projekt im echten Store persistiert.
      if (parsed.animations.length > 0) {
        try {
          const opened = await getProjectPersistence().recordFileProject(data, file.name);
          setSavedProject(opened);
        } catch {
          setSavedProject(null); // Analyse bleibt gueltig, Speichern optional
        }
      }
    } catch (err) {
      setRead(null);
      setError(err instanceof Error ? `Import fehlgeschlagen: ${err.message}` : 'Import fehlgeschlagen (unbekannter Fehler).');
    }
  }

  const percent = read && read.progress.total > 0 ? (read.progress.loaded / read.progress.total) * 100 : 0;

  return (
    <div className="ml-page">
      <header className="ml-page-head">
        <p className="ml-eyebrow">Avatar-Werkstatt</p>
        <h1 className="ml-page-title">Avatar importieren</h1>
        <p className="ml-subtle">
          Figura-Modelle (<code>.bbmodel</code>/<code>.json</code>) werden lokal gelesen und strukturell geprüft —
          nichts verlässt den Browser. Die Analyse zählt echte Elemente, Gruppen, Texturen und Animationen aus der
          Datei.
        </p>
      </header>

      <div className="ml-page-head__row">
        <Button variant="primary" icon="upload" onClick={() => fileInput.current?.click()}>
          Datei auswählen
        </Button>
        <ButtonLink to="/library" variant="secondary" iconAfter="chevron-right">
          Zur Bibliothek
        </ButtonLink>
        <input
          ref={fileInput}
          type="file"
          accept=".json,.bbmodel,application/json"
          className="ml-visually-hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void handleFile(file);
          }}
        />
      </div>

      {read ? (
        <Card title="Datei wird gelesen">
          <ProgressBar
            label={`${read.fileName} · ${formatBytes(read.progress.loaded)} von ${formatBytes(read.progress.total)}`}
            value={percent}
            valueText={`${Math.round(percent)} %`}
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

      {savedProject ? (
        <div className="ml-note ml-note--neutral" role="status">
          <span className="ml-note__icon">
            <Icon name="folder" />
          </span>
          <div className="ml-note__body">
            Als Projekt „{savedProject.name}“ gespeichert ({savedProject.animationNames.length} Animationen) —
            wiederherstellbar aus dem lokalen Speicher.{' '}
            <ButtonLink to={`/editor?project=${savedProject.id}`} variant="secondary" size="sm" iconAfter="chevron-right">
              Im Editor öffnen
            </ButtonLink>
          </div>
        </div>
      ) : null}

      {report ? (
        <>
          <Card
            title={report.fileName}
            description={
              report.kind !== 'unbekannt' || report.kindLabel === 'Aus Sitzung wiederhergestellt'
                ? report.kindLabel
                : 'Struktur erkannt, aber kein bekanntes Figura-/Blockbench-Schema.'
            }
            meta={
              <>
                <Badge tone="ok" dot>
                  JSON geparst
                </Badge>
                <MetaItem icon={<Icon name="download" size={13} />}>{formatBytes(report.fileSize)}</MetaItem>
                <MetaItem icon={<Icon name="cube" size={13} />}>{report.topLevelKeys.length} Top-Level-Felder</MetaItem>
              </>
            }
          >
            <div className="ml-kv">
              {Object.entries(report.counts).map(([key, count]) => (
                <div key={key} style={{ display: 'contents' }}>
                  <span className="ml-kv__key">{key}</span>
                  <span className="ml-kv__value">{count} Einträge</span>
                </div>
              ))}
              {Object.keys(report.counts).length === 0 ? (
                <>
                  <span className="ml-kv__key">collections</span>
                  <span className="ml-kv__value">Keine bekannten Sammlungen (elements/groups/animations) gefunden.</span>
                </>
              ) : null}
            </div>
            <div>
              <p className="ml-field__label">Top-Level-Felder</p>
              <div className="ml-page-head__row">
                {report.topLevelKeys.slice(0, 12).map((key) => (
                  <Badge key={key} mono>
                    {key}
                  </Badge>
                ))}
              </div>
            </div>
            {report.animations.length > 0 ? (
              <div>
                <p className="ml-field__label">Animationen in der Datei ({report.animations.length})</p>
                <div className="ml-page-head__row">
                  {report.animations.map((name) => (
                    <Badge key={name} mono tone="accent">
                      {name}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </Card>
        </>
      ) : !read ? (
        <div className="ml-empty">
          <Icon name="upload" size={20} />
          <strong>Keine Datei importiert</strong>
          <span>Wähle eine Figura-JSON- oder BBModel-Datei aus, um die Strukturanalyse zu starten.</span>
          <Button variant="secondary" size="sm" onClick={() => fileInput.current?.click()}>
            Datei auswählen
          </Button>
        </div>
      ) : null}
    </div>
  );
}
