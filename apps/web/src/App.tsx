import { Route, Routes } from 'react-router-dom';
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

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="editor" element={<EditorPage />} />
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
