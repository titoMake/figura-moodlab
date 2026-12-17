import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS, FIXTURES, clickKeyframeMarker, runMcpScript } from '../helpers';

/**
 * Szenario G — Fehlerfaelle (Mission 2, Abschnitt 13):
 * G1 ungueltige Modelldatei, G2 beschaedigte Projektdatei, G3 keine
 * Animationsdaten, G4 ungueltige KF-Werte, G5 Rieseneingaben,
 * G6 fehlende Bones (MCP-Validierung), G7 Dateipfad-Angriffe (MCP),
 * G8 Speicherfehler (injiziertes localStorage-Versagen).
 */
test.describe('Szenario G — Fehlerfaelle', () => {
  test('G1 ungueltige Modelldatei -> ehrlicher Importfehler', async ({ page }) => {
    await page.goto('/');
    await page.locator('input[type="file"]').nth(1).setInputFiles(path.join(FIXTURES, 'invalid-model.json'));
    await expect(page.getByRole('alert')).toContainText('Import fehlgeschlagen');
  });

  test('G2 beschaedigte Projektdatei -> ehrlicher Öffnen-Fehler', async ({ page }) => {
    await page.goto('/');
    await page.locator('input[type="file"]').nth(0).setInputFiles(path.join(FIXTURES, 'corrupt-project.json'));
    await expect(page.getByRole('alert')).toContainText('Öffnen fehlgeschlagen');
  });

  test('G3 Projektdatei ohne Animationsdaten -> Ablehnung mit Begruendung', async ({ page }) => {
    await page.goto('/');
    await page.locator('input[type="file"]').nth(0).setInputFiles(path.join(FIXTURES, 'empty-project.json'));
    await expect(page.getByRole('alert')).toContainText('Keine Figura- oder MoodLab-Animationsdaten gefunden');
  });

  test('G4 ungueltige KF-Werte im Editor: Text-Eingabe wird abgewiesen', async ({ page }) => {
    await page.goto('/editor');
    await clickKeyframeMarker(page, page.locator('button.ml-etimeline__kf').first());
    const xField = page.getByLabel('X', { exact: true });
    await expect(xField).toBeVisible();
    const xBefore = await xField.inputValue();
    expect(xBefore.length).toBeGreaterThan(0);

    // Unzulaessiger Text: das number-input weist ihn browser-seitig ab
    await xField.pressSequentially('abc');
    await expect(xField).toHaveValue(xBefore);
  });

  test('G4b ungueltige/leere KF-Werte: Editor MUSS ablehnen statt still auf 0 zu setzen', async ({ page }) => {
    test.fail(
      true,
      'Echter Produktfehler (gefunden durch diesen Lauf): nach fill("") oder fill("1e999") (number-input ' +
        'sanitisiert zu "") committet commitAxis(Number("") === 0) den Wert STILL auf 0 — ohne Fehlerhinweis. ' +
        'Der erwartete Fehlertext "ist keine Zahl" erscheint nicht; der Keyframe wird de facto geloescht/' +
        'verfaelscht. Erwartetes Verhalten: Ablehnung mit Fehlerhinweis, Wert bleibt unveraendert. ' +
        'Siehe docs/INDEPENDENT_REVIEW.md.',
    );
    await page.goto('/editor');
    await clickKeyframeMarker(page, page.locator('button.ml-etimeline__kf').first());
    const xField = page.getByLabel('X', { exact: true });
    await expect(xField).toBeVisible();
    const xBefore = await xField.inputValue();

    await xField.fill('');
    await xField.press('Enter');
    // Korrektes Verhalten: Fehlerhinweis, Wert bleibt
    await expect(page.getByRole('alert')).toContainText('ist keine Zahl');
    await clickKeyframeMarker(page, page.locator('button.ml-etimeline__kf').first());
    await expect(xField).toHaveValue(xBefore);
  });

  test('G5 Rieseneingabe (~10 MB Projektdatei) -> definiertes Ergebnis, kein Absturz', async ({ page }) => {
    // Riesige, aber gueltige Projektdatei real erzeugen
    const bigPath = path.join(ARTIFACTS, 'scenario-g-huge-project.json');
    if (!fs.existsSync(bigPath)) {
      const names: string[] = [];
      for (let i = 0; i < 110_000; i += 1) names.push(`riesen-animation-${i}`);
      const payload = JSON.stringify({ name: 'Riesenprojekt', animations: names.map((name) => ({ name, length: 1, loop: 'once', animators: {} })) });
      fs.writeFileSync(bigPath, payload);
    }
    const size = fs.statSync(bigPath).size;
    expect(size).toBeGreaterThan(5_000_000);

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    await page.goto('/');
    await page.locator('input[type="file"]').nth(0).setInputFiles(bigPath);

    // Zulaessige, ehrliche Ergebnisse: entweder sauberes Oeffnen oder sichtbarer Fehlerhinweis.
    let graceful = false;
    try {
      await expect(page.getByRole('alert')).toContainText('Öffnen fehlgeschlagen', { timeout: 20_000 });
      graceful = true;
    } catch {
      await expect(page).toHaveURL(/\/editor\?project=|\/editor/, { timeout: 10_000 });
      graceful = true;
    }
    expect(graceful).toBe(true);
    expect(pageErrors, 'keine unbehandelten Seitenfehler bei Rieseneingabe').toEqual([]);
  });

  test('G6+G7 fehlende Bones, Dateipfad-Angriffe, Blind-Ueberschreiben (MCP)', () => {
    const result = runMcpScript('g-security.mjs');
    // G6: Keyframes auf unbekannten Bones werden hart abgelehnt (kein stilles Anlegen)
    expect(result.addKeyframeMissingBoneRejected, `Fehlender Bone nicht abgewiesen: ${result.addKeyframeMissingBoneText}`).toBe(true);
    expect(result.addKeyframeMissingBoneText).toContain('nicht im Modell');
    // Validierung meldet ehrlich, dass die (leer gebliebene) Animation keine Keyframes hat
    expect(result.validateMissingBoneReport).toContain('empty');
    expect(result.traversalRejected, `Traversal nicht abgewiesen: ${result.traversalText}`).toBe(true);
    expect(result.outsideRootRejected, `Pfad ausserhalb Sandbox nicht abgewiesen: ${result.outsideRootText}`).toBe(true);
    expect(result.overwriteRejected, `Blindes Ueberschreiben nicht abgewiesen: ${result.overwriteText}`).toBe(true);
    expect(result.ok).toBe(true);
  });

  test('G8 Speicherfehler (localStorage injiziert defekt) -> keine falsche Speicher-Behauptung', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = function setItem() {
        throw new Error('QuotaExceededError (injiziert fuer Szenario G8)');
      };
    });
    await page.goto('/');
    await expect(page.getByText('Noch keine Projekte')).toBeVisible();
    await page.getByRole('button', { name: 'Neues Projekt' }).click();
    await page.waitForTimeout(800);
    // Kein falscher Erfolg: keine Navigation in den Editor, keine gespeicherte Karte
    expect(page.url(), 'Speicherfehler darf nicht als Erfolg erscheinen').not.toContain('/editor');
    await expect(page.getByText('Noch keine Projekte')).toBeVisible();
    await expect(page.getByText(/0 Projekte lokal/)).toBeVisible();
  });
});
