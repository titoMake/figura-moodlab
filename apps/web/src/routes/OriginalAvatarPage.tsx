import { useEffect, useState } from 'react';
import { parseBbmodel, type ParsedBbmodel } from '@moodlab/figura-format';
import { AnimationEditor } from '../components/AnimationEditor';
import { ButtonLink } from '../components/Button';
import { collectBones } from '../lib/editorModel';

const MODEL_URL = import.meta.env.BASE_URL + 'models/COPYBaseModel.bbmodel';

export function OriginalAvatarPage() {
  const [parsed, setParsed] = useState<ParsedBbmodel | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(MODEL_URL, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Modell konnte nicht geladen werden: HTTP ' + response.status);
        return parseBbmodel(await response.text());
      })
      .then((model) => { if (!controller.signal.aborted) setParsed(model); })
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : String(err)); });
    return () => controller.abort();
  }, []);
  if (!parsed) return (
    <div className="ml-page">
      <div className="ml-empty" role={error ? 'alert' : 'status'}>
        <strong>{error ?? 'Originalmodell wird geladen …'}</strong>
        <span>COPYBaseModel.bbmodel</span>
        {error && <ButtonLink to="/editor?model=demo" variant="secondary">Separates Demo-Modell öffnen</ButtonLink>}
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
