# Asset-Lizenz und Herkunft (Mission 4)

Status: 2026-12-17, Branch `feat/moodlab-studio`.
Diese Datei dokumentiert, welche Assets in diesem Repository **eigene,
neu erzeugte Inhalte** sind, und welche Dateien weiterhin **aus dem privaten
Avatar-Datensatz abgeleitete Daten** buendeln. Sie macht keine juristischen
Behauptungen — sie dokumentiert Herkunft, Messungen und offene Punkte.

## 1. Eigene, neu erzeugte Inhalte (MIT, Repo-Lizenz `LICENSE`)

Die folgenden Artefakte sind in dieser Mission vollstaendig neu berechnet
bzw. geschrieben worden. Sie enthalten **keine uebernommenen Daten** aus
`packages/figura-format/data/source-model.json`,
`apps/web/src/data/mood-animations.json` oder daraus erzeugten Exporten —
weder Modelgeometrie, Texturen, Bone-UUIDs noch Keyframe-Werte. Alle
Erzeugnisse veroeffentlichen wir unter der MIT-Lizenz des Repositories
(Copyright 2026 titoMake / MoodLab contributors):

| Datei | Herkunft |
| --- | --- |
| `packages/figura-format/data/demo.bbmodel.json` | Minimaler Figura-kompatibler Demo-Koerper (Root/Torso/Head/ArmLeft/ArmRight/LegLeft/LegRight, 6 Cubes, sinnvolle Pivot-Origins, Hierarchie Root -> Torso -> Kopf/Arme/Beine); Geometrie frisch gewaehlte Standard-Humanoid-Blockmasse; **eigene 32x32-Pixel-PNG-Textur**, prozedural von `scripts/demo-library.mjs model` gezeichnet und per Skript als Base64-data-URL kodiert (PNG-Chunks/IDAT ebenfalls im Skript erzeugt) |
| `scripts/demo-library.mjs` | Generator-Skript (eigener Code) fuer Modell + 24 Animationen + Validierung |
| `scripts/asset-inventory.mjs` | Asset-Scanner (eigener Code) |
| `packages/figura-format/src/demo-model.test.ts` | Eigener Testslice gegen Demo-Modell und Fixtures |
| `tests/own-animation-fixtures/*.animation.json` (24 Dateien) | 8 Kategorien x 3 Intensitaeten (subtle/normal/intense): `mood_neutral_*`, `mood_happy_*`, `mood_scared_*`, `mood_tense_*`, `mood_annoyed_*`, `mood_exhausted_*`, `mood_energetic_*`, `mood_angry_*` |
| `tests/own-animation-fixtures/index.json` | Bibliotheks-Index (eigener Code/Inhalt) |
| `docs/LICENSE_ASSETS.md` | dieses Dokument |

Die 24 Clips entstehen ausschliesslich ueber die vorhandenen prozeduralen
Generatoren des Shared Cores (`@moodlab/animation-core`:
Breathing, Bobbing, Nodding, HeadShake, Waving, Trembling, SecondaryMotion,
makeSymmetric) mit eigenen, nach Kategorie/Intensitaet skalierten Parametern
und deterministischen Seeds. Alle Keyframes sind neu berechnet.

## 2. Beleg: keine Wiederverwendung, Determinismus, gueltiges Format

`node scripts/demo-library.mjs validate` prueft real (Stand dieser Mission):

- `demo.bbmodel.json` laeuft durch `parseBbmodel` + `validateExport`
  inkl. Round-Trip: **0 Fehler** (7 Bones, 6 Elemente, 1 Textur).
- 24 Clips mit 1.298 Keyframes, alle eindeutig benannt, jeder Clip laeuft
  gegen das Demo-Modell durch `validateExport` mit **0 Fehlern**.
- **Determinismus**: jedes Rezept reproduziert die Datei auf Disk
  byte-identisch (gleiche Seeds => gleiche UUIDs/Keyframes).
- **Kein privater Marker**: gegenueber `source-model.json` und
  `mood-animations.json` werden zur Laufzeit geprueft —
  keine privaten UUIDs (Bones/Elemente/Texturen/Clips), keine
  identischen Clip-Namen und keine nennenswerte Keyframe-Ueberlappung
  (Schwelle 50% der Keyframes; trivial uebereinstimmende Null-Polen
  einzelner Start-Keyframes sind ausdruecklich toleriert).

## 3. Nicht abgedeckt: weiterhin gebuendelte Daten des privaten Modells

Diese Liste ist das Ergebnis von `node scripts/asset-inventory.mjs`
(Messung, kein Hardcoding der Treffer; TAG-separierte Ausgabe auf stdout).
Sie sind **nicht** unter Abschnitt 1 gefasst und nicht von uns relicensierbar:

1. `index.html` — vollstaendiges Modell inkl. **52 eingebetteter
   Base64-PNG-Texturen** (Standalone-Viewer; ueber GitHub Pages oeffentlich
   ausgeliefert)
2. `packages/figura-format/data/source-model.json` — der private
   Figura-Export selbst (Modell + Texturen + 36 Animationen)
3. `apps/web/src/data/mood-animations.json` — privater Clip-Bestand
   (164 private Rig-UUIDs)
4. `apps/web/dist/assets/index-ONgkRP-Y.js` — gebautes Bundle mit dem
   gesamten Clip-Bestand (164 private Rig-UUIDs)
5. `tests/e2e/artifacts/scenario-a-project.moodlab.json`
6. `tests/e2e/artifacts/scenario-d-project.moodlab.json`
7. `tests/e2e/artifacts/scenario-b-edited-animation.json`
8. `tests/e2e/artifacts/scenario-h-edited-real-animation.json`
9. `tests/e2e/artifacts/scenario-a-animation.json` (1 private Bone-UUID
   als Animator-Schluessel)
10. `assets/preview-loop.webp` — Rendering des privaten Avatars (visuell geprueft)
11. `docs/screenshots/moodlab-editor-viewport.png` — zeigt private Clip-/Bone-Namen (visuell geprueft)
12. `docs/screenshots/moodlab-editor-timeline.png` — zeigt private Clip-/Bone-Track-Namen (visuell geprueft)
13. `docs/screenshots/moodlab-editor-pose-preview.png` — zeigt Bone-Namen + rot/pos/scale-Werte des privaten Rig (visuell geprueft)
14. `docs/screenshots/moodlab-library.png` — zeigt Quellpfad, abgeleitete Metadaten und Clip-Platzhalter (visuell geprueft)

Nicht als Datenverteilung eingestuft, aber als Nennungen sichtbar:
`docs/*.md` (Textnennungen), `scripts/export-smoke.mjs` (Code-Zeigt auf
private Clip-Namen), uebrige Screenshots (nur Aggregatzahlen bzw. eigene
Testdaten — jeweils visuell geprueft, siehe Scanner-Evidenzspalte).
Der Scanner benennt in der Spalte `evidence` die Messwerte pro Datei
(private-uuid-treffer, private-namen-treffer, base64-png-einbettungen)
bezw. die Sichtpruefung bei Binaerdateien.

## 4. Remediation (Vorschlaege — nichts davon wurde hier ausgefuehrt)

1. **Verteilung stoppen, ohne Daten zu zerstoeren**: `index.html` liefert
   ueber GitHub Pages das komplette Modell mit 52 Texturen aus. Vorschlag:
   Pages-Deploy vorlaeufig deaktivieren oder durch einen sauberen Build
   **ohne** eingebettetes `source-model.json` ersetzen, bis eine Freigabe der
   Rechteinhaberin vorliegt. Das ist eine Deployment-Entscheidung der
   Maintainer und in diesem Work-Order bewusst nicht ausgefuehrt.
2. **Git-Historie bleibt unangetastet** (ausdrueckliche Nutzer-Vorgabe):
   aelteste Commits bleiben damit abrufbar. Dieser offene Punkt ist mit
   technischen Mitteln nicht loesbar, solange kein History-Rewite gewollt
   ist. Verbleibende Wege liegen bei der Rechteinhaberin (z. B.
   plattform-eigene Prozesse fuer nicht freigegebene Inhalte); hier wird
   nichts beantragt und keine Rechtslage behauptet.
3. **Abgeleitete Testartefakte ersetzen** (`tests/e2e/artifacts/scenario-*.json`
   und aehnliche Export-Fixtures) bei der naechsten Gelegenheit durch eigene,
   neu generierte Fixtures auf Basis von `demo.bbmodel.json` +
   `tests/own-animation-fixtures/`. Bis dahin bleiben sie als UNCLEARED
   gelistet, weil sie private Rig-Identifikatoren tragen.
4. **Neue Builds duerfen Daten nicht erneut einfliessen lassen**: das
   Web-Bundle (`apps/web/dist/assets/index-*.js`) enthaelt heute den vollen
   Clip-Bestand; eine Bereinigung dort erfordert Code-Aenderungen in
   `apps/web`, die in diesem Work-Order ausdruecklich ausgeschlossen sind.
5. **Bild-Assets** zeigen das private Modell bzw. dessen Namen; auch hier
   gilt Freigabe durch die Rechteinhaberin als Voraussetzung, nicht
   technische Manipulation.

## 5. Bewusst nicht getan

- keine Loeschungen bestehender Dateien, kein `git filter-branch`/History-Rewrite
- kein Merge, kein Deploy, keine Aenderungen an `apps/web/src`,
  `packages/mcp-server` oder `source-model.json`
- keine juristischen Behauptungen; Abschnitt 3/4 beschreiben Beobachtungen
  und Optionen, keine Rechtsbewertung

## 6. Nutzung der eigenen Skripte

```bash
pnpm build                              # Shared-Core-Pakete bauen
node scripts/demo-library.mjs all       # Modell + 24 Animationen erzeugen + validieren
node scripts/demo-library.mjs validate  # nur validieren (Determinismus, Format, Marker)
node scripts/demo-library.mjs animations --out tests/own-animation-fixtures
node scripts/asset-inventory.mjs        # TAG-separierter Repository-Scan + Remediation
pnpm -r test                            # Regression inkl. demo-model.test.ts
```

Alle Generator-Aufrufe sind parameterfaehig und deterministisch: gleiche
Argumente erzeugen byte-identische Dateien (`--out` waehlt das
Fixture-Verzeichnis).
