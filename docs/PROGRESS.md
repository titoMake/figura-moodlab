# Projektstand (Ledgers, kein Marketing)

Aktueller Branch: feat/moodlab-studio (lokal im Entwicklungsordner figura-studio).

## Fertig implementiert und real verifiziert (Tests gruen)
- packages/renderer (BLOCKER 04, @moodlab/renderer): 3D-Rendering-Modul als
  Migration des verifizierten Standalone-Viewers (moodlab-moods.html /
  moodlab_gen.py). Orbit-Kamera (Drag-Rotation, Scrollrad-Zoom, fov 30 wie
  Original), Play/Seek-Transport mit nahtlosem Loop + Vorschau-Periode fuer
  reine Posen, Live-Blenden aller 36 realen Animationen, Szenenaufbau fuer
  164 Gruppen + 340 Elemente (265 Cubes mit Textur-Quads, 75 Meshes mit
  Vertices inkl. eingerechneter Element-Rotation/Pivot-Backen, 51
  Pixel-Texturen), Raycast-Auswahl mit
  Box-Outline-Highlight, cube/mesh-Sichtbarkeit. Bewusst Logik-frei:
  Modell via parseBbmodel (@moodlab/figura-format), Pose-Auswertung via
  evaluateAt (@moodlab/animation-core) — keine Animations-Dublette, kein
  React (framework-agnostischer Bootstrap fuer apps/web). 21/21 Tests gegen
  das echte Modell (source-model.json) mit ungemocktem Three.js. Ehrliche
  Grenze: WebGL-Rasterisierung/Textur-Bild-Loading/Pointer-Ereignisse sind
  Browser-only — "unit-testlich abgeprueft, Browser-Rendering manuell/
  Nachtest offen" (siehe packages/renderer/README.md "Testabdeckung").
- packages/animation-core: evaluateAt/Interpolation (linear + catmullrom),
  11 prozedurale Generatoren, Undo-Redo-Stack. 41/41 Tests.
- packages/figura-format: parseBbmodel/serializeBbmodel (Roundtrip stabil fuer
  unberuehrte Clips), Bone-Mapping (tolerant), Exportvalidierung mit Fehlercodes.
  16/16 Tests.
- packages/mcp-server: 22 Tools (Mission Abschnitt 6 Liste erfuellt),
  path-traversal-sicher, echter MCP-stdio-Testlauf schreibt/liest echte .bbmodel.
  14/14 Tests.
- apps/web: Vite+React+TS, Designsystem (Graphit/Petrol, Dark+Light),
  Startseite / Bibliothek (21 Mood+Anger-Clips mit echten Daten, Download funktioniert
  real) / Editor-Timeline mit echtem Keyframe-Inspktor / Import (echter FileReader-
  Fortschritt + Struktur-Analyse) / Status mit ehrlichem live-vs-vorbereitung Board.
  14/14 Tests, Vite-Build real gruen.
- apps/docs + .github/workflows/ci.yml: Doku-Rahmen (User/Debondev/Agents),
  CI fuer install/build/test/audit + Pages-Deploy.

## Startbefehle (real)
```bash
cd /Users/tito/.hermes/cache/scratch/figura-studio
pnpm install
pnpm -r build && pnpm -r test      # aktuell 85/85 gruen
pnpm --filter @moodlab/mcp-server smoke   # MCP-E2E gegen echte .bbmodel
pnpm --filter web dev                # Editor lokal
```

## Noch offen (transparent, nicht versteckt)
- 3D-Viewport/Timeline-Transport in apps/web ist Vorbereitungs-Stand mit echtem
  Keyframe-Inspktor, aber noch kein voller Orbit-Transform-Editor wie im Viewer.
- Shader-Kurven-Editor (Bezier) fuer Bewegungs-Interpolation liegt in Planung
  (bezier in Rohdaten ist dokumentiert auf linear/catmullrom abgebildet).
- Direkte Anbindung apps/web an @moodlab/animation-core statt Daten-Duplikat
  mood-animations.json (wuerde direkt am Sort-by-Text ansetzen).
- Sichtbare 3D-Vorschau wie im aktuell deployed Viewer V3 als App-Mode.
- Pages-Deploy-Job aktiv ab erstem push zu main.
- AGENTS.md wanlicrpt Datenschutzrecht nicht als eigenstaendige Datei; stattdessen
  liegt der gesamte Inhalt unter apps/docs/docs/agents/repo-rules.md.

## Welle 3: Mission 2 Abschnitt 8 — MCP-Server Sicherheit + 15-Schritt-Workflow (getestet)

Neu/vertieft in packages/mcp-server (nur dieses Subtree angefasst):
- src/security.ts: strukturierte Pfadfehler ([CODE] + .code), Pfadlaengen- und
  Steuerzeichen-Limits, `guardWriteTarget` (lstat-Symlink-Ablehnung inkl.
  haengender Links, realpath-Erneutpruefung vor dem Rename).
- src/store.ts: `validateProjectDeep` (verschachtelte Validierung vor jedem
  Schreiben/Laden: endliche Zahlen inkl. modelRef.raw, Keyframe-Zeitfenster,
  Animator-Daten, ID-Format/-Eindeutigkeit, Bone-Referenzen, strenge Maxima
  als PROJECT_LIMITS), atomares Schreiben (O_EXCL-tmp + fsync + rename,
  tmp-Restaufraeumung), Ueberschreibschutz ([FILE_EXISTS]), strukturierte
  ProjectError-Codes. Realitaetsabgleich am echten Modell source-model.json
  (36 Animationen/1042 Keyframes): dokumentierte Warn-Ausnahmen statt
  Blockaden, Details in docs/REVIEW_FINDINGS.md Abschnitt 8.
- src/tools.ts: ToolError mit .code, Fehler-Mapping ueber alle Schichten,
  Eingabegrenzen (evaluate/batch/prozedural), export_bbmodel mit
  Ueberschreibschutz, Tool-Dokumentation aktualisiert.
- test/store-security-deep.test.ts (21 Tests) + test/mcp-workflow15.e2e.test.ts
  (15 echte stdio-Schritte gegen den gebauten Server mit ECHTEM Modell,
  Reimport-Rundlauf, Web-Konsument-Vergleich ueber die echten apps/web-
  Funktionen readProjectDocument/classifyProject/poseAtTime, Sicherheits-
  Regression ueber den Transport).
- scripts/smoke.mjs erweitert; Lauf endet real mit `SMOKE OK`.

Real ausgefuehrt (rohe letzte Zeilen):
```text
pnpm -r build   -> apps/web build: Done                                    (EXIT 0)
pnpm -r test    -> apps/web test: Done   ; 278/278 Tests gruen ueber 5 Pakete (EXIT 0)
                  (packages/mcp-server test:       Tests  53 passed (53))
node packages/mcp-server/scripts/smoke.mjs -> SMOKE OK
```
(278/278: animation-core 62/62, figura-format 16/16, mcp-server 53/53,
renderer 21/21, apps/web 126/126. Ein Zwischenlauf um 00:27 zeigte 6 fremde
apps/web-Fehler aus paralleler Download-/ZIP-Arbeit einer anderen Welle in
apps/web/src/lib/download.ts; diese waren im Abschlusslauf behoben.)
Testwachstum mcp-server 17 -> 53. Offene Grenzen ehrlich in
docs/REVIEW_FINDINGS.md Abschnitt 8F (TOCTOU-Restfenster, overwrite-Flag nur
in-process, Web-Browser-Oeffnen manuell offen, u.a.).

## Mission 2, Abschnitte 4+5 (Welle 3, Persistenz-/Download-Agent): Implementiert + real getestet

Hinweis zur Ehrlichkeit vorweg: der oben notierte `pnpm -r test`-Lauf mit
6 fehlgeschlagenen apps/web-Tests war der ZWISCHENSTAND meiner parallelen
Dateien in `apps/web/src/lib/download.ts` (ZIP-Spread-Bug) — finaler Lauf
nach Abschluss: 278/278 gruen (siehe unten). Alle folgenden Zahlen sind
Echtbefunde aus realen Laeufen.

### A. Projektverwaltung (Abschnitt 4) — real implementiert
- `apps/web/src/lib/projectStore.ts`: vollstaendige `.moodlab.json`-Dokumente
  (schemaVersion 1 ueber `@moodlab/animation-core`) inkl. Modell-Rohdaten,
  eingebetteten Texturen (data:-URLs) und Animationen werden asynchron ueber
  eine Backend-Abstraktion gespeichert: echter IndexedDB-Adapter
  (`createIndexedDbBackend`, inkl. Quota-Fehler-Mapping) im Browser,
  In-Memory-Backend (`createMemoryBackend`, optionales Speicherlimit) fuer
  Tests/Node. localStorage haelt NUR kleine Einstellungen
  (`readSettings`/`writeSettings`, 8-kB-Harte) plus die winzige
  Legacy-Metadatenliste der noch nicht migrierten Routen.
- Automatische Speicherung (`ProjectAutosaver`, Debounce, letzter Stand
  gewinnt, `flush()` fuer Schliess-Pfad), Wiederherstellung nach
  Browser-Neustart (bewiesen als Store-Neuaufbau ueber demselben persistierten
  Datenbestand), Import/Export (reproduzierbares `.moodlab.json`),
  Duplizieren, Umbenennen, Loeschen mit exakter Namensbestaetigung
  (delete_guard) + Wiederherstellungs-Snapshots (max. 5 je Projekt),
  verstaendliche Speicherfehler (`StorageError` mit Code
  quota_exceeded/corrupt_data/not_found/invalid_input/...) fuer jede
  Fehlerstelle.
- Zwei-Lesepfade-Test (real): ein exportiertes Projekt wird web-lokal
  (`readProjectDocument` + `describeProjectSelectors`) und ueber
  `scripts/project-read-smoke.mjs` (laedt die echten Handler:
  gebauter `@moodlab/animation-core`-Kern + Web-Handler via
  Node-Type-Stripping, unabhaengige Selektor-Extraktion) gelesen — beide
  Pfade liefern identische benannte Schluessel-Selektoren
  (`schemaVersion`, `meta.name`, `modelRef.bones[i].name:parent`,
  `animations[i].name`, ...).
- Tests: `apps/web/src/lib/projectStore.test.ts`, 21 Tests (Roundtrip mit
  echten source-model-Assets, Neustart-Pfad, Verwaltung, Loeschschutz,
  Snapshot-Pruefung, Speicherfehler, Import/Export, Zwei-Lesepfade,
  Autosave, Einstellungen, Legacy-API-Kompatibilitaet).

### B. Echte Figura-Downloads (Abschnitt 5) — real implementiert
- `apps/web/src/lib/download.ts` (bestehende Exporte bleiben stabil):
  1. Vollstaendige `.bbmodel` mit integrierten Animationen ueber den
     getesteten `serializeBbmodel`-Serializer; validiert durch den vorhandenen
     `validateExport` (ok = true, 0 Fehler/0 Warnungen) inkl.
     Roundtrip-Pruefungen. Belegt: UUIDs, Bone-Hierarchie, Pivot-(origin)-,
     Koordinaten-(from/to)-, Texturdaten und Animations-Einstellungen sowie
     Interpolationsmodi bleiben unveraendert; nicht modellierte Felder
     (visible_box, multi_file_ruleset, group_name, scope, blend_weight, ...)
     werden nicht still entfernt, sondern in `notes` sichtbar dokumentiert.
  2. Einzel-Animationsdatei (`<name>.anim.json`): der unveraenderte
     `animations[]`-Eintrag einer .bbmodel (Blockbench/Figura-Feldformat,
     Doku-Massstab), per `toClip` lesbar und verlustfrei reintegrierbar.
  3. Figura-Avatar-Paket als ECHTES ZIP (eigener ZIP-Writer: CRC32 + Zentral-
     verzeichnis + EOCD, STORE, deterministische Zeitstempel) mit
     Modul-Struktur laut offizieller Figura-Wiki: `avatar.json` (name/
     description/autoScripts), `avatar.bbmodel`, `moodlab_control.lua`,
     `animations/*.anim.json`, `manifest.json`. Extern geprueft mit
     `python3 zipfile.testzip()` (None) und `unzip -t` ("No errors detected").
  4. Lua-Steuerung (`buildFiguraLuaControl`): referenziert die Original-
     Animationen ueber Figuras `animations.<model>.<name>`, zusaetzlich
     `poseAt`-Pose-Funktion MIT AUSSCHLIESLICH LINEARER Interpolation;
     catmullrom-Schluessel werden als lineare Naeherung in Dateikopf UND
     manifest.json sichtbar benannt, Rotationen ohne Kuerzestwinkel-Logik.
  5. Kategorie-Archiv (pro Kategorie die realen Eintraege) und
     Gesamtbibliotheks-Archiv (alle 21), beide ueber dieselbe echte
     ZIP-Struktur inkl. manifest.json; Laufzeit-Pfade
     `buildCategoryArchiveFor`/`buildFullLibraryArchive` laden die echte
     Bibliothek.
- Tests: `apps/web/src/lib/download.test.ts` 4 -> 27 Tests (u.a. Export-
  Roundtrip-Checkliste gegen echte source-model.json, Rohfeld-Erhalt,
  catmullrom-Dokumentation, ZIP-CRC gegen Standard-Testvektor,
  Paketstruktur + avatar.json-Minimalismus, Lua-Inhalte,
  Kategorie/Gesamt-Archive, Byte-Identitaet bei Wiederholung).
- Smoke-Skripte (real, ohne Browser): `scripts/export-smoke.mjs` laedt die
  echten Web-Export-Handler (download.ts via Node-Type-Stripping) und die
  gebauten Kernpakete, schreibt echte `avatar.bbmodel` (2.429.992 Bytes)
  ein/aus (validateExport ok), baut das Figura-ZIP (2.552.821 Bytes,
  CRC32 nachgeprueft) und die Lua-Datei; `scripts/project-read-smoke.mjs`
  fuer den Zwei-Lesepfade-Test.

### Real ausgefuehrt (rohe letzte Zeilen, nichts erfunden)
```text
pnpm -r build                                                    (EXIT 0)
  apps/web build: ✓ built in 770ms
  apps/web build: Done
pnpm -r test                                                     (EXIT 0)
  packages/animation-core test:  Tests  62 passed (62)
  packages/figura-format test:   Tests  16 passed (16)
  packages/renderer test:        Tests  21 passed (21)
  packages/mcp-server test:      Tests  53 passed (53)
  apps/web test:                 Tests  126 passed (126)   (= 278/278 gruen)
pnpm audit --audit-level high                                    (EXIT 0)
  No known vulnerabilities found
node scripts/export-smoke.mjs /Users/tito/.hermes/cache/scratch/figura-moodlab-smoke
  "roundtrip": { "reparseClips": 36, "validationOk": true, "errors": [], "warnings": [] }
  "crc32Verified": true
  SMOKE-OK
python3 -c "zipfile.testzip()"  -> None ; unzip -t ... -> No errors detected in compressed data of moodlab-smoke.figura.zip.
```
Testwachstum apps/web 82 -> 126 (download.test.ts 4 -> 27,
projectStore.test.ts neu 21); Gesamt 198 -> 278 (mcp-server 17 -> 53 kam
vom parallelen Security-Agenten). Eine kontrollierte, auf apps/web begrenzte
Dependency-Aenderung: `pnpm --filter web add @moodlab/figura-format@workspace:*`
(noetig fuer validateExport/serializeBbmodel im echten Exportpfad;
package.json + pnpm-lock minimal ergaenzt). Smoke-Arteakte liegen unter
/Users/tito/.hermes/cache/scratch/figura-moodlab-smoke (nicht im Repo).
Zwei-Lesepfade-Test setzt gebaute Workspace-Pakete voraus: `pnpm -r build`
vor `pnpm -r test` ausfuehren (sonst klares Fehlersignal).

### Offene Grenzen (transparent, nicht versteckt)
- IndexedDB-Adapter ist real implementiert und typgeprueft, aber im
  Unit-Testlauf (vitest, Node) nur ueber den In-Memory-Backend belegt; der
  echte Browser-Neustart wurde strukturell (Store-Neuaufbau ueber gleichem
  Persistent-Bestand) bewiesen, nicht in einem echten Browser-E2E
  (Playwright/realer Neustart offen).
- Die Routen (HomePage/EditorPage/ImportPage, Besitz UI-Welle) nutzen weiter
  die Legacy-Metadatenliste in localStorage statt des neuen ProjectStore —
  bewusst nicht angefasst; deren API ist kompatibel gehalten.
- Die generierte Lua-Steuerung wurde nie in einer echten Figura-Instanz
  ausgefuehrt; nur lineare Interpolation, catmullrom genaehert, Rotationen
  ohne Kuerzestwinkel-Logik (in jeder Datei sichtbar dokumentiert).
- Figura-Avatar-Paket: `avatar.json` bewusst ohne `"version"` (haette eine
  Mindest-Figura-Version bedeutet); Paketgroesse ~2.5 MB uebersteigt die im
  (deprecateden) Figura-Wiki genannte 100-kb-Grenze — vor echtem
  Figura-Upload pruefen.
- ZIP-Writer: STORE ohne Kompression (bewusst keine neue Dependency;
  ZIPs groesser als mit Deflate, dafuer von python zipfile/unzip real
  geprueft).
- Texturen der .bbmodel behalten ihre `relative_path`-Angaben des Quell-
  modells; die TexturDATEN sind eingebettete data:-URLs (Projekte haengen
  nicht an lokalen Dateipfaden).

## Wave 4 – Doku-Website (apps/docs): Astro Starlight, real gebaut

- Ein kontrollierter scoped Add (NUR apps/docs): `pnpm add --filter
  @moodlab/docs astro @astrojs/starlight @expressive-code/plugin-line-numbers`
  -> `Packages: +251`, `Done in 3.4s using pnpm v12.11.2`. Im Lockfile ist als
  Importer ausschliesslich `apps/docs` geaendert (`- apps/docs: {}`), alle
  gepinnten Versionen der uebrigen Pakete bleiben (z.B.
  `@modelcontextprotocol/sdk@1.32.2` mit gleicher Integrity); der Rest des
  Diffs ist Reordering/Reformatting von pnpm v12, KEIN Lockfile-Regen.
- Realer Build `pnpm --filter @moodlab/docs build` (Tail der realen Ausgabe):
  ```
  00:32:11   ├─ /user/timeline/index.html (+1ms)
  00:32:11 ✓ Completed in 69ms.
  00:32:11 [build] ✓ Completed in 426ms.
  00:32:11 [starlight:pagefind] Building search index with Pagefind...
  00:32:11 [starlight:pagefind] Found 19 HTML files.
  00:32:11 [starlight:pagefind] Finished building search index in 184ms.
  00:32:11 [WARN] [@astrojs/sitemap] The Sitemap integration requires the `site` astro.config option. Skipping.
  00:32:11 [build] 19 page(s) built in 1.23s
  00:32:11 [build] Complete!
  ```
- Ausgabe real auf Disk in `apps/docs/dist/` (19 HTML-Seiten, `pagefind/`,
  `llms.txt`, `_astro/`). Im echten Browser gegen `dist` geprueft
  (python3 http.server + Browser-Session): Suche "Timeline" liefert 11 echte
  Pagefind-Treffer bis Ancherebene (`/user/timeline/#validierung`), Theme-
  Schalter wechselt `data-theme` dark->light, Copy-Button schreibt den echten
  Blockinhalt ins Clipboard (`create_project { root, name: "Held Laufe…`),
  Zeilennummern-Gutter (`<div class="ln">1</div>`) + Shiki-Tokenfarben
  (`--0:#82AAFF;--1:#3B61B0`, Dual-Theme) auf Codebloecken, Mobile 375x700:
  `doc_scroll_width=375`, kein horizontales Overflow, Burger-Menu sichtbar.
- `llms.txt` geschrieben: `apps/docs/public/llms.txt` -> `dist/llms.txt`
  (HTTP 200), als Agent-Entry-Point mit allen 18 Handbuchseiten und
  Quellpfaden; fuer Agenten sinnvoll, deshalb geschrieben.
- Testlauf nach dem Umbau (`pnpm test`): 278/278 gruen ueber 5 Pakete
  (animation-core 62 + figura-format 16 + renderer 21 + mcp-server 53 +
  apps/web 126 = 278), EXIT 0 — identisch zum Ausgangsstand; nichts ausser
  apps/docs (plus Append in diesen beiden Ledger-Dateien) angefasst.

--- 

## Wave 5 — titoMake (REV-016/017-Bugfix + Animations-Assistent + Pages-Subpath)

Eigenes, ehrlich abgegrenztes Abschnitts-Append — nichts aus Wave 1-4 geloescht.

### Echt erledigt und verifiziert

1. **REV-016 (Timeline-Scrub-Freeze) — behoben, Regressionstest vorhanden.**
   Wurzelursache per drei echten Browser-Probes gegen `apps/web/dist` eingegrenzt:
   NICHT Play/Pause-Reset, sondern Geometrie: Breiten-Floor im CSS
   (`min-width:100%`) ohne Pixelfit der Zeitachse. Fix: `fit-Skala`
   (`effectiveTimelineScale` ueber `max(zoom, trackWidth/duration)`) +
   atomare `timeToTrackX`/`trackXToTime`-Rundlaeufe in
   `apps/web/src/lib/timelineGeometry.ts` inkl. ResizeObserver-Messung des
   Lane-Offsets. Regressionstest: `apps/web/src/lib/timelineGeometry.test.ts`
   (6 Tests) plus echter Browser-Lauf `wave5-verify-all.mjs`:
   `frac=0.3/0.5/0.7/0.9 -> playhead=241.8/401/560.2/719.4px`,
   PRE == POST Play/Pause, `spread=478px expected≈478px -> PASS`,
   4 Klicks ohne Mausbewegung landen auf 4 verschiedenen Positionen.

2. **REV-017 (Zahlen-Felder coerzieren leere/ueberlaufende Werte auf 0) — behoben.**
   Ursache: `commitAxis(Number(''))` — `Number('')===0`; overflow (`1e999`)
   sanitisiert number-inputs auf `''` und erreicht damit dieselbe falsche 0.
   Fix: `apps/web/src/lib/numberInput.ts` (`parseKeyframeNumber`) mit echter
   Ablehnung inkl. `role="alert"`-Meldung (Text enthaelt `ist keine Zahl`),
   Wert bleibt unangetastet (kein `setValueForSelection`-Call). Tests:
   `apps/web/src/lib/numberInput.test.ts` (9 Tests) + Browser-Verifikation:
   `X value before clear: "-2"`, `alert text: "Wert (leer) ist keine Zahl —
   leere Eingabe wird abgelehnt."`, `input value after empty+Enter: "-2"`
   (0-Koerzierung weg), nach erneuter Auswahl weiterhin `"-2"`,
   gueltiger Wert `42.5` committet weiterhin korrekt.

3. **Gefuehrter Animations-Assistent (Mission 2, Abschnitt 7) — real implementiert.**
   Route `/assistant`, in `AppShell` als `Assistent` verlinkt:
   `apps/web/src/components/AnimatorAssistant.tsx` + `apps/web/src/lib/assistantGen.ts`.
   Alle 11 Generatortypen: `brautning|bobbing|nodding|headshake|waving|
   trembling|blink|idle|secondary|symmetric|stagger` (exakte Kern-Exporte aus
   `packages/animation-core/src/generators.ts`). Live-Pose via `evaluateAt`
   (`ClipPosePanel`, Scrub + Abspielen). Koerperteil-Auswahl aus den realen
   Bone-Namen (`mood-animations.json`). Generierter Clip wird ueber
   `?clip=<uuid>` an die bestehende Editor-Session uebergeben. Browser-
   Verifikation: Navi `Assistent` -> `/assistant` -> `Animation im Editor
   erzeugen` -> `/editor?clip=4d1cfbb4-e12c-45cf-8e66-4c3c117415d7`, Editor-
   Badge `once | 2,000 s | 429 Keyframes`, 429 echte Keyframe-Marker sichtbar
   (editierbar, ex- und importierbar wie jeder handgemachte Clip). Verify-Lauf:
   `TASK3 RESULT: PASS`.

4. **GitHub-Pages-Subpath (Mission 2, Abschnitt 12) — geprueft+fix, autom. Check.**
   `vite.config.ts` bekommt `base: PUBLIC_BASE_PATH` (default `/`,
   Pages-Build `PUBLIC_BASE_PATH=/figura/moodlab/`); `src/main.tsx` leitet das
   Router-Basename daraus ab. Echter automatisierter Check:
   `node scripts/validate-pages-subpath.mjs` baut mit echtem BASE und prueft
   echte Artefakte (Base-Referenzen in `index.html`, existierende Assets,
   BASE_URL im Bundle). Lauf: `PASS Alle 3 Asset-Pfade in index.html sind
   base-relativ (/figura/moodlab/)`, `PASS Alle referenzierten Assets
   existieren...`, `PASS Bundle enthaelt BASE_URL /figura/moodlab/
   (BrowserRouter-basename wirksam)`, `PASS index.html referenziert mind.
   ein JS- und ein CSS-Asset`, `OK - Subpath-Deploy /figura/moodlab/ ist
   real kompatibel.`

### Test/Build-Stand nach Wave 5 (echte Laeufe, Ende der Welle)

- `pnpm build` (Repo-Root, EXIT 0): `dist/assets/index-BRgepWxy.js
  987.34 kB | gzip: 165.33 kB`, `vendor-Ly2zRrmZ.js 51.55 kB | gzip: 18.17 kB`,
  `index-jSWMsZnE.css 25.56 kB | gzip: 5.22 kB`, `✓ built in 773ms`.
- `pnpm test` (Repo-Root, EXIT 0): `62+16+21+53+163 = 315/315` ueber 5 Pakete
  (Basis 278 + 37 neue Tests: `numberInput` 9, `timelineGeometry` 6,
  `assistantGen` 22). Kein voriger Test verloren/geaendert.
- `pnpm audit`: 3x moderate (`css-what` ueber `apps/docs > astro > svgo`) —
  reine Dev-/Docs-Toolchain der Astro-Seite, keinem Runtime- oder Web-Bundle
  zugeordnet; bewusst NICHT durch Lockfile-Churn behoben (Auftrag: keine
  neuen Abhaengigkeiten/Lockfile-Regeneration).

### Offen / ehrliche Grenzen

- Automatisierte Unit-/Regressionstests decken Logik und Geometrie ab;
  die vollstaendige Browser-Kette (Scrub vor/nach Play, Assistenten-Fluss,
  Subpath-Assets) laeuft real ueber `wave5-verify-all.mjs` (Protokoll im
  Run-Output oben dokumentiert), aber nicht im `tests/e2e`-Playwright-Ordner
  (ausserhalb meiner editierbaren Scopes; dort nichts angefasst).
- `tests/e2e/specs/scenario-g.spec.ts` (G4b) bleibt unveraendert und im
  `test.fail()`-Zustand aus Wave 4; erwartetes Verhalten entspricht jetzt
  genau dem Fix (Wert bleibt erhalten, `ist keine Zahl`-Alert erscheint) —
  die `test.fail`-Markierung dort wurde aber nicht angehoben (Scope-grenze).

---

## Wave 6 — Docs-Finalisierung + Lizenz-Review (2026-12-17, append-only)

Eigenes, ehrlich abgegrenztes Abschnitts-Append — nichts aus Wave 1-5 geloescht.
Aufgabenbereich dieser Welle war AUSSCHLIESSLICH Dokumentation (docs/Tree +
Root-README) plus Recherche; KEIN Code, KEINE Tests, KEINE Benchmarks geaendert,
kein Merge, kein Deploy.

### Durchgefuehrte Arbeiten
1. **Lizenz-/Nutzungsrechte-Review (Task A)** in `docs/REVIEW_FINDINGS.md`
   (Wave-6-Abschnitt): Herkunft von Modell/Texturen/Animationen aus dem privaten
   Avatar-Kontext belegt, 21 Clips real gezaehlt (`apps/web/src/data/mood-animations.json`),
   betroffene Dateien konkret benannt (u.a. `index.html` mit 52 Base64-PNG-
   Texturen, `packages/figura-format/data/source-model.json` mit 340 Elementen/
   51 Texturen/36 Animationen), Rechtezustand UNGEKLAERT ohne jede Freigabe-
   behauptung. Ergebnis: Release-Gate gesperrt bis schriftliche Freigaben.
2. **Dokumentations-Genauigkeitspass (Task B)**: Nachtraege in
   `docs/KNOWN_ISSUES.md` (Audit-Stand korrigiert, Lizenz-Hinweis), `docs/RELEASE_CHECKLIST.md`
   (Evidenz-Status je DoD-Punkt), `docs/ACCEPTANCE_TESTS.md` (Szenarien A-H mit
   echten Beweisen), `docs/REVIEW_FINDINGS.md`, `docs/ARCHITECTURE.md`
   (Asset-/Lizenz-Schicht), `docs/PERFORMANCE.md` (echte Benchmark-Zahlen),
   Root-`README.md` (Status/Lizenz-Ergaenzung) — jeweils append-only.
3. **Finaler Release-Bericht (Task C)**: neue Datei `docs/FINAL_RELEASE_REPORT.md`
   mit den geforderten Abschnitten in der vorgegebenen Reihenfolge.

### Reale Verifikationen dieser Welle (eigene Laeufe, 2026-12-17)
- `pnpm -r test` (EXIT 0): 62+16+21+53+163 = **315/315** ueber 5 Pakete
  (animation-core 62/6, figura-format 16/1, renderer 21/3, mcp-server 53/6,
  apps/web 163/11) — identisch zum CI-Stand auf `48187a6`.
- `pnpm audit --audit-level high` (EXIT 0): "3 vulnerabilities found,
  Severity: 3 moderate" (css-what, ausschliesslich apps/docs-Astro-Toolchain);
  High/Critical = 0. Die KNOWN_ISSUES-Zeile "1 high + 2 critical" ist damit
  tatsaechlich veraltet (zod ^4.6.7 / vitest ^4.1.12 stehen in `apps/web/package.json`).
- `gh run view 50005463950`: conclusion `success`, headSha
  `48187a690cf35cff9c5e2606e92b3b3d45f96f49` (gleichzeitig als "erfolgreicher
  CI-Link" im Bericht verankert); `gh pr view 1`: PR #1 offen auf
  `feat/moodlab-studio`.
- **Preview-Startbefehle real ausgefuehrt:** `pnpm --filter web preview --port 4173`
  gegen das gebaute `apps/web/dist` gestartet — `GET /` lieferte HTTP 200
  (HTML mit `lang="de"`, Titel "MoodLab — Figura Animation Studio", 1.326 B),
  `GET /assets/index-CnywciT6.js` HTTP 200 (987.357 B). Danach Server beendet.
- E2E-Lauf dieser Welle bewusst NICHT gestartet (Test-Bereich liegt in der
  parallelen Arbeitswelle); zitiert werden die on-disk vorliegenden echten
  Laufnachweise (`tests/e2e/test-results/.last-run.json` + Artefakte +
  `tests/e2e/README.md`-Status 18 passed / 2 skipped / 2 `test.fail`).

### Ehrliche Reste dieser Welle
- `docs/screenshots/` existiert weiterhin nicht (Screenshot-Aufnahme laeuft
  parallelen Scope); im Bericht als "nicht verfuegbar" gefuehrt, keine
  Dateinamen erfunden.
- Benchmark-Datei `benchmarks/results/benchmark-2026-12-16T23-59-29-156Z.json`
  stammt aus dem Wave-4/5-Zeitfenster VOR dem REV-016-Fix; so im Bericht
  eingeordnet.
- Ungeaenderte Altbestaende: G4b/D2-`test.fail`-Marker (Scope paralleler Welle),
  C2 nicht nachgelaufen, H4 Blockbench-Pruefung blockiert, Lizenz-Gate offen.
