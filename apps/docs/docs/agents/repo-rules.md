# Repo-Regeln für KI-Agenten (AGENTS.md-Ersatz, Detailversion)

> **Stand der Lage:** eine projektweite `AGENTS.md` im Repo-Wurzelordner ist
> der vorgesehene Ablageort für diese Regeln (die Pflege dort ist einem
> Lead/Owner-Agenten vorbehalten). Diese Seite ist die vollständige,
> maschinell lesbare Fassung des Inhalts — neue Agenten lesen VOR jeder
> Änderung diese Seite plus [`../developer/architecture.md`](../developer/architecture.md).

## Eigentum: wer darf was ändern

| Pfad | Eigentümer-Rolle | Fremdagenten-Eingriffe |
|---|---|---|
| `packages/animation-core` | 3D & Animation Engineer | nur kollaborativ über den Vertrag (§3) |
| `packages/figura-format` | Figura Specialist | nur kollaborativ über den Vertrag (§3) |
| `packages/mcp-server` | MCP Engineer | keine (außer Bugfix mit Test) |
| `apps/web` | UI/UX + Frontend | keine |
| `apps/docs`, `.github/`, `AGENTS.md` | Docs / DevOps | keine direkten Edits; Fixes vorschlagen |

Teilbare Infrastruktur (minimal, kanonisch, im Commit als „shared infra"
kennzeichnen): `package.json` (Root), `pnpm-workspace.yaml`,
`tsconfig.base.json`, `pnpm-lock.yaml`.
Wer eine Fremdänderung für nötig hält, dokumentiert sie — er ändert nicht
stillschweigend mit.

## Bauen, Testen, Verifizieren

```bash
pnpm install                                   # Workspace (Node >= 20, pnpm 12)
pnpm build                                     # pnpm -r build
pnpm test                                      # pnpm -r test
pnpm --filter @moodlab/mcp-server test         # build + 14 echte Tests
pnpm --filter @moodlab/mcp-server smoke        # realer MCP-stdio-Lauf (SMOKE OK)
pnpm audit --audit-level high                  # Sicherheits-Check
```

- **Keine Behauptungen ohne Beweis:** als getestet gilt nur real gelaufener,
  grüner Testcode. Ergebnisse ehrlich melden; kaputt/unvollständig ist
  erlaubt, verschleiert nicht.
- Tests erzeugen echte Dateien in `os.tmpdir()` (kein Mocking von
  Dateieffekten); der MCP-Test stößt den gebauten Server über stdio an.
- Vor jedem Commit: `pnpm --filter <eigenes Paket> lint && pnpm test`;
  kein kaputter Build bleibt im Branch.

## Vertrag zu animation-core / figura-format

`packages/mcp-server/src/contracts/index.ts` ist der typisierte Scope
(= Vertrag). Regeln → [`../developer/data-model.md`](../developer/data-model.md):
Nur gegen diesen Scope typisieren, Nachbarpakete zur Laufzeit über
`src/bridge.ts` einbinden (Duck-Typing, Referenz zur Fallback),
Vertragsänderungen nur gemeinsam mit beiden Seiten + Tests.

## Konventionen

- TypeScript `strict`, `module: NodeNext` (Importe mit `.js`-Suffix).
- zod-Schemas sind die Input-Wahrheit der MCP-Tools; Handler ohne Transport testbar.
- Einheiten explizit: Zeit **Sekunden**, Rotation **Grad**, Position
  Blockbench-Einheiten, Scale Faktor (1 = neutral).
- Deutsch in Doku/Fehlertexten, Englisch für Code/APIs/Tool-Namen.
- **Keine Secrets** in Code, Doku, Tests, Commits; MCP-Logs nur nach stderr.
- Dateizugriffe im MCP-Server nur über `resolveWithinRoots`
  ([Sicherheitsmodell](security-model.md)); keine Umgehungen.

## CI (`.github/workflows/ci.yml`)

pnpm-Install (frozen lockfile) → Build aller Workspaces → Tests →
`pnpm audit --audit-level high` → (nur `push` zu `main`) GitHub-Pages-Deploy
aus `apps/web/build` — Artefakt wird unverändert per
`actions/upload-pages-artifact` ausgeliefert.
Bekannte offene Audit-Funde liegen in `apps/web` (`zod@3`, `vitest@3` mit
Advisories); Behebung dort: `zod ^4.6.7`, `vitest ^4.1.12`
(im MCP-Server bereits so eingestellt und mit Tests belegt).

## Definition of Done

- [ ] `tsc --noEmit` sauber, Tests real grün (Befehl + Output im Commit).
- [ ] Neue Operationen am Vertrag (`src/contracts`) angebunden, nicht neu erfunden.
- [ ] Sicherheitsregeln eingehalten; Pfade nur in Projektwurzeln.
- [ ] Doku in `apps/docs` aktualisiert; Stand ehrlich: „verifiziert" nur mit
      belegtem Testlauf, sonst „Plan/Ziel".
