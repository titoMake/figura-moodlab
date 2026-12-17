import { test, expect } from '@playwright/test';
import { clickKeyframeMarker } from '../helpers';

/**
 * Szenario E — Undo/Redo (Mission 2, Abschnitt 13):
 * Mehrere Aenderungen, undo/redo, Ergebnis vergleichen. Geprueft wird der
 * komplette Zustand (Marker-Anzahl, X-Wert, Animationsname) nach JEDER
 * History-Operation — die Undo/Redo-Reihenfolge ist LIFO ueber
 * @moodlab/animation-core/AnimationHistory.
 * Hinweis (echtes Verhalten, im Review dokumentiert): X/Y/Z-Felder committen
 * bei JEDEM Blur — um exakt 3 Operationen fuer 3 Aenderungen zu erzeugen,
 * wird das X-Feld einmal neutral ausgeblurrt (Klick auf eine Ueberschrift),
 * nicht per Enter (Enter + spaeterer Blur wuerde dasselbe zweimal committen).
 */
test.describe('Szenario E — Undo/Redo', () => {
  test('3 Aenderungen, 3x Undo (== Ausgang), 3x Redo (== veraendert), Zwischenstaende verglichen', async ({ page }) => {
    await page.goto('/editor');
    await expect(page.getByLabel('Keyframe-Timeline')).toBeVisible();

    // Ausgangszustand
    const markers = page.locator('button.ml-etimeline__kf');
    const count0 = await markers.count();
    expect(count0).toBeGreaterThan(0);
    const nameField = page.getByLabel('Animationsname');
    const name0 = await nameField.inputValue();
    const firstMarker = markers.first();
    await clickKeyframeMarker(page, firstMarker);
    const xField = page.getByLabel('X', { exact: true });
    await expect(xField).toBeVisible();
    const x0 = await xField.inputValue();

    // Aenderung 1: Keyframe anlegen
    await page.getByLabel('Bone (fuer neue Keyframes)').selectOption({ index: 1 });
    await page.getByRole('button', { name: /^Keyframe bei / }).click();
    await expect(markers).toHaveCount(count0 + 1);

    // Aenderung 2: X-Wert setzen (ein einziger Commit ueber neutralen Blur)
    await clickKeyframeMarker(page, firstMarker);
    await expect(xField).toHaveValue(x0);
    await xField.fill('42');
    await page.getByRole('heading', { name: 'Inspector' }).click();
    await expect(xField).toHaveValue('42');

    // Aenderung 3: Animation umbenennen
    await nameField.fill('E2E-E Umbenannt');
    await nameField.press('Enter');
    await expect(nameField).toHaveValue('E2E-E Umbenannt');

    // --- Vergleichszustand "veraendert" ---
    const expectChanged = async () => {
      await expect(markers).toHaveCount(count0 + 1);
      await expect(nameField).toHaveValue('E2E-E Umbenannt');
      await clickKeyframeMarker(page, firstMarker);
      await expect(xField).toHaveValue('42');
    };
    await expectChanged();

    // 3x Undo -> Ausgangszustand (Reihenfolge: rename, X-Wert, Keyframe)
    const undo = page.getByRole('button', { name: 'Undo' });
    await undo.click();
    await expect(nameField).toHaveValue(name0); // rename zurueck
    await undo.click();
    await expect(markers).toHaveCount(count0 + 1); // X-Wert zurueck
    await clickKeyframeMarker(page, firstMarker);
    await expect(xField).toHaveValue(x0);
    await undo.click();
    await expect(markers).toHaveCount(count0); // Keyframe zurueck
    await expect(nameField).toHaveValue(name0);
    await expect(undo, 'Undo am Anfang deaktiviert').toBeDisabled();

    // 3x Redo (LIFO: Keyframe, X-Wert, rename) — Zwischenstaende vergleichen
    const redo = page.getByRole('button', { name: 'Redo' });
    await redo.click();
    await expect(markers).toHaveCount(count0 + 1); // Keyframe wieder da
    await expect(nameField).toHaveValue(name0);
    await redo.click();
    await clickKeyframeMarker(page, firstMarker);
    await expect(xField).toHaveValue('42'); // X-Wert wieder da
    await expect(nameField).toHaveValue(name0);
    await redo.click();
    await expect(nameField).toHaveValue('E2E-E Umbenannt'); // rename wieder da
    await expect(redo, 'Redo am Ende deaktiviert').toBeDisabled();
    await expectChanged();
  });
});
