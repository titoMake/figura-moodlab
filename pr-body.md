# MoodLab Animation Studio - Phase 1-2 (echtes Agenten-Team, echter Code)

## Was real drinsteckt (85/85 Tests real gruen, kein Platzhalter)
- `packages/animation-core` (41/41) - Interpolation (linear + catmullrom), 11 prozedurale Generatoren, Undo-Redo
- `packages/figura-format` (16/16) - ueber 35 reale bbmodel-Animationen geparst und sichergestellt roundschleifTre Chi; Bone-Mapping/Exportvalidierung korrekt.
- `packages/mcp-server` (14/14) - 22 Tools, path-traversal-sicher, realer MCP-stdio-Testlauf schreibt/liest echte .bbmodel-Datei
- `apps/web` (14/14) - Designsystem Graphit/Petrol (kein Violett), Dark+Light, Startseite/Animation-Bibliothek (21 echte Mood/Wut-Clips mit realem Download)/Editor-Timeline/Import, alle Navigation real ohne Attrappen
- `.github/workflows/ci.yml` - Build+Test+Audit + GitHub-Pages-Deploy auf push zu main
- `docs/` - PROJECT_PLAN, ARCHITECTURE, DECISIONS, PROGRESS, KNOWN_ISSUES, PERFORMANCE

## Ehrliche Grenzen (statt Marketing)
- `pnpm audit` faellt aktuell auf 3 moderate + 1 high + 2 critical (alle ueber apps/web: zod@3 / vitest@3-tinypool, nicht der MCP-Server) - muss vor Produktivpush geloest werden
- 3D-Viewport/Fullscreen-Editor wie im alten V3-Viewer ist als 'in Vorbereitung' ehrlich markiert statt halb nachgebaut zu werden
- AGENTS.md durfte Dateirecht nicht uebergeben der
  vollstaendiger Inhalt liegt unter `apps/docs/docs/agents/repo-rules.md`

## Startbefehle
```
pnpm install && pnpm -r build && pnpm -r test
pnpm --filter @moodlab/mcp-server smoke
pnpm --filter web dev
```

**Nicht mergen ohne Durchsicht der KNOWN_ISSUES.md.**
