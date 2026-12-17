/**
 * Persistenter Projektspeicher fuer die Web-App (Mission 2, Abschnitt 4).
 *
 * Aufteilung — bewusst und getestet:
 *  - VOLLSTAENDIGE Projektdokumente (`.moodlab.json`, inkl. Modell-Rohdaten,
 *    eingebetteten Texturen und Animationen) liegen ueber einen asynchronen
 *    `KeyValueBackend` in IndexedDB (`createIndexedDbBackend`). Fuer
 *    Node/Unit-Tests gibt es einen In-Memory-Backend (`createMemoryBackend`),
 *    der ueber dieselben Schnittstellen laeuft und damit den
 *    "Browser schliessen/Projekt wieder oeffnen"-Pfad strukturell belegt
 *    (Store-Neuaufbau ueber demselben persistierten Datenbestand).
 *  - localStorage bleibt KLEIN: nur kleine Einstellungen (`readSettings`/
 *    `writeSettings`, hart begrenzt auf 8 kB) sowie die Legacy-Metadatenliste
 *    (`MoodLabProject`) fuer die noch nicht migrierten Routen
 *    (HomePage/EditorPage/ImportPage, Besitzer: UI-Welle). Diese Liste
 *    enthaelt ausschliesslich Namen/Zeitstempel/Animationsnamen — KEINE
 *    Modell-, Textur- oder Animationsdaten.
 *
 * Versioniertes Format: gespeist und gelesen wird ausschliesslich ueber das
 * gemeinsame Schema `schemaVersion 1` aus `@moodlab/animation-core`
 * (`createMoodLabProject`/`parseMoodLabProject`/`validateMoodLabProject`) —
 * dieselben Handler wie in `@moodlab/mcp-server`.
 *
 * Alle Fehler liefern maschinenlesbare Codes (`StorageError`) und lesbare
 * Meldungen; vor Datenverlust schuetzen Namensbestaetigung beim Loeschen,
 * Wiederherstellungs-Snapshots und ein Debounce-Autosaver.
 */

import {
  createMoodLabProject,
  parseMoodLabProject,
  ProjectSchemaError,
  type CreateProjectInput,
  type MoodLabProjectDocument,
} from '@moodlab/animation-core';

export type { MoodLabProjectDocument, CreateProjectInput };

/* ------------------------------------------------------------------ */
/* Fehler (lesbar + maschinenlesbar)                                   */
/* ------------------------------------------------------------------ */

export type StorageErrorCode =
  | 'storage_unavailable'
  | 'quota_exceeded'
  | 'write_failed'
  | 'read_failed'
  | 'not_found'
  | 'corrupt_data'
  | 'invalid_input'
  | 'delete_guard';

export class StorageError extends Error {
  readonly code: StorageErrorCode;
  readonly hint: string;
  readonly details: string[];

  constructor(code: StorageErrorCode, message: string, options?: { hint?: string; details?: string[]; cause?: unknown }) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'StorageError';
    this.code = code;
    this.hint = options?.hint ?? '';
    this.details = options?.details ?? [];
  }
}

function requireNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new StorageError('invalid_input', `${label} darf nicht leer sein.`);
  }
  return value;
}

function wrapBackendFailure(err: unknown, action: 'lesen' | 'schreiben'): StorageError {
  if (err instanceof StorageError) return err;
  const name = err instanceof Error ? err.name : '';
  const message = err instanceof Error ? err.message : String(err);
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return new StorageError(
      'quota_exceeded',
      `Der Browserspeicher ist voll — ${action} nicht moeglich.`,
      { hint: 'Projekte exportieren und alte Projekte loeschen, um Platz zu schaffen.', cause: err },
    );
  }
  return new StorageError(action === 'lesen' ? 'read_failed' : 'write_failed', `Speicherfehler beim ${action}: ${message}`, {
    hint: 'Browser-Nebenlaeufigkeit/Speicherzugriff pruefen; der Datenbestand wurde dabei nicht veraendert.',
    cause: err,
  });
}

/* ------------------------------------------------------------------ */
/* Backend-Abstraktion (IndexedDB im Browser, In-Memory fuer Tests)    */
/* ------------------------------------------------------------------ */

export interface KeyValueBackend {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  /** Alle Schluessel mit Praefix (sortiert, deterministisch). */
  keys(prefix: string): Promise<string[]>;
}

/**
 * In-Memory-Backend mit optionalem Speicherlimit — derselbe Fehlercode fuer
 * "voll" wie beim echten IndexedDB-Quota. `data` kann uebergeben werden, um
 * Persistenz ueber Store-Neuaufbauten hinweg zu simulieren.
 */
export function createMemoryBackend(options?: { data?: Map<string, string>; maxBytes?: number }): KeyValueBackend {
  const data = options?.data ?? new Map<string, string>();
  const maxBytes = options?.maxBytes ?? Number.POSITIVE_INFINITY;
  const usedBytes = (): number => {
    let sum = 0;
    for (const [k, v] of data) sum += k.length + v.length;
    return sum;
  };
  return {
    async get(key) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    async set(key, value) {
      const next = usedBytes() - (data.get(key)?.length ?? 0) - (data.has(key) ? key.length : 0) + key.length + value.length;
      if (next > maxBytes) {
        throw new StorageError('quota_exceeded', `Der Browserspeicher ist voll — schreiben nicht moeglich (${next} > ${maxBytes} Einheiten).`, {
          hint: 'Projekte exportieren und alte Projekte loeschen, um Platz zu schaffen.',
        });
      }
      data.set(key, value);
    },
    async delete(key) {
      data.delete(key);
    },
    async keys(prefix) {
      return [...data.keys()].filter((k) => k.startsWith(prefix)).sort();
    },
  };
}

export interface IndexedDbBackendOptions {
  dbName?: string;
  storeName?: string;
}

function isQuotaError(err: unknown): boolean {
  return err instanceof Error && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
}

/**
 * Echter IndexedDB-Backend fuer den Browser (asynchron, ohne externe
 * Abhaengigkeiten). `indexedDB` fehlt in Node — dort wirft der Konstruktor
 * `storage_unavailable` (die Tests nutzen `createMemoryBackend`).
 */
export function createIndexedDbBackend(options: IndexedDbBackendOptions = {}): KeyValueBackend {
  const factory = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  if (!factory) {
    throw new StorageError('storage_unavailable', 'Dieser Kontext stellt keinen IndexedDB-Speicher zur Verfuegung.', {
      hint: 'Im Browser ausfuehren oder createMemoryBackend verwenden.',
    });
  }
  const dbName = options.dbName ?? 'moodlab-projects';
  const storeName = options.storeName ?? 'kv';

  let dbPromise: Promise<IDBDatabase> | null = null;
  const openDb = (): Promise<IDBDatabase> => {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(dbName, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(wrapBackendFailure(request.error, 'schreiben'));
    });
    return dbPromise;
  };

  const withStore = async <T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await openDb();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const request = action(tx.objectStore(storeName));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        const err = request.error;
        reject(
          isQuotaError(err)
            ? new StorageError('quota_exceeded', 'Der Browserspeicher ist voll — schreiben nicht moeglich.', {
                hint: 'Projekte exportieren und alte Projekte loeschen, um Platz zu schaffen.',
                cause: err,
              })
            : wrapBackendFailure(err, mode === 'readonly' ? 'lesen' : 'schreiben'),
        );
      };
    });
  };

  return {
    async get(key) {
      const value = await withStore<unknown>('readonly', (store) => store.get(key) as IDBRequest<unknown>);
      return typeof value === 'string' ? value : null;
    },
    async set(key, value) {
      await withStore('readwrite', (store) => store.put(value, key));
    },
    async delete(key) {
      await withStore('readwrite', (store) => store.delete(key));
    },
    async keys(prefix) {
      const db = await openDb();
      return new Promise<string[]>((resolve, reject) => {
        const out: string[] = [];
        const tx = db.transaction(storeName, 'readonly');
        const request = tx.objectStore(storeName).openKeyCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) {
            resolve([...out].sort());
            return;
          }
          const key = String(cursor.key);
          if (key.startsWith(prefix)) out.push(key);
          cursor.continue();
        };
        request.onerror = () => reject(wrapBackendFailure(request.error, 'lesen'));
      });
    },
  };
}

/** Waehlt IndexedDB wenn vorhanden, sonst In-Memory (ehrlich dokumentiert). */
export function createDefaultBackend(): KeyValueBackend {
  if ((globalThis as { indexedDB?: IDBFactory }).indexedDB) {
    try {
      return createIndexedDbBackend();
    } catch {
      // faellt bewusst auf In-Memory zurueck
    }
  }
  return createMemoryBackend();
}

/* ------------------------------------------------------------------ */
/* Kleine Einstellungen (localStorage — hart begrenzt)                */
/* ------------------------------------------------------------------ */

export interface MoodLabSettings {
  lastProjectId: string | null;
  autosaveMs: number;
}

export const DEFAULT_SETTINGS: MoodLabSettings = Object.freeze({
  lastProjectId: null,
  autosaveMs: 800,
});

export interface SettingsStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createMemorySettingsStorage(seed?: Record<string, string>): SettingsStorageLike {
  const data = new Map<string, string>(Object.entries(seed ?? {}));
  return {
    getItem: (key) => (data.has(key) ? (data.get(key) as string) : null),
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const SETTINGS_KEY = 'moodlab.settings';
/** Haerte Obergrenze: localStorage ist nur fuer KLEINE Einstellungen da. */
export const MAX_SETTINGS_BYTES = 8192;

function defaultSettingsStorage(): SettingsStorageLike | null {
  const candidate = (globalThis as { localStorage?: SettingsStorageLike }).localStorage;
  return candidate ?? null;
}

export function readSettings(storage: SettingsStorageLike | null = defaultSettingsStorage()): MoodLabSettings {
  if (!storage) return { ...DEFAULT_SETTINGS };
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return { ...DEFAULT_SETTINGS };
    const record = parsed as Partial<Record<keyof MoodLabSettings, unknown>>;
    return {
      lastProjectId: typeof record.lastProjectId === 'string' ? record.lastProjectId : null,
      autosaveMs: typeof record.autosaveMs === 'number' && Number.isFinite(record.autosaveMs) && record.autosaveMs >= 0 ? record.autosaveMs : DEFAULT_SETTINGS.autosaveMs,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function writeSettings(
  patch: Partial<MoodLabSettings>,
  storage: SettingsStorageLike | null = defaultSettingsStorage(),
): MoodLabSettings {
  const next: MoodLabSettings = { ...readSettings(storage), ...patch };
  if (next.lastProjectId !== null && typeof next.lastProjectId !== 'string') {
    throw new StorageError('invalid_input', 'lastProjectId muss eine Zeichenkette oder null sein.');
  }
  if (typeof next.autosaveMs !== 'number' || !Number.isFinite(next.autosaveMs) || next.autosaveMs < 0) {
    throw new StorageError('invalid_input', 'autosaveMs muss eine nicht-negative Zahl sein.');
  }
  const serialized = JSON.stringify(next);
  if (serialized.length > MAX_SETTINGS_BYTES) {
    throw new StorageError('invalid_input', `Einstellungen sind zu gross (${serialized.length} > ${MAX_SETTINGS_BYTES} Bytes).`, {
      hint: 'localStorage ist nur fuer kleine Einstellungen vorgesehen.',
    });
  }
  if (!storage) {
    throw new StorageError('storage_unavailable', 'Kein localStorage verfuegbar — Einstellungen nicht gespeichert.', {
      hint: 'Im Browser ausfuehren oder einen Storage injizieren.',
    });
  }
  try {
    storage.setItem(SETTINGS_KEY, serialized);
  } catch (err) {
    throw wrapBackendFailure(err, 'schreiben');
  }
  return next;
}

/* ------------------------------------------------------------------ */
/* Legacy-Metadatenliste (kompatibel zu bestehenden Routen)            */
/* ------------------------------------------------------------------ */

export interface MoodLabProject {
  id: string;
  name: string;
  createdAt: string;
  source: 'neu' | 'datei' | 'import';
  fileName?: string;
  animationNames: string[];
}

export interface ImportReport {
  fileName: string;
  fileSize: number;
  parsed: true;
  topLevelKeys: string[];
  counts: Record<string, number>;
  animations: string[];
}

const PROJECTS_KEY = 'moodlab.projects';
const IMPORT_KEY = 'moodlab.import-report';

function readProjects(storage: SettingsStorageLike | null): MoodLabProject[] {
  try {
    const raw = storage?.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MoodLabProject[]) : [];
  } catch {
    return [];
  }
}

function writeProjects(projects: MoodLabProject[], storage: SettingsStorageLike | null): void {
  if (!storage) {
    throw new StorageError('storage_unavailable', 'Kein localStorage verfuegbar — Projektliste nicht gespeichert.');
  }
  try {
    storage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch (err) {
    throw wrapBackendFailure(err, 'schreiben');
  }
}

export function listProjects(storage: SettingsStorageLike | null = defaultSettingsStorage()): MoodLabProject[] {
  return readProjects(storage).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function saveProject(project: MoodLabProject, storage: SettingsStorageLike | null = defaultSettingsStorage()): MoodLabProject {
  requireNonEmptyString(project.id, 'project.id');
  requireNonEmptyString(project.name, 'project.name');
  const projects = readProjects(storage).filter((p) => p.id !== project.id);
  projects.push(project);
  writeProjects(projects, storage);
  return project;
}

export function nextProjectId(): string {
  return `mlp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function saveImportReport(report: ImportReport, storage: SettingsStorageLike | null = defaultSettingsStorage()): void {
  if (!storage) {
    throw new StorageError('storage_unavailable', 'Kein sessionStorage verfuegbar — Importbericht nicht gespeichert.');
  }
  storage.setItem(IMPORT_KEY, JSON.stringify(report));
}

export function readImportReport(storage: SettingsStorageLike | null = defaultSettingsStorage()): ImportReport | null {
  try {
    const raw = storage?.getItem(IMPORT_KEY);
    return raw ? (JSON.parse(raw) as ImportReport) : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Echter Projekt-Store (vollstaendige Dokumente, IndexedDB-Betrieb)   */
/* ------------------------------------------------------------------ */

const PROJECT_PREFIX = 'project:';
const RECOVERY_PREFIX = 'recovery:';
const MAX_RECOVERIES_PER_PROJECT = 5;

export interface StoredProject {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  source: 'neu' | 'datei' | 'import';
  fileName?: string;
  schemaVersion: number;
  /** Vollstaendiges `.moodlab.json`-Dokument inkl. eingebetteter Assets. */
  document: MoodLabProjectDocument;
  approxBytes: number;
}

export interface StoredProjectSummary {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  source: 'neu' | 'datei' | 'import';
  fileName?: string;
  schemaVersion: number;
  approxBytes: number;
  animationNames: string[];
}

export interface SaveProjectOptions {
  id?: string;
  source?: 'neu' | 'datei' | 'import';
  fileName?: string;
  now?: string;
}

export interface ImportProjectResult {
  project: StoredProject;
  warnings: string[];
}

export interface RecoveryEntry {
  key: string;
  id: string;
  name: string;
  savedAt: string;
  approxBytes: number;
}

interface RecoveryRecord {
  id: string;
  name: string;
  savedAt: string;
  documentJson: string;
}

interface ProjectRecordJson {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  source: 'neu' | 'datei' | 'import';
  fileName?: string;
  schemaVersion: number;
  document: MoodLabProjectDocument;
}

function cloneDocument(document: MoodLabProjectDocument): MoodLabProjectDocument {
  return structuredClone(document);
}

function parseDocumentOrThrow(value: unknown): MoodLabProjectDocument {
  try {
    return parseMoodLabProject(value);
  } catch (err) {
    if (err instanceof ProjectSchemaError) {
      throw new StorageError('invalid_input', `Projektdatei ist nicht als .moodlab.json (schemaVersion 1) lesbar: ${err.message}`, {
        hint: 'Nur gueltige MoodLab-Projektexporte importieren.',
        details: err.issues.map((i) => `${i.path || '(root)'}: ${i.message}`),
        cause: err,
      });
    }
    throw err;
  }
}

export class ProjectStore {
  private readonly backend: KeyValueBackend;

  constructor(backend: KeyValueBackend = createDefaultBackend()) {
    this.backend = backend;
  }

  /**
   * Speichert (oder aktualisiert) ein vollstaendiges Projekt inklusive
   * eingebetteter Modell-/Textur-/Animationsdaten. Ungueltige Dokumente
   * werden vor dem Schreiben abgewiesen (kein Stillfehler).
   */
  async save(document: unknown, options: SaveProjectOptions = {}): Promise<StoredProject> {
    const doc = parseDocumentOrThrow(document);
    const name = requireNonEmptyString(doc.meta.name, 'Projektname (meta.name)');
    const id = options.id ?? nextProjectId();
    requireNonEmptyString(id, 'Projekt-ID');
    const now = options.now ?? new Date().toISOString();
    const existing = await this.load(id);
    const record: ProjectRecordJson = {
      id,
      name,
      createdAt: existing?.createdAt ?? (doc.meta.createdAt || now),
      updatedAt: now,
      source: options.source ?? existing?.source ?? 'neu',
      ...(options.fileName ?? existing?.fileName ? { fileName: options.fileName ?? existing?.fileName } : {}),
      schemaVersion: doc.schemaVersion,
      document: cloneDocument(doc),
    };
    const serialized = JSON.stringify(record);
    try {
      await this.backend.set(PROJECT_PREFIX + id, serialized);
    } catch (err) {
      throw wrapBackendFailure(err, 'schreiben');
    }
    return this.toStored(record);
  }

  async load(id: string): Promise<StoredProject | null> {
    requireNonEmptyString(id, 'Projekt-ID');
    let raw: string | null;
    try {
      raw = await this.backend.get(PROJECT_PREFIX + id);
    } catch (err) {
      throw wrapBackendFailure(err, 'lesen');
    }
    if (raw === null) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new StorageError('corrupt_data', `Gespeichertes Projekt "${id}" ist beschaedigt (kein gueltiges JSON).`, {
        hint: 'Wiederherstellungs-Snapshot pruefen oder Projekt neu importieren.',
        cause: err,
      });
    }
    const record = parsed as ProjectRecordJson;
    if (!record || typeof record !== 'object' || typeof record.document !== 'object' || record.document === null) {
      throw new StorageError('corrupt_data', `Gespeichertes Projekt "${id}" hat eine unerwartete Struktur.`, {
        hint: 'Wiederherstellungs-Snapshot pruefen oder Projekt neu importieren.',
      });
    }
    record.document = parseDocumentOrThrow(record.document);
    return this.toStored(record);
  }

  async list(): Promise<StoredProjectSummary[]> {
    const keys = await this.backend.keys(PROJECT_PREFIX);
    const out: StoredProjectSummary[] = [];
    for (const key of keys) {
      const id = key.slice(PROJECT_PREFIX.length);
      const record = await this.load(id);
      if (record) {
        out.push({
          id: record.id,
          name: record.name,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
          source: record.source,
          ...(record.fileName ? { fileName: record.fileName } : {}),
          schemaVersion: record.schemaVersion,
          approxBytes: record.approxBytes,
          animationNames: record.document.animations.map((a) => a.name),
        });
      }
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name));
  }

  async rename(id: string, name: string): Promise<StoredProject> {
    const target = await this.require(id);
    const nextName = requireNonEmptyString(name, 'Projektname');
    const doc = cloneDocument(target.document);
    doc.meta.name = nextName;
    return this.save(doc, { id, source: target.source, fileName: target.fileName, now: new Date().toISOString() });
  }

  async duplicate(id: string, name?: string): Promise<StoredProject> {
    const source = await this.require(id);
    const doc = cloneDocument(source.document);
    doc.meta.name = requireNonEmptyString(name ?? `${source.name} (Kopie)`, 'Projektname');
    const now = new Date().toISOString();
    doc.meta.createdAt = now;
    doc.meta.updatedAt = now;
    return this.save(doc, { source: source.source, fileName: source.fileName, now });
  }

  /**
   * Loescht ein Projekt — NUR mit exakter Namensbestaetigung (Schutz vor
   * unbeabsichtigtem Datenverlust). Zuvor wird ein Wiederherstellungs-
   * Snapshot abgelegt (max. `MAX_RECOVERIES_PER_PROJECT` je Projekt).
   */
  async delete(id: string, options: { confirmName: string }): Promise<StoredProject> {
    const target = await this.require(id);
    const confirmName = requireNonEmptyString(options?.confirmName, 'confirmName');
    if (confirmName !== target.name) {
      throw new StorageError('delete_guard', `Löschschutz: der Projektname wurde nicht korrekt bestaetigt (erwartet "${target.name}").`, {
        hint: 'Loeschen erneut mit exakt eingegebenem Projektnamen bestaetigen.',
      });
    }
    const snapshot: RecoveryRecord = {
      id: target.id,
      name: target.name,
      savedAt: new Date().toISOString(),
      documentJson: JSON.stringify(target.document),
    };
    await this.backend.set(`${RECOVERY_PREFIX}${target.id}:${snapshot.savedAt}`, JSON.stringify(snapshot));
    await this.pruneRecoveries(target.id);
    await this.backend.delete(PROJECT_PREFIX + id);
    return target;
  }

  /** Kanonischer, human-lesbarer `.moodlab.json`-Export (reproduzierbar). */
  async exportJson(id: string): Promise<string> {
    const record = await this.require(id);
    const validated = parseDocumentOrThrow(record.document);
    return `${JSON.stringify(validated, null, 2)}\n`;
  }

  /**
   * Importiert ein Projekt aus `.moodlab.json`-Text. Kollisionen erzeugen
   * KEINE stillen Ueberschreibungen: die Datei wird als neue Kopie mit
   * neuer ID gespeichert und die Warnung gemeldet.
   */
  async importJson(text: string, options: { id?: string; source?: SaveProjectOptions['source'] } = {}): Promise<ImportProjectResult> {
    requireNonEmptyString(text, 'Projektdatei');
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch (err) {
      throw new StorageError('invalid_input', 'Projektdatei enthaelt kein gueltiges JSON.', {
        hint: 'Nur unveraenderte MoodLab-Projektexporte (.moodlab.json) importieren.',
        cause: err,
      });
    }
    const doc = parseDocumentOrThrow(raw);
    const warnings: string[] = [];
    let id = options.id ?? nextProjectId();
    if (options.id && (await this.load(options.id))) {
      warnings.push(`Projekt-ID "${options.id}" war bereits belegt — als neue Kopie mit neuer ID gespeichert.`);
      id = nextProjectId();
    }
    const project = await this.save(doc, { id, source: options.source ?? 'import' });
    return { project, warnings };
  }

  /** Wiederherstellungs-Snapshots (Datenverlust-Schutz, ueberlebt `delete`). */
  async listRecoveries(id?: string): Promise<RecoveryEntry[]> {
    const keys = await this.backend.keys(RECOVERY_PREFIX);
    const out: RecoveryEntry[] = [];
    for (const key of keys) {
      const raw = await this.backend.get(key);
      if (raw === null) continue;
      try {
        const record = JSON.parse(raw) as RecoveryRecord;
        if (id && record.id !== id) continue;
        out.push({ key, id: record.id, name: record.name, savedAt: record.savedAt, approxBytes: record.documentJson.length });
      } catch {
        // beschaedigte Snapshots ueberspringen, andere bleiben lesbar
      }
    }
    return out.sort((a, b) => a.savedAt.localeCompare(b.savedAt));
  }

  async restoreRecovery(key: string): Promise<StoredProject> {
    requireNonEmptyString(key, 'Snapshot-Schluessel');
    const raw = await this.backend.get(key);
    if (raw === null) {
      throw new StorageError('not_found', `Wiederherstellungs-Snapshot "${key}" existiert nicht.`);
    }
    let record: RecoveryRecord;
    try {
      record = JSON.parse(raw) as RecoveryRecord;
    } catch (err) {
      throw new StorageError('corrupt_data', `Wiederherstellungs-Snapshot "${key}" ist beschaedigt.`, { cause: err });
    }
    const doc = parseDocumentOrThrow(JSON.parse(record.documentJson));
    return this.save(doc, { id: record.id, source: 'import' });
  }

  private async require(id: string): Promise<StoredProject> {
    const record = await this.load(id);
    if (!record) {
      throw new StorageError('not_found', `Projekt "${id}" wurde nicht gefunden.`, {
        hint: 'Projektliste aktualisieren oder Projekt importieren.',
      });
    }
    return record;
  }

  private async pruneRecoveries(id: string): Promise<void> {
    const entries = await this.listRecoveries(id);
    const excess = entries.length - MAX_RECOVERIES_PER_PROJECT;
    for (let i = 0; i < excess; i += 1) {
      await this.backend.delete(entries[i]!.key);
    }
  }

  private toStored(record: ProjectRecordJson): StoredProject {
    return {
      id: record.id,
      name: record.name,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      source: record.source,
      ...(record.fileName ? { fileName: record.fileName } : {}),
      schemaVersion: record.schemaVersion,
      document: record.document,
      approxBytes: JSON.stringify(record.document).length,
    };
  }
}

/* ------------------------------------------------------------------ */
/* Automatische Speicherung (Debounce, letzter Stand gewinnt)          */
/* ------------------------------------------------------------------ */

export interface AutosaveOptions {
  debounceMs?: number;
  onSaved?: (project: StoredProject) => void;
  onError?: (error: unknown) => void;
}

export class ProjectAutosaver {
  private readonly store: ProjectStore;
  private readonly debounceMs: number;
  private readonly onSaved?: (project: StoredProject) => void;
  private readonly onError?: (error: unknown) => void;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending: { id?: string; document: unknown; options: SaveProjectOptions } | null = null;
  private inflight: Promise<StoredProject | null> = Promise.resolve(null);

  constructor(store: ProjectStore, options: AutosaveOptions = {}) {
    this.store = store;
    this.debounceMs = Math.max(0, options.debounceMs ?? 800);
    this.onSaved = options.onSaved;
    this.onError = options.onError;
  }

  /** Merkt den neuesten Stand; schnelle Folge-Aufrufe speichern nur zuletzt. */
  schedule(document: unknown, options: SaveProjectOptions = {}): void {
    this.pending = { id: options.id, document, options };
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush().catch((err) => this.onError?.(err));
    }, this.debounceMs);
  }

  /** Speichert den wartenden Stand sofort (z.B. vor dem Schliessen). */
  async flush(): Promise<StoredProject | null> {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const pending = this.pending;
    this.pending = null;
    if (!pending) return null;
    const run = this.inflight.then(() => this.store.save(pending.document, pending.options));
    this.inflight = run.then(
      (project) => {
        this.onSaved?.(project);
        return project;
      },
      (err) => {
        this.onError?.(err);
        return null;
      },
    );
    return this.inflight;
  }

  cancel(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.pending = null;
  }

  get hasPending(): boolean {
    return this.pending !== null;
  }
}

/* ------------------------------------------------------------------ */
/* Benannte Schluessel-Selektoren (Cross-Path-Lesbarkeit, siehe Tests) */
/* ------------------------------------------------------------------ */

export interface ProjectSelector {
  key: string;
  value: string | number | boolean | null;
}

/**
 * Benannte, lesbare Schluessel-Selektoren eines Projekts — dieselben
 * Selektoren muessen unabhaengig vom Lesepfad (Web-App oder Node-Script,
 * das die gemeinsamen Handler laedt) identisch herauskommen.
 */
export function describeProjectSelectors(document: MoodLabProjectDocument): ProjectSelector[] {
  const doc = parseDocumentOrThrow(document);
  const selectors: ProjectSelector[] = [
    { key: 'schemaVersion', value: doc.schemaVersion },
    { key: 'meta.name', value: doc.meta.name },
    { key: 'meta.category', value: doc.meta.category },
    { key: 'meta.tags', value: doc.meta.tags.join(', ') },
    { key: 'meta.createdAt', value: doc.meta.createdAt },
    { key: 'meta.updatedAt', value: doc.meta.updatedAt },
  ];
  if (doc.modelRef) {
    selectors.push(
      { key: 'modelRef.source', value: doc.modelRef.source },
      { key: 'modelRef.bones', value: doc.modelRef.bones.length },
      { key: 'modelRef.elements', value: doc.modelRef.elements.length },
      { key: 'modelRef.raw', value: doc.modelRef.raw !== null && doc.modelRef.raw !== undefined },
    );
    for (const [i, bone] of doc.modelRef.bones.slice(0, 5).entries()) {
      selectors.push({ key: `modelRef.bones[${i}].name:parent`, value: `${bone.name} -> ${bone.parent ?? '(root)'}` });
    }
  } else {
    selectors.push({ key: 'modelRef', value: null });
  }
  selectors.push({ key: 'animations', value: doc.animations.length });
  for (const [i, clip] of doc.animations.entries()) {
    selectors.push({
      key: `animations[${i}].name`,
      value: clip.name,
    });
    selectors.push({
      key: `animations[${i}].animators:keyframes`,
      value: `${Object.keys(clip.animators).length}:${Object.values(clip.animators).reduce((sum, a) => sum + a.keyframes.length, 0)}`,
    });
  }
  return selectors;
}

/** Hilfsfunktion: neues Projekt ueber den gemeinsamen Kern erzeugen. */
export function createProjectDocument(input: CreateProjectInput): MoodLabProjectDocument {
  return createMoodLabProject(input);
}
