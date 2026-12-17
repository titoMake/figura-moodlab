import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseBbmodel, toClip, validateExport } from '@moodlab/figura-format';
import type { JsonObject } from '@moodlab/figura-format';
import { LIBRARY_STATS, MOOD_CATEGORIES, MOOD_LIBRARY, findMoodEntry, type MoodEntry } from '../data/library';
import {
  animationEntryFilename,
  animationExportFilename,
  buildAnimationEntryFile,
  buildAnimationExport,
  buildBbmodelExport,
  buildCategoryArchive,
  buildCategoryArchiveFor,
  buildFiguraAvatarPackage,
  buildFiguraLuaControl,
  buildFullLibraryArchive,
  buildLibraryArchive,
  createZip,
  crc32,
  readZipEntries,
  type AnimationSource,
} from './download';
import { formatBytes, formatDuration } from './format';

/**
 * Export-Tests gegen den EIGENEN Demo-Koerper (Mission 4.1):
 * `packages/figura-format/data/demo.bbmodel.json` ist die neue
 * Standard-Modellquelle fuer App und Exporte — eigene Daten, MIT.
 */
const DEMO_MODEL_PATH = fileURLToPath(
  new URL('../../../../packages/figura-format/data/demo.bbmodel.json', import.meta.url),
);

function loadModelRaw(): JsonObject {
  return JSON.parse(readFileSync(DEMO_MODEL_PATH, 'utf8')) as JsonObject;
}

function rawSources(entries: readonly MoodEntry[]): AnimationSource[] {
  return entries.map((entry) => ({ kind: 'raw', raw: entry.source as unknown as JsonObject }));
}

function hasInterpolation(entry: MoodEntry, mode: string): boolean {
  return Object.values(entry.source.animators).some((animator) => (animator.keyframes ?? []).some((kf) => kf.interpolation === mode));
}

describe('Formatierung', () => {
  it('formatiert Dauern deterministisch (de-DE)', () => {
    expect(formatDuration(0)).toBe('0,00 s');
    expect(formatDuration(2.41667)).toBe('2,42 s');
    expect(formatDuration(1.04167)).toBe('1,04 s');
    expect(formatDuration(Number.NaN)).toBe('–');
  });

  it('formatiert Bytegroessen', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2,0 kB');
    expect(formatBytes(603402)).toBe('589,3 kB');
    expect(formatBytes(-1)).toBe('–');
  });
});

describe('Animations-Export', () => {
  it('exportiert die Originaldaten (uuid, animators, keyframes) reproduzierbar', () => {
    const entry = findMoodEntry('mood_energetic_intense')!;
    const first = buildAnimationExport(entry);
    const second = buildAnimationExport(entry);
    expect(second).toBe(first);

    const parsed = JSON.parse(first) as {
      format: string;
      provenance: { source: string; animation_name: string };
      animation: { name: string; uuid: string; animators: Record<string, { keyframes?: unknown[] }>; length: number };
    };
    expect(parsed.format).toBe('figura-animation');
    expect(parsed.provenance.source).toBe('tests/own-animation-fixtures');
    expect(parsed.animation.name).toBe('mood_energetic_intense');
    expect(parsed.animation.length).toBeCloseTo(0.935, 5);
    expect(parsed.animation.uuid).toBe(entry.source.uuid);
    expect(Object.keys(parsed.animation.animators).length).toBe(Object.keys(entry.source.animators).length);

    const exportedKeyframes = Object.values(parsed.animation.animators).reduce(
      (sum, animator) => sum + (animator.keyframes?.length ?? 0),
      0,
    );
    expect(exportedKeyframes).toBe(entry.keyframeCount);
  });

  it('benennt Exportdateien stabil', () => {
    const entry = findMoodEntry('mood_angry_normal')!;
    expect(animationExportFilename(entry)).toBe('mood_angry_normal.animation.json');
  });
});

describe('Einzel-Animationsdatei (Blockbench/Figura animations[]-Format)', () => {
  it('exportiert den unveraenderten animations[]-Eintrag und liest ihn mit toClip wieder', () => {
    const entry = findMoodEntry('mood_energetic_intense')!;
    const text = buildAnimationEntryFile(entry.source as unknown as JsonObject);
    // Reproduzierbar: gleicher Stand -> byte-identisch
    expect(buildAnimationEntryFile(entry.source as unknown as JsonObject)).toBe(text);

    const raw = JSON.parse(text) as JsonObject;
    expect(raw['name']).toBe('mood_energetic_intense');
    expect(raw['uuid']).toBe(entry.source.uuid);
    expect(raw['loop']).toBe(entry.source.loop);
    expect(raw['snapping']).toBe(entry.source.snapping);
    expect(raw['scope']).toBe(entry.source.scope);
    expect(raw['group_name']).toBe(entry.source.group_name);

    // Der getestete Parser liest das Format zurueck
    const clip = toClip(raw, 'animation');
    expect(clip.name).toBe('mood_energetic_intense');
    expect(clip.length).toBeCloseTo(entry.source.length, 6);
    const keyframeCount = Object.values(clip.animators).reduce((sum, a) => sum + a.keyframes.length, 0);
    expect(keyframeCount).toBe(entry.keyframeCount);
  });

  it('reintegriert die Einzeldatei verlustfrei in eine .bbmodel (validateExport-Roundtrip)', () => {
    const entry = findMoodEntry('mood_scared_subtle')!;
    const text = buildAnimationEntryFile(entry.source as unknown as JsonObject);
    const raw = JSON.parse(text) as JsonObject;
    const modelRaw = loadModelRaw();
    // Modell ohne diese Animation + Einzeldatei als integrierte Animation
    const animations = ((modelRaw['animations'] as unknown[] | undefined) ?? []).filter(
      (a) => (a as JsonObject)['name'] !== entry.name,
    );
    modelRaw['animations'] = animations as never;

    const out = buildBbmodelExport({ modelRaw, animations: [{ kind: 'raw', raw }] });
    expect(out.animationNames).toEqual([entry.name]);
    expect(out.validation.ok).toBe(true);

    const reparsed = parseBbmodel(JSON.parse(out.text));
    const integrated = reparsed.document.clips.find((c) => c.name === entry.name)!;
    expect(integrated.uuid).toBe(entry.source.uuid);
    expect(Object.values(integrated.animators).reduce((s, a) => s + a.keyframes.length, 0)).toBe(entry.keyframeCount);
    // Der wieder ausgeschriebene Eintrag ist roh-identisch (nichts entfernt)
    const rawOut = (JSON.parse(out.text)['animations'] as unknown[]).find((a) => (a as JsonObject)['name'] === entry.name)!;
    expect(rawOut).toEqual(entry.source);
  });

  it('benennt Einzel-Animationsdateien stabil', () => {
    expect(animationEntryFilename('mood_angry_normal')).toBe('mood_angry_normal.anim.json');
  });
});

describe('.bbmodel-Export mit integrierten Animationen', () => {
  const selected = ['mood_energetic_intense', 'mood_angry_normal', 'mood_scared_subtle'].map((name) => findMoodEntry(name)!);

  it('validiert den kompletten Export-Roundtrip mit validateExport (ok)', () => {
    const out = buildBbmodelExport({ modelRaw: loadModelRaw(), animations: rawSources(selected), fileName: 'avatar.bbmodel' });
    expect(out.validation.ok).toBe(true);
    // Eigener Demo-Koerper: genau eine eigene 32x32-Textur
    expect(out.validation.summary.textures).toBe(1);
    expect(out.animationNames).toEqual(['mood_energetic_intense', 'mood_angry_normal', 'mood_scared_subtle']);
    expect(out.notes.some((n) => n.code === 'animation_raw_fields_preserved')).toBe(true);
  });

  it('erhaelt UUIDs, Bone-Hierarchie, Pivots, Koordinaten, Texturen, Animations-Einstellungen und Interpolationsmodi unverfaelscht', () => {
    const modelRaw = loadModelRaw();
    const out = buildBbmodelExport({ modelRaw, animations: rawSources(selected), fileName: 'avatar.bbmodel' });
    const before = parseBbmodel(structuredClone(modelRaw));
    const after = parseBbmodel(JSON.parse(out.text));

    // UUIDs + Hierarchie
    expect(after.model.bones.map((b) => b.uuid)).toEqual(before.model.bones.map((b) => b.uuid));
    expect(after.model.bones.map((b) => b.parent)).toEqual(before.model.bones.map((b) => b.parent));
    expect(after.model.rootUuids).toEqual(before.model.rootUuids);
    // Pivot-Punkte (origin) + Koordinaten (from/to)
    expect(after.model.bones.map((b) => b.origin)).toEqual(before.model.bones.map((b) => b.origin));
    expect(after.model.elements.map((e) => e.uuid)).toEqual(before.model.elements.map((e) => e.uuid));
    expect(after.model.elements.map((e) => e.from)).toEqual(before.model.elements.map((e) => e.from));
    expect(after.model.elements.map((e) => e.to)).toEqual(before.model.elements.map((e) => e.to));
    expect(after.model.elements.map((e) => e.origin)).toEqual(before.model.elements.map((e) => e.origin));
    expect(after.model.resolution).toEqual(before.model.resolution);
    // Texturen (inkl. eingebetteter data:-Quellen)
    expect(after.model.textures.length).toBe(before.model.textures.length);
    expect(after.model.textures.map((t) => `${t.uuid}|${t.name}|${t.source.length}`)).toEqual(
      before.model.textures.map((t) => `${t.uuid}|${t.name}|${t.source.length}`),
    );
    // Animations-Einstellungen + Interpolationsmodi der Rohdaten
    const rawOut = JSON.parse(out.text) as { animations: JsonObject[] };
    for (const source of selected) {
      const outAnim = rawOut.animations.find((a) => a['name'] === source.name)!;
      expect(outAnim['loop']).toBe(source.loop);
      expect(outAnim['override']).toBe(source.source.override);
      expect(outAnim['length']).toBe(source.source.length);
      expect(outAnim['snapping']).toBe(source.source.snapping);
      const outAnims = (outAnim['animators'] ?? {}) as Record<string, { keyframes: { interpolation: string; time: number }[] }>;
      const sourceAnims = source.source.animators as unknown as Record<string, { keyframes: { interpolation: string; time: number }[] }>;
      for (const [boneUuid, animator] of Object.entries(sourceAnims)) {
        const outKfs = outAnims[boneUuid]?.keyframes ?? [];
        expect(outKfs.map((k) => `${k.time}:${k.interpolation}`)).toEqual((animator.keyframes ?? []).map((k) => `${k.time}:${k.interpolation}`));
      }
    }
  });

  it('entfernt nicht modellierte Felder nicht stillschweigend (alle Rohwurzel-Felder bleiben)', () => {
    const modelRaw = loadModelRaw();
    const knownModelKeys = new Set(['meta', 'resolution', 'elements', 'groups', 'outliner', 'textures', 'animations']);
    const extraKeys = Object.keys(modelRaw).filter((key) => !knownModelKeys.has(key));
    const out = buildBbmodelExport({ modelRaw, animations: rawSources(selected) });
    const rawOut = JSON.parse(out.text) as JsonObject;
    for (const key of extraKeys) {
      expect(rawOut[key]).toEqual(modelRaw[key]);
    }
    expect(out.notes.some((n) => n.code === 'unmodelled_fields_preserved')).toBe(extraKeys.length > 0);
    // Der Demo-Koerper zeigt mindestens die Modell-Urkernfelder
    expect(Object.keys(rawOut)).toEqual(expect.arrayContaining(['meta', 'resolution', 'elements', 'groups', 'outliner', 'textures']));
  });

  it('dokumentiert catmullrom sichtbar statt es zu verstecken', () => {
    const out = buildBbmodelExport({ modelRaw: loadModelRaw(), animations: rawSources(selected) });
    const note = out.notes.find((n) => n.code === 'catmullrom_kept');
    expect(note).toBeDefined();
    expect(note!.message).toContain('linear');
    // Rohdaten der catmullrom-Keyframes bleiben erhalten
    const rawOut = JSON.parse(out.text) as { animations: JsonObject[] };
    let catmullromOut = 0;
    for (const anim of rawOut.animations) {
      for (const animator of Object.values((anim['animators'] ?? {}) as Record<string, { keyframes: { interpolation: string }[] }>)) {
        for (const kf of animator.keyframes ?? []) {
          if (kf.interpolation === 'catmullrom') catmullromOut += 1;
        }
      }
    }
    expect(catmullromOut).toBeGreaterThan(0);
  });

  it('fuehrt editor-bearbeitete Clips mit ihren Original-Rohfeldern zusammen (kein stiller Feldverlust)', () => {
    const entry = findMoodEntry('mood_energetic_intense')!;
    // Roh-Eintrag erst integrieren (Rohfelder wie group_name/scope vorhanden)
    const modelRaw = loadModelRaw();
    modelRaw['animations'] = [entry.source as unknown as JsonObject] as never;
    const clip = toClip(entry.source as unknown as JsonObject, 'edit');
    clip.length = 1.234;
    const out = buildBbmodelExport({ modelRaw, animations: [{ kind: 'clip', clip }] });
    const rawOut = (JSON.parse(out.text)['animations'] as unknown[]).find((a) => (a as JsonObject)['name'] === 'mood_energetic_intense') as JsonObject;
    expect(rawOut['length']).toBeCloseTo(1.234, 6);
    // Rohfelder des eigenen Demo-Clips bleiben erhalten
    expect(rawOut['scope']).toBe(entry.source.scope);
    expect(rawOut['group_name']).toBe(entry.source.group_name);
    expect(out.notes.some((n) => n.code === 'clip_rebuild')).toBe(true);
  });

  it('exportiert byte-identisch bei gleichem Stand (reproduzierbar)', () => {
    const first = buildBbmodelExport({ modelRaw: loadModelRaw(), animations: rawSources(selected) });
    const second = buildBbmodelExport({ modelRaw: loadModelRaw(), animations: rawSources(selected) });
    expect(second.text).toBe(first.text);
  });
});

describe('ZIP-Struktur (echt: CRC32 + Zentralverzeichnis)', () => {
  it('berechnet CRC32 gegen den Standard-Testvektor', () => {
    expect(crc32(new TextEncoder().encode('123456789')) >>> 0).toBe(0xcbf43926);
  });

  it('schreibt und liest ZIP-Eintraege mit geprueftem CRC zurueck', () => {
    const bytes = createZip([
      { name: 'avatar.json', data: '{"name":"x"}\n' },
      { name: 'animations/a.anim.json', data: new TextEncoder().encode('{"name":"a"}\n') },
    ]);
    const entries = readZipEntries(bytes);
    expect(entries.map((e) => e.name)).toEqual(['avatar.json', 'animations/a.anim.json']);
    expect(new TextDecoder().decode(entries[0]!.data)).toBe('{"name":"x"}\n');
    expect(new TextDecoder().decode(entries[1]!.data)).toBe('{"name":"a"}\n');
    for (const entry of entries) {
      expect(entry.crc32).toBe(crc32(entry.data));
    }
  });

  it('baut ZIPs reproduzierbar byte-identisch', () => {
    const entries = [{ name: 'x.txt', data: 'gleich' }];
    expect(createZip(entries)).toEqual(createZip(entries));
  });
});

describe('Figura-Avatar-Paket (echtes ZIP, Wiki-Modulstruktur)', () => {
  const selected = ['mood_energetic_intense', 'mood_angry_normal'].map((name) => findMoodEntry(name)!);
  const pkg = buildFiguraAvatarPackage({
    name: 'MoodLab Testavatar',
    description: 'Automatisch gebautes Testpaket',
    modelRaw: loadModelRaw(),
    animations: rawSources(selected),
  });

  it('enthält avatar.json (nur belegte Wiki-Felder), avatar.bbmodel, Lua, manifest und Einzel-Animationen', () => {
    expect(pkg.entries).toEqual([
      'avatar.json',
      'avatar.bbmodel',
      'moodlab_control.lua',
      'animations/mood_energetic_intense.anim.json',
      'animations/mood_angry_normal.anim.json',
      'manifest.json',
    ]);
    expect(pkg.fileName).toBe('moodlab-testavatar.figura.zip');

    const zipped = readZipEntries(pkg.bytes);
    expect(zipped.map((e) => e.name)).toEqual(pkg.entries);
    const avatarJson = JSON.parse(new TextDecoder().decode(zipped[0]!.data)) as Record<string, unknown>;
    // Keine erfundenen Felder — nur offiziell belegte Wiki-Metadaten
    expect(Object.keys(avatarJson).sort()).toEqual(['autoScripts', 'description', 'name']);
    expect(avatarJson['name']).toBe('MoodLab Testavatar');
    expect(avatarJson['autoScripts']).toEqual(['moodlab_control']);
  });

  it('die eingebettete avatar.bbmodel validiert nach dem erneuten Einlesen', () => {
    const zipped = readZipEntries(pkg.bytes);
    const bbmodelText = new TextDecoder().decode(zipped[1]!.data);
    const reparsed = parseBbmodel(JSON.parse(bbmodelText));
    expect(reparsed.model.textures.length).toBe(1);
    const clipNames = reparsed.document.clips.map((c) => c.name);
    // Integrierte Animationen sind vorhanden; Modell-eigene Animationen
    // werden nicht stillschweigend entfernt
    expect(clipNames).toContain('mood_angry_normal');
    expect(clipNames).toContain('mood_energetic_intense');
    expect(clipNames.length).toBeGreaterThanOrEqual(2);
    const validation = validateExport(reparsed.document, reparsed.model, { raw: JSON.parse(bbmodelText) });
    expect(validation.ok).toBe(true);
  });

  it('dokumentiert Grenzen sichtbar in notes (Lua linear, keine vorgegebene Figura-Version)', () => {
    expect(pkg.notes.some((n) => n.code === 'lua_linear_only')).toBe(true);
    expect(pkg.notes.some((n) => n.code === 'avatar_json_minimal' && n.message.includes('version'))).toBe(true);
    const zipped = readZipEntries(pkg.bytes);
    const manifest = JSON.parse(new TextDecoder().decode(zipped[zipped.length - 1]!.data)) as { notes: { code: string }[] };
    expect(manifest.notes.some((n) => n.code === 'avatar_json_minimal')).toBe(true);
    expect(manifest.notes.some((n) => n.code === 'lua_linear_only')).toBe(true);
  });

  it('baut das Paket reproduzierbar byte-identisch', () => {
    const again = buildFiguraAvatarPackage({
      name: 'MoodLab Testavatar',
      description: 'Automatisch gebautes Testpaket',
      modelRaw: loadModelRaw(),
      animations: rawSources(selected),
    });
    expect(again.bytes).toEqual(pkg.bytes);
  }, 30000);
});

describe('Lua-Steuerung (nur lineare Interpolation, sichtbar dokumentiert)', () => {
  it('referenziert Figuras Animations-API und dokumentiert nur lineare Interpolation', () => {
    // Eigener Demo-Clip, dessen Keyframes linear normalisiert werden (Test-Szenario).
    const base = findMoodEntry('mood_neutral_normal')!;
    const linearRaw = structuredClone(base.source) as unknown as JsonObject;
    for (const animator of Object.values((linearRaw['animators'] ?? {}) as Record<string, { keyframes: { interpolation: string }[] }>)) {
      for (const kf of animator.keyframes ?? []) kf.interpolation = 'linear';
    }
    const lua = buildFiguraLuaControl({ modelPath: 'avatar', animations: [{ kind: 'raw', raw: linearRaw }] });
    expect(lua).toContain('INTERPOLATION: NUR LINEAR');
    expect(lua).toContain('Alle uebergebenen Keyframes sind linear');
    expect(lua).toContain('function MoodLab.play');
    expect(lua).toContain('function MoodLab.poseAt');
    expect(lua).toContain('local function lerp');
    expect(lua).toContain('animations[MoodLab.modelPath][name]');
    expect(lua).toContain('models[MoodLab.modelPath][partName]');
    expect(lua.trimEnd().endsWith('return MoodLab')).toBe(true);
    // Keine erfundene Kurvengenauigkeit
    expect(lua).not.toContain('spline');
  });

  it('weist catmullrom-Clips sichtbar als lineare Naeherung aus', () => {
    const catmullromEntry = MOOD_LIBRARY.find((entry) => hasInterpolation(entry, 'catmullrom'))!;
    const lua = buildFiguraLuaControl({ modelPath: 'avatar', animations: rawSources([catmullromEntry]) });
    expect(lua).toContain('CATMULLROM-NAEHERUNG');
    expect(lua).toContain(catmullromEntry.name);
    expect(lua).toContain('LINEAR');
    expect(lua).toContain('Kuerzestwinkel');
  });
});

describe('Kategorie- und Bibliotheks-Archive', () => {
  it('Kategorie-Archiv enthaelt genau die Animationen der Kategorie', () => {
    for (const category of MOOD_CATEGORIES) {
      const archive = buildCategoryArchive(category.id, MOOD_LIBRARY);
      const expected = MOOD_LIBRARY.filter((entry) => entry.category === category.id);
      const animFiles = archive.entries.filter((e) => e.startsWith('animations/'));
      expect(animFiles.length).toBe(expected.length);
      expect(archive.entries).toContain('manifest.json');
      const manifest = JSON.parse(new TextDecoder().decode(readZipEntries(archive.bytes)[0]!.data)) as {
        category: string;
        animationCount: number;
      };
      expect(manifest.category).toBe(category.id);
      expect(manifest.animationCount).toBe(expected.length);
      // ZIP-CRCs real nachgeprueft
      for (const entry of readZipEntries(archive.bytes)) {
        expect(entry.crc32).toBe(crc32(entry.data));
      }
    }
  });

  it('Laufzeit-Pfad: Kategorie-Archiv ueber die echte Bibliothek', async () => {
    const archive = await buildCategoryArchiveFor('wut');
    expect(archive.entries.filter((e) => e.startsWith('animations/')).length).toBe(3);
  });

  it('Gesamtbibliothek-Archiv enthaelt alle 24 eigenen Demo-Animationen', () => {
    const archive = buildLibraryArchive(MOOD_LIBRARY);
    expect(archive.fileName).toBe('moodlab-bibliothek-gesamt.zip');
    expect(archive.entries.filter((e) => e.startsWith('animations/')).length).toBe(LIBRARY_STATS.animationCount);
    expect(LIBRARY_STATS.animationCount).toBe(24);
  });

  it('Laufzeit-Pfad: Gesamtbibliothek-Archiv ueber die echte Bibliothek', async () => {
    const archive = await buildFullLibraryArchive();
    expect(archive.entries.filter((e) => e.startsWith('animations/')).length).toBe(LIBRARY_STATS.animationCount);
    const manifest = JSON.parse(new TextDecoder().decode(readZipEntries(archive.bytes)[0]!.data)) as {
      animationCount: number;
      categories: string[];
    };
    expect(manifest.animationCount).toBe(24);
    expect(manifest.categories.length).toBe(MOOD_CATEGORIES.length);
  });

  it('Archive sind reproduzierbar byte-identisch', () => {
    expect(buildCategoryArchive('angst', MOOD_LIBRARY).bytes).toEqual(buildCategoryArchive('angst', MOOD_LIBRARY).bytes);
    expect(buildLibraryArchive(MOOD_LIBRARY).bytes).toEqual(buildLibraryArchive(MOOD_LIBRARY).bytes);
  });
});
