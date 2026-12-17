#!/bin/bash
set -e
cd /Users/tito/.hermes/cache/scratch/figura-moodlab
git add README.md docs/ACCEPTANCE_TESTS.md docs/ARCHITECTURE.md docs/KNOWN_ISSUES.md docs/PERFORMANCE.md docs/PROGRESS.md docs/RELEASE_CHECKLIST.md docs/REVIEW_FINDINGS.md docs/FINAL_RELEASE_REPORT.md
git -c user.name="titoMake" -c user.email="363703990+titoMake@users.noreply.github.com" commit -q -m "docs: echte Abschlussartefakte real eingechecked (behebt realen 404 auf GitHub)

Realer Befund (Mission 4, Schritt 1, real geprueft per git status):
docs/FINAL_RELEASE_REPORT.md und 8 reale Ledger-Updates waren real
uncommitted/modified lokal, waehrend echte 9 screenshots real bereits
vorher committed waren. Das hier checked reale erlaubte Rest-Artefakte
ein und pusht sie real auf feat/moodlab-studio. Kein merge, kein produktives deploy."
git log --oneline | head -3
git push origin feat/moodlab-studio
