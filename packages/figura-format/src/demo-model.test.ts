import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  parseBbmodel,
  validateExport,
  type JsonObject,
  type OutlinerNode,
} from './index.js';

/**
 * Prueft die MISSION-4-Eigeninhalte:
 *  - packages/figura-format/data/demo.bbmodel.json (selbst erzeugtes
 *    Demo-Modell mit eigener PNG-Textur)
 *  - tests/own-animation-fixtures/*.animation.json (24 eigene Clips aus
 *    scripts/demo-library.mjs)
 * Beides ist vollstaendig neu berechnet (docs/LICENSE_ASSETS.md) und muss
 * mit dem vorhandenen Parser/Validator sauber durchlaufen.
 */

const DEMO_PATH = new URL('../data/demo.bbmodel.json', import.meta.url);
const FIXTURE_DIR = new URL('../../../tests/own-animation-fixtures/', import.meta.url);

function loadDemo(): JsonObject {
  return JSON.parse(readFileSync(DEMO_PATH, 'utf8')) as JsonObject;
}

describe('demo.bbmodel.json (eigenes Demo-Modell, Mission 4)', () => {
  it('parst und validiert ohne Fehler (inkl. Round-Trip)', () => {
    const raw = loadDemo();
    const parsed = parseBbmodel(raw);
    const validation = validateExport(parsed.document, parsed.model, { raw });
    expect(validation.errors).toEqual([]);
    expect(validation.ok).toBe(true);
    expect(parsed.model.elements.length).toBe(6);
    expect(parsed.model.bones.length).toBe(7);
    expect(parsed.model.textures.length).toBe(1);
  });

  it('hat Kopf, Torso, Arme und Beine mit sinnvollen Pivot-Origins und klarer Hierarchie', () => {
    const { model } = parseBbmodel(loadDemo());
    const byName = new Map(model.bones.map((b) => [b.name, b] as const));
    for (const name of ['Root', 'Torso', 'Head', 'ArmLeft', 'ArmRight', 'LegLeft', 'LegRight']) {
      expect(byName.has(name)).toBe(true);
    }
    const torso = byName.get('Torso')!;
    // Arme, Beine und Kopf haengen am Torso-Bone
    for (const name of ['Head', 'ArmLeft', 'ArmRight', 'LegLeft', 'LegRight']) {
      expect(byName.get(name)!.parent).toBe(torso.uuid);
    }
    expect(torso.parent).toBe(byName.get('Root')!.uuid);
    // Kopf sitzt oberhalb des Torsos, Pivot am Hals
    const head = byName.get('Head')!;
    expect(head.origin.y).toBe(24);
    // Schulter-Pivots links/rechts gespiegelt
    expect(byName.get('ArmLeft')!.origin.x).toBe(6);
    expect(byName.get('ArmRight')!.origin.x).toBe(-6);
  });

  it('Element.parent verweist auf den Bone der outliner-Gruppe (Regression: Klick-Mapping)', () => {
    const { model } = parseBbmodel(loadDemo());
    const boneNameByUuid = new Map(model.bones.map((b) => [b.uuid, b.name] as const));
    // Jedes Demo-Element (Cube) haengt im Outlinger genau an einem Bone:
    // Torso/Head/ArmLeft/ArmRight/LegLeft/LegRight — je ein Cube pro Bone.
    const expected = new Map<string, string>();
    const walk = (nodes: OutlinerNode[]): void => {
      for (const node of nodes) {
        for (const child of node.children) {
          if (child.type === 'group') walk([child]);
          else expected.set(child.uuid, node.uuid);
        }
      }
    };
    walk(model.outliner);
    expect(expected.size).toBe(model.elements.length);
    for (const element of model.elements) {
      expect(element.parent, `Element '${element.name}' ohne Parent-Bone`).toBe(expected.get(element.uuid));
    }
    const parentNames = [...expected.values()].map((uuid) => boneNameByUuid.get(uuid));
    expect(parentNames.filter((n): n is string => n !== undefined)).toHaveLength(6);
    expect([...parentNames].sort()).toEqual(['ArmLeft', 'ArmRight', 'Head', 'LegLeft', 'LegRight', 'Torso']);
  });

  it('enthaelt eine eigene, skript-erzeugte Base64-PNG-Textur mit gueltigem PNG-Signatur-Header', () => {
    const { model } = parseBbmodel(loadDemo());
    const texture = model.textures[0]!;
    expect(texture.source.startsWith('data:image/png;base64,')).toBe(true);
    expect(texture.width).toBe(32);
    expect(texture.height).toBe(32);
    const png = Buffer.from(texture.source.slice('data:image/png;base64,'.length), 'base64');
    expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect(png.length).toBeGreaterThan(50);
  });

  it('jeder Cube hat 6 Faces mit 4-Wert-UV auf Textur-Index 0', () => {
    const { model } = parseBbmodel(loadDemo());
    for (const element of model.elements) {
      expect(Object.keys(element.faces).sort()).toEqual(['down', 'east', 'north', 'south', 'up', 'west']);
      for (const face of Object.values(element.faces)) {
        expect(face.uv.length).toBe(4);
        expect(face.texture).toBe(0);
      }
    }
  });
});

describe('tests/own-animation-fixtures (24 eigene Animationen, Mission 4)', () => {
  const files = readdirSync(FIXTURE_DIR)
    .filter((f) => f.endsWith('.animation.json'))
    .sort();

  it('enthaelt genau 24 .animation.json-Clips plus Index', () => {
    expect(files.length).toBe(24);
    const index = JSON.parse(readFileSync(new URL('index.json', FIXTURE_DIR), 'utf8')) as {
      clips: Array<{ file: string; name: string; category: string; intensity: string; keyframes: number }>;
      categories: string[];
      intensities: string[];
    };
    expect(index.clips.length).toBe(24);
    expect(index.categories.length).toBe(8);
    expect(index.intensities).toEqual(['subtle', 'normal', 'intense']);
    // 8 Kategorien x 3 Intensitaeten = einmal jede Kombination
    const combos = new Set(index.clips.map((c) => `${c.category}:${c.intensity}`));
    expect(combos.size).toBe(24);
    const names = new Set(index.clips.map((c) => c.name));
    expect(names.size).toBe(24);
  });

  it('jeder Clip laeuft mit dem Demo-Modell fehlerfrei durch validateExport', () => {
    const modelRaw = loadDemo();
    for (const file of files) {
      const fixture = JSON.parse(readFileSync(new URL(file, FIXTURE_DIR), 'utf8')) as {
        format: string;
        generator: string;
        animation: JsonObject;
      };
      expect(fixture.format).toBe('figura-animation');
      expect(fixture.generator).toBe('scripts/demo-library.mjs');
      const parsed = parseBbmodel({ ...modelRaw, animations: [fixture.animation] });
      const validation = validateExport(parsed.document, parsed.model);
      expect(validation.errors, `${file}: ${validation.errors.map((e) => e.code).join(',')}`).toEqual([]);
    }
  });
});
