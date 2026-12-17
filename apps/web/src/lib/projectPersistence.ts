/**
 * Projekt-Persistenz-Layer der Web-App (Mission 3, Abschnitt A + Szenario D).
 *
 * Diese Schicht verdrahtet die alten Routen (HomePage/EditorPage/ImportPage)
 * vollstaendig mit dem echten, IndexedDB-basierten `ProjectStore`, statt der
 * bisherigen Legacy-Metadatenliste in localStorage. Dadurch restauriert ein
 * GESAMTES Projekt (Modell-Rohdaten inkl. Texturen + Animationen) nach einer
 * echten Browser-Sitzung wieder — zuvor wurden nur Namen/Zeitstempel
 * gespeichert und beim Editor wurden IMMER die 21 statischen Bibliotheks-
 * Clips gezeigt, nicht die Projekt-Animationen (Szenario-D-Bug).
 *
 * Aufteilung:
 *  - PRIMARY: vollstaendige `.moodlab.json`-Dokumente liegen im
 *    `ProjectStore` (IndexedDB im Browser, In-Memory im Node-Test). Diese
 *    Schicht kapselt den asynchronen Zugriff fuer die Routen.
 *  - LEGACY-READ-PATH (nur als dokumentierter Migrations-Fallback):
 *    Die alte `moodlab.projects`-Metadatenliste in localStorage enthielt
 *    AUSSCHLIESSESSLICH Namen/Zeitstempel/Animationsnamen — KEINE Modell-,
 *    Textur- oder Animationsdaten (die Daten sind dort nie gespeichert
 *    worden). Beim Lesen einer solchen Alt-Zeile wird daher ein Dokument aus
 *    der geteilten Animationsbibliothek neu aufgesetzt (konsistent
 *    `clips.length === animationNames.length`), damit der Editor ueberhaupt
 *    etwas zeigen kann. Das ist ehrlich begrenzt: die eingebetteten Assets
 *    der Alt-Sitzungen sind unwiederbringlich, weil sie im Legacy-Schema nie
 *    lagen. `migrateLegacyToStore()` fuehrt diese Konversion einmalig aus
 *    und fuehrt die Alt-Zeilen in den echten Store ueber.
 *
 * Szenario D (Datenkonsistenz): `buildEditorProjectClips` ist DIE eine
 * kanonische Zuordnung "Projektdokument -> Editor-Clips". Sowohl die
 * EditorPage als auch die Regressionstests nutzen sie, sodass Anzeige- und
 * Dateizaehler immer uebereinstimmen (`animations.length === animationNames`).
 */

import {
  createMoodLabProject,
  parseMoodLabProject,
  type AnimationClip,
  type AnimationDocument,
  type BoneRef,
  type ElementRef,
  type MoodLabProjectDocument,
} from '@moodlab/animation-core';
import { MOOD_LIBRARY, figuraAnimationSchema } from '../data/library';
import type { ParsedBbmodel } from '@moodlab/figura-format';
import type { FiguraAnimation } from '../types/figura';
import { collectBones, documentFromClips, moodAnimationToClip, type BoneInfo } from './editorModel';
import {
  ProjectStore,
  createDefaultBackend,
  listProjects,
  nextProjectId,
  type KeyValueBackend,
  type MoodLabProject,
  type SettingsStorageLike,
  type StoredProject,
  type StoredProjectSummary,
} from './projectStore';

/* ------------------------------------------------------------------ */
/* Oeffentliches Datenmodell                                            */
/* ------------------------------------------------------------------ */

export type ProjectOrigin = 'store' | 'legacy';

export interface ProjectListItem {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  source: 'neu' | 'datei' | 'import';
  fileName?: string;
  schemaVersion: number;
  approxBytes: number;
  animationNames: string[];
  /** 'store' = vollstaendiges Dokument; 'legacy' = Alt-Metadatenzeile. */
  origin: ProjectOrigin;
}

export interface OpenedProject {
  id: string;
  name: string;
  /** Vollstaendiges `.moodlab.json`-Dokument inkl. Modell-/Textur-/Animationsdaten. */
  document: MoodLabProjectDocument;
  animationNames: string[];
  source: 'neu' | 'datei' | 'import';
  fileName?: string;
  updatedAt: string;
  approxBytes: number;
  origin: ProjectOrigin;
}

/** Editor-Darstellung eines Projekts (Clips == Dokument-Animationen). */
export interface EditorView {
  clips: AnimationClip[];
  document: AnimationDocument;
  bones: BoneInfo[];
  clipCount: number;
}

export interface CreateProjectOptions {
  source?: 'neu' | 'datei' | 'import';
  fileName?: string;
}

/* ------------------------------------------------------------------ */
/* Reine Zuordnungs-Helfer (DOM-frei, testbar)                          */
/* ------------------------------------------------------------------ */

/**
 * KANONISCHE Zuordnung Projektdokument -> Editor-Clips (Szenario-D-Reparatur).
 * Frueher hat die EditorPage hier IMMER `MOOD_LIBRARY` (21 statische Clips)
 * benutzt und die Projekt-Animationen ignoriert. Jetzt bilden die Clips die
 * Animationen des Dokumentes ab — Anzeige- und Dateizaehler stimmen ueberein.
 * Der Rueckgabewert ist ein Klon pro Clip, damit der Editor das Dokument
 * mutieren kann, ohne das gespeicherte Projekt zu veraendern.
 */
export function buildEditorProjectClips(document: MoodLabProjectDocument): AnimationClip[] {
  return parseMoodLabProject(document).animations.map((clip) => structuredClone(clip));
}

/** Anzahl sichtbarer Editor-Animationen = Anzahl Dokument-Animationen. */
export function countEditorAnimations(document: MoodLabProjectDocument): number {
  return buildEditorProjectClips(document).length;
}

/** Vollstaendige Editor-Ansicht (Clips + Dokument + Bones) aus einem Projekt. */
export function buildEditorView(document: MoodLabProjectDocument): EditorView {
  const clips = buildEditorProjectClips(document);
  const editorDocument = documentFromClips(clips, parseMoodLabProject(document).meta.name);
  return { clips, document: editorDocument, bones: collectBones(editorDocument), clipCount: clips.length };
}

/**
 * Baut aus den aktuellen Editor-Clips wieder ein gueltiges
 * `.moodlab.json`-Dokument und uebernimmt dabei Modell-/Textur-/Meta-Block
 * des gespeicherten Projektes (verlustfrei). Wird fuer Autosave genutzt.
 */
export function mergeProjectFromClips(
  base: MoodLabProjectDocument,
  clips: readonly AnimationClip[],
  now: string = new Date().toISOString(),
): MoodLabProjectDocument {
  const parsed = parseMoodLabProject(base);
  const doc = createMoodLabProject({
    name: parsed.meta.name,
    description: parsed.meta.description,
    category: parsed.meta.category,
    tags: parsed.meta.tags,
    now,
  });
  doc.schemaVersion = parsed.schemaVersion;
  doc.modelRef = parsed.modelRef ? structuredClone(parsed.modelRef) : null;
  doc.meta.createdAt = parsed.meta.createdAt || now;
  doc.meta.updatedAt = now;
  doc.animations = clips.map((clip) => structuredClone(clip));
  return parseMoodLabProject(doc);
}

/* ------------------------------------------------------------------ */
/* Datei-Klassifikation + Dokument-Aufbau aus Modell-/Animationsdaten  */
/* ------------------------------------------------------------------ */

function collectRawAnimations(data: Record<string, unknown>): unknown[] {
  if (data['format'] === 'figura-animation' && data['animation'] && typeof data['animation'] === 'object') {
    return [data['animation']];
  }
  if (Array.isArray(data['animations'])) return data['animations'];
  return [];
}

function rawName(value: unknown): string {
  return value && typeof value === 'object' ? String((value as { name?: unknown }).name ?? '') : '';
}

function extractBones(data: Record<string, unknown>): BoneRef[] {
  const groups = Array.isArray(data['groups']) ? (data['groups'] as Array<Record<string, unknown>>) : [];
  return groups.map((g, i) => ({
    uuid: typeof g['uuid'] === 'string' && g['uuid'] ? (g['uuid'] as string) : `bone-${i}`,
    name: rawName(g),
    parent: typeof g['parent'] === 'string' && g['parent'] ? (g['parent'] as string) : null,
  }));
}

function extractElements(data: Record<string, unknown>): ElementRef[] {
  const elements = Array.isArray(data['elements']) ? (data['elements'] as Array<Record<string, unknown>>) : [];
  return elements.map((e, i) => ({
    uuid: typeof e['uuid'] === 'string' && e['uuid'] ? (e['uuid'] as string) : `element-${i}`,
    name: rawName(e) || `Element ${i + 1}`,
  }));
}

function baseName(fileName: string): string {
  return fileName.replace(/\.(json|bbmodel|moodlab)$/i, '');
}

/**
 * Baut aus einer geoeffneten Datei (rohes `.json`/`.bbmodel`/`.moodlab.json`)
 * ein echtes Projekt-Dokument. Liefert `null`, wenn die Datei weder ein
 * gueltiges `.moodlab.json` ist noch Animationen enthaelt (ehrlich: kein
 * Projekt erkannt). Ein erkanntes `.moodlab.json` wird inkl. Modell-Rohdaten
 * und Texturen verlustfrei uebernommen; ein Modell/BBundle wird mit Modell-
 * rohdaten (ganzes Dokument) + Animationen eingebettet.
 */
export function buildDocumentFromFile(
  data: unknown,
  fileName: string,
  now: string = new Date().toISOString(),
): MoodLabProjectDocument | null {
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  // 1) Bereits ein gueltiges .moodlab.json-Projekt (inkl. Modell-/Textur-/Animationsdaten).
  if ('schemaVersion' in record && 'animations' in record && Array.isArray(record['animations'])) {
    try {
      return parseMoodLabProject(record);
    } catch {
      // nicht als Projekt lesbar -> als Modell/Animationsbundle behandeln
    }
  }
  // 2) Rohes Modell/Animationsbundle (Figura-Export / .bbmodel).
  const rawAnimations = collectRawAnimations(record);
  if (rawAnimations.length === 0) return null;
  const clips = rawAnimations.map((raw) => toClipFromRaw(raw));
  const doc = createMoodLabProject({ name: baseName(fileName), now });
  doc.animations = clips;
  const hasModelData = 'textures' in record || 'elements' in record || 'groups' in record;
  doc.modelRef = hasModelData
    ? {
        source: fileName,
        bones: extractBones(record),
        elements: extractElements(record),
        raw: structuredClone(record),
      }
    : null;
  return parseMoodLabProject(doc);
}

function toClipFromRaw(raw: unknown): AnimationClip {
  const animation = figuraAnimationSchema.parse(raw) as unknown as FiguraAnimation;
  return moodAnimationToClip(animation);
}

/* ------------------------------------------------------------------ */
/* Persistenz-Fassade (asynchroner Zugriff fuer die Routen)            */
/* ------------------------------------------------------------------ */

export interface ProjectPersistenceOptions {
  store?: ProjectStore;
  storeBackend?: KeyValueBackend;
  settings?: SettingsStorageLike | null;
}

export class ProjectPersistence {
  private readonly store: ProjectStore;
  private readonly settings: SettingsStorageLike | null | undefined;

  constructor(options: ProjectPersistenceOptions = {}) {
    this.store = options.store ?? new ProjectStore(options.storeBackend ?? createDefaultBackend());
    this.settings = options.settings;
  }

  private legacyRows(): MoodLabProject[] {
    try {
      return listProjects(this.settings ?? undefined);
    } catch {
      return [];
    }
  }

  /** Alle Projekte: zuerst der echte Store, dann Alt-Metadatenzeilen. */
  async list(): Promise<ProjectListItem[]> {
    const summaries = await this.store.list();
    const out: ProjectListItem[] = summaries.map((s) => this.summaryToList(s, 'store'));
    const known = new Set(out.map((p) => p.id));
    for (const legacy of this.legacyRows()) {
      if (known.has(legacy.id)) continue;
      out.push(this.legacyToList(legacy));
    }
    out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name));
    return out;
  }

  /**
   * Oeffnet ein Projekt: PRIMARY aus dem echten Store, sonst dokumentierter
   * Legacy-Migrations-Fallback (Alt-Zeilen ohne gespeicherte Daten werden aus
   * der geteilten Bibliothek neu aufgesetzt).
   */
  async open(id: string): Promise<OpenedProject | null> {
    const record = await this.store.load(id);
    if (record) return this.toOpened(record);
    const legacy = this.legacyRows().find((p) => p.id === id);
    if (!legacy) return null;
    return this.legacyToOpened(legacy);
  }

  /**
   * Neues Projekt (ueber die geteilten 21 Bibliotheks-Animationen gesetzt):
   * wird vollstaendig im echten Store persistiert.
   */
  async createNew(name: string, options: CreateProjectOptions = {}): Promise<OpenedProject> {
    const clips = MOOD_LIBRARY.map((entry) => moodAnimationToClip(entry.source));
    const doc = createMoodLabProject({ name: name.trim() || 'Neues Projekt' });
    doc.animations = clips.map((c) => structuredClone(c));
    const stored = await this.store.save(doc, {
      id: nextProjectId(),
      source: options.source ?? 'neu',
      ...(options.fileName ? { fileName: options.fileName } : {}),
    });
    return this.toOpened(stored);
  }

  /** Neues Studio-Projekt mit vollständigem Original-Rig und Originalclips. */
  async createFromModel(name: string, model: ParsedBbmodel): Promise<OpenedProject> {
    const doc = createMoodLabProject({ name: name.trim() || 'Neues Projekt' });
    doc.animations = structuredClone(model.document.clips);
    doc.modelRef = {
      source: 'COPYBaseModel.bbmodel',
      bones: model.model.bones.map(({ uuid, name, parent }) => ({ uuid, name, parent })),
      elements: model.model.elements.map(({ uuid, name }) => ({ uuid, name })),
      raw: structuredClone(model.raw),
    };
    return this.toOpened(await this.store.save(doc, { id: nextProjectId(), source: 'neu', fileName: 'COPYBaseModel.bbmodel' }));
  }

  /** Speichert ein vorhandenes Dokument (vollstaendig) im echten Store. */
  async saveDocument(
    document: MoodLabProjectDocument,
    options: CreateProjectOptions & { id?: string } = {},
  ): Promise<StoredProject> {
    return this.store.save(document, {
      ...(options.id ? { id: options.id } : {}),
      source: options.source ?? 'import',
      ...(options.fileName ? { fileName: options.fileName } : {}),
    });
  }

  /**
   * Speichert eine geoeffnete Projekt-/Modelldatei als vollstaendiges
   * Projekt (inkl. Modell-/Textur-/Animationsdaten) im echten Store.
   * Liefert `null`, wenn die Datei kein Projekt erkennen laesst.
   */
  async recordFileProject(data: unknown, fileName: string): Promise<OpenedProject | null> {
    const doc = buildDocumentFromFile(data, fileName);
    if (!doc) return null;
    const stored = await this.store.save(doc, { source: 'datei', fileName });
    return this.toOpened(stored);
  }

  /** Kanonischer `.moodlab.json`-Export eines gespeicherten Projekts. */
  async exportProjectJson(id: string): Promise<string> {
    return this.store.exportJson(id);
  }

  /**
   * Legacy-Metadatenzeilen in echte Store-Dokumente ueberfuehren (einmalige
   * Migration). Liefert die Anzahl der migrierten Zeilen. Siehe Modul-
   * dokumentation: Alt-Zeilen bergen keine Assets, daher Bibliotheks-Seed.
   */
  async migrateLegacyToStore(): Promise<number> {
    let migrated = 0;
    for (const legacy of this.legacyRows()) {
      const existing = await this.store.load(legacy.id);
      if (existing) continue;
      const opened = this.legacyToOpened(legacy);
      await this.store.save(opened.document, {
        id: legacy.id,
        source: legacy.source,
        ...(legacy.fileName ? { fileName: legacy.fileName } : {}),
      });
      migrated += 1;
    }
    return migrated;
  }

  /* ---------------- interne Abbildungen ---------------- */

  private summaryToList(s: StoredProjectSummary, origin: ProjectOrigin): ProjectListItem {
    return {
      id: s.id,
      name: s.name,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      source: s.source,
      ...(s.fileName ? { fileName: s.fileName } : {}),
      schemaVersion: s.schemaVersion,
      approxBytes: s.approxBytes,
      animationNames: [...s.animationNames],
      origin,
    };
  }

  private legacyToList(legacy: MoodLabProject): ProjectListItem {
    return {
      id: legacy.id,
      name: legacy.name,
      createdAt: legacy.createdAt,
      updatedAt: legacy.createdAt,
      source: legacy.source,
      ...(legacy.fileName ? { fileName: legacy.fileName } : {}),
      schemaVersion: 1,
      approxBytes: 0,
      animationNames: [...legacy.animationNames],
      origin: 'legacy',
    };
  }

  private legacyToOpened(legacy: MoodLabProject): OpenedProject {
    // Dokumentierter Legacy-Fallback: nur Namen/Timestamps sind erhalten,
    // die eingebetteten Daten nie. Editor-Content wird aus der geteilten
    // Bibliothek neu aufgesetzt (konsistent clips == animationNames).
    const clips = MOOD_LIBRARY.map((entry) => moodAnimationToClip(entry.source));
    const doc = createMoodLabProject({ name: legacy.name, now: legacy.createdAt });
    doc.animations = clips.map((c) => structuredClone(c));
    return {
      id: legacy.id,
      name: legacy.name,
      document: parseMoodLabProject(doc),
      animationNames: doc.animations.map((a) => a.name),
      source: legacy.source,
      ...(legacy.fileName ? { fileName: legacy.fileName } : {}),
      updatedAt: legacy.createdAt,
      approxBytes: 0,
      origin: 'legacy',
    };
  }

  private toOpened(record: StoredProject): OpenedProject {
    const document = parseMoodLabProject(record.document);
    return {
      id: record.id,
      name: record.name,
      document,
      animationNames: document.animations.map((a) => a.name),
      source: record.source,
      ...(record.fileName ? { fileName: record.fileName } : {}),
      updatedAt: record.updatedAt,
      approxBytes: record.approxBytes,
      origin: 'store',
    };
  }
}

/* ------------------------------------------------------------------ */
/* Browser-Singleton + Sitzungs-Reset (Tests)                           */
/* ------------------------------------------------------------------ */

let instance: ProjectPersistence | null = null;

/** Liefert die App-weite Fassade (IndexedDB im Browser). */
export function getProjectPersistence(): ProjectPersistence {
  if (!instance) instance = new ProjectPersistence();
  return instance;
}

/**
 * Ersetzt die App-weite Fassade (z.B. fuer Tests: "Sitzung zerstoeren" =
 * neue Fassade ueber denselben persistierten Datenbestand). Ohne Argumente
 * entsteht eine frische Fassade ueber dem Standard-Backend.
 */
export function resetProjectPersistence(options: ProjectPersistenceOptions = {}): ProjectPersistence {
  instance = new ProjectPersistence(options);
  return instance;
}
