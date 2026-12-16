import { useState } from 'react';
import { Badge, Card } from '../components/Card';
import { Button, ButtonLink } from '../components/Button';
import { Icon } from '../components/Icon';

const MCP_CONFIG = `{
  "mcpServers": {
    "moodlab": {
      "command": "node",
      "args": ["packages/mcp-server/dist/index.js"]
    }
  }
}`;

export function McpPage() {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  async function copyConfig(): Promise<void> {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(MCP_CONFIG);
      setCopied(true);
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : 'Zwischenablage nicht verfügbar');
    }
  }

  return (
    <div className="ml-page">
      <header className="ml-page-head">
        <p className="ml-eyebrow">Integration</p>
        <div className="ml-page-head__row">
          <h1 className="ml-page-title">MoodLab MCP-Server</h1>
          <Badge tone="warn" dot>
            In Vorbereitung
          </Badge>
        </div>
        <p className="ml-subtle">
          Der MCP-Server (<code>packages/mcp-server</code>) soll Agenten und Editoren den Zugriff auf die
          Animationsbibliothek geben. Er ist noch nicht live — diese Seite zeigt den geplanten Stand und die
         Referenz-Konfiguration, ohne etwas vorzutäuschen.
        </p>
      </header>

      <Card
        title="Geplante Tools"
        description="Schnittstelle stand jetzt in Planung; noch keines der Tools ist aktuell erreichbar."
        meta={
          <>
            <Badge mono>moodlab.list_animations</Badge>
            <Badge mono>moodlab.get_animation</Badge>
            <Badge mono>moodlab.export_animation</Badge>
          </>
        }
      />

      <Card title="Referenz-Konfiguration (noch nicht aktiv)">
        <code className="ml-code">{MCP_CONFIG}</code>
        <div className="ml-page-head__row">
          <Button variant="secondary" icon="copy" onClick={() => void copyConfig()}>
            In Zwischenablage kopieren
          </Button>
          {copied ? (
            <span role="status" className="ml-muted">
              Kopiert.
            </span>
          ) : null}
          {copyError ? (
            <span role="alert" className="ml-muted">
              Kopieren fehlgeschlagen: {copyError}
            </span>
          ) : null}
        </div>
      </Card>

      <div className="ml-note">
        <span className="ml-note__icon">
          <Icon name="info" />
        </span>
        <div className="ml-note__body">
          <strong>Was heute schon funktioniert</strong>
          <span>
            Die Bibliothek, die JSON-Downloads und der Timeline-Editor arbeiten offline im Browser — ganz ohne
            MCP-Server. Den Ausbaustand siehst du im{' '}
            <ButtonLink to="/status" variant="quiet" size="sm">
              Status-Board
            </ButtonLink>
            .
          </span>
        </div>
      </div>
    </div>
  );
}
