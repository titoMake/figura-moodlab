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

  it('buildElementToBoneMap ordnet nur Bone-UUIDs zu', () => {
    const model = getDemoModel().model;
    expect(model.elements).toHaveLength(6);
    const map = buildElementToBoneMap(model);
    const boneUuids = new Set(model.bones.map((b) => b.uuid));
    for (const boneUuid of map.values()) {
      expect(boneUuids.has(boneUuid)).toBe(true);
    }
  });
});
