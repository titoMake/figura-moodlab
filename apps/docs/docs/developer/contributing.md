# Contributing

## Grundregeln

1. **Vertragsbrüche vermeiden:** Wer `packages/animation-core` oder
   `packages/figura-format` anfasst, muss die Scopes aus
   `packages/mcp-server/src/contracts/index.ts` erfüllen (oder den Vertrag in
   einem Commit gemeinsam mit beiden Seiten ändern — inkl. Tests).
2. **Tests vor Behauptungen:** Ein Feature gilt erst mit lauffähigem Test als
   fertig. Datei-Effekte (`.bbmodel` schreiben/lesen) real ausführen, nicht
   mocken.
3. **Eine Logik-Quelle:** Keine zweite Interpolations-/Zeit-Implementierung in
   `apps/web` oder im MCP-Server einbauen.
4. **Pfadschutz nicht umgehen:** Keine `fs`-Zugriffe außerhalb der
   `security.ts`-Schnittstelle (`resolveWithinRoots`) im MCP-Server.

## Ablauf

1. Branch vom `main`; Scope laut [architecture.md](architecture.md)-Tabelle.
2. `pnpm install && pnpm build && pnpm test` lokal grün.
3. Commit(s) mit klarem Scope; Dateien mit Konsequenzen für andere Pakete
   (Contracts, CI) im Commit hervorheben.
4. PR beschreibt: Was ist real verifiziert (Befehle + Output), was nicht.
5. CI muss grün sein: Build, Tests, `pnpm audit --audit-level high`.

## Code-Konventionen

- TypeScript `strict`, Module `NodeNext` (Importe mit `.js`-Suffix schreiben).
- Englische Bezeichner/Tool-Namen; Klartext-Fehlermeldungen dürfen Deutsch
  sein (Doku ist Deutsch).
- Zod-Schemas in `src/server.ts` sind die einzige Input-Wahrheit der Tools;
  Handler in `src/tools.ts` testbar ohne MCP-Transport.
- Keine Secrets, Tokens oder persönlichen Pfade ins Repo (auch nicht in
  Doku/Tests); Tests nutzen `os.tmpdir()`.

## Commit-/PR-Prüfung (Pre-Commit-Qualitätscheck)

Vor jedem Commit: `pnpm --filter @moodlab/mcp-server lint && pnpm test`.
Niemals kaputte Builds „mitlaufen lassen" — die CI bricht sonst für alle.
