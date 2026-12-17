import { useEffect, useState } from 'react';
import type { ParsedBbmodel } from '@moodlab/figura-format';
import { loadOriginalModel } from '../lib/originalModel';
import { AnimationEditor } from '../components/AnimationEditor';
import { ButtonLink } from '../components/Button';
import { collectBones } from '../lib/editorModel';

export function OriginalAvatarPage() {
  const [parsed, setParsed] = useState<ParsedBbmodel | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void loadOriginalModel(controller.signal)
      .then((model) => { if (!controller.signal.aborted) setParsed(model); })
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : String(err)); });
    return () => controller.abort();
  }, []);
  if (!parsed) return (
    <div className="ml-page">
      <div className="ml-empty" role={error ? 'alert' : 'status'}>
        <strong>{error ?? 'Originalmodell wird geladen …'}</strong>
        <span>COPYBaseModel.bbmodel</span>
        {error && <ButtonLink to="/projects" variant="secondary">Zu Projekten</ButtonLink>}
      </div>
    </div>
  );
  return <AnimationEditor
    document={parsed.document}
    bones={collectBones(parsed.document, parsed.model.bones)}
    model={parsed}
    title="COPYBaseModel"
    subtitle={parsed.document.clips.length + ' Originalanimationen · ' + parsed.model.textures.length + ' Texturen'}
  />;
}
