import { test, expect } from '@playwright/test';
import { runMcpScript } from '../helpers';

/**
 * Szenario C — Assistent (Mission 2, Abschnitt 13).
 * Der Assistent ist laut Doku (apps/docs/docs/user/assistant.md) an den lokalen
 * MCP-Server angebunden. Die Assistent-Schritte (Bewegung/Preset waehlen,
 * Intensitaet + Dauer einstellen, Vorschau, generieren) laufen real ueber
 * diesen Pfad (Siehe tests/e2e/mcp/c-assistant.mjs, gegen den gebauten
 * packages/mcp-server). Der abschliessende Schritt "generierte KFs im Editor
 * bearbeiten" ist im Web-Editor NICHT moeglich (EditorPage dokumentiert das
 * Dokument immer aus der statischen Katalog-Quelle) — siehe Skip-Begruendung.
 */
test.describe('Szenario C — Assistent', () => {
  test('C1 Bewegung/Intensitaet/Dauer waehlen, Vorschau, generieren — real ueber MCP', () => {
    const result = runMcpScript('c-assistant.mjs');
    expect(result.ok, `Assistent-Lauf fehlgeschlagen: ${JSON.stringify(result)}`).toBe(true);
    expect(result.presets).toContain('bounce');
    expect(result.generated.keyframeCount).toBeGreaterThanOrEqual(10);
    expect(result.previewPoses).toBe(result.previewTimes.length);
    expect(result.samplePoseAt0, 'Vorschau-Pose enthaelt reale Bone-Werte').toBeTruthy();
    expect(typeof result.samplePoseAt0).toBe('object');
  });

  test('C2 Generierte Keyframes im Web-Editor bearbeiten', async ({ page }) => {
    test.skip(
      true,
      'Fehlende Voraussetzung (Produktluecke, nicht Umgebung): Seite /editor baut ihr Dokument immer aus der ' +
        'statischen Katalog-Quelle (apps/web/src/routes/EditorPage.tsx, MOOD_LIBRARY) und laedt KEINE Projektdatei-Inhalte; ' +
        'ein UI-Assistent existiert laut docs/REVIEW_FINDINGS.md (ASSISTENT) erst in Welle 3. Somit koennen generierte ' +
        'Keyframes nicht im Web-Editor bearbeitet werden. Siehe docs/INDEPENDENT_REVIEW.md REV-002.',
    );
    await page.goto('/editor');
  });
});
