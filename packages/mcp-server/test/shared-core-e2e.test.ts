/**
 * Shared-Core-E2E (BLOCKER 02): identische Eingabedaten ergeben ueber den
 * Web-Pfad (apps/web `poseEvaluation`) und ueber den MCP-Pfad
 * (`toolHandlers` -> `evaluate_animation`) identische Animationsauswertung,
 * Interpolation und Loop-Verhalten.
 *
 * Beweisgrundlage: BEIDE Pfade werten ausschliesslich ueber
 * `@moodlab/animation-core` (evaluateAt/normalizeTime) aus — dieser Test
 * prueft die Daten-Zugaenge beider Konsumenten gegeneinander
 * (String-Data-Points der Web-Daten vs. Value-Tripel der Werkzeuge) und
 * verifiziert zusaetzlich, dass beide denselben gespeicherten Clip
 * (gemeinsames Modell) erzeugen.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluateAt, parseMoodLabProject, type Pose } from '@moodlab/animation-core';
import { toolHandlers } from '../src/tools.js';
import { poseAtTime, toAnimationClip } from '../../../apps/web/src/lib/poseEvaluation.js';

// ---------------------------------------------------------------------------
// EINE Datenquelle fuer beide Pfade (Semantik identisch, Darstellung entsprechend
// der echten Datenform jedes Konsumenten).
// ---------------------------------------------------------------------------

const SHARED_TIMES = [0, 0.25, 0.5, 0.75, 1, 1.25, 2.3, -0.25];

/** Web-Datenform: data_points als Strings (wie mood-animations.json). */
const webAnimation = {
  uuid: 'anim-shared',
  name: 'shared',
  loop: 'loop' as const,
  override: false,
  length: 1,
  snapping: 24,
  group_name: '',
  scope: 0,
  animators: {
    'bone-l': {
      name: 'arm_left',
      type: 'bone' as const,
      keyframes: [
        { channel: 'rotation', data_points: [{ x: '0', y: '0', z: '0' }], time: 0, interpolation: 'linear', uuid: 'kf-r0', color: -1 },
        { channel: 'rotation', data_points: [{ x: '0', y: '45', z: '0' }], time: 0.5, interpolation: 'catmullrom', uuid: 'kf-r1', color: -1 },
        { channel: 'position', data_points: [{ x: '0', y: '0', z: '0' }], time: 0, interpolation: 'linear', uuid: 'kf-p0', color: -1 },
        { channel: 'position', data_points: [{ x: '0', y: '2', z: '0' }], time: 1, interpolation: 'linear', uuid: 'kf-p1', color: -1 },
      ],
    },
    'bone-r': {
      name: 'arm_right',
      type: 'bone' as const,
      keyframes: [
        { channel: 'rotation', data_points: [{ x: '0', y: '10', z: '0' }], time: 0, interpolation: 'linear', uuid: 'kf-r2', color: -1 },
        { channel: 'rotation', data_points: [{ x: '0', y: '-10', z: '0' }], time: 0.5, interpolation: 'linear', uuid: 'kf-r3', color: -1 },
      ],
    },
  },
};

/** MCP-Datenform: Value-Tripel ueber die Werkzeuge (gleiche Werte). */
const mcpKeyframes: Array<{ bone: string; channel: 'rotation' | 'position'; time: number; value: [number, number, number]; interpolation: 'linear' | 'catmullrom' }> = [
  { bone: 'arm_left', channel: 'rotation', time: 0, value: [0, 0, 0], interpolation: 'linear' },
  { bone: 'arm_left', channel: 'rotation', time: 0.5, value: [0, 45, 0], interpolation: 'catmullrom' },
  { bone: 'arm_left', channel: 'position', time: 0, value: [0, 0, 0], interpolation: 'linear' },
  { bone: 'arm_left', channel: 'position', time: 1, value: [0, 2, 0], interpolation: 'linear' },
  { bone: 'arm_right', channel: 'rotation', time: 0, value: [0, 10, 0], interpolation: 'linear' },
  { bone: 'arm_right', channel: 'rotation', time: 0.5, value: [0, -10, 0], interpolation: 'linear' },
];

const FIXTURE_BBMODEL = JSON.stringify({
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
});

function stripUuids(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripUuids);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (key === 'uuid') continue;
      out[key] = stripUuids(entry);
    }
    return out;
  }
  return value;
}

let workspace: string;
let root: string;
let project: string;

/** Poses nahezu-gleich pruefen (Wrap-Zeiten treffen wegen IEEE-Modulo nicht immer exakt ein). */
function expectPoseClose(actual: Pose, expected: Pose): void {
  expect(Object.keys(actual).sort()).toEqual(Object.keys(expected).sort());
  for (const bone of Object.keys(expected)) {
    const a = actual[bone]!;
    const e = expected[bone]!;
    expect(Object.keys(a).sort()).toEqual(Object.keys(e).sort());
    for (const channel of ['rotation', 'position', 'scale'] as const) {
      const av = a[channel];
      const ev = e[channel];
      if (!av || !ev) {
        expect(av).toEqual(ev);
        continue;
      }
      expect(av.x).toBeCloseTo(ev.x, 10);
      expect(av.y).toBeCloseTo(ev.y, 10);
      expect(av.z).toBeCloseTo(ev.z, 10);
    }
  }
}

beforeAll(() => {
  workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'moodlab-shared-core-'));
  root = path.join(workspace, 'projects');
  fs.mkdirSync(root, { recursive: true });
  process.env.MOODLAB_PROJECT_ROOTS = root;
  fs.writeFileSync(path.join(root, 'fixture.bbmodel'), FIXTURE_BBMODEL);

  const created = toolHandlers.create_project({ root, name: 'Shared Core' }) as { project: string };
  project = created.project;
  toolHandlers.import_model({ project, modelPath: path.join(root, 'fixture.bbmodel') });
  toolHandlers.create_animation({ project, name: 'shared', length: 1, loop: 'loop' });
  for (const kf of mcpKeyframes) {
    toolHandlers.add_keyframe({
      project,
      animation: 'shared',
      bone: kf.bone,
      channel: kf.channel,
      time: kf.time,
      value: kf.value,
      interpolation: kf.interpolation,
    });
  }
});

afterAll(() => {
  fs.rmSync(workspace, { recursive: true, force: true });
});

describe('Shared Core: Web-Pfad == MCP-Pfad', () => {
  it('liefert identische evaluateAt-Poses fuer identische Eingabedaten (inkl. Interpolation)', () => {
    const mcp = toolHandlers.evaluate_animation({
      project,
      animation: 'shared',
      times: SHARED_TIMES,
    }) as { poses: Array<{ time: number; pose: Pose }> };
    expect(mcp.poses).toHaveLength(SHARED_TIMES.length);
    for (let i = 0; i < SHARED_TIMES.length; i += 1) {
      const time = SHARED_TIMES[i]!;
      const webPose = poseAtTime(webAnimation, time);
      expect(mcp.poses[i]!.pose).toEqual(webPose);
    }
    // handgeprueft: lineare Mitte zwischen t=0 (y=0) und t=0.5 (y=45)
    expect(poseAtTime(webAnimation, 0.25)['bone-l']!.rotation!.y).toBeCloseTo(22.5, 12);
  });

  it('Loop-Verhalten ist ueber beide Pfade identisch (wrap ueber das Ende hinaus)', () => {
    const mcp = toolHandlers.evaluate_animation({
      project,
      animation: 'shared',
      times: [0.25, 0.5, 1.25, 2.3],
    }) as { poses: Array<{ time: number; pose: Pose }> };
    // 1.25 s wrappt exakt auf 0.25 s: identische Pose auf beiden Pfaden
    expect(mcp.poses[2]!.pose).toEqual(mcp.poses[0]!.pose);
    expect(mcp.poses[2]!.pose).toEqual(poseAtTime(webAnimation, 0.25));
    // 2.3 s wrappt ueber toEqual exakt wie der Web-Pfad (gleiche normalizeTime-Nutzung);
    // gegenueber der nahegelegenen Zeit 0.3 s gilt Gleichheit bis auf IEEE-Modulo-Rauschen
    expect(mcp.poses[3]!.pose).toEqual(poseAtTime(webAnimation, 2.3));
    expectPoseClose(mcp.poses[3]!.pose, poseAtTime(webAnimation, 0.3));
    expect(poseAtTime(webAnimation, 1.25)).toEqual(poseAtTime(webAnimation, 0.25));
    expect(poseAtTime(webAnimation, -0.25)).toEqual(poseAtTime(webAnimation, 0.75));
  });

  it('beide Konsumenten speichern denselben Clip im gemeinsamen Modell (schemaVersion 1)', () => {
    const stored = parseMoodLabProject(JSON.parse(fs.readFileSync(project, 'utf8')));
    expect(stored.schemaVersion).toBe(1);
    expect(stored.animations).toHaveLength(1);
    const webClip = toAnimationClip(webAnimation);
    expect(stripUuids(stored.animations[0])).toEqual(stripUuids(webClip));
    // Kern-Identitaet: gespeicherter Clip wertet exakt wie der Web-Clip aus
    expect(evaluateAt(stored.animations[0]!, 0.25)).toEqual(evaluateAt(webClip, 0.25));
  });
});
