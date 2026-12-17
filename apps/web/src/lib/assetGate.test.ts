import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Tests fuer scripts/asset-gate.mjs (automatisierter Release-Check).
 * Die Skripte werden bewusst als Subprozesse ueber node:child_process
 * getrieben (kein TS-Import von .mjs noetig) — geprueft wird genau das
 * Verhalten, das die CI benutzt: stdout --json, Exit-Codes.
 */

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const GATE_SCRIPT = join(REPO_ROOT, 'scripts', 'asset-gate.mjs');

/** Policy-Konstanten im Test gespiegelt (siehe scripts/asset-gate.mjs). */
const EXPECTED_UNCLEARED = [
  'packages/figura-format/data/source-model.json',
  'assets/preview-loop.webp',
];
const REMEDIATION_IN_FLIGHT = [
  'index.html',
  'apps/web/src/data/mood-animations.json',
  'tests/e2e/artifacts/scenario-a-animation.json',
  'tests/e2e/artifacts/scenario-a-project.moodlab.json',
  'tests/e2e/artifacts/scenario-b-edited-animation.json',
  'tests/e2e/artifacts/scenario-d-project.moodlab.json',
  'tests/e2e/artifacts/scenario-h-edited-real-animation.json',
  'apps/web/dist/',
  'apps/web/build/',
];

function matchesInFlight(relPath: string): boolean {
  return REMEDIATION_IN_FLIGHT.some((entry) =>
    entry.endsWith('/') ? relPath.startsWith(entry) : relPath === entry,
  );
}

interface GateRun {
  status: number;
  out: string;
}

/** Treibt das Gate-Skript ueber node an (execFileSync wie in der CI). */
function runGate(args: string[]): GateRun {
  try {
    const out = execFileSync('node', [GATE_SCRIPT, ...args], { encoding: 'utf8' });
    return { status: 0, out };
  } catch (err) {
    const e = err as { status?: number; stdout?: string };
    return { status: e.status ?? -1, out: e.stdout ?? '' };
  }
}

/** Fake-private Modell als Marker-Quelle fuer Temp-Roots. */
const PRIV = {
  groupUuid: 'grp00000-aaaa-bbbb-cccc-000000000001',
  elementUuid: 'elm00000-aaaa-bbbb-cccc-000000000002',
  textureUuid: 'tex00000-aaaa-bbbb-cccc-000000000003',
  animUuid: 'ani00000-aaaa-bbbb-cccc-000000000004',
  animatorKey: 'akey0000-aaaa-bbbb-cccc-000000000005',
  clipName: 'privateclip123',
  boneName: 'PrivateRigBone',
};

const tempRoots: string[] = [];

/** Temp-Root mit `packages/figura-format/data/source-model.json` (Marker-Quelle). */
function makeRoot(label: string): string {
  const root = mkdtempSync(join(tmpdir(), `asset-gate-${label}-`));
  tempRoots.push(root);
  mkdirSync(join(root, 'packages', 'figura-format', 'data'), { recursive: true });
  const model = {
    groups: [{ name: PRIV.boneName, uuid: PRIV.groupUuid }],
    elements: [{ uuid: PRIV.elementUuid }],
    textures: [{ uuid: PRIV.textureUuid }],
    animations: [
      {
        uuid: PRIV.animUuid,
        name: PRIV.clipName,
        animators: { [PRIV.animatorKey]: {} },
      },
    ],
  };
  writeFileSync(join(root, 'packages', 'figura-format', 'data', 'source-model.json'), JSON.stringify(model));
  return root;
}

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
});

describe('Asset-Gate Policy', () => {
  it('a) dokumentarische Nennung in .md ist nicht blockierend (DOC_REFERENCE)', () => {
    const root = makeRoot('doc');
    writeFileSync(
      join(root, 'hinweis.md'),
      `# Hinweis\nNur eine Textnennung: ${PRIV.clipName} und ${PRIV.boneName}.\n`,
    );
    const run = runGate(['--root', root, '--json']);
    expect(run.status).toBe(0);
    const data = JSON.parse(run.out);
    expect(data.blocking).toHaveLength(0);
    const doc = data.documentary.find((i: { path: string }) => i.path === 'hinweis.md');
    expect(doc).toBeDefined();
    expect(['DOC_REFERENCE', 'CODE_REFERENCE']).toContain(doc.class);
    expect(doc.evidence).toContain('private-namen-treffer');
  });

  it('b) eingebettete private UUIDs in einem JSON-Datenbuendel sind blockierend', () => {
    const root = makeRoot('embed');
    mkdirSync(join(root, 'data'), { recursive: true });
    writeFileSync(
      join(root, 'data', 'bundle.json'),
      JSON.stringify({ rig: PRIV.groupUuid, clip: PRIV.clipName }),
    );
    const run = runGate(['--root', root, '--json']);
    expect(run.status).toBe(0);
    const data = JSON.parse(run.out);
    const hit = data.blocking.find((i: { path: string }) => i.path === 'data/bundle.json');
    expect(hit).toBeDefined();
    expect(hit.class).toBe('DERIVED_PRIVATE_DATA');
    expect(hit.evidence).toContain('private-uuid-treffer=1');
    const failing = runGate(['--root', root, '--fail-on-blocking']);
    expect(failing.status).toBe(1);
  });

  it('c) eingebettete private Daten unter apps/web/src/data/ sind blockierend', () => {
    const root = makeRoot('webdata');
    mkdirSync(join(root, 'apps', 'web', 'src', 'data'), { recursive: true });
    writeFileSync(
      join(root, 'apps', 'web', 'src', 'data', 'clip-export.json'),
      JSON.stringify({ animators: { [PRIV.animatorKey]: {} } }),
    );
    const run = runGate(['--root', root, '--json']);
    expect(run.status).toBe(0);
    const data = JSON.parse(run.out);
    const hit = data.blocking.find(
      (i: { path: string }) => i.path === 'apps/web/src/data/clip-export.json',
    );
    expect(hit).toBeDefined();
    expect(hit.class).toBe('DERIVED_PRIVATE_DATA');
    // bewusst NICHT der in-flight-Pfad apps/web/src/data/mood-animations.json:
    expect(matchedInFlightList(data.in_flight, 'apps/web/src/data/clip-export.json')).toBe(false);
  });

  it('d) Datei aus EXPECTED_UNCLEARED wird als register gefuehrt und blockiert nicht', () => {
    const root = makeRoot('register');
    const run = runGate(['--root', root, '--json', '--fail-on-blocking']);
    expect(run.status).toBe(0);
    const data = JSON.parse(run.out);
    expect(data.blocking).toHaveLength(0);
    const reg = data.register.find(
      (i: { path: string }) => i.path === 'packages/figura-format/data/source-model.json',
    );
    expect(reg).toBeDefined();
    expect(reg.class).toBe('DERIVED_PRIVATE_DATA');
    expect(data.summary.register).toBeGreaterThanOrEqual(1);
  });

  it('e) --release-scan: sauberes Verzeichnis -> Exit 0, private Marker -> Exit 2', () => {
    const root = makeRoot('release');
    const cleanDir = join(root, 'release-clean');
    const dirtyDir = join(root, 'release-dirty');
    mkdirSync(cleanDir, { recursive: true });
    mkdirSync(dirtyDir, { recursive: true });
    writeFileSync(
      join(cleanDir, 'index.html'),
      '<!doctype html><title>MoodLab Demo</title><p>own MIT demo content</p>' +
        '<img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==">',
    );
    writeFileSync(
      join(dirtyDir, 'app.js'),
      `const rig = "${PRIV.groupUuid}"; const clip = "${PRIV.clipName}";\n`,
    );

    const clean = runGate(['--root', root, '--release-scan', cleanDir]);
    expect(clean.status).toBe(0);
    const dirty = runGate(['--root', root, '--release-scan', dirtyDir]);
    expect(dirty.status).toBe(2);
    expect(dirty.out).toContain('app.js');
  });

  it('f) realer Repo-Scan (--json): Registerpfade in LICENSE_ASSETS.md belegt, blockierende Treffer nur in Register/In-Flight', () => {
    const run = runGate(['--json']);
    expect(run.status).toBe(0);
    const data = JSON.parse(run.out);
    const licenseDoc = readFileSync(join(REPO_ROOT, 'docs', 'LICENSE_ASSETS.md'), 'utf8');
    for (const p of EXPECTED_UNCLEARED) {
      expect(licenseDoc, `EXPECTED_UNCLEARED-Pfad fehlt in der Doku: ${p}`).toContain(p);
    }
    for (const reg of data.register as Array<{ path: string }>) {
      expect(licenseDoc, `register-Pfad nicht in docs/LICENSE_ASSETS.md: ${reg.path}`).toContain(
        reg.path,
      );
    }
    for (const blocked of data.blocking as Array<{ path: string }>) {
      const covered = EXPECTED_UNCLEARED.includes(blocked.path) || matchesInFlight(blocked.path);
      expect(covered, `blocking-Fund ausserhalb der Policy: ${blocked.path}`).toBe(true);
    }
  });

  it('g) realer Repo-Scan mit --fail-on-blocking endet unter der Register/In-Flight-Policy mit Exit 0', () => {
    const run = runGate(['--fail-on-blocking']);
    expect(run.status).toBe(0);
    // ehrliche Grenze steht im Output:
    expect(run.out).toContain('manuell');
    expect(run.out.toLowerCase()).toContain('binaer');
  });
});

function matchedInFlightList(
  inFlight: Array<{ path: string }>,
  relPath: string,
): boolean {
  return inFlight.some((i) => i.path === relPath);
}
