import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { pluginLineNumbers } from '@expressive-code/plugin-line-numbers';

// Sidebar order mirrors the recommended reading order from docs/index.md.
const page = (label, slug) => ({ label, slug });

export default defineConfig({
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    starlight({
      title: 'MoodLab — Dokumentation',
      description:
        'Dokumentation zum MoodLab Animation Studio: Benutzerhandbuch, Entwicklerdoku und Hinweise für KI-Agenten.',
      locales: {
        root: { label: 'Deutsch', lang: 'de' },
      },
      sidebar: [
        { label: 'Übersicht', link: '/' },
        {
          label: 'Benutzerhandbuch',
          items: [
            page('Schnellstart', 'user/schnellstart'),
            page('Editor', 'user/editor'),
            page('Timeline', 'user/timeline'),
            page('Assistent', 'user/assistant'),
            page('Bibliothek', 'user/library'),
            page('Export nach Figura', 'user/export-figura'),
            page('FAQ', 'user/faq'),
          ],
        },
        {
          label: 'Entwicklerdoku',
          items: [
            page('Architektur', 'developer/architecture'),
            page('Lokale Entwicklung', 'developer/local-development'),
            page('Datenmodell', 'developer/data-model'),
            page('Contributing', 'developer/contributing'),
          ],
        },
        {
          label: 'Doku für KI-Agenten',
          items: [
            page('MCP-Setup', 'agents/mcp-setup'),
            page('Tool-Referenz', 'agents/tool-reference'),
            page('Beispiel-Workflows', 'agents/example-workflows'),
            page('Sicherheitsmodell', 'agents/security-model'),
            page('Repo-Regeln', 'agents/repo-rules'),
          ],
        },
        {
          label: 'Referenz',
          items: [page('Repo-Architektur', 'reference/repo-architecture')],
        },
      ],
      expressiveCode: {
        plugins: [pluginLineNumbers()],
        defaultProps: { showLineNumbers: true },
      },
    }),
  ],
});
