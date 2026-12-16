import { assertNonEmptyString } from './guards';

export interface ReadProgress {
  loaded: number;
  total: number;
}

/**
 * Liest eine Datei als Text mit echtem, determiniertem Byte-Fortschritt
 * (FileReader.onprogress) — die ProgressBar zeigt reale Lesearbeit.
 */
export function readTextFileWithProgress(
  file: File,
  onProgress: (progress: ReadProgress) => void,
): Promise<string> {
  assertNonEmptyString('file.name', file.name);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress({ loaded: event.loaded, total: event.total });
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Lesefehler'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsText(file);
  });
}

export async function readJsonFileWithProgress(
  file: File,
  onProgress: (progress: ReadProgress) => void,
): Promise<unknown> {
  const text = await readTextFileWithProgress(file, onProgress);
  return JSON.parse(text);
}
