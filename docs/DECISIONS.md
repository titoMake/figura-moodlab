# Entscheidungen (ADR-Log)

## ADR-001: Ein Animation Core, keine doppelte Logik
Editor (Web) und MCP-Server nutzen dieselbe Implementierung (packages/animation-core).
Grund: Mission Abschnitt 6 - Ziel ist Agentenfreundlichkeit ohne doppelte Waheit.
Pruefung: packages/mcp-server/src/bridge.ts bindet dynamisch ein, wenn Scope passt,
sonst greift packages/mcp-server/src/core/* als ueber dieselben Typen konforme Referenz.

## ADR-002: figura-format bleibt rohdatentreu
serializeBbmodel gibt unberuehrte Clips bytegetreu aus den Rohdaten zurueck
(inkl. String-Zahlen wie "0"); nur geaenderte Clips werden kanonisch neu serialisiert.
Pruefung: Round-Trip-Test mit echtem source-model.json (36 Clip-Roundtrips, 1 geaendert).

## ADR-003: TS-Workspace ohne Build-System-Ueberbau
pnpm Workspaces, tsc pro Paket (ESM, strict) + vitest. Kein Turbo (Auslastung < 5 Pakete).
CI laeuft pnpm -r build + pnpm -r test + pnpm audit.

## ADR-004: Web-App ohne Runtime-Backend
GitHub Pages faehig, Projekte im Browser (localStorage) + Import ueber FileReader
(echt parsbar .json/.bbmodel). MCP ist lokal via stdio - nicht Teil der Web-Oberflaeche.
Grund: Mission Abschnitt 2 Datenschutz + Abschnitt 7 (Web-Version ohne Backend).

## ADR-005: Design Graphit + Petrol, kein Violett
Token-System apps/web/src/styles/tokens.css. VM-Lage: CSS praesentiert bewusst
keine violetten Akzentfarbe.
