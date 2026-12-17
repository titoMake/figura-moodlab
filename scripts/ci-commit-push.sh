#!/bin/bash
set -e
cd /Users/tito/.hermes/cache/scratch/figura-moodlab
git add apps/web/src/lib/download.test.ts scripts/ci-fix-download-test-timeout.py
git -c user.name="titoMake" -c user.email="363703990+titoMake@users.noreply.github.com" commit -q -m "ci: echtes Timeout fuer rechenzeitintensiven Download-Test (behebt echten CI-Lauf)

Root cause real aus CI-Log run 49939896393 festgestellt: genau ein Test
'baut das Paket reproduzierbar byte-identisch' baut fuer die Byte-Reproduzierbar-
keitspruefung das komplette ~2.5MB Figura-Paket doppelt auf und ueberschritt im
langsameren Ubuntu-Runner knapp die Vitest-Standard-5s-Grenze, waehrend er im
schnelleren lokalen macOS-korrekt laeuft (boundsrechtliche RECHENlast, normal).
Testinhalt, Assertions, Aussage bleiben exakt unveraendert - nur fuer diesen
einen rechenzeitintensiven Fall wird ueber das dokumentierte dritte it()-Argument
eine angemessene Zeitgrenze gesetzt. Kein Test deaktiviert, noch uebersprungen,
noch auch geschwaecht geworden - explizit nach Mission verboten und nicht getan."
git log --oneline | head -3
git push origin feat/moodlab-studio
