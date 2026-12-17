import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { MoodLabProjectDocument } from '@moodlab/animation-core';
import { readProjectDocument } from './projectDocument';
import {
  DEFAULT_SETTINGS,
  MAX_SETTINGS_BYTES,
  ProjectAutosaver,
  ProjectStore,
  StorageError,
  createMemoryBackend,
  createMemorySettingsStorage,
  describeProjectSelectors,
  listProjects,
  nextProjectId,
  readImportReport,
  readSettings,
  saveImportReport,
  saveProject,
  writeSettings,
  type ImportReport,
  type MoodLabProject,
} from './projectStore';

const SOURCE_MODEL_PATH = fileURLToPath(new URL('../../../../packages/figura-format/data/demo.bbmodel.json', import.meta.url));
const CORE_DIST_PATH = fileURLToPath(new URL('../../../../packages/animation-core/dist/index.js', import.meta.url));
const PROJECT_READ_SCRIPT = fileURLToPath(new URL('../../../../scripts/project-read-smoke.mjs', import.meta.url));

interface TestBundle {
  document: MoodLabProjectDocument;
  modelRaw: unknown;
}

/** Echtes Testprojekt: EIGENE Demo-Modellrohdaten inkl. eingebetteter Textur-Assets (Mission 4.1). */
function realProject(name: string): TestBundle {
  const modelRaw = JSON.parse(readFileSync(SOURCE_MODEL_PATH, 'utf8')) as Record<string, unknown>;
  const document: MoodLabProjectDocument = {
    schemaVersion: 1,
    modelRef: {
      source: 'packages/figura-format/data/demo.bbmodel.json',
      bones: [
        { uuid: 'b-root', name: 'Root', parent: null },
        { uuid: 'b-head', name: 'Head', parent: 'b-root' },
      ],
      elements: [{ uuid: 'e-1', name: 'Cube.Head' }],
      // Eingebettete Assets (inkl. Pixel-Texturen als data:-URLs) — unabhaengig
      // von lokalen Dateipfaden.
      raw: {
        meta: modelRaw['meta'],
        resolution: modelRaw['resolution'],
        textures: (modelRaw['textures'] as unknown[]).slice(0, 2),
        elements: (modelRaw['elements'] as unknown[]).slice(0, 2),
        groups: (modelRaw['groups'] as unknown[]).slice(0, 1),
      },
    },
    animations: [
      {
        uuid: 'anim-1',
        name: 'Roundtrip',
        length: 1,
        loop: 'loop',
        override: true,
        snapping: 24,
        animators: {
          'b-head': {
            name: 'Head',
            type: 'bone',
            rotation_global: false,
            quaternion_interpolation: false,
            keyframes: [
              { uuid: 'kf-1', time: 0, channel: 'rotation', data_points: [{ x: 0, y: 0, z: 0 }], interpolation: 'linear', color: -1 },
              { uuid: 'kf-2', time: 1, channel: 'rotation', data_points: [{ x: 0, y: 22.5, z: 0 }], interpolation: 'catmullrom', color: -1 },
            ],
          },
        },
      },
      {
        uuid: 'anim-2',
        name: 'ZweiteAnimation',
        length: 0.5,
        loop: 'once',
        override: false,
        snapping: 24,
        animators: {
          'b-root': {
            name: 'Root',
            type: 'bone',
            rotation_global: false,
            quaternion_interpolation: false,
            keyframes: [
              { uuid: 'kf-3', time: 0, channel: 'position', data_points: [{ x: 0, y: 1, z: 0 }], interpolation: 'linear', color: -1 },
            ],
          },
        },
      },
    ],
    meta: {
      name,
      description: 'Roundtrip-Testprojekt mit echten Modellrohdaten',
      category: 'test',
      tags: ['roundtrip', 'assets'],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  };
  return { document, modelRaw };
}

async function expectStorageError(run: () => Promise<unknown>): Promise<StorageError> {
  try {
    await run();
  } catch (err) {
    expect(err).toBeInstanceOf(StorageError);
    return err as StorageError;
  }
  throw new Error('Es wurde ein StorageError erwartet, aber nichts geworfen.');
}

describe('Projektspeicher (vollstaendige Daten inkl. eingebetteter Assets)', () => {
  it('speichert und laedt Modell-, Textur- und Animationsdaten vollstaendig zurueck', async () => {
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('Assets-Roundtrip');
    const saved = await store.save(document, { id: 'p-assets', source: 'datei', fileName: 'test.moodlab.json' });
    expect(saved.approxBytes).toBeGreaterThan(1000);

    const loaded = await store.load('p-assets');
    expect(loaded).not.toBeNull();
    // Vollstaendiges Dokument, inkl. eingebetteter Texturen (data:-URLs)
    expect(loaded!.document).toEqual(readProjectDocument(document as unknown));
    const textures = (loaded!.document.modelRef!.raw as { textures: { source: string }[] }).textures;
    // Eigener Demo-Koerper: alle Texturen vollstaendig (Werte: genau eine 32x32-Textur).
    expect(textures.length).toBeGreaterThanOrEqual(1);
    expect(textures[0]!.source.startsWith('data:image/png;base64,')).toBe(true);
    expect(loaded!.document.animations.map((a) => a.name)).toEqual(['Roundtrip', 'ZweiteAnimation']);
  });

  it('belegt den "Browser schliessen/Projekt wieder oeffnen"-Pfad ueber Store-Neuaufbau', async () => {
    // Ein persistenter Datenbestand (wie IndexedDB) ueberlebt den Store-Neuaufbau.
    const persistent = new Map<string, string>();
    const store1 = new ProjectStore(createMemoryBackend({ data: persistent }));
    const { document } = realProject('Neustart-Projekt');
    await store1.save(document, { id: 'p-restart' });

    // Simulierter Browser-Neustart: KEIN Zustand im Store, nur der persistente
    // Backend-Datenbestand bleibt erhalten.
    const store2 = new ProjectStore(createMemoryBackend({ data: persistent }));
    const restored = await store2.load('p-restart');
    expect(restored).not.toBeNull();
    expect(restored!.document).toEqual(store1 ? readProjectDocument(document as unknown) : null);
    expect(restored!.document.modelRef!.bones.map((b) => b.name)).toEqual(['Root', 'Head']);
    // Eigener Demo-Koerper: genau eine eingebettete 32x32-Textur (data:-URL).
    expect((restored!.document.modelRef!.raw as { textures: { source: string }[] }).textures.map((t) => t.source.startsWith('data:image/png;base64,'))).toEqual([true]);
    expect(restored!.document.animations.length).toBe(2);
  });

  it('listet Projekte mit lesbaren Zusammenfassungen', async () => {
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('A');
    await store.save(document, { id: 'p-1', now: '2026-01-01T00:00:00.000Z' });
    await store.save(document, { id: 'p-2', now: '2026-01-02T00:00:00.000Z' });
    const list = await store.list();
    expect(list.map((p) => p.id)).toEqual(['p-2', 'p-1']);
    expect(list[0]!.animationNames).toEqual(['Roundtrip', 'ZweiteAnimation']);
    expect(list[0]!.schemaVersion).toBe(1);
    expect(list[0]!.approxBytes).toBeGreaterThan(1000);
  });

  it('weist Dokumente ohne Projektnamen ab (lesbarer Fehler)', async () => {
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('');
    const err = await expectStorageError(() => store.save(document));
    expect(err.code).toBe('invalid_input');
    expect(err.message).toContain('Projektname');
  });

  it('weist fremde schemaVersionen mit Pfadangaben ab', async () => {
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('Alt');
    const bad = { ...document, schemaVersion: 99 } as unknown;
    const err = await expectStorageError(() => store.save(bad));
    expect(err.code).toBe('invalid_input');
    expect(err.details.length).toBeGreaterThan(0);
    expect(err.message).toContain('moodlab.json');
  });
});

describe('Verwaltung (umbenennen, duplizieren, loeschen, Datenverlust-Schutz)', () => {
  it('umbenennt ein Projekt ohne es zu duplizieren', async () => {
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('Altname');
    await store.save(document, { id: 'p-rename' });
    const renamed = await store.rename('p-rename', 'Neuname');
    expect(renamed.id).toBe('p-rename');
    expect(renamed.name).toBe('Neuname');
    expect(renamed.document.meta.name).toBe('Neuname');
    expect((await store.list()).length).toBe(1);
    const err = await expectStorageError(() => store.rename('p-rename', '   '));
    expect(err.code).toBe('invalid_input');
  });

  it('dupliziert ein Projekt inklusive eingebetteter Assets mit neuer ID', async () => {
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('Original');
    const saved = await store.save(document, { id: 'p-orig' });
    const copy = await store.duplicate('p-orig');
    expect(copy.id).not.toBe(saved.id);
    expect(copy.name).toBe('Original (Kopie)');
    // Inhalt identisch, nur Meta ist bewusst neu (Name/Datum)
    expect(copy.document.animations).toEqual(saved.document.animations);
    expect(copy.document.modelRef).toEqual(saved.document.modelRef);
    expect(copy.document.meta.name).toBe('Original (Kopie)');
    const list = await store.list();
    expect(list.length).toBe(2);
  });

  it('schuetzt vor unbeabsichtigtem Loeschen (Namensbestaetigung)', async () => {
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('Wichtiges Projekt');
    await store.save(document, { id: 'p-del' });

    const err = await expectStorageError(() => store.delete('p-del', { confirmName: 'falsch' }));
    expect(err.code).toBe('delete_guard');
    expect(err.message).toContain('Wichtiges Projekt');
    expect(await store.load('p-del')).not.toBeNull();

    const deleted = await store.delete('p-del', { confirmName: 'Wichtiges Projekt' });
    expect(deleted.name).toBe('Wichtiges Projekt');
    expect(await store.load('p-del')).toBeNull();

    // Snapshot ueberlebt das Loeschen und stellt alles wieder her
    const recoveries = await store.listRecoveries('p-del');
    expect(recoveries.length).toBe(1);
    const restored = await store.restoreRecovery(recoveries[0]!.key);
    expect(restored.id).toBe('p-del');
    expect(restored.document).toEqual(readProjectDocument(document as unknown));
  });

  it('begrenzt Wiederherstellungs-Snapshots (kein unbegrenztes Wachstum)', async () => {
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('Snap');
    await store.save(document, { id: 'p-snap' });
    for (let i = 0; i < 7; i += 1) {
      await store.delete('p-snap', { confirmName: 'Snap' });
      await store.restoreRecovery((await store.listRecoveries('p-snap'))[0]!.key);
    }
    await store.delete('p-snap', { confirmName: 'Snap' });
    const recoveries = await store.listRecoveries('p-snap');
    expect(recoveries.length).toBeLessThanOrEqual(5);
  });
});

describe('Speicherfehler (lesbar, maschinenlesbar)', () => {
  it('meldet volles Speicher-Kontingent als quota_exceeded mit Hinweis', async () => {
    const store = new ProjectStore(createMemoryBackend({ maxBytes: 2048 }));
    const { document } = realProject('ZuGross');
    const err = await expectStorageError(() => store.save(document, { id: 'p-quota' }));
    expect(err.code).toBe('quota_exceeded');
    expect(err.hint).toContain('exportieren');
  });

  it('meldet beschaedigte gespeicherte Daten als corrupt_data', async () => {
    const backend = createMemoryBackend();
    await backend.set('project:p-broken', '{kein gueltiges JSON');
    const store = new ProjectStore(backend);
    const err = await expectStorageError(() => store.load('p-broken'));
    expect(err.code).toBe('corrupt_data');
    expect(err.message).toContain('p-broken');

    await backend.set('project:p-struct', JSON.stringify({ id: 'p-struct', schemaVersion: 1 }));
    const err2 = await expectStorageError(() => store.load('p-struct'));
    expect(err2.code).toBe('corrupt_data');
    expect(err2.message).toContain('Struktur');
  });

  it('meldet fehlende Projekte als not_found', async () => {
    const store = new ProjectStore(createMemoryBackend());
    expect(await store.load('gibtsnicht')).toBeNull();
    const err = await expectStorageError(() => store.exportJson('gibtsnicht'));
    expect(err.code).toBe('not_found');
  });
});

describe('Projektimport/-export (versioniertes .moodlab.json)', () => {
  it('exportiert reproduzierbar und importiert inklusive eingebetteter Assets', async () => {
    const storeA = new ProjectStore(createMemoryBackend());
    const { document } = realProject('Export-Quelle');
    await storeA.save(document, { id: 'p-export', source: 'datei', fileName: 'quelle.moodlab.json' });
    const text1 = await storeA.exportJson('p-export');
    const text2 = await storeA.exportJson('p-export');
    expect(text2).toBe(text1); // reproduzierbar
    expect(JSON.parse(text1).schemaVersion).toBe(1);

    const storeB = new ProjectStore(createMemoryBackend());
    const result = await storeB.importJson(text1);
    expect(result.warnings).toEqual([]);
    expect(result.project.document).toEqual(readProjectDocument(document as unknown));
    const textures = (result.project.document.modelRef!.raw as { textures: { source: string }[] }).textures;
    expect(textures.length).toBeGreaterThanOrEqual(1);
    expect(textures[0]!.source.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('weist fremde schemaVersionen und kaputtes JSON mit verstaendlichen Fehlern ab', async () => {
    const store = new ProjectStore(createMemoryBackend());
    const err = await expectStorageError(() => store.importJson('das ist kein json'));
    expect(err.code).toBe('invalid_input');
    expect(err.message).toContain('kein gueltiges JSON');

    const { document } = realProject('Zukunft');
    const future = JSON.stringify({ ...document, schemaVersion: 2 });
    const err2 = await expectStorageError(() => store.importJson(future));
    expect(err2.code).toBe('invalid_input');
    expect(err2.details.some((d) => d.includes('schemaVersion'))).toBe(true);
  });

  it('ueberschreibt bei ID-Kollision nicht still, sondern importiert als Kopie', async () => {
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('Kollision');
    await store.save(document, { id: 'p-fix' });
    const text = await store.exportJson('p-fix');
    const result = await store.importJson(text, { id: 'p-fix' });
    expect(result.project.id).not.toBe('p-fix');
    expect(result.warnings.length).toBe(1);
    expect(result.warnings[0]).toContain('p-fix');
    expect((await store.list()).length).toBe(2);
  });
});

describe('Zwei Lesepfade: Web-lokal und Node-Skript (echte Handler)', () => {
  it('exportiertes Projekt haelt ueber beide Pfade dieselben benannten Schluessel-Selektoren', async () => {
    if (!existsSync(CORE_DIST_PATH)) {
      throw new Error(`${CORE_DIST_PATH} fehlt — bitte zuerst \`pnpm -r build\` ausfuehren.`);
    }
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('Zwei_Pfade');
    await store.save(document, { id: 'p-two-paths' });
    const text = await store.exportJson('p-two-paths');

    // Pfad 1: web-lokal ueber die Web-Facade (gemeinsame Handler in animation-core)
    const webLocal = describeProjectSelectors(readProjectDocument(JSON.parse(text)));
    expect(webLocal.some((s) => s.key === 'meta.name' && s.value === 'Zwei_Pfade')).toBe(true);
    expect(webLocal.some((s) => s.key === 'animations[0].name' && s.value === 'Roundtrip')).toBe(true);
    expect(webLocal.some((s) => s.key === 'modelRef.raw' && s.value === true)).toBe(true);

    // Pfad 2: kleines Node-Skript, das die echten Handler laedt (gebauter Kern
    // + Web-Handler ueber Node-Type-Stripping) und unabhaengig extrahiert.
    const dir = mkdtempSync(join(tmpdir(), 'moodlab-two-paths-'));
    const file = join(dir, 'export.moodlab.json');
    writeFileSync(file, text);
    const stdout = execFileSync('node', [PROJECT_READ_SCRIPT, file], { encoding: 'utf8' });
    const remote = JSON.parse(stdout) as {
      valid: boolean;
      schemaVersion: number;
      selectors: { key: string; value: string | number | boolean | null }[];
      webSelectors: { key: string; value: string | number | boolean | null }[];
    };
    expect(remote.valid).toBe(true);
    expect(remote.schemaVersion).toBe(1);
    // Dieselben benannten Selektoren, unabhaengig vom Lesepfad
    expect(remote.selectors).toEqual(webLocal);
    expect(remote.webSelectors).toEqual(webLocal);
  });
});

describe('Automatische Speicherung (Debounce, letzter Stand gewinnt)', () => {
  it('verdichtet schnelle Aenderungen zu einem Speichervorgang', async () => {
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('Autosave');
    const autosaver = new ProjectAutosaver(store, { debounceMs: 5 });
    autosaver.schedule({ ...document, meta: { ...document.meta, name: 'Autosave' } }, { id: 'p-auto' });
    autosaver.schedule({ ...document, meta: { ...document.meta, name: 'Autosave-2' } }, { id: 'p-auto' });
    const latest = { ...document, meta: { ...document.meta, name: 'Autosave-final' } };
    autosaver.schedule(latest, { id: 'p-auto' });
    expect(autosaver.hasPending).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 40));

    const stored = await store.load('p-auto');
    expect(stored!.name).toBe('Autosave-final'); // letzter Stand gewinnt
    expect(autosaver.hasPending).toBe(false);
  });

  it('flush() speichert den wartenden Stand sofort (z.B. vor dem Schliessen)', async () => {
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('Flush');
    const autosaver = new ProjectAutosaver(store, { debounceMs: 10_000 });
    autosaver.schedule(document, { id: 'p-flush' });
    expect(autosaver.hasPending).toBe(true);
    const saved = await autosaver.flush();
    expect(saved!.id).toBe('p-flush');
    expect(autosaver.hasPending).toBe(false);
    expect(await store.load('p-flush')).not.toBeNull();

    // cancel() verwirft den wartenden Stand bewusst
    autosaver.schedule(document, { id: 'p-cancel' });
    autosaver.cancel();
    expect(await autosaver.flush()).toBeNull();
    expect(await store.load('p-cancel')).toBeNull();
  });
});

describe('Kleine Einstellungen (localStorage-Nutzung begrenzt)', () => {
  it('speichert nur kleine Einstellungen, keine Projektinhalte', async () => {
    const storage = createMemorySettingsStorage();
    const store = new ProjectStore(createMemoryBackend());
    const { document } = realProject('Einstellungen');
    await store.save(document, { id: 'p-settings' });

    writeSettings({ lastProjectId: 'p-settings', autosaveMs: 250 }, storage);
    const settings = readSettings(storage);
    expect(settings).toEqual({ lastProjectId: 'p-settings', autosaveMs: 250 });

    // Alles, was in localStorage liegt, ist klein und frei von Projektdaten
    const rawSettings = storage.getItem('moodlab.settings')!;
    expect(rawSettings.length).toBeLessThanOrEqual(MAX_SETTINGS_BYTES);
    expect(rawSettings).not.toContain('textures');
  });

  it('laesst Defaults liegen und weist uebergrosse Einstellungen ab', () => {
    const storage = createMemorySettingsStorage();
    expect(readSettings(storage)).toEqual(DEFAULT_SETTINGS);
    const err = (() => {
      try {
        writeSettings({ lastProjectId: 'x'.repeat(MAX_SETTINGS_BYTES + 1) }, storage);
        return null;
      } catch (e) {
        return e as StorageError;
      }
    })();
    expect(err).toBeInstanceOf(StorageError);
    expect(err!.code).toBe('invalid_input');
    expect(err!.message).toContain('zu gross');
    // Nichts wurde geschrieben
    expect(readSettings(storage)).toEqual(DEFAULT_SETTINGS);
  });

  it('haelt die Legacy-API der Routen kompatibel (nur Metadatenliste)', () => {
    const storage = createMemorySettingsStorage();
    const project: MoodLabProject = {
      id: nextProjectId(),
      name: 'Legacy',
      createdAt: '2026-01-01T00:00:00.000Z',
      source: 'neu',
      animationNames: ['Roundtrip'],
    };
    saveProject(project, storage);
    expect(listProjects(storage).map((p) => p.name)).toEqual(['Legacy']);

    const report: ImportReport = {
      fileName: 'x.json',
      fileSize: 12,
      parsed: true,
      topLevelKeys: ['animations'],
      counts: { animations: 1 },
      animations: ['Roundtrip'],
    };
    saveImportReport(report, storage);
    expect(readImportReport(storage)).toEqual(report);
    // Auch die Legacy-Liste haelt keine Modell-/Texturdaten
    expect(storage.getItem('moodlab.projects')!.length).toBeLessThan(1024);
  });
});
