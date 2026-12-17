import { parseBbmodel, type ParsedBbmodel } from '@moodlab/figura-format';

export const ORIGINAL_MODEL_URL = import.meta.env.BASE_URL + 'models/COPYBaseModel.bbmodel';

export async function loadOriginalModel(signal?: AbortSignal): Promise<ParsedBbmodel> {
  const response = await fetch(ORIGINAL_MODEL_URL, { cache: 'no-cache', ...(signal ? { signal } : {}) });
  if (!response.ok) throw new Error('Originalmodell konnte nicht geladen werden: HTTP ' + response.status);
  const model = parseBbmodel(await response.text());
  if (model.model.elements.length !== 340 || model.model.textures.length !== 51 || model.document.clips.length !== 18) {
    throw new Error('Die geladene Datei entspricht nicht dem erwarteten Originalmodell.');
  }
  return model;
}
