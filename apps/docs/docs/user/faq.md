# FAQ

**Welche Einheiten gelten?**
Zeit in Sekunden, Rotation in Grad, Position in Blockbench-Einheiten, Scale
als Faktor (1 = unskaliert). Gilt für Editor, MCP-Tools und Exporte gleichermaßen.

**Warum weist der MCP-Server meine Datei ab?**
`ERROR: Zugriff verweigert … liegt ausserhalb der erlaubten Projektwurzeln.`
Jeder Pfad muss innerhalb von `MOODLAB_PROJECT_ROOTS` liegen; `..`-Segmente,
Nullbytes und Symlink-Escapes sind grundsätzlich verboten. Ziel-Ordner in die
Env-Variable setzen (mit `:` bzw. `path.delimiter` getrennt mehrere Wurzeln).

**Welches Format hat ein Projekt?**
`.moodlab.json`, `schemaVersion: 1` mit `modelRef`, `animations`, `meta` —
Schema siehe [../developer/data-model.md](../developer/data-model.md).

**Kann ich mehrere Keyframes auf einen Klick ändern?**
Ja: `batch_edit_keyframes`. Pro Edit gibt es ein Ergebnis — Fehler einzelner
Edits werden gemeldet, die gültigen werden trotzdem übernommen.

**Warum bekomme ich „Keyframe … existiert bereits"?**
Pro Bone und Kanal gibt es maximal einen Keyframe pro Zeitpunkt. Nutze
`update_keyframe`, um einen bestehenden zu ändern.

**Der Loop hat einen Sprung am Ende.**
Bei `loop` schließt die Animation nahtlos (Ende = Anfang); alternativ ersten
und letzten Keyframe identisch setzen (Mode `once`).

**Wie teste ich selbst, ob alles echt funktioniert?**
`pnpm --filter @moodlab/mcp-server test` — 14 echte Tests inkl. realem
MCP-stdio-Lauf (`test/mcp-stdio.test.ts`), die eine echte `.bbmodel`-Datei
schreiben und wieder einlesen.

**Funktioniert das auch ohne KI/MCP?**
Ja. Der MCP-Server ist optional; der Editor nutzt dieselbe Logik direkt.
