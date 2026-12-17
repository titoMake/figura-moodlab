import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { FIXTURES, countKeyframes, readJson, saveDownload } from '../helpers';

/**
 * Szenario A — Erste Animation (Mission 2, Abschnitt 13):
 * Oeffnen, Avatar importieren, Animation anlegen, Modellteil waehlen,
 * 2 Keyframes, abspielen, speichern (Projektexport), exportieren.
 */
test.describe('Szenario A — Erste Animation', () => {
  test('Avatar-Import, Animation anlegen, Bone waehlen, 2 Keyframes, Play, Speichern + Export', async ({ page }) => {
    // 1. Frontend oeffnen
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'MoodLab' })).toBeVisible();

    // 2. Avatar importieren (zweiter versteckter File-Input = "Avatar importieren")
    await page.locator('input[type="file"]').nth(1).setInputFiles(path.join(FIXTURES, 'avatar-demo.bbmodel.json'));
    await expect(page).toHaveURL(/\/import/);
    await expect(page.getByText('Figura/Blockbench-Modell')).toBeVisible();
    await expect(page.locator('.ml-kv')).toContainText('elements');
    await expect(page.locator('.ml-kv')).toContainText('2 Einträge');
    await expect(page.getByText('Animationen in der Datei (1)')).toBeVisible();

    // 3. Animation anlegen (Editor) — mit echter Eingabe
    await page.goto('/editor');
    await page.getByLabel('Neue Animation').fill('E2E-A Erste Animation');
    await page.getByRole('button', { name: 'Animation anlegen' }).click();
    const animItem = page.getByRole('button', { name: /E2E-A Erste Animation/ });
    await expect(animItem).toBeVisible();
    await animItem.click();
    await expect(page.getByLabel('Keyframe-Timeline').getByText('E2E-A Erste Animation')).toBeVisible();

    // 4. Modellteil (Bone) fuer neue Keyframes waehlen
    const boneSelect = page.getByLabel('Bone (fuer neue Keyframes)');
    await boneSelect.selectOption({ index: 1 });
    expect(await boneSelect.inputValue()).not.toBe('');

    // 5. Zwei Keyframes anlegen (Playhead vorwaerts stellen zwischen den Eintraegen)
    await page.getByRole('button', { name: /^Keyframe bei / }).click();
    await expect(page.locator('button.ml-etimeline__kf')).toHaveCount(1);
    await page.getByTitle('Ein Bild vor').click();
    await page.getByTitle('Ein Bild vor').click();
    await page.getByRole('button', { name: /^Keyframe bei / }).click();
    await expect(page.locator('button.ml-etimeline__kf')).toHaveCount(2);

    // 6. Abspielen (Play -> laeuft -> Pause)
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();

    // 7. Speichern = Projekt-Export als .moodlab.json (Downloads greifen)
    const [projDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Projekt exportieren (.moodlab.json)' }).click(),
    ]);
    const projPath = await saveDownload(projDownload, 'scenario-a-project.moodlab.json');
    const proj = readJson(projPath);
    const anim = (proj.animations ?? []).find((a: any) => a.name === 'E2E-A Erste Animation');
    expect(anim, 'exportierte Projektdatei enthaelt die neue Animation').toBeTruthy();
    expect(countKeyframes(anim)).toBe(2);
    expect(fs.statSync(projPath).size).toBeGreaterThan(1000);

    // 8. Export der Animation (figura-animation-Format)
    const [animDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Animation exportieren' }).click(),
    ]);
    const animPath = await saveDownload(animDownload, 'scenario-a-animation.json');
    const ex = readJson(animPath);
    expect(ex.format).toBe('figura-animation');
    expect(ex.animation.name).toBe('E2E-A Erste Animation');
    expect(countKeyframes(ex.animation)).toBe(2);
  });
});
