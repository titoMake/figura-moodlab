/**
 * End-to-End-Workflow auf echten Dateien: create_project -> import_model ->
 * create_animation -> add_keyframe -> export_bbmodel schreibt eine echte
 * .bbmodel-Datei. Ausserdem: Path-Traversal wird auf Tool-Ebene abgewiesen.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toolHandlers, ToolError } from '../src/tools.js';

const FIXTURE_BBMODEL = JSON.stringify(
  {
    meta: { model_format: 'figura', box_uv: true },
    name: 'fixture',
    elements: [{ name: 'cube', uuid: 'elem-1', from: [0, 0, 0], to: [1, 1, 1] }],
    groups: [
      { name: 'root', uuid: 'bone-root', origin: [0, 0, 0], children: ['bone-l', 'bone-r'] },
      { name: 'arm_left', uuid: 'bone-l', origin: [1, 0, 0], children: ['elem-1'] },
      { name: 'arm_right', uuid: 'bone-r', origin: [-1, 0, 0], children: [] },
    ],
    outliner: [
      {
        name: 'root',
        uuid: 'bone-root',
        origin: [0, 0, 0],
        children: [
          { name: 'arm_left', uuid: 'bone-l', origin: [1, 0, 0], children: ['elem-1'] },
          { name: 'arm_right', uuid: 'bone-r', origin: [-1, 0, 0], children: [] },
        ],
      },
    ],
    animations: [],
  },
  null,
  2,
);

let workspace: string;
let root: string;

beforeAll(() => {
  workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'moodlab-e2e-'));
  root = path.join(workspace, 'projects');
  fs.mkdirSync(root, { recursive: true });
  process.env.MOODLAB_PROJECT_ROOTS = root;
  fs.writeFileSync(path.join(root, 'fixture.bbmodel'), FIXTURE_BBMODEL);
});

afterAll(() => {
  fs.rmSync(workspace, { recursive: true, force: true });
});

describe('funktionsfaehiger Pfad', () => {
  it('create_project + import_model + create_animation + add_keyframe + export_bbmodel', () => {
    const created = toolHandlers.create_project({
      root,
      name: 'Held Laufen',
      description: 'E2E',
    }) as { project: string };
    const project = created.project;
    expect(fs.existsSync(project)).toBe(true);

    const imported = toolHandlers.import_model({ project, modelPath: path.join(root, 'fixture.bbmodel') }) as {
      bones: number;
    };
    expect(imported.bones).toBe(3);

    const bones = toolHandlers.list_bones({ project }) as { bones: Array<{ name: string }> };
    expect(bones.bones.map((b) => b.name)).toEqual(['root', 'arm_left', 'arm_right']);

    const anim = toolHandlers.create_animation({
      project,
      name: 'walk',
      length: 2,
      loop: 'loop',
    }) as { id: string };

    toolHandlers.add_keyframe({
      project,
      animation: 'walk',
      bone: 'arm_left',
      channel: 'rotation',
      time: 0,
      value: [0, 0, 0],
    });
    const second = toolHandlers.add_keyframe({
      project,
      animation: 'walk',
      bone: 'arm_left',
      channel: 'rotation',
      time: 1,
      value: [0, 45, 0],
      interpolation: 'catmullrom',
    }) as { keyframe: { id: string } };

    // update + batch + interpolation
    toolHandlers.update_keyframe({
      project,
      animation: 'walk',
      keyframe: second.keyframe.id,
      value: [0, 40, 0],
    });
    const batch = toolHandlers.batch_edit_keyframes({
      project,
      animation: 'walk',
      edits: [{ keyframe: second.keyframe.id, time: 1.25 }],
    }) as { applied: number; failed: number };
    expect(batch).toMatchObject({ applied: 1, failed: 0 });

    toolHandlers.set_interpolation({
      project,
      animation: 'walk',
      interpolation: 'linear',
      bone: 'arm_left',
    });
    toolHandlers.set_animation_duration({ project, animation: 'walk', length: 2.5 });
    toolHandlers.set_loop_mode({ project, animation: 'walk', loop: 'loop' });

    // mirror auf gegenueberliegenden Bone
    const mirrored = toolHandlers.mirror_animation({
      project,
      animation: 'walk',
      sourceBone: 'arm_left',
      targetBone: 'arm_right',
      channels: ['rotation'],
      mirrorAxes: ['y'],
    }) as { animation: { keyframeCount: number } };
    expect(mirrored.animation.keyframeCount).toBe(4);

    // prozedural + Presets
    const presets = toolHandlers.list_presets({}) as { presets: Array<{ id: string }> };
    expect(presets.presets.length).toBeGreaterThan(0);
    toolHandlers.generate_procedural_animation({
      project,
      name: 'sway-proc',
      preset: 'sway',
      bones: ['root', 'arm_left'],
      duration: 1,
      amplitude: 10,
    });

    // Validierung
    const validation = toolHandlers.validate_animation({ project, animation: 'walk' }) as {
      ok: boolean;
    };
    expect(validation.ok).toBe(true);

    // Lua
    const lua = toolHandlers.generate_lua({ project, animation: 'walk' }) as {
      lua: string;
    };
    expect(lua.lua).toContain('M.animators');

    // list/get/delete (vorher nicht direkt ausgefuehrt)
    const anims = toolHandlers.list_animations({ project }) as {
      animations: Array<{ name: string }>;
    };
    expect(anims.animations.map((a) => a.name).sort()).toEqual(['sway-proc', 'walk']);
    const got = toolHandlers.get_animation({ project, animation: 'walk' }) as {
      animation: { name: string };
    };
    expect(got.animation.name).toBe('walk');
    const throwaway = toolHandlers.add_keyframe({
      project,
      animation: 'walk',
      bone: 'arm_left',
      channel: 'position',
      time: 2.4,
      value: [0, 1, 0],
    }) as { keyframe: { id: string } };
    const deleted = toolHandlers.delete_keyframe({
      project,
      animation: 'walk',
      keyframe: throwaway.keyframe.id,
    }) as { deleted: string };
    expect(deleted.deleted).toBe(throwaway.keyframe.id);

    // Export: echte Datei
    const exported = toolHandlers.export_bbmodel({ project }) as {
      outputPath: string;
      bytes: number;
      animations: number;
    };
    expect(fs.existsSync(exported.outputPath)).toBe(true);
    const doc = JSON.parse(fs.readFileSync(exported.outputPath, 'utf8'));
    expect(doc.elements).toHaveLength(1);
    expect(doc.animations).toHaveLength(2);
    const walk = doc.animations.find((a: { name: string }) => a.name === 'walk');
    const animator = walk.animators['bone-l'];
    expect(animator.keyframes).toHaveLength(2);
    expect(animator.keyframes[0].data_points[0]).toMatchObject({ x: 0, y: 0, z: 0 });
    expect(walk.loop).toBe('loop');

    // Rundlauf: Export-Dokument wieder importierbar
    const reimported = toolHandlers.import_model({
      project,
      modelPath: exported.outputPath,
      importAnimations: false,
    }) as { bones: number };
    expect(reimported.bones).toBe(3);
  });

  it('save_project validiert und schreibt atomar zurueck', () => {
    const created = toolHandlers.create_project({ root, name: 'save-test' }) as { project: string };
    const got = toolHandlers.get_project({ project: created.project }) as {
      document: Record<string, unknown>;
    };
    const saved = toolHandlers.save_project({
      project: created.project,
      document: got.document,
    }) as { saved: boolean };
    expect(saved.saved).toBe(true);
    expect(() =>
      toolHandlers.save_project({
        project: created.project,
        document: { schemaVersion: 1, animations: [], meta: {} },
      }),
    ).not.toThrow();
  });

  it('weist Zugriffe ausserhalb der Projektwurzeln real ab', () => {
    expect(() =>
      toolHandlers.create_project({ root: path.join(workspace, 'evil'), name: 'x' }),
    ).toThrow(ToolError);
    expect(() =>
      toolHandlers.get_project({ project: path.join(root, '..', 'evil.moodlab.json') }),
    ).toThrow(ToolError);
  });

  it('unknown bones und Doppel-Keyframes werden ehrlich abgelehnt', () => {
    const created = toolHandlers.create_project({ root, name: 'fail-cases' }) as { project: string };
    const project = created.project;
    toolHandlers.import_model({ project, modelPath: path.join(root, 'fixture.bbmodel') });
    toolHandlers.create_animation({ project, name: 'a', length: 1 });
    expect(() =>
      toolHandlers.add_keyframe({
        project,
        animation: 'a',
        bone: 'nicht-da',
        channel: 'rotation',
        time: 0,
        value: [0, 0, 0],
      }),
    ).toThrow(ToolError);
    toolHandlers.add_keyframe({
      project,
      animation: 'a',
      bone: 'root',
      channel: 'rotation',
      time: 0,
      value: [0, 0, 0],
    });
    expect(() =>
      toolHandlers.add_keyframe({
        project,
        animation: 'a',
        bone: 'root',
        channel: 'rotation',
        time: 0,
        value: [1, 0, 0],
      }),
    ).toThrow(ToolError);
  });
});
