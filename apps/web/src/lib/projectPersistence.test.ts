/**
 * Regressionstests Mission 3:
 *  - Task A: echtes Projekt (Modell-Rohdaten inkl. Texturen + Animationen)
 *    ueberlebt eine echte Sitzungszerstoerung/Store-Neuaufbau (struktureller
 *    Vergleich) und stellt hinterher wieder her.
 *  - Task B (Szenario D): die Editor-Clips des Projekts entsprechen den
 *    Dokument-Animationen (22 == 22), NICHT den 21 statischen Bibliotheks-
 *    Clips. Damit stimmen Datei- und Anzeigezaehler ueberein.
 *  - Der Legacy-Metadaten-Pfad wird nur noch als dokumentierter
 *    Migrations-Fallback behandelt und geprueft.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { AnimationClip, MoodLabProjectDocument } from '@moodlab/animation-core';
import { MOOD_LIBRARY } from '../data/library';
import { moodAnimationToClip } from './editorModel';
import {
  ProjectPersistence,
  buildEditorProjectClips,
  buildEditorView,
  buildDocumentFromFile,
  countEditorAnimations,
  mergeProjectFromClips,
  resetProjectPersistence,
} from './projectPersistence';
import {
  createMemoryBackend,
  createMemorySettingsStorage,
  describeProjectSelectors,
  type MoodLabProject,
} from './projectStore';

const SOURCE_MODEL_PATH = fileURLToPath(
  new URL('../../../../packages/figura-format/data/demo.bbmodel.json', import.meta.url),
);

/** Eigene Demo-Modell-Rohdaten inkl. Textur aus dem eigenen Demo-Koerper (Mission 4.1). */
function realModelRaw(): Record<string, unknown> {
  return JSON.parse(readFileSync(SOURCE_MODEL_PATH, 'utf8')) as Record<string, unknown>;
}

/** Baut `count` valide Clips: 24 eigene Bibliotheks-Clips + benannte Kopien. */
function makeClips(count: number): AnimationClip[] {
  const clips: AnimationClip[] = MOOD_LIBRARY.map((entry) => moodAnimationToClip(entry.source));
  let i = 0;
  while (clips.length < count) {
    const clone = structuredClone(clips[i % clips.length]!);
    clone.uuid = `extra-${clips.length}-${i}`;
    clone.name = `Extra Animation ${clips.length + 1}`;
    clips.push(clone);
    i += 1;
  }
  return clips.slice(0, count);
}

/** Echtes Projekt mit Modell-Rohdaten, Texturen und `animationCount` Clips. */
function realProjectDocument(name: string, animationCount: number): MoodLabProjectDocument {
  const modelRaw = realModelRaw();
  return {
    schemaVersion: 1,
    meta: {
      name,
      description: 'Regressionstest-Projekt mit echten Modellrohdaten',
      category: 'test',
      tags: ['regression', 'real'],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    modelRef: {
      source: 'packages/figura-format/data/demo.bbmodel.json',
      bones: [
        { uuid: 'b-root', name: 'Root', parent: null },
        { uuid: 'b-head', name: 'Head', parent: 'b-root' },
      ],
      elements: [{ uuid: 'e-1', name: 'Cube.Head' }],
      // Eingebettete Modell-Rohdaten inkl. Pixel-Texturen (data:-URLs).
      raw: {
        meta: modelRaw['meta'],
        resolution: modelRaw['resolution'],
        textures: (modelRaw['textures'] as unknown[]).slice(0, 2),
        elements: (modelRaw['elements'] as unknown[]).slice(0, 2),
        groups: (modelRaw['groups'] as unknown[]).slice(0, 1),
      },
    },
    animations: makeClips(animationCount),
  };
}

/** Struktureller Fingerabdruck fuer ehrlichen Vorher/Nachher-Vergleich. */
function fingerprint(doc: MoodLabProjectDocument) {
  const raw = doc.modelRef?.raw as { textures?: unknown[] } | null | undefined;
  return {
    selectors: describeProjectSelectors(doc),
    modelKeys: Object.keys((doc.modelRef?.raw as Record<string, unknown>) ?? {}).sort(),
    textureCount: raw?.textures?.length ?? 0,
    animationCount: doc.animations.length,
    keyframeTotal: doc.animations.reduce(
      (sum, a) => sum + Object.values(a.animators).reduce((s, an) => s + an.keyframes.length, 0),
      0,
    ),
    animationNames: doc.animations.map((a) => a.name),
  };
}

describe('Mission 3 – Projekt-Persistenz (Task A)', () => {
  it('stellt Modell-Rohdaten, Texturen und Animationen nach echter Sitzungszerstoerung strukturell wieder her', async () => {
    // Sitzung 1: echtes Projekt mit 22 Animationen speichern.
    const persisted = new Map<string, string>();
    const session1 = resetProjectPersistence({ storeBackend: createMemoryBackend({ data: persisted }) });
    const original = realProjectDocument('Persistenz 22', 22);
    const saved = await session1.saveDocument(original, { source: 'datei', fileName: 'persistenz.moodlab.json' });

    const before = fingerprint(original);

    // Echte Sitzungszerstoerung: App-Fassade UND Backend neu aufbauen,
    // aber ueber demselben persistierten Datenbestand (IndexedDB-Entsprechung).
    const session2 = resetProjectPersistence({ storeBackend: createMemoryBackend({ data: persisted }) });
    const reopened = await session2.open(saved.id);

    expect(reopened).not.toBeNull();
    expect(reopened!.origin).toBe('store');
    const after = fingerprint(reopened!.document);

    // Struktureller Vergleich der GESAMTEN Projektdaten.
    expect(after.selectors).toEqual(before.selectors);
    expect(after.modelKeys).toEqual(before.modelKeys);
    expect(after.textureCount).toBe(before.textureCount);
    expect(after.textureCount).toBeGreaterThan(0); // echte Textur-Assets eingebettet
    expect(after.animationCount).toBe(before.animationCount);
    expect(after.animationCount).toBe(22);
    expect(after.keyframeTotal).toBe(before.keyframeTotal);
    expect(after.animationNames).toEqual(before.animationNames);
  });

  it('bewahrt Autosave-Uebernahme (mergeProjectFromClips) Modell-/Texturblock + Animationen', () => {
    const base = realProjectDocument('Autosave', 3);
    const edited = makeClips(5); // Benutzer hat zwei Animationen hinzugefuegt
    const merged = mergeProjectFromClips(base, edited);
    expect(merged.modelRef).not.toBeNull();
    expect((merged.modelRef!.raw as { textures?: unknown[] }).textures?.length).toBe(base.modelRef && (base.modelRef.raw as { textures?: unknown[] }).textures ? (base.modelRef.raw as { textures?: unknown[] }).textures!.length : 0);
    expect(merged.animations).toHaveLength(5);
    expect(merged.animations.map((a) => a.name)).toEqual(edited.map((c) => c.name));
  });

  it('zeigt Alt-Metadatenzeilen nur noch als dokumentierten Migrations-Fallback (aus Bibliothek neu gesetzt)', async () => {
    // Alt-Schema in localStorage: nur Namen/Timestamps, keine Assets.
    const legacyRows: MoodLabProject[] = [
      {
        id: 'legacy-1',
        name: 'Altes Projekt (vor IndexedDB)',
        createdAt: '2025-06-01T10:00:00.000Z',
        source: 'datei',
        fileName: 'alt.json',
        animationNames: ['nur names a', 'nur names b'],
      },
    ];
    const settings = createMemorySettingsStorage({ 'moodlab.projects': JSON.stringify(legacyRows) });
    const persistence = new ProjectPersistence({ storeBackend: createMemoryBackend(), settings });

    // Vor der Migration steht die Zeile als 'legacy' in der Liste.
    const before = await persistence.list();
    const legacyItem = before.find((p) => p.id === 'legacy-1');
    expect(legacyItem).toBeTruthy();
    expect(legacyItem!.origin).toBe('legacy');

    // Oeffnen via Legacy-Fallback: Editor-Content aus Bibliothek, konsistent.
    const opened = await persistence.open('legacy-1');
    expect(opened).not.toBeNull();
    expect(opened!.origin).toBe('legacy');
    expect(opened!.document.animations).toHaveLength(MOOD_LIBRARY.length);
    expect(opened!.animationNames).toHaveLength(opened!.document.animations.length);

    // Migration fuehrt die Zeile in den echten Store ueber.
    const migrated = await persistence.migrateLegacyToStore();
    expect(migrated).toBe(1);
    const afterOpen = await persistence.open('legacy-1');
    expect(afterOpen!.origin).toBe('store'); // jetzt echtes Dokument
  });

  it('erstellt neue Projekte als echte Store-Dokumente', async () => {
    const persistence = new ProjectPersistence({ storeBackend: createMemoryBackend() });
    const created = await persistence.createNew('Frisches Projekt');
    expect(created.origin).toBe('store');
    const reopened = await persistence.open(created.id);
    expect(reopened!.document.animations).toHaveLength(created.document.animations.length);
  });
});

describe('Mission 3 – Szenario D (Datenkonsistenz 25 vs 24)', () => {
  it('Editor-Clips entsprechen den Dokument-Animationen (25), nicht den statischen Bibliotheks-Clips (24)', () => {
    const doc = realProjectDocument('Szenario D', 25);
    // Die Datei zeigt 25 Animationen …
    expect(doc.animations).toHaveLength(25);

    // … die alte Editor-Ansicht begrenzte stets auf die 24 Clips der Bibliothek.
    expect(MOOD_LIBRARY).toHaveLength(24);

    // Reparierte Zuordnung: Editor zeigt exakt die Dokument-Animationen.
    const clips = buildEditorProjectClips(doc);
    expect(clips).toHaveLength(25);
    expect(countEditorAnimations(doc)).toBe(25);
    expect(countEditorAnimations(doc)).not.toBe(MOOD_LIBRARY.length);

    const view = buildEditorView(doc);
    expect(view.clipCount).toBe(25);
    expect(view.document.clips).toHaveLength(25);
    expect(view.bones.length).toBeGreaterThan(0);
  });

  it('Anzeigezaehler (animationNames) und Dateizaehler (documents.animations) stimmen ueberein', async () => {
    const persisted = new Map<string, string>();
    const persistence = new ProjectPersistence({ storeBackend: createMemoryBackend({ data: persisted }) });
    const original = realProjectDocument('Konsistenz', 25);
    const saved = await persistence.saveDocument(original, { source: 'import' });

    const reopened = await persistence.open(saved.id);
    // Szenario-D-Invariante: beide Zaehler muessen exakt gleich sein.
    expect(reopened!.document.animations).toHaveLength(25);
    expect(reopened!.animationNames).toHaveLength(25);
    expect(reopened!.animationNames).toEqual(reopened!.document.animations.map((a) => a.name));

    // Und die Editor-Ansicht zeigt ebenfalls 25 (nicht 24).
    expect(buildEditorProjectClips(reopened!.document)).toHaveLength(25);
  });

  it('Datei-Import (buildDocumentFromFile) uebernimmt ein .moodlab.json mit 25 Animationen verlustfrei', () => {
    const original = realProjectDocument('Import 25', 25);
    const text = JSON.stringify(original);
    const built = buildDocumentFromFile(JSON.parse(text), 'import-25.moodlab.json');
    expect(built).not.toBeNull();
    expect(built!.animations).toHaveLength(25);
    expect(buildEditorProjectClips(built!)).toHaveLength(25);
    // Modell-/Texturblock bleibt erhalten.
    expect(built!.modelRef!.raw).toBeTruthy();
    expect((built!.modelRef!.raw as { textures?: unknown[] }).textures?.length).toBeGreaterThan(0);
  });

  it('Datei-Import eines rohen Modells mit Texturen und Animationen legt echte Daten ab', () => {
    const modelRaw = realModelRaw();
    const rawBundle = {
      textures: (modelRaw['textures'] as unknown[]).slice(0, 2),
      elements: (modelRaw['elements'] as unknown[]).slice(0, 2),
      groups: (modelRaw['groups'] as unknown[]).slice(0, 1),
      animations: makeClips(4).map((c) => ({
        uuid: c.uuid,
        name: c.name,
        loop: c.loop,
        override: true,
        length: c.length,
        snapping: c.snapping,
        group_name: 'root',
        scope: 0,
        animators: {},
      })),
    };
    const built = buildDocumentFromFile(rawBundle, 'model.bbmodel');
    expect(built).not.toBeNull();
    expect(built!.animations).toHaveLength(4);
    expect(built!.modelRef!.raw).toBeTruthy();
    expect((built!.modelRef!.raw as { textures?: unknown[] }).textures?.length).toBe(
      (modelRaw['textures'] as unknown[]).slice(0, 2).length,
    );
    expect(built!.modelRef!.source).toBe('model.bbmodel');
  });
});
