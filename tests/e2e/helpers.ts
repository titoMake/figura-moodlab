import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Download } from '@playwright/test';

export const REPO_ROOT = path.resolve(__dirname, '..', '..');
export const FIXTURES = path.join(__dirname, 'fixtures');
export const MCP_DIR = path.join(__dirname, 'mcp');
export const ARTIFACTS = path.join(__dirname, 'artifacts');
fs.mkdirSync(ARTIFACTS, { recursive: true });

/** Download unter tests/e2e/artifacts ablegen und Speicherpfad liefern. */
export async function saveDownload(download: Download, name: string): Promise<string> {
  const target = path.join(ARTIFACTS, name);
  await download.saveAs(target);
  return target;
}

export function readJson<T = any>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

/**
 * Timeline-Keyframe-Marker real anklicken: erst in die Viewport-Mitte
 * scrollen (die sticky App-Leiste verdeckt sonst Pointer-Events), dann mit
 * echten Maus-Koordinaten klicken.
 */
export async function clickKeyframeMarker(page: import('@playwright/test').Page, marker: import('@playwright/test').Locator): Promise<void> {
  await marker.evaluate((el: Element) => el.scrollIntoView({ block: 'center', inline: 'center' }));
  const box = await marker.boundingBox();
  if (!box) throw new Error('Keyframe-Marker hat keine Box (nicht sichtbar)');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** Summe aller Keyframes eines Figura-/MoodLab-Animationsobjekts. */
export function countKeyframes(anim: any): number {
  if (!anim || typeof anim !== 'object') return 0;
  const animators = anim.animators;
  if (!animators || typeof animators !== 'object') return 0;
  return Object.values(animators).reduce((n: number, a: any) => n + (Array.isArray(a?.keyframes) ? a.keyframes.length : 0), 0);
}

/** Alle Zahlenwerte (x/y/z/w) aller data_points einer Animation einsammeln. */
export function collectAxisValues(anim: any): number[] {
  const values: number[] = [];
  for (const a of Object.values<any>(anim?.animators ?? {})) {
    for (const kf of a?.keyframes ?? []) {
      for (const dp of kf?.data_points ?? []) {
        for (const axis of ['x', 'y', 'z', 'w']) {
          if (typeof dp?.[axis] === 'number') values.push(dp[axis]);
        }
      }
    }
  }
  return values;
}

/** Node-Skript aus tests/e2e/mcp ausfuehren und letzte JSON-Zeile parsen. */
export function runMcpScript(script: string, args: string[] = []): any {
  const out = execFileSync(process.execPath, [path.join(MCP_DIR, script), ...args], {
    encoding: 'utf8',
    timeout: 90_000,
  });
  const line = out
    .trim()
    .split('\n')
    .filter((l: string) => l.startsWith('{'))
    .pop() ?? '';
  return JSON.parse(line);
}
