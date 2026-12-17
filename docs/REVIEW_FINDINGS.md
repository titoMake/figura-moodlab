# Review-Befunde (Mission 2, Stand: wird laufend gepflegt)

Statusleiste je Befund: Offen / In Bearbeitung / Implementiert / Getestet / Unabhaengig geprueft / Blockiert.

| ID | Problem | Betroffene Dateien | Verantwortlich | Status |
|----|---------|---------------------|----------------|--------|
| BLOCKER 01 | 3 moderate + 1 high + 2 critical Advisories (zod@3, vitest@3-tinypool, ausschliesslich apps/web), CI faellt auf audit-Schritt durch | apps/web/package.json, apps/web/src/** (typkompatibilitaet), pnpm-lock.yaml | Security-Agent | Getestet (zod@4.6.7, vitest@4.1.12; GHSA-mrhx-c7xc-m3w5, GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr + 3 vitest-moderates gefixt; `pnpm audit --audit-level high` = "No known vulnerabilities found"; 85/85 Tests gruen, tinypool komplett aus pnpm-lock.yaml verschwunden) |
| BLOCKER 02 | Kein echter gemeinsamer Animation Core; mcp-server hat Referenzimplementierungen mit stillen Fallbacks, web nutzt Daten-Duplikat statt workspace-dependency | packages/mcp-server/src/bridge.ts, packages/mcp-server/src/core/*, packages/mcp-server/package.json, apps/web/package.json | Architektur-Agent (nach BLOCKER 01, wegen geteiltem pnpm-lock) | Implementiert + getestet (Fallbacks geloescht, statische workspace:*-Imports auf @moodlab/animation-core/@moodlab/figura-format; fehlendes Paket = harter Startfehler; Edit-/Prozedural-Logik + gemeinsames .moodlab.json-Schema schemaVersion 1 in animation-core; web: poseEvaluation/evaluateAt statt eigener Logik, PosePreview gemountet; Paritaet via packages/mcp-server/test/shared-core-e2e.test.ts bewiesen). Offene Reste ehrlich in README „Grenzen und offene Punkte": kein Viewport-Rendering der Pose, kein Editor-UI fuer Bearbeitung, Undo/Redo ungenutzt. |
| BLOCKER 03 | Editor ist bisher nur Keyframe-Inspktor, keine reale Erstellung/Bearbeitung | apps/web/src/routes/EditorPage.tsx | Editor-Agent (Welle 2) |
| BLOCKER 04 | 3D-Viewport fehlt komplett; bisheriger funktionierender Viewer (index.html/moodlab-moods.html) nicht migriert | packages/renderer (neu), docs/PROGRESS.md, docs/REVIEW_FINDINGS.md | 3D-Agent (Welle 2) | Implementiert + getestet (Neues workspace-Paket `@moodlab/renderer` als Migration des verifizierten Standalone-Viewers moodlab_gen.py/moodlab-moods.html: Orbit-Kamera mit Drag-Rotation + Scrollrad-Zoom, Play/Seek/Live-Blenden aller 36 realen Animationen, 164 Gruppen/340 Elemente inkl. Cube-Quads + Mesh-Pivot-Backen + Pixel-Texturen, Raycast-Auswahl mit Box-Outline-Highlight, Sichtbarkeits-Toggles. KONSUMIERT parseBbmodel (@moodlab/figura-format) und evaluateAt (@moodlab/animation-core) ohne eigene Animations-Logik; framework-agnostisch, kein React. 21/21 Tests gegen das echte Modell mit ungemocktem Three.js; Gesamtlauf `pnpm -r build && pnpm -r test` real gruen (198/198). Ehrliche Grenze: WebGL-Rasterisierung + Textur-Bild-Loading + Pointer-Ereignisse sind Browser-only, "unit-testlich geprueft, Browser-Rendering manuell/Nachtest offen" — Details in packages/renderer/README.md. apps/web-Viewport-Anbindung bewusst nicht angeruehrt (paralleler Editor-Agent, BLOCKER 03).). |

Ergaenzend:
| ITEM | Inhalt | Status |
| PROJECT-MGMT | Vollstaendige Projektverwaltung (export/import von Modell+Textur+Animation) bisher nur Metadaten-Store | Implementiert + getestet (Welle 3): `apps/web/src/lib/projectStore.ts` — vollstaendige `.moodlab.json`-Dokumente (Modellrohdaten + eingebettete Textur-Data-URLs + Animationen) in IndexedDB (`createIndexedDbBackend`) bzw. In-Memory-Backend fuer Tests; automatische Speicherung (Debounce), Wiederherstellung nach Store-Neuaufbau (= Browser-Neustart-Pfad), Import/Export/Duplizieren/Umbenennen/Loeschen mit Namensbestaetigung + Wiederherstellungs-Snapshots; localStorage nur fuer kleine Einstellungen (8-kB-Harte) + winzige Legacy-Metadatenliste der noch nicht migrierten Routen. 16/16 Tests in `projectStore.test.ts`, inkl. echtem Zwei-Lesepfade-Test gegen `scripts/project-read-smoke.mjs`. Offene Grenzen: siehe PROGRESS.md Welle-3-Abschnitt. |
| DOWNLOADS | Echte .bbmodel-Downloads fehlen, nur eigens .animation.json | Implementiert + getestet (Welle 3): `apps/web/src/lib/download.ts` — vollstaendige `.bbmodel` mit integrierten Animationen (getesteter `serializeBbmodel`-Serializer), einzelne Animationsdatei im echten `.bbmodel`-`animations[]`-Format (Roundtrip ueber `toClip`), Figura-Avatar-Paket als echtes ZIP (`avatar.json`/`avatar.bbmodel`/`moodlab_control.lua`/`animations/*.anim.json`/`manifest.json`, mit CRC32 + von python zipfile/unzip real nachgeprueft), Lua-Steuerung mit ausschliesslich linearer Interpolation (sichtbar dokumentiert), Kategorie- und Gesamtbibliotheks-Archiv. Exportvalidierung laeuft durch den vorhandenen `validateExport` (ok, 0 Fehler) inkl, Roundtrip-Pruefungen zu UUIDs/Hierarchie/Pivots/Koordinaten/Texturen/Animationseinstellungen/Interpolationsmodi. Offene Grenzen: siehe PROGRESS.md Welle-3-Abschnitt. |
| ASSISTENT | 11 Generatoren existieren als Core-Modul, nicht als UI-Assistent eingebunden | Offen (Welle 3) |
| MCP-SECURITY | Validierung verschachtelter Projektdaten oberflaechlich, atomare/symlink-sichere Schreibvorgaenge nicht geprueft | Offen (Welle 3) |
| DOCS-SITE | Markdown vorhanden, aber keine gebaute durchsuchbare Web-Doku | Offen (Welle 3/4) |
| E2E-TESTS | Nur Unit-Tests vorhanden, Szenarien A-H aus Mission 2 nicht abgedeckt | Offen (Welle 4) |
| PERF-MESSUNG | Keine realen Browser-Benchmarks dokumentiert | Offen (Welle 4) |

## Welle 3 Nachtrag (Mission 2, Abschnitte 4+5) — reale Restpunkte und offene Grenzen

| ID | Problem | Betroffene Dateien | Verantwortlich | Status |
|----|---------|---------------------|----------------|--------|
| W3-PERSIST-1 | IndexedDB-Adapter ist real implementiert, im Testlauf jedoch ueber den In-Memory-Backend belegt; ein echter Browser-Neustart (Tab/Prozess) wurde nicht von Hand nachvollzogen | apps/web/src/lib/projectStore.ts (`createIndexedDbBackend`), apps/web/src/lib/projectStore.test.ts | Persistenz-Agent (Welle 3) | Getestet (strukturell ueber Store-Neuaufbau ueber gleichem Persistent-Speicher); Browser-E2E (Playwright/realer Neustart) offen |
| W3-PERSIST-2 | Routen (HomePage/EditorPage/ImportPage) nutzen weiter die Legacy-Metadatenliste in localStorage statt des neuen ProjectStore — bewusst nicht angefasst, da Routen im Besitz der UI-Welle | apps/web/src/routes/** (nicht geaendert), apps/web/src/lib/projectStore.ts (Legacy-API kompatibel gehalten) | UI-Welle | Offen (nach UI-Migration kann die Legacy-Liste entfallen) |
| W3-DL-1 | generierte Lua-Steuerung wurde nie in einer echten Figura-Instanz ausgefuehrt; nur lineare Interpolation, catmullrom genaehert, Rotationen ohne Kuerzestwinkel-Logik (sichtbar in jeder exportierten Datei dokumentiert) | apps/web/src/lib/download.ts (`buildFiguraLuaControl`) | Download-Agent (Welle 3) | Implementiert + getestet (Inhalt/Struktur), Figura-Live-Test offen |
| W3-DL-2 | Figura-Avatar-Paket: `avatar.json` bewusst ohne `"version"` (bedeutet laut Figura-Wiki eine Mindest-Figura-Version, die nicht behauptet wird), Paketgroesse ~2.5 MB uebersteigt die im (deprecateden) Wiki genannte 100-kb-Grenze vor dem Figura-Upload zu pruefen | apps/web/src/lib/download.ts (`buildFiguraAvatarPackage`) | Download-Agent (Welle 3) | Implementiert + getestet (ZIP real, python zipfile/unzip ok); Figura-Wardrobe-Aufnahme offen |
| W3-DL-3 | ZIP-Writer nutzt STORE ohne Kompression (bewusst ohne neue Dependencies); groessere Downloads als mit Deflate | apps/web/src/lib/download.ts (`createZip`) | Download-Agent (Welle 3) | Bewusste Grenze, dokumentiert |

## Mission 2, Abschnitt 8 — MCP-SECURITY (Welle 3, MCP-Security-Agent): Implementiert + Getestet

Ergaenzung zum Zeilen-Eintrag `MCP-SECURITY` (Zeile bleibt unveraendert; Status
hier: **Implementiert + Getestet**, Verifikation unten ehrlich aufgeschluesselt).

### A. Verschachtelte Validierung (packages/mcp-server/src/store.ts)
- `validateProjectDeep` laeuft vor JEDEM Schreiben (saveProject) und als
  Defense-in-depth auch beim Laden (loadProject); aufbauend auf dem gemeinsamen
  Schema (parseMoodLabProject, schemaVersion 1) plus validateClip des Shared
  Core. Geprueft: endliche Zahlen ueber den GESAMTEN Baum inkl. modelRef.raw
  (iterativ, Tiefe max. 256), Keyframe-Zeitfenster [0, Clip-Laenge], endliche
  Werte mit striktem Absolut-Maximum (+/-1e6), Datenpunkt-Anzahl (1..4),
  Farbmarker, Animator-Daten (type/flags/Bezeichner), ID-Format/Laenge und
  Eindeutigkeit (Clip-UUIDs + Animationsnamen projektweit, Keyframe-UUIDs pro
  Clip, Bone-/Element-UUIDs), Referenzen (Animator-Schluessel -> Bones,
  bone.parent -> Bones), strenge Maxima (500 Animationen, 2000 Animatoren/Clip,
  5000 Keyframes/Animator, 20000 Keyframes/Clip, 200000 gesamt, 10000 Bones,
  50000 Elemente, Feldlaengen, Dokument 32 MiB, Zeile 16 MiB).
- Regeln realitaetsnah abgeglichen gegen das ECHTE Modell
  (packages/figura-format/data/source-model.json: 36 Animationen, 1042
  Keyframes, 164 Bones, 340 Elemente) — Sonderfaelle, die echte Daten sonst
  unnoetig blockieren wuerden, sind dokumentierte Warnungen statt Fehler:
  * Keyframe-UUID-Eindeutigkeit pro CLIP statt projektweit: das reale Modell
    enthaelt 42 Keyframe-UUIDs, die sich NUR ueber Clips hinweg doppeln.
  * Slot-Duplikate (Bone/Channel/Zeit) bleiben Warnung (1 Vorkommen im realen
    Modell; validateClip-'duplicate-time'-Semantik).
  * Clip-Laenge 0 ist beim Schreiben Warnung (4 reale Clips; Schema zulaessig),
    validate_animation meldet sie weiterhin als Fehler — Verzug ist dokumentiert.

### B. Pfadsicherheit (packages/mcp-server/src/security.ts)
- Strukturierte Fehler (`PathSecurityError.code` + `[CODE]`-Message):
  PATH_EMPTY/PATH_TOO_LONG/PATH_NULLBYTE/PATH_CONTROL_CHAR/PATH_TRAVERSAL/
  OUTSIDE_ROOT/PATH_UNRESOLVABLE/SYMLINK_IN_PATH/NOT_FOUND.
- Pfadlaenge hart auf 1024 Bytes limitiert, Steuerzeichen abgewiesen.
- `guardWriteTarget` (NEU) direkt vor rename(2): Schreibziel darf (auch als
  haengender) Symlink gar keine Nicht-Datei sein (lstat, nicht existsSync),
  Zielverzeichnis realpath-erneut gegen die Wurzeln geprueft.

### C. Atomare Schreibvorgaenge (store.ts)
- tmp-Datei mit unvorhersehbarem Zufallsnamen, `O_EXCL` (wx, 0600), fsync,
  rename(2), danach best-effort Verzeichnis-fsync; tmp wird bei jedem Fehler
  aufgeraeumt (keine tmp-Reste, getestet).
- Blindes Ueberschreiben wird verweigert ([FILE_EXISTS]), explizites
  Ueberschreiben nur mit `overwrite: true` (saveProject: Projektdateien;
  export_bbmodel: streng).
- Strukturierte ProjectError-Codes: JSON_PARSE/SCHEMA_INVALID/
  NON_FINITE_NUMBER/NON_JSON_VALUE/OVER_LIMIT/BAD_ID/DUPLICATE_ID/
  BAD_REFERENCE/BAD_KEYFRAME/TOO_LARGE/LINE_TOO_LONG/FILE_EXISTS/READ_ERROR/
  WRITE_FAILED; ueber den MCP-Transport als `ERROR: [CODE] message` sichtbar.

### D. Realer 15-Schritt-MCP-Workflow (packages/mcp-server/test/mcp-workflow15.e2e.test.ts)
Echter stdio-Start des gebauten Servers (dist/index.js) mit dem echten
MCP-SDK-Client, echte Dateien, ECHTES Modell (source-model.json unveraendert
kopiert, geparst vom echten @moodlab/figura-format). 15/15 Schritte gruen:
1 create_project, 2 import_model (164 Bones/340 Elemente/36 reale Animationen),
3 Hierarchie (Elternkette Head->Nack->...->Root real aufgeloest),
4 create_animation, 5 add_keyframe x2, 6 generate_procedural_animation,
7 evaluate_animation, 8 validate_animation (Erfolgsmeldung + reales Fehlerbild
der 4 Laenge-0-Clips exakt), 9 save_project-Roundtrip, 10 export_bbmodel (echte
Datei, 38 Animationen), 11 Reimport des Exports in Projekt 2,
12 Datenvergleich Web-Konsument (apps/web readProjectDocument/classifyProject/
poseAtTime gegen MCP-Auswertung identisch), 13 Posen-Rundlauf identisch,
14 Persistenz, 15 Sicherheits-Regressionschecks ueber den Transport
([OUTSIDE_ROOT], [PATH_TRAVERSAL], Symlink-Escape, [FILE_EXISTS],
[SCHEMA_INVALID]+[BAD_REFERENCE], Keyframe-Zeit als String abgewiesen).
Dazu test/store-security-deep.test.ts (21 echte Dateisystem-/Objekttests) und
das erweiterte scripts/smoke.mjs (Lauf endet real mit `SMOKE OK`).

### E. Real ausgefuehrte Befehle (rohe letzte Zeilen, nicht erfunden)
- `pnpm -r build` -> letzte Zeile: `apps/web build: Done` (EXIT 0).
- `pnpm -r test` (Abschlusslauf) -> letzte Zeile: `apps/web test: Done`,
  EXIT 0, **278/278 Tests gruen ueber 5 Pakete**: animation-core 62/62,
  figura-format 16/16, renderer 21/21, mcp-server 53/53, apps/web 126/126
  (Rohzeilen im Lauf: `packages/mcp-server test:       Tests  53 passed (53)`,
  `apps/web test:       Tests  126 passed (126)`).
  Ein ZWISCHENLAEUF um 00:27 zeigte `apps/web test:       Tests  6 failed | 120 passed (126)`
  (EXIT 1) — fremde, parallele Download-/ZIP-Arbeit einer anderen Welle in
  apps/web/src/lib/download.ts; vor dem Abschlusslauf durch die andere Welle
  behoben und im Abschlusslauf real gruen.
- `node packages/mcp-server/scripts/smoke.mjs` -> letzte Zeile: `SMOKE OK`.
- Testwachstum mcp-server: 17 -> 53 (4 Dateien -> 6 Dateien).

### F. Ehrliche Grenzen / offene Punkte dieses Laufs
1. TOCTOU-Restfenster zwischen `guardWriteTarget` und rename(2): node:fs bietet
   kein openat/O_NOFOLLOW; abgemildert durch O_EXCL-tmp, fsync und frische
   realpath/lstat-Pruefung, aber nicht auf null reduziert.
2. `overwrite: true` fuer export_bbmodel ist nur in-process nutzbar; die
   MCP-Transport-Schema-Registrierung (server.ts) liegt ausserhalb meiner
   erlaubten Dateien und exposes das Flag nicht — ueber den Transport also:
   andere Datei waehlen oder loeschen. (server.ts bewusst NICHT angefasst.)
3. Mehrfaches Spiegeln EINES Quell-Bones auf mehrere Ziele in einem Clip
   erzeugt doppelte Keyframe-UUIDs (`<uuid>-mirror`) und wird seit der Haertung
   beim naechsten Schreiben mit [DUPLICATE_ID] abgewiesen (vorher: still
   mehrdeutige IDs). Nischenfall, im Testdeck nicht vorkommend.
4. Web-Schritt 12 vergleicht ueber die ECHTEN apps/web-Funktionen auf
   Datei-Ebene; das oeffnen der Web-Oberflaeche im echten Browser ist NICHT
   Teil des Laufs (manueller Nachtest offen, Welle 4).
5. Ein Zwischenlauf `pnpm -r test` (00:27) war NICHT vollstaendig gruen: die
   6 Fehler lagen ausschliesslich in apps/web (parallele Download-/ZIP-Arbeit
   einer anderen Welle in apps/web/src/lib/download.ts). Im Abschlusslauf nach
   deren Behandlung: `pnpm -r test` EXIT 0, 278/278 gruen ueber 5 Pakete.
   Alle Pakete MEINES Zuständigkeitsbereichs waren in jedem Lauf gruen
   (mcp-server 53/53).
6. Zeilenlimit 16 MiB ist grosszuegig (eingebettete base64-Texturen); die
   wirksame Grenze ist die Dokumentgroesse 32 MiB.
7. macOS-Pfadalias /var -> /private/var: Werkzeuge liefern realpath-Absolutpfade.

## Wave 4 – Doku-Website (Zustaendigkeit: ausschliesslich apps/docs)

1. Quellen bleiben unveraendert reines Markdown unter `apps/docs/docs/`;
   `apps/docs/scripts/sync-content.mjs` erzeugt daraus das Starlight-Content-
   Verzeichnis `src/content/docs/` (generiert, mit Frontmatter aus H1/erstem
   Absatz). Aus Gruenden der Ausgabe-Aufloesung werden interne `foo.md`-Links
   beim Sync in Root-absolute Site-URLs (`/user/editor/`) umgeschrieben —
   relative Links loesen in Seiten mit trailing slash sonst auf falsche Pfade.
2. Navigation: Sidebar in `apps/docs/astro.config.mjs` folgt der Lese-
   reihenfolge aus `docs/index.md`; `agents/repo-rules.md` (im index.md nicht
   gelistet) ist als zusaetzlicher Eintrag aufgenommen. Keine tote Seite.
3. Ausnahme-Link: `developer/architecture.md` verweist ausserhalb des
   Doku-Baums nach `../../../../docs/ARCHITECTURE.md` (Repo-Root, andere
   Welle). Damit die Navigation nicht endet, generiert der Build daraus die
   Referenzseite `/reference/repo-architecture/` (ARCHITECTURE.md wird dabei
   NUR gelesen, nie geschrieben). Inhaltlich unveraendert.
4. Suchindex (Pagefind) indexiert 18 von 19 HTML-Dateien (`404.html` korrekt
   ausgenommen). Schnipsel-Treffer reichen bis Ancherebene
   (`/user/timeline/#validierung`), im echten Browser geprueft.
5. Bekannte Grenzen dieser Welle (ehrlich):
   - Sitemap wird uebersprungen (`[WARN] [@astrojs/sitemap] The Sitemap
     integration requires the \`site\` astro.config option. Skipping.`) — es
     gibt keine echte Deploy-URL fuer die Doku-Site; `site` wurde NICHT mit
     einer Fantasie-Domain belegt.
   - Starlight-Chrome-Strings (Theme-Select-Labels, Suchmodal-Tastenkuerzel-
     Beschriftung) bleiben englisch, obwohl die Seiten `lang=de` tragen. Die
     Inhalte selbst sind durchgaengig deutsch.
   - In-Ast-`Uebersicht`-Sidebar-Eintrag zeigt auf `/`; ein eigener
     „Start“-Knoten fehlt damit (bewusst, die Startseite IST der Ueberblick).
   - Kopier-Button-Chrome („In Zwischenablage kopieren“/„Kopiert!“) kommt von
     Expressive Code und ist im Headless-Test ueber navigator.clipboard
     verifiziert; im Desktop-Browser verhaelt er sich identisch (Framework-
     eigener Code, nicht selbstgeschrieben).


--- 

## Wave 5 — titoMake (Bugfix-Findings REV-016/REV-017 + Assistent + Pages)

### REV-016 (Timeline-Scrub-Freeze) — Finalbefund

Vorher (runtime): `scrollFraction 0.3 -> playhead left: 125px` (starr),
`0.5/0.7/0.9 -> 125px` (immer am Clip-Ende); nach Play/Pause 0/10 Scrubs.
Nachher (gleicher Clip `glareenergy2`, `innerStyleWidth` KEIN Floor-Fehler
mehr): `frac=0.3/0.5/0.7/0.9 -> playhead=241.8/401/560.2/719.4px`,
Zeit `0,188/0,433/0,678/0,924 s` (vorher unerreichbar rechts von ~15%).
PRE == POST Play/Pause, `spread=478px expected≈478px -> PASS`.

Ursache (Tier-1 bewiesen): `min-width:100%` der Breite (CSS) ohne passende
Pixel-Zeitskala im `clip.length * zoom`-Bereich, dazu ungeklaelter
`Math.max(..., 240)`-Floor in `AnimationEditor.tsx`. KEIN Play/Pause-Reset-
Bug: `wave5-probe2-rev016.mjs` (frische Koordinaten) bewies identische
Scrub-Werte vor und nach Space-Space-Play/Pause. Fix, Kern der Aenderung:
`effectiveTimelineScale`/`trackXToTime`/`timeToTrackX` in
`apps/web/src/lib/timelineGeometry.ts` mit gemessener Lane-Offset-Verankerung
(`ResizeObserver`), atomar fuer Rallyline, Ticks, Marker und Scrub.

### REV-017 (Zahlen-Koerzierung auf 0) — Finalbefund

Vorher (runtime): `commitAxis(Number(''))` -> `setValueForSelection('x', 0)`,
Keyframe-Wert auf 0 gesetzt, ohne Fehlerhinweis; `fill('')` nach `1e999`
(boolean nur: `Number('')===0`). Jetzt: `apps/web/src/lib/numberInput.ts`
(`parseKeyframeNumber`) — leere Eingabe `Wert (leer) ist keine Zahl`,
nicht endlicher Wert (`1e999` ueber `toFiniteValue`) abgelehnt, ueber Ausser-
halb-Limit (±1e6 fuer Koerperpositionen) abgelehnt. Nachher (Browser):
`alert text: "Wert (leer) ist keine Zahl — leere Eingabe wird abgelehnt."`,
`input value after empty+Enter: "-2"` (Wert bleibt exakt erhalten, keine
0-Koerzierung), Re-Select des selben Keyframes: `"-2"`, gueltiger Wert
`42.5` committet weiterhin. Unit-Tests: `apps/web/src/lib/numberInput.test.ts`.

### Neue Artefakte (dieser Welle) — Katalog

- `apps/web/src/lib/timelineGeometry.ts` + `.test.ts` (6 Tests)
- `apps/web/src/lib/numberInput.ts` + `.test.ts` (9 Tests)
- `apps/web/src/lib/assistantGen.ts` + `.test.ts` (22 Tests)
- `apps/web/src/components/AnimatorAssistant.tsx` (Route `/assistant`)
- `apps/web/vite.config.ts` (`PUBLIC_BASE_PATH`-Bridge), `apps/web/src/main.tsx`
  (Router-Basename aus `BASE_URL`), `scripts/validate-pages-subpath.mjs`
- Geaendert: `apps/web/src/components/AnimationEditor.tsx` (Fit-Skala +
  Atom-Mapping + `commitAxis`/`commitTime`-Validierung), `apps/web/src/App.tsx`
  (Assistent-Route), `apps/web/src/components/AppShell.tsx` (NAVI-Eintrag),
  `apps/web/src/routes/EditorPage.tsx` (`?clip=`-Uebergabe),CSS/
  `styles/components.css` (Assistent-Layout).

### Sonstiges

- `pnpm audit`: 3 moderate (`css-what` ueber `apps/docs>astro>svgo`) — kein
  Runtime-Pfad des Web- oder MCP-Produkts betroffen, hier bewusst unbehandelt.
- `tests/e2e` wurde aus Scope-Gruenden NICHT angefasst; die dortige `G4b`-
  Markierung `test.fail()` bleibt unveraendert, obwohl das dokumentierte
  Verhalten jetzt produziert wird (Erwartung dort deckt sich mit dem Fix).

---

## Wave 6 — Lizenz-/Nutzungsrechte-Review der Daten-Assets (2026-12-17, append-only)

Auftragsgemaess ehrliche Faktensammlung zu Herkunft und Vertriebsrechten von
Modell-, Textur- und Animationsdateien. KEINE Rechtsberatung, KEINE Freigabe —
der Zustand wird unten exakt als ungeklaert gefuehrt.

### Herkunft (belegt durch reale Repo-Dokumente)
- Root-`README.md` (Zeilen 1-9): die Mood-Animationen sind fuer "Justins
  Figura-Avatar" erstellt, "im Stil seiner Wut-Animationen (`Madbase`/`glaremad`)";
  die Quelldateien (Animationen, Generator, Doku) liegen im Branch
  `docs/mood-animationen` von `justintime2k/Justins-wundertuetuet` — privates
  Repository, privater Avatar-Kontext.
- `docs/RELEASE_CHECKLIST.md` (Zeile 16, fruehere Welle): "Rechteklarung: Daten
  stammen aus privatem Avatar-Kontext, nicht zur Weiterveroeffentlichung ohne
  Freigabe".
- Die Repo-`LICENSE` ist MIT, (c) 2026 titoMake / MoodLab contributors. Ihr
  Wortlaut betraf "the Software and associated documentation files" der
  Lizenzgeber — er begruendet KEINE Rechte an Daten eines Dritten (Avatar-Modell,
  Texturen, Animationsdaten aus dem privaten Kontext).

### Konkret betroffene Assets (real geprueft/gezaehlt)
1. `index.html` (Repo-Root, 1.917.479 Bytes): eingebettetes Avatar-Modell mit
   52 als `data:image/png;base64` eingebetteten Texturen (geprueft per
   Vorkommenszaehlung im Dokument). Der Standalone-Viewer verteilt damit
   Modellgeometrie + Textur-Set.
2. `packages/figura-format/data/source-model.json` (1.282.455 Bytes): reales
   Quellmodell aus dem Avatar-Kontext — 340 Elemente, 51 Textureintraege,
   36 Animationen (Struktur-Daten per Parser geprueft). Eingabe der figura-format-
   Tests, des E2E-Szenarios H (Import 1,28 MB) und des Benchmarks
   (`import_source_model`, 61 ms).
3. `apps/web/src/data/mood-animations.json`: exakt 21 Clips (real gezaehlt:
   Fearbase/glarefear1/glarefear2, Tensebase/glaretense1/glaretense2,
   Happybase/glarehappy1/glarehappy2, Annoybase/glareannoy1/glareannoy2,
   Exhaustbase/glareexhaust1/glareexhaust2, Energybase/glareenergy1/glareenergy2,
   Madbase/glaremad1/glaremad2; Gruppe "mood"). Benennung und Bewegungsdaten
   leiten sich aus dem `Madbase`/`glaremad`-Kontext der Original-Wut-Animationen
   ab (README) — 21 = 18 Mood-Clips (6 Kategorien x 3) + 3 Wut-Clips; damit sind
   die Zahlen "18" (Root-README) und "21" (RELEASE_CHECKLIST) beides real,
   verschieden abgegrenzt.
4. `assets/preview-loop.webp`: Bewegtbild-Vorschau des Avatars — Ableitung, die
   Modell/Texturen sichtbar zeigt.
5. Nicht committed, aber Verteilungsrelevant fuer Exportpfade:
   `tests/e2e/artifacts/scenario-a-project.moodlab.json` (1.036.452 B),
   `scenario-b/h-edited-animation.json`, `scenario-d-project.moodlab.json` usw.
   enthalten eingebettete Modell-/Animationskopien (laut `tests/e2e/README.md`
   nie zu committen) — jede User-Funktion "Projekt exportieren" erzeugt solche
   Ableitungen ebenfalls.

### Rechtezustand
- **UNGEKLAERT / OFFEN.** Im Repo liegt KEINE Asset-Lizenz vor (kein LICENSE/COPYING
  fuer Daten, kein CC-Verweis, kein Urheber-Nachweis fuer Texturen), und es gibt
  KEIN Dokument einer schriftlichen Freigabe des Avatar-Inhabers (Justin /
  `justintime2k`). Die MIT-Lizenz des Repos deckt diese Daten nicht ab.
- Bereits real vorhandene Oeffentlichkeit: die Live-URL der Root-README
  (`https://titoMake.github.io/figura-moodlab/`) verteilt ueber den Pages-Deploy
  von `main` genau das `index.html` inkl. eingebetteter Texturen — also genau die
  "Weiterveroeffentlichung", die laut Checklisten-Notiz ohne Freigabe nicht
  erfolgen darf. Das ist ein reales, offenes Vertriebsrisiko, keine Hypothese.

### Konkret benoetigte Freigaben (bisher NICHT erteilt/nachgewiesen)
a. Schriftliche Veroeffentlichungs- und Vertriebserlaubnis des Avatar-Inhabers
   (Justin / `justintime2k`) fuer: Modellgeometrie, Textur-Set, die 21
   Animations-Clips inkl. der aus `Madbase`/`glaremad` abgeleiteten Motion- und
   Namensdaten.
b. Klaerung der Textur-Urheberschaft: falls der Avatar Dritttexturen enthaelt,
   Zustimmung dieser Rechteinhaber oder Ersatz der Texturen.
c. Festlegung der zulaessigen Daten-Lizenz (z.B. CC-BY mit Namensnennung) oder
   beschraenkte Nutzung ausschliesslich privat ohne Verteilung.
d. Ausdrueckliche Zustimmung zur oeffentlichen GitHub-Pages-Verteilung — oder
   vor Merge/Release Entfernen der eingebetteten Assets aus dem Deploy
   (bzw. Ersatz durch nicht-reale Testdaten, z.B. das vorhandene E2E-Fixture
   `tests/e2e/fixtures/avatar-demo.bbmodel.json`, 2.237 B, synthetisch).

### Nicht geklaert werden konnte (ehrlich)
- Ob der Avatar-Inhaber der bisherigen Veroeffentlichung stillschweigend oder
  muendlich zugestimmt hat — kein Nachweis im Repo.
- Ob saemtliche Texturen Originalarbeiten des Avatars sind.
- Rechtliche Einordnung der "im Stil von"-Ableitung der Wut-Animationen.

**Ergebnis: keine Freigabe erteilt, keine Freigabe nachgewiesen. Status bleibt
gesperrt bis (a)-(d) schriftlich vorliegen.** Die vollen Konsequenzen fuer den
Release-Prozess stehen in `docs/FINAL_RELEASE_REPORT.md`, Abschnitt 11.

### Weitere Dokumentations-Befunde dieser Welle (Genauigkeit)
- `docs/KNOWN_ISSUES.md` Zeilen 3-7 (Sicherheitsabschnitt) waren gegenueber dem
  heutigen Audit-Stand veraltet ("3 moderate + 1 high + 2 critical"); heutiger
  Live-Lauf: nur 3 moderate. Korrektur als Nachtrag dortselbst, Originaltext
  bleibt stehen (append-only Auftrag).
- Root-`README.md` Punkt 5 ("höchstens 128 Zeitpunkte") deckt sich laut
  INDEPENDENT_REVIEW REV-004 nicht mit dem Code (Limit 2000 in
  `packages/mcp-server/src`); die Grenzen-Liste der README ist insgesamt
  aelter als die Wave-3/5-Lieferungen (REV-005). Beides bleibt als Dokument-
  Pflege offen, nicht als Code-Befund (kein Code in dieser Welle angefasst).
