import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS, countKeyframes, readJson, saveDownload } from '../helpers';

/**
 * Szenario D — Persistenz (Mission 2, Abschnitt 13):
 * Projekt bearbeiten (Keyframe + Animation), Export als Projektdatei, Reload,
 * Wiederoeffnen, Modell+Animationen vergleichen.
 * D1 dokumentiert das REAL vorhandene Persistenzverhalten (Metadaten im
 * localStorage ueberstehen den Reload; die Projektdatei enthaelt die Edits).
 * D2 (= Vergleich von Modell+Animationen nach Wiederoeffnen) ist als
 * erwarteter Fehlschlag markiert: bekannte Produktluecke REV-002.
 */
test.describe('Szenario D — Persistenz', () => {
  test('D1 bearbeiten, exportieren, reload, wieder oeffnen — Persistenz der Projektdaten', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Neues Projekt' }).click();
    await expect(page).toHaveURL(/\/editor\?project=/);
    const projectName = await page.getByRole('heading', { level: 1 }).textContent();
    expect(projectName?.length ?? 0).toBeGreaterThan(0);

    // Bearbeiten: Animation anlegen, aktivieren, Keyframe setzen, umbenennen
    await page.getByLabel('Neue Animation').fill('E2E-D Projekt');
    await page.getByRole('button', { name: 'Animation anlegen' }).click();
    await page.getByRole('button', { name: /E2E-D Projekt/ }).click();
    await page.getByRole('button', { name: /^Keyframe bei / }).click();
    await expect(page.locator('button.ml-etimeline__kf')).toHaveCount(1);
    await page.getByLabel('Animationsname').fill('E2E-D Gespeichert');
    await page.getByLabel('Animationsname').press('Enter');

    // Speichern = Projekt-Export (Datei enthaelt die Edits)
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Projekt exportieren (.moodlab.json)' }).click(),
    ]);
    const projPath = await saveDownload(download, 'scenario-d-project.moodlab.json');
    const proj = readJson(projPath);
    const edited = (proj.animations ?? []).find((a: any) => a.name === 'E2E-D Gespeichert');
    expect(edited, 'Export enthaelt die bearbeitete Animation').toBeTruthy();
    expect(countKeyframes(edited), 'Export enthaelt den neuen Keyframe').toBe(1);
    expect(fs.statSync(projPath).size).toBeGreaterThan(1000);

    // Reload -> Projektliste (localStorage) ueberlebt den Reload
    await page.goto('/');
    await expect(page.getByText(/1 Projekte lokal/)).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Neues Projekt/ })).toBeVisible();

    // Wieder oeffnen: echte Projektdatei ueber den Projekt-File-Input
    await page.locator('input[type="file"]').nth(0).setInputFiles(projPath);
    await expect(page).toHaveURL(/\/editor\?project=/);
    // Titel kommt aus dem Projekt-Speicherstand: neue Projekte tragen den aus
    // dem Dateinamen abgeleiteten Namen (".json" wird entfernt, ".moodlab" bleibt)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('scenario-d-project.moodlab');
  });

  test('D2 Vergleich Modell+Animationen nach Wiederoeffnen (Projektinhalt == Editor-Dokument)', async ({ page }) => {
    test.fail(
      true,
      'Bekannte Produktluecke REV-002: EditorPage.tsx baut das Dokument immer aus der statischen MOOD_LIBRARY ' +
        '(21 Katalog-Animationen) statt aus dem Inhalt der geoeffneten Projektdatei. Erwartet: genau die 1 ' +
        'Animation aus der Projektdatei. Real: 22 Katalog-Eintraege. Wird bewusst als erwarteter Fehlschlag gefuehrt.',
    );
    const projPath = path.join(ARTIFACTS, 'scenario-d-project.moodlab.json');
    const proj = readJson(projPath);
    await page.goto('/');
    await page.locator('input[type="file"]').nth(0).setInputFiles(projPath);
    await expect(page).toHaveURL(/\/editor\?project=/);
    await expect(page.locator('section[aria-label="Animationen"] .ml-animlist__item')).toHaveCount(
      (proj.animations ?? []).length,
    );
  });
});
