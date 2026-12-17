import { Button, ButtonLink } from '../components/Button';
import { Badge, Card } from '../components/Card';
import { Icon } from '../components/Icon';
import { ProgressBar } from '../components/ProgressBar';
import { TextField } from '../components/TextField';
import { ThemeToggle } from '../components/ThemeToggle';
import { useTheme } from '../theme/ThemeProvider';

const COLOR_TOKENS: readonly { token: string; hint: string }[] = [
  { token: '--ml-c-bg', hint: 'Seitenhintergrund' },
  { token: '--ml-c-surface', hint: 'Karten/Panels' },
  { token: '--ml-c-surface-2', hint: 'gehobene Fläche' },
  { token: '--ml-c-surface-3', hint: 'aktive Fläche' },
  { token: '--ml-c-inset', hint: 'Tracks, Codeblöcke' },
  { token: '--ml-c-border', hint: 'Standardrahmen' },
  { token: '--ml-c-border-strong', hint: 'kräftiger Rahmen' },
  { token: '--ml-c-text', hint: 'Primärtext' },
  { token: '--ml-c-text-2', hint: 'Sekundärtext' },
  { token: '--ml-c-text-3', hint: 'gedämpfter Text' },
  { token: '--ml-c-accent', hint: 'Petrol/Türkis Aktion' },
  { token: '--ml-c-accent-hover', hint: 'Hover' },
  { token: '--ml-c-accent-active', hint: 'Active' },
  { token: '--ml-c-accent-soft', hint: 'Akzentfläche' },
  { token: '--ml-c-accent-line', hint: 'Akzentrahmen' },
  { token: '--ml-c-on-accent', hint: 'Text auf Akzent' },
];

const TYPE_TOKENS: readonly { token: string; sample: string; note: string }[] = [
  { token: '--ml-t-display', sample: 'MoodLab', note: 'clamp(32–44px), tracking -0.022em' },
  { token: '--ml-t-2xl', sample: 'Animationsbibliothek', note: '22px Seitentitel' },
  { token: '--ml-t-xl', sample: 'Kartentitel / Kennzahlen', note: '18px' },
  { token: '--ml-t-lg', sample: 'Lead-Text und große Buttons', note: '15px' },
  { token: '--ml-t-md', sample: 'Standard-UI-Text für Fließtext und Bedienelemente.', note: '13px Basis' },
  { token: '--ml-t-sm', sample: 'Metazeilen, Tabellenköpfe, Hinweise', note: '12px' },
  { token: '--ml-t-xs', sample: 'BADGES, EYEBROWS, TICKER', note: '11px, uppercase tracking 0.09em' },
];

const SPACE_TOKENS: readonly { token: string; value: number }[] = [
  { token: '--ml-s-2', value: 4 },
  { token: '--ml-s-3', value: 6 },
  { token: '--ml-s-4', value: 8 },
  { token: '--ml-s-5', value: 12 },
  { token: '--ml-s-6', value: 16 },
  { token: '--ml-s-7', value: 20 },
  { token: '--ml-s-8', value: 24 },
  { token: '--ml-s-9', value: 32 },
  { token: '--ml-s-11', value: 48 },
];

export function DesignPage() {
  const { mode } = useTheme();

  return (
    <div className="ml-page">
      <header className="ml-page-head">
        <p className="ml-eyebrow">Design-System</p>
        <div className="ml-page-head__row">
          <h1 className="ml-page-title">Tokens &amp; Komponenten</h1>
          <Badge tone="accent">Modus: {mode === 'dark' ? 'Dunkel' : 'Hell'}</Badge>
          <ThemeToggle />
        </div>
        <p className="ml-subtle">
          Alle Werte leben in <code>src/styles/tokens.css</code>; Komponenten referenzieren ausschließlich
          CSS-Variablen. Farbwelt: Graphit/Anthrazit/Grau/Weiß mit dezenter Petrol/Türkis-Akzentfarbe — kein Violett,
          keine Verlaeffekte.
        </p>
      </header>

      <Card title="Farbpalette (aktiv)">
        <div className="ml-swatches">
          {COLOR_TOKENS.map((entry) => (
            <div className="ml-swatch" key={entry.token}>
              <div className="ml-swatch__color" style={{ background: `var(${entry.token})` }} />
              <div className="ml-swatch__meta">
                <span className="ml-swatch__name">{entry.token}</span>
                <span className="ml-swatch__hint">{entry.hint}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Typografie">
        {TYPE_TOKENS.map((entry) => (
          <div className="ml-scale-row" key={entry.token}>
            <span className="ml-scale-row__label">
              {entry.token}
              <br />
              {entry.note}
            </span>
            <span style={{ fontSize: `var(${entry.token})` }}>{entry.sample}</span>
          </div>
        ))}
      </Card>

      <Card title="Abstände">
        {SPACE_TOKENS.map((entry) => (
          <div className="ml-scale-row" key={entry.token}>
            <span className="ml-scale-row__label">
              {entry.token} · {entry.value}px
            </span>
            <span className="ml-space-bar" style={{ width: entry.value * 4 }} />
          </div>
        ))}
      </Card>

      <Card title="Buttons &amp; Zustände">
        <div className="ml-page-head__row">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="quiet" iconAfter="chevron-right">
            Quiet
          </Button>
          <Button variant="primary" disabled>
            Disabled
          </Button>
          <Button variant="secondary" disabled>
            Disabled
          </Button>
        </div>
        <div className="ml-page-head__row">
          <Button variant="primary" size="sm" icon="download">
            Klein
          </Button>
          <ButtonLink to="/library" variant="secondary" size="sm" iconAfter="chevron-right">
            Als Link
          </ButtonLink>
          <Badge tone="accent">Badge akzent</Badge>
          <Badge tone="ok" dot>
            live
          </Badge>
          <Badge tone="warn" dot>
            Vorbereitung
          </Badge>
          <Badge mono>mono-badge</Badge>
        </div>
      </Card>

      <Card title="ProgressBar">
        <ProgressBar label="Verifikation" value={0} />
        <ProgressBar label="Import" value={45} />
        <ProgressBar label="Abgeschlossen" value={100} />
        <ProgressBar label="Unbestimmter Ablauf (MCP-Polling)" indeterminate />
        <ProgressBar label="Neutral" value={62} tone="neutral" size="sm" />
      </Card>

      <Card title="Eingabefelder">
        <TextField label="Standard" placeholder="z. B. mood_energetic_intense" hint="Hilfetext unter dem Feld" />
        <TextField label="Mit Fehler" defaultValue="mood_xyz99" error="Unbekannte Animation im Katalog." />
        <TextField label="Deaktiviert" placeholder="nicht editierbar" disabled />
      </Card>

      <Card title="Hinweisbausteine">
        <div className="ml-note">
          <span className="ml-note__icon">
            <Icon name="info" />
          </span>
          <div className="ml-note__body">
            <strong>Akzent-Hinweis</strong>
            <span>Für ehrliche Statusmeldungen und in-Vorbereitung-Hinweise.</span>
          </div>
        </div>
        <div className="ml-note ml-note--neutral">
          <span className="ml-note__icon">
            <Icon name="alert" />
          </span>
          <div className="ml-note__body">
            <strong>Neutraler Hinweis</strong>
            <span>Für Warnungen und Fehlerzustände mit Handlungsbedarf.</span>
          </div>
        </div>
      </Card>
    </div>
  );
}
