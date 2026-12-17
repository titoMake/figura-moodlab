import { test, expect } from '@playwright/test';
import { clickKeyframeMarker, countKeyframes, collectAxisValues, readJson, saveDownload } from '../helpers';

/**
 * Szenario B — Bibliothek (Mission 2, Abschnitt 13):
 * Bibliothek oeffnen, Mood-Animation finden, Vorschau (Katalogdaten + Pose-
 * Vorschau im Editor), im Editor oeffnen, 1 Keyframe aendern,
 * bearbeitete Animation exportieren und Aenderung im Export nachweisen.
 */
test.describe('Szenario B — Bibliothek', () => {
  test('Mood-Animation, Vorschau, im Editor oeffnen, 1 KF aendern, bearbeitet exportieren', async ({ page }) => {
    // 1. Bibliothek oeffnen
    await page.goto('/library');
    await expect(page.getByRole('heading', { name: /Animationsbibliothek/ })).toBeVisible();

    // 2. Mood-Animation suchen (echter Katalog, Suchfeld)
    await page.getByLabel('Animation suchen').fill('mood_energetic_intense');
    const card = page.locator('.ml-card').filter({ hasText: 'mood_energetic_intense' }).first();
    await expect(card).toBeVisible();

    // 3. Vorschau: Katalog-Vorschau zeigt echte Keyframe-/Bone-Zahlen aus dem Figura-Export
    await expect(card).toContainText('Keyframes');
    await expect(card).toContainText('Bones');
    const kfTotal = Number((await card.textContent())?.match(/(\d+) Keyframes/)?.[1] ?? '0');
    expect(kfTotal).toBeGreaterThan(0);

    // 4. Im Editor oeffnen
    await card.getByRole('link', { name: /Im Editor öffnen/ }).click();
    await expect(page).toHaveURL('/editor/mood_energetic_intense');
    await expect(page.getByLabel('Wiedergabe')).toBeVisible();
    await expect(page.locator('button.ml-etimeline__kf').first()).toBeVisible();

    // Pose-Vorschau (ClipPosePanel) ist Teil des Editors
    await expect(page.getByLabel('Keyframe-Inspector')).toBeVisible();

    // 5. Genau einen Keyframe aendern (X-Wert ueber den Inspector)
    const marker = page.locator('button.ml-etimeline__kf').first();
    await clickKeyframeMarker(page, marker);
    const xField = page.getByLabel('X', { exact: true });
    await expect(xField).toBeVisible();
    const oldX = Number((await xField.inputValue()).replace(',', '.'));
    const newX = oldX + 5.5;
    await xField.fill(String(newX));
    await xField.press('Enter');
    await expect(xField).not.toHaveValue(String(oldX));

    // 6. Bearbeitete Animation exportieren und Aenderung im Export pruefen
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Animation exportieren' }).click(),
    ]);
    const exportedPath = await saveDownload(download, 'scenario-b-edited-animation.json');
    const ex = readJson(exportedPath);
    expect(ex.format).toBe('figura-animation');
    expect(ex.animation.name.toLowerCase()).toContain('mood_energetic_intense');
    const values = collectAxisValues(ex.animation);
    expect(values.some((v) => Math.abs(v - newX) < 1e-9), `Export enthaelt neuen Wert ${newX}`).toBeTruthy();
    expect(countKeyframes(ex.animation)).toBeGreaterThan(0);
  });
});
