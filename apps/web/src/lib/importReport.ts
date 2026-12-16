import type { ImportReport } from './projectStore';
import { classifyProject } from './projectDocument';

const COUNT_KEYS = ['elements', 'groups', 'outliner', 'textures', 'animations', 'variable_placeholder_buttons'] as const;

export type ImportKind =
  | 'moodlab-project'
  | 'figura-model'
  | 'figura-animation-export'
  | 'figura-animation'
  | 'blockbench-projekt'
  | 'unbekannt';

export interface ParsedImport extends ImportReport {
  kind: ImportKind;
  kindLabel: string;
}

function countValues(value: unknown): number {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === 'object') return Object.keys(value).length;
  return 0;
}

/** Echte Strukturanalyse einer importierten JSON/BBModel-Datei. */
export function buildParsedImport(fileName: string, fileSize: number, data: unknown): ParsedImport {
  const isRecord = data !== null && typeof data === 'object' && !Array.isArray(data);
  const record = isRecord ? (data as Record<string, unknown>) : {};
  const topLevelKeys = isRecord ? Object.keys(record) : [];

  const counts: Record<string, number> = {};
  for (const key of COUNT_KEYS) {
    if (key in record) {
      const count = countValues(record[key]);
      if (count > 0) counts[key] = count;
    }
  }

  let animations: string[] = [];
  if (Array.isArray(record.animations)) {
    animations = record.animations
      .map((entry) => (entry && typeof entry === 'object' ? String((entry as { name?: unknown }).name ?? '') : ''))
      .filter((name) => name.length > 0);
  } else if (record.animation && typeof record.animation === 'object') {
    const name = (record.animation as { name?: unknown }).name;
    if (typeof name === 'string' && name.length > 0) animations = [name];
  }

  let kind: ImportKind = 'unbekannt';
  // Gemeinsames .moodlab.json-Schema (@moodlab/animation-core, schemaVersion 1).
  const project = classifyProject(data);
  if (project.ok) {
    kind = 'moodlab-project';
    animations = project.animationNames;
  } else if (record.format === 'figura-animation' && record.animation) {
    kind = 'figura-animation-export';
  } else if (record.name && record.animators) {
    kind = 'figura-animation';
  } else if (Array.isArray(record.animations) && Array.isArray(record.elements) && Array.isArray(record.outliner)) {
    kind = 'figura-model';
  } else if (record.meta && record.elements && record.outliner) {
    kind = 'blockbench-projekt';
  }

  const kindLabel: Record<ImportKind, string> = {
    'moodlab-project': 'MoodLab-Projekt (.moodlab.json, schemaVersion 1)',
    'figura-model': 'Figura/Blockbench-Modell',
    'figura-animation-export': 'MoodLab Animations-Export',
    'figura-animation': 'Einzelne Figura-Animation',
    'blockbench-projekt': 'Blockbench-Projekt',
    unbekannt: 'Unbekannte JSON-Struktur',
  };

  return {
    fileName,
    fileSize,
    parsed: true,
    topLevelKeys,
    counts,
    animations,
    kind,
    kindLabel: kindLabel[kind],
  };
}
