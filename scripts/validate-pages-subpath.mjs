/**
 * Echte GitHub-Pages-Subpath-Pruefung (Mission 2, Abschnitt 12).
 *
 * Baut `apps/web` mit PUBLIC_BASE_PATH=/figura/moodlab/ (genau wie fuer die
 * Auslieferung unter https://<user>.github.io/figura/moodlab/) und prueft
 * dann echte Artefakte, nicht Annahmen:
 *   1. jeder Asset-Pfad in index.html ist base-relativ (faengt mit
 *      /figura/moodlab/ an) — kein domaenenwurzel-absoluter /assets/-Link;
 *   2. jeder referenzierte Asset existiert real im Ausgabeverzeichnis;
 *   3. das Router-Basename wurde real mitgezogen (Bundle enthaelt den
 *      BASE_URL-Wert '/figura/moodlab/');
 *   4. index.html referenziert mindestens EIN JS- UND EIN CSS-Asset.
 *
 * Aufruf: node scripts/validate-pages-subpath.mjs
 * EXIT 0 bei allen Bestanden, sonst EXIT 1 mit Fehlergrund.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = '/figura/moodlab/';
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const webDir = join(repoRoot, 'apps', 'web');
const outDir = join(webDir, 'dist');

function pass(msg) {
  console.log(`PASS  ${msg}`);
}
function fail(msg) {
  console.error(`FAIL  ${msg}`);
  process.exit(1);
}

console.log(`[validate-pages-subpath] Baue apps/web mit PUBLIC_BASE_PATH=${BASE}`);
try {
  execFileSync('npx', ['vite', 'build', '--outDir', 'dist'], {
    cwd: webDir,
    stdio: 'pipe',
    env: { ...process.env, PUBLIC_BASE_PATH: BASE },
  });
} catch (err) {
  fail(`vite build fehlgeschlagen: ${err.stderr?.toString?.().slice(0, 500) ?? err.message}`);
}

const indexPath = join(outDir, 'index.html');
if (!existsSync(indexPath)) fail(`Keine index.html in ${outDir} gebaut`);
const html = readFileSync(indexPath, 'utf8');

// 1) Alle src/href-Werte pruefen
const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
if (urls.length === 0) fail('index.html enthaelt keine Asset-Referenzen');
const bad = urls.filter((u) => u.startsWith('/') && !u.startsWith(BASE));
if (bad.length > 0) {
  fail(`Domaenenwurzel-absolute Pfade gefunden (brechen unter Subpath): ${bad.join(', ')}`);
}
pass(`Alle ${urls.length} Asset-Pfade in index.html sind base-relativ (${BASE})`);

// 2) Referenzierte Assets existieren real im Ausgabeverzeichnis
for (const u of urls) {
  const rel = u.startsWith(BASE) ? u.slice(BASE.length) : u.replace(/^\//, '');
  const assetPath = join(outDir, rel);
  if (!existsSync(assetPath)) fail(`Referenzierter Asset fehlt auf Platte: ${u}`);
}
pass(`Alle referenzierten Assets existieren unter ${outDir}`);

// 3) Router-Basename wurde real mitgezogen (BASE_URL-Bundle enthaelt den Wert)
const bundled = urls.filter((u) => u.endsWith('.js')).map((u) => join(outDir, u.startsWith(BASE) ? u.slice(BASE.length) : u));
const hasBase = bundled.some((p) => existsSync(p) && readFileSync(p, 'utf8').includes(BASE));
if (!hasBase) fail(`Kein JS-Bundle enthaelt BASE_URL '${BASE}' — Router-Basename nicht eingebaut`);
pass(`Bundle enthaelt BASE_URL ${BASE} (BrowserRouter-basename wirksam)`);

// 4) Mindestens ein JS- und ein CSS-Asset
const hasJs = urls.some((u) => u.endsWith('.js'));
const hasCss = urls.some((u) => u.endsWith('.css'));
if (!hasJs || !hasCss) fail(`index.html referenziert nicht mind. ein JS- und ein CSS-Asset (js=${hasJs}, css=${hasCss})`);
pass('index.html referenziert mind. ein JS- und ein CSS-Asset');

console.log(`[validate-pages-subpath] OK — Subpath-Deploy ${BASE} ist real kompatibel.`);
