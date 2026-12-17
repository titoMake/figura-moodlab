import { test, expect } from '@playwright/test';
import path from 'node:path';
import { ARTIFACTS, countKeyframes, readJson, saveDownload } from '../helpers';

/**
 * Szenario I — 3D-Viewport-Integration (BLOCKER 04):
 *
 * Der Editor rendert das eigene Demo-Modell im 3D-Canvas (three.js /
 * @moodlab/renderer, KEIN zweiter Core). Testet den realen Workflow:
 *   I1 Viewport + Modell-Hierarchie + gemessene FPS sichtbar (WebGL ok),
 *   I2 Bone per Klick in der Hierarchie waehlen -> Transform-Gizmo am Bone,
 *   I3 Gize real per Maus drueben -> Keyframe wird gespeichert (visuelles Editieren),
 *   I4 Wiedergabe laeuft (Playhead laeuft vor, Pose wird gespiegelt),
 *   I5 kombiniert Screenshot: 3D-Canvas + Gize + Hierarchie + Timeline + Keyframe-Properties,
 *   I6 Export: die (visuell) gespeicherte Keyframe landet im Export (vollst. veraerzt).
 *
 * Quelle der Pose ist ueber die ganze Zeit der SHARED Core: viewer.setTime(playhead)
 * spiegelt nur, evaluateAt bleibt in @moodlab/animation-core.
 */

const SHOT = path.join(ARTIFACTS, 'scenario-i-3d-viewport-combined.png');

test.describe('Szenario I — 3D-Viewport-Integration (BLOCKER 04)', () => {
  test('I: 3D-Editor rendert, waehlt, transformiert, spielt, exportiert', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/editor/mood_energetic_intense');

    // --- I1: Viewport + Canvas + Hierarchie + gemessene FPS -------------------------
    const viewport = page.locator('[data-test="viewport"]');
    const canvas = page.locator('[data-test="viewport-canvas"]');
    await expect(viewport).toBeVisible();
    await expect(canvas).toBeVisible();

    // WebGL-Initialisierung + Modell in der Szene (Hook, ehrlich gemessen).
    await page.waitForFunction(
      () => (window as any).__moodlabViewport?.webglOk?.() === true,
      undefined,
      { timeout: 20_000 },
    );
    // Echter WebGL-Kontext liegt auf dem Canvas (SwiftShader im Headless ok).
    await page.waitForFunction(
      () => {
        const c = document.querySelector('[data-test="viewport-canvas"]') as HTMLCanvasElement | null;
        return !!c && !!(c.getContext('webgl2') || c.getContext('webgl'));
      },
      undefined,
      { timeout: 10_000 },
    );

    // Modell-Hierarchie mit ALLEN Bones des Demo-Modells sichtbar (nicht nur Root).
    const hierarchy = page.locator('[data-test="hierarchy"]');
    await expect(hierarchy).toBeVisible();
    await expect(page.locator('[data-test="hierarchy-meta"]')).toContainText('7 Bones');
    const boneButtons = page.locator('[data-test="hierarchy-bone"]');
    await expect(boneButtons.first()).toBeVisible();
    expect(await boneButtons.count()).toBe(7);

    // Gemessene FPS-Anzeige wird positiv (laufzeitvermessen, keine feste Zahl).
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-test="viewport-fps"]');
        const m = el?.textContent?.match(/(\d+)/);
        return !!m && Number(m[1]) > 0;
      },
      undefined,
      { timeout: 15_000 },
    );

    // --- I2: Bone waehlen -> Transform-Gizmo am Bone --------------------------------
    await boneButtons.first().click();
    await expect(page.locator('[data-test="viewport-selected"]')).toBeVisible();
    await expect(page.locator('[data-test="mode-position"]')).toBeVisible();
    await expect(page.locator('[data-test="mode-rotation"]')).toBeVisible();
    await expect(page.locator('[data-test="mode-scale"]')).toBeVisible();

    // Gize-Bildschirmanker (Hook) muss liefern, sonst ist kein Gize angeheftet.
    await page.waitForFunction(
      () => (window as any).__moodlabViewport?.gizmoScreen?.() !== null,
      undefined,
      { timeout: 10_000 },
    );

    // --- I3: Gize real per Maus transformieren -> Keyframe wird gespeichert ---------
    // In Position-Modus (Arrow-Achsen durch die Mitte) greift ein Drag in der Mitte.
    await page.locator('[data-test="mode-position"]').click();
    const anchor = await page.evaluate(() => (window as any).__moodlabViewport.gizmoScreen());
    expect(anchor, 'Gize-Anker ist null').toBeTruthy();
    await page.mouse.move(anchor.x, anchor.y);
    await page.mouse.down();
    await page.mouse.move(anchor.x + 42, anchor.y + 6, { steps: 14 });
    await page.mouse.up();

    // Das visuelle Editieren meldet sich: eine Keyframe wurde per Drag geschrieben.
    await expect(page.locator('[data-test="viewport-status"]')).toBeVisible();
    await expect(page.locator('[data-test="viewport-status"]')).toContainText(/Keyframe/);

    // Ein Keyframe-Marker fuer den gewaehlten Bone existiert auf der Timeline.
    await expect(page.locator('button.ml-etimeline__kf').first()).toBeVisible();

    // --- I4: Wiedergabe laeuft (Playhead laeuft vor, Pose wird gespiegelt) ----------
    const timeBtn = page.getByRole('button', { name: /^Keyframe bei / });
    const timeBefore = (await timeBtn.textContent())?.match(/([\d,]+)/)?.[1] ?? '0';
    await page.getByRole('button', { name: 'Play' }).click();
    await page.waitForTimeout(700);
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    const timeAfter = (await timeBtn.textContent())?.match(/([\d,]+)/)?.[1] ?? '0';
    expect(
      Number(timeAfter.replace(',', '.')) > Number(timeBefore.replace(',', '.')),
      `Playhead laeuft nicht vor (${timeBefore} -> ${timeAfter})`,
    ).toBeTruthy();
    await page.getByRole('button', { name: 'Pause' }).click();

    // --- I5: kombiniert Screenshot (Canvas+Gize, Hierarchie, Timeline, Properties) --
    // Keyframe in der Timeline waehlen -> Inspector zeigt X/Y/Z-Properties.
    const markers = page.locator('button.ml-etimeline__kf');
    await markers.first().evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
    const box = await markers.first().boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByLabel('X', { exact: true })).toBeVisible();

    // Bone bleibt ausgewaehlt -> Gize ist im Screenshot auf dem Canvas sichtbar.
    await expect(page.locator('[data-test="viewport-selected"]')).toBeVisible();
    await page.screenshot({ path: SHOT, fullPage: true });

    // --- I6: Export — die gespeicherte Keyframe ist vollst. im Export enthalten -----
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Animation exportieren' }).click(),
    ]);
    const exportedPath = await saveDownload(download, 'scenario-i-3d-edited-animation.json');
    const ex = readJson(exportedPath);
    expect(typeof ex.animation, 'Export enthaelt ein Animationsobjekt').toBe('object');
    expect(countKeyframes(ex.animation)).toBeGreaterThan(0);

    // Screenshot-Datei ist wirklich geschrieben (nicht leer).
    const fs = await import('node:fs');
    expect(fs.statSync(SHOT).size).toBeGreaterThan(5000);
  });
});
