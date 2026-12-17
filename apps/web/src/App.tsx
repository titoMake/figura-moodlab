import { Route, Routes, useSearchParams } from 'react-router-dom';
import { OriginalAvatarPage } from './routes/OriginalAvatarPage';
import { AppShell } from './components/AppShell';
import { AnimatorAssistant } from './components/AnimatorAssistant';
import { DesignPage } from './routes/DesignPage';
import { EditorPage } from './routes/EditorPage';
import { HomePage } from './routes/HomePage';
import { ImportPage } from './routes/ImportPage';
import { LibraryPage } from './routes/LibraryPage';
import { McpPage } from './routes/McpPage';
import { NotFoundPage } from './routes/NotFoundPage';
import { StatusPage } from './routes/StatusPage';

function EditorEntry() {
  const [params] = useSearchParams();
  if (params.has('project') || params.has('clip') || params.get('model') === 'demo') return <EditorPage />;
  return <OriginalAvatarPage />;
}

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<OriginalAvatarPage />} />
        <Route path="projects" element={<HomePage />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="editor" element={<EditorEntry />} />
        <Route path="editor/:animationName" element={<EditorPage />} />
        <Route path="assistant" element={<AnimatorAssistant />} />
        <Route path="import" element={<ImportPage />} />
        <Route path="mcp" element={<McpPage />} />
        <Route path="status" element={<StatusPage />} />
        <Route path="design" element={<DesignPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
