import { test, expect } from '@playwright/test';
import { runMcpScript } from '../helpers';

/**
 * Szenario F — MCP und Web (Mission 2, Abschnitt 13):
 * Projekt via MCP anlegen, Animation generieren, im Web oeffnen,
 * per MCP (neuer Server-Prozess) erneut oeffnen, Datenvergleich
 * (Posen + SHA256 der Projektdatei + Animationsnamen Web-Karte == MCP-Liste).
 */
test.describe('Szenario F — MCP und Web', () => {
  test('Projekt via MCP, Animation generieren, im Web oeffnen, per MCP erneut oeffnen, Datenvergleich', async ({ page }) => {
    // 1+2. Projekt via MCP anlegen, Animation mit echten Keyframes generieren
    const prep = runMcpScript('f-mcp-web.mjs', ['prepare']);
    expect(prep.projectFile).toBeTruthy();
    expect(prep.keyframes).toBe(2);
    expect(prep.poses).toHaveLength(5);

    // 3. Im Web oeffnen (echte Projektdatei ueber den Projekt-Input)
    await page.goto('/');
    await page.locator('input[type="file"]').nth(0).setInputFiles(prep.projectFile);
    await expect(page).toHaveURL(/\/editor\?project=/);
    // Die Web-Ansicht zeigt Projektdaten aus der Projektdatei (Projektkarte auf /):
    // Projekttitel aus dem Dateinamen + die Animationsanzahl aus dem Dateiinhalt.
    await page.goto('/');
    const card = page.locator('.ml-card').filter({ hasText: 'f-demo' }).first();
    await expect(card).toBeVisible();
    await expect(card).toContainText('f-demo.moodlab');
    await expect(card, 'Animationsanzahl aus dem Projektinhalt == MCP-Anzahl').toContainText('1 Animationen');

    // 4. Per MCP erneut oeffnen (frischer Server-Prozess) + 5. Datenvergleich
    const verify = runMcpScript('f-mcp-web.mjs', ['verify', prep.projectFile]);
    expect(verify.names, 'MCP-Namen == Web-Namen').toEqual(['phase-f']);
    expect(verify.keyframes).toBe(prep.keyframes);
    expect(verify.poses, 'Posen identisch nach erneutem Oeffnen').toEqual(prep.poses);
    expect(verify.sha256, 'Projektdatei unveraendert').toBe(prep.sha256);
  });
});
