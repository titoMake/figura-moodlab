import { Badge, Card } from '../components/Card';
import { ButtonLink } from '../components/Button';

interface FeatureRow {
  feature: string;
  route: string;
  state: 'live' | 'vorbereitung';
  note: string;
}

const FEATURES: readonly FeatureRow[] = [
  {
    feature: 'Startseite mit Projekt-Aktionen',
    route: '/',
    state: 'live',
    note: 'Neues Projekt, Projektdatei öffnen, Avatar importieren, Schnellstart — alle Aktionen real verdrahtet.',
  },
  {
    feature: 'Animationsbibliothek (24 eigene Demo-Einträge)',
    route: '/library',
    state: 'live',
    note: 'Eigene Demo-Daten (mood-animations.json), Suche, Kategoriefilter, Karten-/Listenansicht.',
  },
  {
    feature: 'JSON-Download je Animation',
    route: '/library',
    state: 'live',
    note: 'Reproduzierbar identischer Export inklusive Original-Keyframes.',
  },
  {
    feature: 'Timeline-Editor mit Keyframes',
    route: '/editor/mood_energetic_intense',
    state: 'live',
    note: 'Echte Bone-Tracks, Ticks, Detailwerte pro Keyframe.',
  },
  {
    feature: 'Avatar-Strukturanalyse',
    route: '/import',
    state: 'live',
    note: 'Lokaler Datei-Import mit echtem Lesefortschritt und Zählung der Modellbestandteile.',
  },
  {
    feature: 'Design-System (Tokens, Hell/Dunkel)',
    route: '/design',
    state: 'live',
    note: 'CSS-Variablen, beide Paletten, Komponenten mit allen Zuständen.',
  },
  {
    feature: '3D-Viewport & Pose-Sliders',
    route: '/editor',
    state: 'vorbereitung',
    note: 'Geplant als WebGL-Vorschau mit Pose-Adaption; Navigation und Datengrundlage stehen bereits.',
  },
  {
    feature: 'MCP-Server-Tooling',
    route: '/mcp',
    state: 'vorbereitung',
    note: 'Referenz-Konfiguration dokumentiert, Server selbst noch nicht implementiert.',
  },
  {
    feature: 'Figura-Export (bbmodel/avm)',
    route: '/library',
    state: 'vorbereitung',
    note: 'Rueckschreiben in Modellformate folgt; aktuell wird die Original-JSON exportiert.',
  },
];

export function StatusPage() {
  return (
    <div className="ml-page">
      <header className="ml-page-head">
        <p className="ml-eyebrow">Ehrlicher Ausbaustand</p>
        <h1 className="ml-page-title">Status</h1>
        <p className="ml-subtle">
          Was live ist, ist verlinkbar und getestet; was in Vorbereitung ist, taucht nirgends als scheinbar
          funktionierender Button auf.
        </p>
      </header>

      <div className="ml-table">
        <table>
          <thead>
            <tr>
              <th scope="col">Funktion</th>
              <th scope="col">Status</th>
              <th scope="col">Route</th>
              <th scope="col">Anmerkung</th>
            </tr>
          </thead>
          <tbody>
            {FEATURES.map((row) => (
              <tr key={row.feature}>
                <td>{row.feature}</td>
                <td>
                  {row.state === 'live' ? (
                    <Badge tone="ok" dot>
                      live
                    </Badge>
                  ) : (
                    <Badge tone="warn" dot>
                      Vorbereitung
                    </Badge>
                  )}
                </td>
                <td>
                  <ButtonLink to={row.route} variant="quiet" size="sm">
                    <span className="ml-mono">{row.route}</span>
                  </ButtonLink>
                </td>
                <td style={{ whiteSpace: 'normal' }}>{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Card
        title="Datenherkunft"
        description={
          'Alle Animationen der Bibliothek stammen aus der eigenständig generierten Demo-Bibliothek ' +
          '(tests/own-animation-fixtures, eigener Demo-Körper demo.bbmodel.json) und sind per Import zur ' +
          'Build-Zeit eingebettet; verwaendete Altbestandsdaten sind daraus entfernt.'
        }
      />
    </div>
  );
}
