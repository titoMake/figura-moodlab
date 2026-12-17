import { test, expect } from '@playwright/test';
import path from 'node:path';
import { REPO_ROOT, clickKeyframeMarker, collectAxisValues, countKeyframes, readJson, runMcpScript, saveDownload } from '../helpers';

const REAL_MODEL = path.join(REPO_ROOT, 'packages', 'figura-format', 'data', 'source-model.json');

/**
 * Szenario H — Figura-Kompatibilitaet (Mission 2, Abschnitt 13):
 * H1 echtes Modell importieren (echte Figura-Modellstruktur aus source-model.json),
 * H2 reale Animation bearbeiten + exportieren (Browser),
 * H3 .bbmodel-Export + Reimport-Rundlauf gegen den echten Parser (MCP),
 * H4 Blockbench-GUI-Pruefung — auf diesem Host NICHT ausfuehrbar (Skip mit exakter Begruendung).
 */
test.describe('Szenario H — Figura-Kompatibilitaet', () => {
  test('H1 echtes Modell im Browser importieren — echte Strukturzaehlung', async ({ page }) => {
    await page.goto('/');
    await page.locator('input[type="file"]').nth(1).setInputFiles(REAL_MODEL);
    await expect(page).toHaveURL(/\/import/);
    await expect(page.getByText('Figura/Blockbench-Modell')).toBeVisible();
    // Echte Quelldaten: 340 Elemente, 36 reale Animationen (source-model.json)
    await expect(page.locator('.ml-kv')).toContainText('elements');
    await expect(page.locator('.ml-kv')).toContainText('340 Einträge');
    await expect(page.getByText('Animationen in der Datei (36)')).toBeVisible();
    await expect(page.getByText('JSON geparst')).toBeVisible();
  });

  test('H2 reale Animation im Browser bearbeiten + exportieren', async ({ page }) => {
    // Echte Keyframe-Daten aus dem Figura-Export (Katalog glueht den Export ein)
    await page.goto('/editor/mood_energetic_intense');
    const markers = page.locator('button.ml-etimeline__kf');
    await expect(markers.first()).toBeVisible();
    const countBefore = await markers.count();

    await clickKeyframeMarker(page, markers.first());
    const xField = page.getByLabel('X', { exact: true });
    await expect(xField).toBeVisible();
    await xField.fill('33.25');
    await xField.press('Enter');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Animation exportieren' }).click(),
    ]);
    const exportedPath = await saveDownload(download, 'scenario-h-edited-real-animation.json');
    const ex = readJson(exportedPath);
    expect(countKeyframes(ex.animation)).toBe(countBefore);
    const values = collectAxisValues(ex.animation);
    expect(values.some((v) => Math.abs(v - 33.25) < 1e-9), 'Export enthaelt den bearbeiteten Real-Keyframe').toBeTruthy();
  });

  test('H3 .bbmodel-Export + Reimport-Rundlauf gegen den echten Parser (MCP)', () => {
    const result = runMcpScript('h-real-model.mjs');
    expect(result.ok, `H-Rundlauf fehlgeschlagen: ${JSON.stringify(result).slice(0, 400)}`).toBe(true);
    expect(result.imported).toEqual({ bones: 164, elements: 340, animations: 36 });
    expect(result.reimport).toEqual({ bones: 164, elements: 340, animations: 36 });
    expect(result.exported.bytes).toBeGreaterThan(1000);
    expect(result.writtenKeyframeCount).toBeGreaterThan(0);
    expect(['update_keyframe', 'add_keyframe (get_animation liefert keine Keyframe-IDs)']).toContain(result.editPath);
  });

  test('H4 Exportierte .bbmodel in Blockbench oeffnen und pruefen', async () => {
    test.skip(
      true,
      'Fehlende Voraussetzung: Blockbench.app ist auf diesem Host nicht installiert (kein /Applications/Blockbench.app, ' +
        'kein Blockbench-CLI). Ehrlich nicht ausfuehrt — keine Behauptung einer GUI-Pruefung. Strukturelle Pruefung ' +
        'des Exports erfolgt real in H3 (Parse/Reimport ueber @moodlab/figura-format).',
    );
  });
});
