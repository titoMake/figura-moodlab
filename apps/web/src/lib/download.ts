import type { MoodEntry } from '../data/library';
import { assertNonEmptyString } from './guards';

export const EXPORT_FORMAT = 'figura-animation' as const;
export const EXPORT_FORMAT_VERSION = 1 as const;

/**
 * Erzeugt eine reproduzierbar-identische Export-Datei: kein Timestamp, keine
 * Zufalls-IDs — bei gleichem Stand kommt byte-identisches JSON heraus.
 */
export function buildAnimationExport(entry: MoodEntry): string {
  const payload = {
    format: EXPORT_FORMAT,
    format_version: EXPORT_FORMAT_VERSION,
    generator: 'MoodLab 0.1.0',
    provenance: {
      source: 'packages/figura-format/data/source-model.json',
      animation_name: entry.name,
      category: entry.category,
    },
    animation: entry.source,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function animationExportFilename(entry: MoodEntry): string {
  assertNonEmptyString('entry.name', entry.name);
  return `${entry.name}.animation.json`;
}

/** Laedt Text als Blob herunter — echte Browser-Aktion, kein Platzhalter. */
export function downloadTextFile(filename: string, text: string): void {
  assertNonEmptyString('filename', filename);
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
