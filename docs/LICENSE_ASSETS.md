# Asset-Lizenz und Herkunft (Mission 4)

Status: 2026-12-17, Branch `feat/moodlab-studio`.
Dieses Update ergaenzt Mission 4 um **BLOCKER 04 (3D-Viewport-Integration)**:
das Renderer-Paket `@moodlab/renderer` (eigenes Paket) wird in `apps/web`
direkt eingebunden und rendert das **eigene** Demo-Modell — ohne zweiten
Animation-Core und ohne zweiten Renderer. Dazugehoerig ist die
Drittanbieter-Bibliothek `three.js` (MIT) als Renderer-Abhaengigkeit.
Diese Datei dokumentiert, welche Assets in diesem Repository **eigene,
neu erzeugte Inhalte** sind, und welche Dateien weiterhin **aus dem privaten
Avatar-Datensatz abgeleitete Daten** buendeln. Sie macht keine juristischen
Behauptungen — sie dokumentiert Herkunft, Messungen und offene Punkte.

Aktueller Scan (`node scripts/asset-inventory.mjs`, Stand BLOCKER 04):
`dateien=481, cleared=472, uncleared=6, review=3`. Die 6 UNCLEARED sind
`source-model.json` + 5 visuelle/binaere Assets (siehe Abschnitt 3).
Der Web-Bundle (`apps/web/dist/assets/index-*.js`) ist gemessen **clean
(0 private UUIDs, 0 private Namen)**; die neu eingebundene `three.js`
(MIT, Drittanbieter) traeigt keine privaten Daten.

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
| `apps/web/src/components/Viewport3D.tsx` | 3D-Viewport-Komponente (BLOCKER 04): bindet `@moodlab/renderer` direkt ein, verdrahtet Orbit/Picking/Transform-Gizmo und spiegelt den Playhead aus der EINEN Editor-Session; eigener Code, kein zweiter Core |
| `apps/web/src/components/ModelHierarchy.tsx` | Modell-Hierarchie-Panel (BLOCKER 04): rendert den Bone-Baum aus `buildViewportBones`, Auswahl = Gizmo-Ziel; eigener Code |
| `apps/web/src/lib/demoModel.ts` | Demo-Modellquelle (BLOCKER 04): parst `demo.bbmodel.json` EINE MAL (cache) + Element->Bone-Karte; eigener Code, eine Modellquelle |
| `tests/own-animation-fixtures/*.animation.json` (24 Dateien) | 8 Kategorien x 3 Intensitaeten (subtle/normal/intense): `mood_neutral_*`, `mood_happy_*`, `mood_scared_*`, `mood_tense_*`, `mood_annoyed_*`, `mood_exhausted_*`, `mood_energetic_*`, `mood_angry_*` |
| `tests/own-animation-fixtures/index.json` | Bibliotheks-Index (eigener Code/Inhalt) |
| `docs/LICENSE_ASSETS.md` | dieses Dokument |

Die 24 Clips entstehen ausschliesslich ueber die vorhandenen prozeduralen
Generatoren des Shared Cores (`@moodlab/animation-core`:
Breathing, Bobbing, Nodding, HeadShake, Waving, Trembling, SecondaryMotion,
makeSymmetric) mit eigenen, nach Kategorie/Intensitaet skalierten Parametern
und deterministischen Seeds. Alle Keyframes sind neu berechnet.

**BLOCKER 04 / three.js (Drittanbieter, MIT):** Die 3D-Viewport-Integration
bindet die offene Bibliothek `three.js` (Lizenz MIT) ueber `@moodlab/renderer`
in `apps/web` ein. `three.js` ist weder eigener neu berechneter Inhalt noch
aus dem privaten Datensatz abgeleitete Daten — sie ist eine Standard-
Open-Source-Renderer-Abhaengigkeit. Sie traeigt keine Modelldaten, Texturen,
Bone-UUIDs oder Keyframes. Im neu gebauten Web-Bundle ist sie rein als Code
verpackt (gemessen 0 private Marker, siehe Abschnitt 3).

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

Aktualisiert (BLOCKER 04) nach dem Mess-Scan `node scripts/asset-inventory.mjs`
(Stand 2026-12-17: `dateien=481, cleared=472, uncleared=6, review=3`).
Dies ist ein Messergebnis (kein Hardcoding der Treffer; TAG-separierte Ausgabe
auf stdout). Die folgenden Dateien sind **nicht** unter Abschnitt 1 gefasst
und nicht von uns relicensierbar:

1. `packages/figura-format/data/source-model.json` — der private
   Figura-Export selbst (Modell + 52 Texturen + Animationen; gemessen
   private-uuid-treffer=591, private-namen-treffer=210, base64-png=52)
2. `assets/preview-loop.webp` — Rendering des privaten Avatars (visuell geprueft)
3. `docs/screenshots/moodlab-editor-pose-preview.png` — zeigt Bone-Namen +
   rot/pos/scale-Werte des privaten Rig (visuell geprueft)
4. `docs/screenshots/moodlab-editor-timeline.png` — zeigt private
   Clip-/Bone-Track-Namen (visuell geprueft)
5. `docs/screenshots/moodlab-editor-viewport.png` — zeigt private
   Clip-/Bone-Namen (visuell geprueft)
6. `docs/screenshots/moodlab-library.png` — zeigt Quellpfad source-model.json,
   abgeleitete Metadaten und Clip-Platzhalter (visuell geprueft)

**Neu (BLOCKER 04, neues Dynamik-Fakt):** Der neu gebaute Web-Bundle
`apps/web/dist/assets/index-*.js` (Hash wandert pro Build) buendelt jetzt
die Drittanbieter-Bibliothek `three.js` (MIT) plus das eigene Demo-Modell. Gemessen ist er
**clean** (private-uuid-treffer=0, private-namen-treffer=0; die eine
Base64-PNG ist die eigene 32x32-Demo-Textur, kein privates Asset). Durch
BLOCKER 04 sind also **keine neuen privaten Daten** eingeflossen.

**Inzwischen CLEARED (frueher hier aufgelistet, jetzt 0 private Marker):**
`apps/web/src/data/mood-animations.json` (heute: 24 eigene Demo-Clips), der
Web-Bundle `apps/web/dist/assets/index-*.js` (s.o.) sowie alle
`tests/e2e/artifacts/scenario-*.json` (durch eigene Demo-Daten ersetzt).
Diese Punkte sind aus der UNCLEARED-Liste gefallen und werden hier aus
Nachvollziehbarkeit bewusst nicht mehr als offene Datenverteilung gefuehrt —
die Trennung zwischen neuem (eigenen/MIT) Inhalt und alt-wiederkehrenden
privaten Daten bleibt dabei sichtbar.

**REVIEW (3, binaer, Sichtpruefung ausstehend, sichererhaltend offen):**
`docs/screenshots/demo-moodlab-assistant.png`,
`docs/screenshots/demo-moodlab-library-overview.png`,
`docs/screenshots/demo-moodlab-model-export-area.png` — laut Kontext
Demo-Inhalte, aber als Binaer nicht textpruefbar; manuelle Sichtpruefung
steht noch aus.

Nicht als Datenverteilung eingestuft, aber als Nennungen sichtbar:
`docs/*.md` (Textnennungen, z. B. INDEPENDENT_REVIEW.md, REVIEW_FINDINGS.md),
uebrige Screenshots (nur Aggregatzahlen bzw. eigene Testdaten — jeweils
visuell geprueft). Der Scanner benennt in der Spalte `evidence` die Messwerte
pro Datei (private-uuid-treffer, private-namen-treffer, base64-png-einbettungen)
bzw. die Sichtpruefung bei Binaerdateien.

## 4. Remediation — Stand BLOCKER 04 (Messung)

1. **Verteilung ueber GitHub Pages** — **abgeschlossen (Mission 4.1):**
   `index.html` zeigt heute nur den eigenen Demo-Koerper + 24 eigene Clips;
   `scripts/asset-gate.mjs --release-scan apps/web/dist` findet 0 private
   Marker. Offen bleibt nur die Deploy-Entscheidung fuer die restlichen
   privaten Assets in Abschnitt 3 (Freigabe durch die Rechteinhaberin).
2. **Git-Historie bleibt unangetastet** (ausdrueckliche Nutzer-Vorgabe):
   aelteste Commits bleiben damit abrufbar. Dieser offene Punkt ist mit
   technischen Mitteln nicht loesbar, solange kein History-Rewrite gewollt
   ist. Verbleibende Wege liegen bei der Rechteinhaberin (z. B.
   plattform-eigene Prozesse fuer nicht freigegebene Inhalte); hier wird
   nichts beantragt und keine Rechtslage behauptet. **Offen.**
3. **Abgeleitete Testartefakte** (`tests/e2e/artifacts/scenario-*.json`) —
   **abgeschlossen (Mission 4.1):** durch eigene Demo-Daten ersetzt,
   gemessen 0 private Marker (siehe Scanner-Evidenz).
4. **Neue Builds duerfen Daten nicht erneut einfliessen lassen** —
   **abgeschlossen:** der Web-Bundle ist gemessen clean (0 private Marker).
   BLOCKER 04 fuellt ihn ergaenzend mit der MIT-Lizenz `three.js` (Drittanbieter)
   — ebenfalls 0 private Marker, s. Abschnitt 3. Der Asset-Gate blockiert
   Regressions.
5. **Bild-Assets** zeigen das private Modell bzw. dessen Namen; auch hier
   gilt Freigabe durch die Rechteinhaberin als Voraussetzung, nicht
   technische Manipulation. **Offen** (6 UNCLEARED + 3 REVIEW, s. Abschnitt 3).

## 5. Bewusst nicht getan

- keine Loeschungen bestehender Dateien, kein `git filter-branch`/History-Rewrite
- kein Merge, kein Deploy, keine Aenderungen an `source-model.json`
  oder `packages/mcp-server`
- BLOCKER 04 aendert gezielt `apps/web/src` (3D-Viewport: `Viewport3D.tsx`,
  `ModelHierarchy.tsx`, `demoModel.ts`, `upsertKeyframeAt`) und ergaenzt die
  API-Oberflaeche von `packages/renderer` (readonly `modelScene`) — beides
  beauftragt, keine privaten Daten, kein zweiter Core, kein zweiter Renderer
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


## Ergänzung: ausdrücklich freigegebenes Originalmodell (2026-12-17)

Der Auftraggeber hat die öffentliche Integration der konkret hochgeladenen Datei `COPYBaseModel.bbmodel` einschließlich Texturen und Animationen ausdrücklich bestätigt. Sie wird unverändert unter `apps/web/public/models/COPYBaseModel.bbmodel` abgelegt (340 Elemente, 164 Gruppen, 51 eingebettete Texturen, 18 Animationen).

SHA-256: `70de2212afdf2c0957c9990d36de1f64d2393c7330710920d03e25788be58990`. Die Freigabe gilt ausschließlich für diesen Dateiinhalt; andere historische Assets bleiben im bisherigen Status. Es wird keine MIT-Neulizenzierung oder unabhängige rechtliche Prüfung behauptet. Das Asset-Gate erlaubt ausschließlich diese Datei am erwarteten Pfad und mit passendem SHA-256. Die Demo-Bibliothek bleibt dem bisherigen Demo-Rig zugeordnet; keine automatische Retargeting-Garantie.
