import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { ThemeProvider } from './theme/ThemeProvider';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';

/**
 * GitHub-Pages-Subpath (Mission 2, Abschnitt 12): `import.meta.env.BASE_URL`
 * ist fuer den Normal-Build '/', fuer den Pages-Build z.B.
 * '/figura/moodlab/'. React-Router braucht dasselbe Basis-Verzeichnis, damit
 * direkte Links auf unteren Routen nicht im 404 landen.
 */
const basename = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/';
if (import.meta.env.DEV && basename !== '/') {
  console.info(`[MoodLab] Dev-Router mit Base '${basename}' (PUBLIC_BASE_PATH gesetzt)`);
}

const container = document.getElementById('root');
if (!container) {
  throw new Error('[MoodLab] #root fehlt in index.html');
}

createRoot(container).render(
  <StrictMode>
    <ThemeProvider>
      <BrowserRouter basename={basename}>
        <App />
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
);
