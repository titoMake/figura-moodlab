# Sicherheitsmodell (MCP-Server)

## Ziele

1. **Kein Zugriff außerhalb erlaubter Projektwurzeln** — auch nicht über
   `..`, absolute Pfade, Nullbytes oder Symlinks.
2. **Ehrliche Fehler** statt stilles Abschneiden: jede Verweigerung ist ein
   `ERROR:`-Result mit Klartext.
3. **Keine Secrets** in Logs, Doku, Tests; stdout gehört dem MCP-Transport.

## Umsetzung (`packages/mcp-server/src/security.ts`)

Jede Werkzeug-Laufzeitdateioperation läuft durch `resolveWithinRoots`:

| Angriff | Abwehr |
|---|---|
| `../../etc/passwd` | `..`-Segmente im Roh-Input sind prinzipiell verboten |
| Absoluter Pfad außerhalb | Realpath-Containment gegen die Wurzeln |
| Nullbyte im Pfad (`a\0b`) | direkte Ablehnung |
| Symlink aus der Wurzel hinaus | Ziel-Realpath muss wieder in der Wurzel liegen (inkl. noch nicht existierender Endsegmente) |
| `/var/…` ↔ `/private/var/…`-Aliase (macOS) | Vergleich ausschließlich über realpath-normalisierte Pfade |

Erlaubte Wurzeln kommen aus `MOODLAB_PROJECT_ROOTS` (mehrere via
`path.delimiter`); ohne Env-Variable gilt `<cwd>/moodlab-projects`.

## Verifizierbar (echte Tests, kein Blindflug)

- `test/security.test.ts` (7 Tests): u. a. echter Symlink-Escape test — ein
  in der Wurzel angelegter Link auf eine Datei außerhalb wird abgewiesen;
  `..`-Traversierung wird abgewiesen; Nullbyte wird abgewiesen.
- `test/mcp-stdio.test.ts`: `get_project` mit `/etc/passwd` meldet über den
  echten MCP-Transport `isError: true`.
- `scripts/smoke.mjs` zeigt dieselbe Verweigerung in der Praxis.

## Weitere Regeln

- Schreiben nur in Projektwurzeln (`atomicWrite` mit tmp+rename), keine
  Löschwerkzeuge — der Server kann nichts kaputt machen, was er nicht
  angelegt/schreiben darf.
- `import_model` liest ausschließlich `.bbmodel`-JSON (Schema-Validierung
  durch `FiguraFormatScope.parseBbmodel`); defekte Dateien werden abgewiesen.
- Der Server hat keine Netzwerk-Tools und keine Shell-Ausführung; sein
  Angriffsfläche = Dateizugriff + Eingabevalidierung.
