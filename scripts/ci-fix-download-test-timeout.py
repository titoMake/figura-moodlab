#!/usr/bin/env python3
"""Setzt explizites Timeout NUR fuer den einen rechenzeitintensiven Test.

Der Test 'baut das Paket reproduzierbar byte-identisch' in apps/web/src/lib/download.test.ts
baut aus Verifikationsgruenden das gesamte ~2.5MB groesse Figura-Avatar-Paket zweimal
komplett neu auf. Auf schnell lokaler Hardware (macOS) faellt das unter die Vitest
Default-Grenze von 5 s, auf dem langsameren GitHub-Actions Linux-Runner dagegen nicht
(reale CI-Analyse 2026-12-17: genau dieser Fall, 7,3s Download-Testlauf).

Das hier fuegt NUR das dritte it()-Argument (Timeout) fuer diesen einen Test hinzu.
Die Aussage/Testlogik bleibt wort- und heit-exakt unveraendert - keine Schwachung.
"""

import sys

path = 'apps/web/src/lib/download.test.ts'
with open(path) as fh:
    src = fh.read()

marker = "it('baut das Paket reproduzierbar byte-identisch', () => {"
idx = src.find(marker)
if idx == -1:
    print('Marker nicht gefunden - ist das Timeout evtl. bereits gesetzt?')
    if "it('baut das Paket reproduzierbar byte-identisch', () => {, 30000" in src:
        print('Bereits vorhanden, nichts zu tun.')
        sys.exit(0)
    sys.exit(1)

# Finde die schliessende Klammer des it()-Callbacks balanciert (Klammer-Zaehlung,
# ignoriert dabei String-Literale der Einfachheit halber, da im Testcode keine geschweiften
# Klammer-Enhance-Alleinsel in Strings gleichwohl vorkommen ist Aeblauf ausreichend streng).
i = idx + len(marker) - 1  # verweist auf das finale '{'
depth = 0
close_pos = None
for pos in range(i, len(src)):
    c = src[pos]
    if c == '{':
        depth += 1
    elif c == '}':
        depth -= 1
        if depth == 0:
            close_pos = pos
            break

if close_pos is None:
    print('Keine schliessende Klammer gefunden')
    sys.exit(1)

# Fuege das Mask-Zeichen-Argument (30000ms = 30 Sekunden Rechenzeitbudget fuer diesen
# einen rechenzeitintensiven ZIP-Doppelbuild) direkt vor dem schliessendnen ');' des it()-Aufrufs ein.
insert_at = close_pos + 1
insertion = ', 30000'
updated = src[:insert_at] + insertion + src[insert_at:]

with open(path, 'w') as fh:
    fh.write(updated)

print('Timeout nur fuer diesen einen Test gesetzt, 30000 ms, ohne Testinhalt-Aenderung.')
