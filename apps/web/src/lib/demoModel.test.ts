import { describe, expect, it } from 'vitest';
import {
  buildElementToBoneMap,
  buildViewportBones,
  getDemoModel,
} from './demoModel';

/**
 * BLOCKER 04: Die 3D-Modellquelle des Editors. `buildViewportBones` muss die
 * KOMPLETTE verschachtelte Outliner-Hierarchie liefern (nicht nur die
 * Top-Level-Roots) — Regression, die beim 3D-Viewport-Integration gefangen
 * wurde (vorher zeigte die Hierarchie nur "Root").
 */
describe('demoModel (BLOCKER 04)', () => {
  it('getDemoModel memoisiert (parseBbmodel genau einmal)', () => {
    expect(getDemoModel()).toBe(getDemoModel());
  });

  it('buildViewportBones liefert ALLE 7 Bones des Demo-Modells mit korrekter Depth', () => {
    const model = getDemoModel().model;
    expect(model.bones).toHaveLength(7);
    const bones = buildViewportBones(model);
    expect(bones).toHaveLength(7);

    const byName = new Map(bones.map((b) => [b.name, b]));
    expect(byName.get('Root')?.depth).toBe(0);
    expect(byName.get('Torso')?.depth).toBe(1);
    for (const leaf of ['Head', 'ArmLeft', 'ArmRight', 'LegLeft', 'LegRight']) {
      expect(byName.get(leaf)?.depth).toBe(2);
    }

    // Parent-Child-Verlinkung: Root -> Torso (1 Kind), Torso -> 5 Blatt-Bones.
    expect(byName.get('Root')?.childBoneUuids).toHaveLength(1);
    expect(byName.get('Torso')?.childBoneUuids).toHaveLength(5);
  });

  it('buildElementToBoneMap mappt ALLE 6 Demo-Elemente auf ihren Bone (Regression: leere Map brach die Klick-Auswahl)', () => {
    const model = getDemoModel().model;
    expect(model.elements).toHaveLength(6);
    const map = buildElementToBoneMap(model);
    // Regression: element.parent war im Parser immer null, daher war die
    // Map leer und jeder Viewport-Klick wahlte null (kein Bone).
    expect(map.size).toBe(6);
    const boneName = new Map(model.bones.map((b) => [b.uuid, b.name] as const));
    const parentNames = [...map.values()].map((uuid) => boneName.get(uuid));
    expect(parentNames.filter((n): n is string => n !== undefined)).toHaveLength(6);
    expect([...parentNames].sort()).toEqual(['ArmLeft', 'ArmRight', 'Head', 'LegLeft', 'LegRight', 'Torso']);
  });
});
