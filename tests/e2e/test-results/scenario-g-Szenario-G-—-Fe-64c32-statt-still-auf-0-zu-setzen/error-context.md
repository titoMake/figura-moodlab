# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: scenario-g.spec.ts >> Szenario G — Fehlerfaelle >> G4b ungueltige/leere KF-Werte: Editor MUSS ablehnen statt still auf 0 zu setzen
- Location: specs/scenario-g.spec.ts:45:7

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: getByRole('alert')
Expected substring: "ist keine Zahl"
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toContainText" getByRole('alert') with timeout 15000ms
  - waiting for getByRole('alert')

```

```yaml
- banner:
  - link "MoodLab":
    - /url: /
  - navigation "Hauptnavigation":
    - link "Start":
      - /url: /
    - link "Animationen":
      - /url: /library
    - link "Editor":
      - /url: /editor
    - link "Import":
      - /url: /import
    - link "MCP":
      - /url: /mcp
    - link "Status":
      - /url: /status
  - button "Hell"
- main:
  - paragraph: Animations-Editor · alle 21 Mood-Animationen
  - heading "MoodLab Studio" [level=1]
  - text: loop 2,417 s 65 Keyframes
  - paragraph: Alle Bearbeitungen laufen ueber @moodlab/animation-core (evaluateAt · EditOperation · AnimationHistory) — derselbe Kern wie im MCP-Server.
  - complementary:
    - region "Animationen":
      - heading "Animationen (21)" [level=3]
      - button "Fearbase 65 kf"
      - button "glarefear1 47 kf"
      - button "glarefear2 31 kf"
      - button "Tensebase 42 kf"
      - button "glaretense1 27 kf"
      - button "glaretense2 27 kf"
      - button "Happybase 45 kf"
      - button "glarehappy1 42 kf"
      - button "glarehappy2 23 kf"
      - button "Annoybase 45 kf"
      - button "glareannoy1 27 kf"
      - button "glareannoy2 25 kf"
      - button "Exhaustbase 49 kf"
      - button "glareexhaust1 19 kf"
      - button "glareexhaust2 18 kf"
      - button "Energybase 53 kf"
      - button "glareenergy1 29 kf"
      - button "glareenergy2 26 kf"
      - button "Madbase 6 kf"
      - button "glaremad1 40 kf"
      - button "glaremad2 38 kf"
      - text: Neue Animation
      - textbox "Neue Animation"
      - text: Dauer (s)
      - spinbutton "Dauer (s)": "1"
      - text: Loop
      - combobox "Loop":
        - option "loop" [selected]
        - option "once"
        - option "hold"
      - button "Animation anlegen"
      - button "Duplizieren"
      - button "Loeschen"
    - region "Wiedergabe":
      - heading "Wiedergabe" [level=3]
      - button "Play"
      - button "◀"
      - button "▶"
      - text: Tempo
      - combobox "Tempo":
        - option "0.25×"
        - option "0.5×"
        - option "1×" [selected]
        - option "1.5×"
        - option "2×"
      - text: 0,000 / 2,417 s Dauer (s)
      - spinbutton "Dauer (s)": "2.41667"
      - text: Loop-Modus
      - combobox "Loop-Modus":
        - option "loop" [selected]
        - option "once"
        - option "hold"
    - region "Timeline-Einstellungen":
      - heading "Timeline" [level=3]
      - text: Zoom (120 px/s)
      - slider "Timeline-Zoom": "120"
      - button "Snapping an" [pressed]
      - text: Raster 0,042 s
      - button "Auto-Key aus"
      - button "Undo"
      - button "Redo" [disabled]
  - region "Keyframe-Timeline":
    - heading "Timeline · Fearbase" [level=3]
    - text: 0,000s 1,000s 2,000s Body
    - button "Body rotation bei 0,000 Sekunden"
    - button "Body position bei 0,000 Sekunden"
    - button "Body rotation bei 0,000 Sekunden" [pressed]
    - button "Body position bei 0,583 Sekunden"
    - button "Body position bei 1,167 Sekunden"
    - button "Body position bei 1,750 Sekunden"
    - button "Body position bei 2,417 Sekunden"
    - text: BottomLeftLeg
    - button "BottomLeftLeg rotation bei 0,000 Sekunden"
    - button "BottomLeftLeg rotation bei 2,417 Sekunden"
    - text: BottomRightLeg
    - button "BottomRightLeg rotation bei 0,000 Sekunden"
    - button "BottomRightLeg rotation bei 2,417 Sekunden"
    - text: Head
    - button "Head rotation bei 0,000 Sekunden"
    - button "Head rotation bei 0,750 Sekunden"
    - button "Head rotation bei 1,500 Sekunden"
    - button "Head rotation bei 2,417 Sekunden"
    - text: LeftArm
    - button "LeftArm rotation bei 0,000 Sekunden"
    - button "LeftArm position bei 0,000 Sekunden"
    - button "LeftArm rotation bei 2,417 Sekunden"
    - text: LeftEar
    - button "LeftEar rotation bei 0,000 Sekunden"
    - button "LeftEar rotation bei 0,500 Sekunden"
    - button "LeftEar rotation bei 1,000 Sekunden"
    - button "LeftEar rotation bei 1,500 Sekunden"
    - button "LeftEar rotation bei 2,417 Sekunden"
    - text: LeftEyelash
    - button "LeftEyelash rotation bei 0,000 Sekunden"
    - button "LeftEyelash rotation bei 2,417 Sekunden"
    - text: LeftUnderlid
    - button "LeftUnderlid position bei 0,000 Sekunden"
    - button "LeftUnderlid position bei 2,417 Sekunden"
    - text: LeftUnderlid2
    - button "LeftUnderlid2 position bei 0,000 Sekunden"
    - button "LeftUnderlid2 position bei 2,417 Sekunden"
    - text: LEye
    - button "LEye scale bei 0,000 Sekunden"
    - button "LEye scale bei 2,417 Sekunden"
    - text: REye
    - button "REye scale bei 0,000 Sekunden"
    - button "REye scale bei 2,417 Sekunden"
    - text: RightArm
    - button "RightArm rotation bei 0,000 Sekunden"
    - button "RightArm position bei 0,000 Sekunden"
    - button "RightArm rotation bei 2,417 Sekunden"
    - text: RightEar
    - button "RightEar rotation bei 0,000 Sekunden"
    - button "RightEar rotation bei 0,417 Sekunden"
    - button "RightEar rotation bei 0,917 Sekunden"
    - button "RightEar rotation bei 1,417 Sekunden"
    - button "RightEar rotation bei 2,417 Sekunden"
    - text: RightEyelash
    - button "RightEyelash rotation bei 0,000 Sekunden"
    - button "RightEyelash rotation bei 2,417 Sekunden"
    - text: RightUnderlid
    - button "RightUnderlid position bei 0,000 Sekunden"
    - button "RightUnderlid position bei 2,417 Sekunden"
    - text: RightUnderlid2
    - button "RightUnderlid2 position bei 0,000 Sekunden"
    - button "RightUnderlid2 position bei 2,417 Sekunden"
    - text: Tail
    - button "Tail rotation bei 0,000 Sekunden"
    - button "Tail rotation bei 0,667 Sekunden"
    - button "Tail rotation bei 1,333 Sekunden"
    - button "Tail rotation bei 2,417 Sekunden"
    - text: Tail2
    - button "Tail2 rotation bei 0,000 Sekunden"
    - button "Tail2 rotation bei 0,750 Sekunden"
    - button "Tail2 rotation bei 1,417 Sekunden"
    - button "Tail2 rotation bei 2,417 Sekunden"
    - text: Tail3
    - button "Tail3 rotation bei 0,000 Sekunden"
    - button "Tail3 rotation bei 0,833 Sekunden"
    - button "Tail3 rotation bei 2,417 Sekunden"
    - text: Tail4
    - button "Tail4 rotation bei 0,000 Sekunden"
    - button "Tail4 rotation bei 0,917 Sekunden"
    - button "Tail4 rotation bei 2,417 Sekunden"
    - text: TopLeftLeg
    - button "TopLeftLeg rotation bei 0,000 Sekunden"
    - button "TopLeftLeg rotation bei 2,417 Sekunden"
    - text: TopRightLeg
    - button "TopRightLeg rotation bei 0,000 Sekunden"
    - button "TopRightLeg rotation bei 2,417 Sekunden"
    - text: "Rotation Position Scale 22 animierte Bones · Doppelklick in die Spur: Keyframe am Playhead/Zeitpunkt · Ziehen verschiebt (mit Snapping)"
  - region "Keyframe-Inspector":
    - heading "Inspector" [level=3]
    - text: Animationsname
    - textbox "Animationsname": Fearbase
    - text: Enter oder Feld verlassen speichert (Undo-faehig) Bone (fuer neue Keyframes)
    - combobox "Bone (fuer neue Keyframes)":
      - option "Root" [selected]
      - option "Nack"
      - option "Head"
      - option "bone3"
      - option "Wet"
      - option "LeftSpyglassPivot"
      - option "RightSpyglassPivot"
      - option "Eyes"
      - option "REye"
      - option "LEye"
      - option "Eyelids"
      - option "LeftEyelid"
      - option "LeftEyelash"
      - option "RightEyelid"
      - option "RightEyelash"
      - option "Haircrown"
      - option "LeftBang"
      - option "RightBang"
      - option "CenterBang"
      - option "front_hair"
      - option "f_right_h"
      - option "f_right_h2"
      - option "f_right_h3"
      - option "f_left_h"
      - option "f_left_h2"
      - option "f_left_h3"
      - option "bone"
      - option "l_h"
      - option "r_h"
      - option "bh1"
      - option "LeftEar"
      - option "Blingears"
      - option "RightEar"
      - option "Horny"
      - option "LeftHorn"
      - option "LeftHorn2"
      - option "RightHorn"
      - option "RightHorn2"
      - option "Body"
      - option "Chest"
      - option "Breasts2"
      - option "hysBoobLeft2"
      - option "Left2"
      - option "hysBoobRight2"
      - option "Right2"
      - option "Hips"
      - option "Tail"
      - option "Tail2"
      - option "Tail3"
      - option "Tail4"
      - option "bone2"
      - option "Torso"
      - option "Umhangkörper"
      - option "Vorn"
      - option "Hinten"
      - option "RightArm"
      - option "RightItemPivot"
      - option "L"
      - option "Shiiiineyyyyy"
      - option "LeftArm"
      - option "Armbands"
      - option "LeftItemPivot"
      - option "R"
      - option "RightLeg"
      - option "TopRightLeg"
      - option "BottomRightLeg"
      - option "wetfeetr"
      - option "LeftLeg"
      - option "TopLeftLeg"
      - option "BottomLeftLeg"
      - option "Wetfeetl"
      - option "ItemPipe"
      - option "FallCrown"
      - option "flowees"
      - option "f1"
      - option "f6"
      - option "f7"
      - option "f3"
      - option "f5"
      - option "f2"
      - option "f4"
      - option "hair"
      - option "Hairpony"
      - option "CenterBang2"
      - option "front_hair2"
      - option "bone4"
      - option "l_h2"
      - option "r_h2"
      - option "bh2"
      - option "Pony"
      - option "h2"
      - option "Leftcoat"
      - option "LeftInnerArm"
      - option "Bandl"
      - option "Rightcoat"
      - option "RightInnerArm"
      - option "RightPIVOTARM"
      - option "Bandr"
      - option "corat"
      - option "Coat"
      - option "Flausch"
      - option "hysBonebone5"
      - option "RightUnderlid"
      - option "LeftUnderlid"
      - option "underlidnUpperlid"
      - option "dogtags"
      - option "tag1"
      - option "tag1_2"
      - option "tag2"
      - option "tag2_2"
      - option "HelmetPivot"
      - option "HelmetItemPivot"
      - option "LeftUnderlid2"
      - option "RightUnderlid2"
      - option "Right"
      - option "Flausch4"
      - option "bone10"
      - option "Flausch1"
      - option "Flausch2"
      - option "Left"
      - option "bone5"
      - option "Flausch3"
      - option "bone6"
      - option "Flausch5"
      - option "Flausch6"
      - option "Apronbitsnbobs"
      - option "Apron"
      - option "vorn2"
      - option "hinten2"
      - option "Bitsnbobs"
      - option "bone9"
      - option "hairbangs"
      - option "Bangs"
      - option "bone7"
      - option "grr"
      - option "grr_1"
      - option "healthbraidbraid6"
      - option "grr_2"
      - option "healthbraidbraid1"
      - option "grr_3"
      - option "healthbraidbraid2"
      - option "grr_4"
      - option "healthbraidbraid3"
      - option "grr_5"
      - option "healthbraidbraid4"
      - option "grr_6"
      - option "healthbraidbraid5"
      - option "grr_7"
      - option "bone8"
      - option "Bangs_Start"
      - option "grrrrr_1"
      - option "grrrrr_2"
      - option "grrrrr_3"
      - option "grrrrr_4"
      - option "grrrrr_5"
      - option "grrrrr_6"
      - option "Backhair"
      - option "grrrr_1"
      - option "grrr_1"
      - option "grrr_2"
      - option "grrr_3"
      - option "grrrr_2"
      - option "grrrr_3"
      - option "grrrr_4"
    - text: Kanal
    - tablist:
      - tab "rotation" [selected]
      - tab "position"
      - tab "scale"
    - button "Keyframe bei 0,000 s"
    - text: Zeit (s)
    - spinbutton "Zeit (s)": "0"
    - text: rotation · 1 ausgewaehlt X
    - spinbutton "X": "0"
    - text: "Y"
    - spinbutton "Y": "0"
    - text: Z
    - spinbutton "Z": "0"
    - text: Interpolation (Auswahl)
    - button "linear" [pressed]
    - button "catmullrom"
    - button "Kopieren"
    - button "Ausschneiden"
    - button "Einfuegen"
    - button "Duplizieren"
    - button "Auswahl loeschen"
    - text: "keyframe: 1db88a08-6679-4c8a-8906-b1fe81e9c66f"
  - region "Live-Pose für Fearbase":
    - strong: Live-Pose · t = 0,000 s · 22 Bones
    - text: Auswertung über @moodlab/animation-core (evaluateAt) — dieselbe Pose bekommt später der 3D-Viewport Body rot (-8.00, 0.00, 0.00) pos (0.00, -0.60, 0.30) scale — BottomLeftLeg rot (-9.00, 0.00, 0.00) pos — scale — BottomRightLeg rot (-9.00, 0.00, 0.00) pos — scale — Head rot (-9.00, 0.00, 3.00) pos — scale — LeftArm rot (0.00, 0.00, 6.00) pos (0.00, -0.50, 0.40) scale — LeftEar rot (18.00, 0.00, -2.00) pos — scale — LeftEyelash rot (0.00, 0.00, -3.00) pos — scale — LeftUnderlid rot — pos (0.00, -0.15, 0.00) scale — LeftUnderlid2 rot — pos (0.00, 0.35, 0.00) scale — LEye rot — pos — scale (0.85, 0.90, 1.00) REye rot — pos — scale (0.85, 0.90, 1.00) RightArm rot (0.00, 0.00, -6.00) pos (0.00, -0.50, 0.40) scale — … 10 weitere Bones
  - region "Status und Export":
    - button "Animation exportieren"
    - button "Projekt exportieren (.moodlab.json)"
    - link "Zur Bibliothek":
      - /url: /library
    - status
    - group: Tastenkuerzel
- contentinfo:
  - text: "MoodLab 0.1.0 · Figura Animation Studio Datenbasis:"
  - code: packages/figura-format/data/source-model.json
  - text: — 21 Mood-Animationen, 724 Keyframes
  - link "Design-System":
    - /url: /design
```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | import fs from 'node:fs';
  3   | import path from 'node:path';
  4   | import { ARTIFACTS, FIXTURES, clickKeyframeMarker, runMcpScript } from '../helpers';
  5   | 
  6   | /**
  7   |  * Szenario G — Fehlerfaelle (Mission 2, Abschnitt 13):
  8   |  * G1 ungueltige Modelldatei, G2 beschaedigte Projektdatei, G3 keine
  9   |  * Animationsdaten, G4 ungueltige KF-Werte, G5 Rieseneingaben,
  10  |  * G6 fehlende Bones (MCP-Validierung), G7 Dateipfad-Angriffe (MCP),
  11  |  * G8 Speicherfehler (injiziertes localStorage-Versagen).
  12  |  */
  13  | test.describe('Szenario G — Fehlerfaelle', () => {
  14  |   test('G1 ungueltige Modelldatei -> ehrlicher Importfehler', async ({ page }) => {
  15  |     await page.goto('/');
  16  |     await page.locator('input[type="file"]').nth(1).setInputFiles(path.join(FIXTURES, 'invalid-model.json'));
  17  |     await expect(page.getByRole('alert')).toContainText('Import fehlgeschlagen');
  18  |   });
  19  | 
  20  |   test('G2 beschaedigte Projektdatei -> ehrlicher Öffnen-Fehler', async ({ page }) => {
  21  |     await page.goto('/');
  22  |     await page.locator('input[type="file"]').nth(0).setInputFiles(path.join(FIXTURES, 'corrupt-project.json'));
  23  |     await expect(page.getByRole('alert')).toContainText('Öffnen fehlgeschlagen');
  24  |   });
  25  | 
  26  |   test('G3 Projektdatei ohne Animationsdaten -> Ablehnung mit Begruendung', async ({ page }) => {
  27  |     await page.goto('/');
  28  |     await page.locator('input[type="file"]').nth(0).setInputFiles(path.join(FIXTURES, 'empty-project.json'));
  29  |     await expect(page.getByRole('alert')).toContainText('Keine Figura- oder MoodLab-Animationsdaten gefunden');
  30  |   });
  31  | 
  32  |   test('G4 ungueltige KF-Werte im Editor: Text-Eingabe wird abgewiesen', async ({ page }) => {
  33  |     await page.goto('/editor');
  34  |     await clickKeyframeMarker(page, page.locator('button.ml-etimeline__kf').first());
  35  |     const xField = page.getByLabel('X', { exact: true });
  36  |     await expect(xField).toBeVisible();
  37  |     const xBefore = await xField.inputValue();
  38  |     expect(xBefore.length).toBeGreaterThan(0);
  39  | 
  40  |     // Unzulaessiger Text: das number-input weist ihn browser-seitig ab
  41  |     await xField.pressSequentially('abc');
  42  |     await expect(xField).toHaveValue(xBefore);
  43  |   });
  44  | 
  45  |   test('G4b ungueltige/leere KF-Werte: Editor MUSS ablehnen statt still auf 0 zu setzen', async ({ page }) => {
  46  |     test.fail(
  47  |       true,
  48  |       'Echter Produktfehler (gefunden durch diesen Lauf): nach fill("") oder fill("1e999") (number-input ' +
  49  |         'sanitisiert zu "") committet commitAxis(Number("") === 0) den Wert STILL auf 0 — ohne Fehlerhinweis. ' +
  50  |         'Der erwartete Fehlertext "ist keine Zahl" erscheint nicht; der Keyframe wird de facto geloescht/' +
  51  |         'verfaelscht. Erwartetes Verhalten: Ablehnung mit Fehlerhinweis, Wert bleibt unveraendert. ' +
  52  |         'Siehe docs/INDEPENDENT_REVIEW.md.',
  53  |     );
  54  |     await page.goto('/editor');
  55  |     await clickKeyframeMarker(page, page.locator('button.ml-etimeline__kf').first());
  56  |     const xField = page.getByLabel('X', { exact: true });
  57  |     await expect(xField).toBeVisible();
  58  |     const xBefore = await xField.inputValue();
  59  | 
  60  |     await xField.fill('');
  61  |     await xField.press('Enter');
  62  |     // Korrektes Verhalten: Fehlerhinweis, Wert bleibt
> 63  |     await expect(page.getByRole('alert')).toContainText('ist keine Zahl');
      |                                           ^ Error: expect(locator).toContainText(expected) failed
  64  |     await clickKeyframeMarker(page, page.locator('button.ml-etimeline__kf').first());
  65  |     await expect(xField).toHaveValue(xBefore);
  66  |   });
  67  | 
  68  |   test('G5 Rieseneingabe (~10 MB Projektdatei) -> definiertes Ergebnis, kein Absturz', async ({ page }) => {
  69  |     // Riesige, aber gueltige Projektdatei real erzeugen
  70  |     const bigPath = path.join(ARTIFACTS, 'scenario-g-huge-project.json');
  71  |     if (!fs.existsSync(bigPath)) {
  72  |       const names: string[] = [];
  73  |       for (let i = 0; i < 110_000; i += 1) names.push(`riesen-animation-${i}`);
  74  |       const payload = JSON.stringify({ name: 'Riesenprojekt', animations: names.map((name) => ({ name, length: 1, loop: 'once', animators: {} })) });
  75  |       fs.writeFileSync(bigPath, payload);
  76  |     }
  77  |     const size = fs.statSync(bigPath).size;
  78  |     expect(size).toBeGreaterThan(5_000_000);
  79  | 
  80  |     const pageErrors: string[] = [];
  81  |     page.on('pageerror', (err) => pageErrors.push(String(err)));
  82  |     await page.goto('/');
  83  |     await page.locator('input[type="file"]').nth(0).setInputFiles(bigPath);
  84  | 
  85  |     // Zulaessige, ehrliche Ergebnisse: entweder sauberes Oeffnen oder sichtbarer Fehlerhinweis.
  86  |     let graceful = false;
  87  |     try {
  88  |       await expect(page.getByRole('alert')).toContainText('Öffnen fehlgeschlagen', { timeout: 20_000 });
  89  |       graceful = true;
  90  |     } catch {
  91  |       await expect(page).toHaveURL(/\/editor\?project=|\/editor/, { timeout: 10_000 });
  92  |       graceful = true;
  93  |     }
  94  |     expect(graceful).toBe(true);
  95  |     expect(pageErrors, 'keine unbehandelten Seitenfehler bei Rieseneingabe').toEqual([]);
  96  |   });
  97  | 
  98  |   test('G6+G7 fehlende Bones, Dateipfad-Angriffe, Blind-Ueberschreiben (MCP)', () => {
  99  |     const result = runMcpScript('g-security.mjs');
  100 |     // G6: Keyframes auf unbekannten Bones werden hart abgelehnt (kein stilles Anlegen)
  101 |     expect(result.addKeyframeMissingBoneRejected, `Fehlender Bone nicht abgewiesen: ${result.addKeyframeMissingBoneText}`).toBe(true);
  102 |     expect(result.addKeyframeMissingBoneText).toContain('nicht im Modell');
  103 |     // Validierung meldet ehrlich, dass die (leer gebliebene) Animation keine Keyframes hat
  104 |     expect(result.validateMissingBoneReport).toContain('empty');
  105 |     expect(result.traversalRejected, `Traversal nicht abgewiesen: ${result.traversalText}`).toBe(true);
  106 |     expect(result.outsideRootRejected, `Pfad ausserhalb Sandbox nicht abgewiesen: ${result.outsideRootText}`).toBe(true);
  107 |     expect(result.overwriteRejected, `Blindes Ueberschreiben nicht abgewiesen: ${result.overwriteText}`).toBe(true);
  108 |     expect(result.ok).toBe(true);
  109 |   });
  110 | 
  111 |   test('G8 Speicherfehler (localStorage injiziert defekt) -> keine falsche Speicher-Behauptung', async ({ page }) => {
  112 |     await page.addInitScript(() => {
  113 |       Storage.prototype.setItem = function setItem() {
  114 |         throw new Error('QuotaExceededError (injiziert fuer Szenario G8)');
  115 |       };
  116 |     });
  117 |     await page.goto('/');
  118 |     await expect(page.getByText('Noch keine Projekte')).toBeVisible();
  119 |     await page.getByRole('button', { name: 'Neues Projekt' }).click();
  120 |     await page.waitForTimeout(800);
  121 |     // Kein falscher Erfolg: keine Navigation in den Editor, keine gespeicherte Karte
  122 |     expect(page.url(), 'Speicherfehler darf nicht als Erfolg erscheinen').not.toContain('/editor');
  123 |     await expect(page.getByText('Noch keine Projekte')).toBeVisible();
  124 |     await expect(page.getByText(/0 Projekte lokal/)).toBeVisible();
  125 |   });
  126 | });
  127 | 
```