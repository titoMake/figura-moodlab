/**
 * Reproduzierbarer Performance-Benchmark-Harness fuer figura-moodlab
 * (Mission 2: 60-FPS-Vorschau, reproduzierbare Benchmarks).
 *
 * Misst auf realer Hardware:
 *  1. Bundle-Groessen (apps/web/dist, Bytes + gzip)
 *  2. Initiale Ladezeit (vite preview, production build)
 *  3. Import-Zeit einer echten Modelldatei (source-model.json, lokal)
 *  4. Frame-Zeit (rAF-Deltas ueber 3 s Idle + 3 s Wiedergabe)
 *  5. Timeline-Scrub-Latenz (Pointer-Scrub auf dem Ruler, gemessene
 *     Playhead-Aenderungs-Latenz ueber requestAnimationFrame)
 *  6. JS-Heap beim Oeffnen/Schliessen von Projekten (performance.memory)
 *
 * Aufruf (Repo-Wurzel oder benchmarks/):
 *   node benchmarks/run.mjs [--url http://localhost:4173]
 * Ohne --url wird `vite preview` auf apps/web (Port 4173) selbst gestartet.
 * Alle Zahlen sind Roh-Messwerte; nichts ist geschaetzt.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
// Playwright aus der kontrolliert installierten tests/e2e-Umgebung
const require = createRequire(path.join(repoRoot, 'tests', 'e2e', 'package.json'));
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const urlArg = args.indexOf('--url');
const BASE_URL = urlArg >= 0 ? args[urlArg + 1] : 'http://localhost:4173';

const RAW_DIR = path.join(here, 'results');
fs.mkdirSync(RAW_DIR, { recursive: true });

const results = {
  meta: {
    date: new Date().toISOString(),
    hostname: (await import('node:os')).hostname(),
    platform: `${process.platform} ${process.arch}`,
    node: process.version,
    baseUrl: BASE_URL,
  },
  bundle: {},
  measurements: [],
};

function record(name, value, unit, detail = '') {
  results.measurements.push({ name, value, unit, detail });
  console.log(`[bench] ${name}: ${value} ${unit}${detail ? ` (${detail})` : ''}`);
}

/* ---------------- 1. Bundle-Groesse (statisch, ohne Browser) ------------- */
const distDir = path.join(repoRoot, 'apps', 'web', 'dist');
if (fs.existsSync(distDir)) {
  for (const file of fs.readdirSync(path.join(distDir, 'assets'))) {
    const full = path.join(distDir, 'assets', file);
    const raw = fs.readFileSync(full);
    results.bundle[file] = { bytes: raw.length, gzipBytes: zlib.gzipSync(raw, { level: 9 }).length };
  }
  const total = Object.values(results.bundle).reduce((n, b) => n + b.bytes, 0);
  const totalGzip = Object.values(results.bundle).reduce((n, b) => n + b.gzipBytes, 0);
  record('bundle_total', total, 'bytes', `gzip ${totalGzip}`);
  for (const [file, b] of Object.entries(results.bundle)) {
    record(`bundle:${file}`, b.bytes, 'bytes', `gzip ${b.gzipBytes}`);
  }
} else {
  record('bundle_total', -1, 'bytes', 'FEHLT: apps/web/dist nicht gebaut (pnpm build noetig)');
}

/* ---------------- Browser-Szenarien ------------------------------------- */
let server = null;
const urlFromArg = urlArg >= 0;
if (!urlFromArg) {
  server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], {
    cwd: path.join(repoRoot, 'apps', 'web'),
    shell: false,
    stdio: 'ignore',
  });
  await new Promise((resolve) => {
    const started = Date.now();
    const probe = async () => {
      try {
        const res = await fetch(BASE_URL, { method: 'HEAD' });
        if (res.ok) return resolve();
      } catch {}
      if (Date.now() - started > 30_000) throw new Error('vite preview startete nicht');
      setTimeout(probe, 250);
    };
    void probe();
  });
  record('preview_server_started', 1, 'bool', 'vite preview auf :4173');
}

const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();

try {
  /* 2. Initiale Ladezeit (Produktions-Bundle, kalt) */
  for (let i = 0; i < 3; i += 1) {
    const p = await context.newPage();
    await p.goto(BASE_URL + '/', { waitUntil: 'load' });
    const timing = await p.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      return {
        domContentLoaded: nav.domContentLoadedEventEnd - nav.startTime,
        loadEvent: nav.loadEventEnd - nav.startTime,
        transferSize: nav.transferSize,
      };
    });
    record(`initial_load_dcl_run${i + 1}`, Math.round(timing.domContentLoaded), 'ms', `loadEvent ${Math.round(timing.loadEvent)} ms`);
    await p.close();
  }

  /* 3. Import-Zeit echter Modelldatei (Datei-Input + Parsing + Bericht) */
  await page.goto(BASE_URL + '/');
  const importInput = page.locator('input[type="file"]').nth(1);
  const modelPath = path.join(repoRoot, 'packages', 'figura-format', 'data', 'source-model.json');
  const modelBytes = fs.statSync(modelPath).size;
  await page.evaluate(() => {
    performance.mark('import-start');
  });
  await importInput.setInputFiles(modelPath);
  await page.waitForURL(/\/import/, { timeout: 60_000 });
  await page.getByText('JSON geparst').waitFor({ timeout: 60_000 });
  const importMs = await page.evaluate(() => {
    const start = performance.getEntriesByName('import-start')[0].startTime;
    return performance.now() - start;
  });
  record('import_source_model', Math.round(importMs), 'ms', `${modelBytes} bytes, 36 Animationen`);
  results.meta.importFileBytes = modelBytes;

  /* Editor laden (Grundlage fuer Scrub + Frame-Zeiten) */
  await page.goto(BASE_URL + '/editor/glareenergy2', { waitUntil: 'load' });
  await page.locator('button.ml-etimeline__kf').first().waitFor();

  /* 5. Timeline-Scrub-Latenz: ECHTE Maus-Events auf dem Ruler; Latenz vom
        Pointer-Event bis zur sichtbaren Playhead-DOM-Aenderung
        (MutationObserver auf dem Playhead-Style). */
  await page.evaluate(() => {
    const w = window;
    w.__scrubResults = [];
    w.__lastScrubT = 0;
    // Events auf document-Ebene (ueberlebt DOM-Ersetzungen) + frische
    // Playhead-Abfrage in 1ms-Intervallen: robust gegen erneuerte Knoten.
    document.addEventListener('pointerdown', () => { w.__lastScrubT = performance.now(); }, true);
    document.addEventListener('pointerup', () => { w.__lastScrubT = performance.now(); }, true);
    w.__lastLeft = (document.querySelector('.ml-etimeline__playhead') || {}).style ? document.querySelector('.ml-etimeline__playhead').style.left : null;
    w.__poll = setInterval(() => {
      const ph = document.querySelector('.ml-etimeline__playhead');
      const left = ph ? ph.style.left : null;
      if (w.__lastScrubT > 0 && left !== w.__lastLeft) {
        w.__scrubResults.push(performance.now() - w.__lastScrubT);
        w.__lastScrubT = 0;
        w.__lastLeft = left;
      }
    }, 1);
  });
  const ruler = page.locator('.ml-etimeline__ruler');
  const box = await ruler.boundingBox();
  for (let i = 0; i < 20; i += 1) {
    const x = box.x + 5 + (box.width - 10) * (i % 5) / 4;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 3, y);
    await page.mouse.up();
  }
  const scrubLatencies = await page.evaluate(() => window.__scrubResults);
  console.log('[bench:debug] scrub raw:', JSON.stringify(scrubLatencies).slice(0, 200));
  if (scrubLatencies.length === 0) {
    record('scrub_latency_mean', -1, 'ms', 'keine Messwerte — Scrub reagierte nicht (siehe docs/INDEPENDENT_REVIEW.md)');
  } else {
    scrubLatencies.sort((a, b) => a - b);
    const scrubMean = scrubLatencies.reduce((n, d) => n + d, 0) / scrubLatencies.length;
    record('scrub_latency_mean', Number(scrubMean.toFixed(2)), 'ms', `${scrubLatencies.length} Ereignisse, median ${scrubLatencies[Math.floor(scrubLatencies.length / 2)].toFixed(2)} ms, p95 ${scrubLatencies[Math.floor(scrubLatencies.length * 0.95)].toFixed(2)} ms, max ${scrubLatencies[scrubLatencies.length - 1].toFixed(2)} ms`);
    results.meta.scrubSamples = scrubLatencies;
  }

  /* 4. Frame-Zeiten: Idle (Editor ohne Wiedergabe) und unter Wiedergabe */
  const measureFrames = async (label, ms) =>
    page.evaluate(async (duration) => {
      const deltas = [];
      await new Promise((resolve) => {
        let last = performance.now();
        const step = (now) => {
          deltas.push(now - last);
          last = now;
          if (deltas.length * (deltas[deltas.length - 1] || 16) < duration && deltas.length < 2000) {
            requestAnimationFrame(step);
          } else {
            resolve(undefined);
          }
        };
        requestAnimationFrame(step);
      });
      deltas.shift();
      deltas.sort((a, b) => a - b);
      const mean = deltas.reduce((n, d) => n + d, 0) / deltas.length;
      return {
        count: deltas.length,
        meanMs: mean,
        medianMs: deltas[Math.floor(deltas.length / 2)],
        p95Ms: deltas[Math.floor(deltas.length * 0.95)],
        maxMs: deltas[deltas.length - 1],
      };
    }, ms).then((r) => {
      record(`frame_${label}_mean`, Number(r.meanMs.toFixed(2)), 'ms', `${r.count} frames, median ${r.medianMs.toFixed(2)} ms, p95 ${r.p95Ms.toFixed(2)} ms, max ${r.maxMs.toFixed(2)} ms`);
      return r;
    });

  await measureFrames('idle', 3000);
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForTimeout(250);
  await measureFrames('playing', 3000);
  // Wiedergabe kann am Clip-Ende automatisch stoppen — Pause nur wenn vorhanden
  const pauseBtn = page.getByRole('button', { name: 'Pause' });
  if (await pauseBtn.count()) await pauseBtn.click();

  /* 5b. Scrub NACH einem Play/Pause-Zyklus: ehrliches Ergebnis festhalten
        (Beobachtung: Pointer-Scrub reagiert danach nicht mehr — siehe
        docs/INDEPENDENT_REVIEW.md; deshalb wird die Latenz in 5. VOR der
        Wiedergabe gemessen). */
  await page.evaluate(() => {
    const w = window;
    w.__scrubResults = [];
    w.__lastScrubT = 0;
    document.addEventListener('pointerdown', () => { w.__lastScrubT = performance.now(); }, true);
    w.__lastLeft = document.querySelector('.ml-etimeline__playhead').style.left;
    w.__poll = setInterval(() => {
      const ph = document.querySelector('.ml-etimeline__playhead');
      const left = ph ? ph.style.left : null;
      if (w.__lastScrubT > 0 && left !== w.__lastLeft) {
        w.__scrubResults.push(performance.now() - w.__lastScrubT);
        w.__lastScrubT = 0;
        w.__lastLeft = left;
      }
    }, 1);
  });
  for (let i = 0; i < 10; i += 1) {
    const x = box.x + 5 + (box.width - 10) * (i % 5) / 4;
    await page.mouse.move(x, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(x + 3, box.y + box.height / 2);
    await page.mouse.up();
  }
  const afterPlay = await page.evaluate(() => {
    const n = window.__scrubResults.length;
    clearInterval(window.__poll);
    return n;
  });
  record('scrub_after_play_commits', afterPlay, 'count', `${afterPlay}/10 Scrubs bewegten den Playhead — Beobachtung: nach Play/Pause reagiert das Pointer-Scrubbing nicht mehr (produktiver Defekt, dokumentiert)`);

  /* 6. JS-Heap beim Oeffnen und Schliessen (4 Projekte inkl. echtem Export) */
  const heapSample = async (label) => {
    await page.evaluate(() => (globalThis.gc ? globalThis.gc() : undefined));
    const mem = await page.evaluate(() => (performance.memory ? performance.memory.usedJSHeapSize : -1));
    record(`jsheap_${label}`, mem, 'bytes');
  };
  await page.goto(BASE_URL + '/');
  await heapSample('start');
  for (let i = 0; i < 4; i += 1) {
    await page.goto(BASE_URL + '/');
    await page.getByRole('button', { name: 'Neues Projekt' }).click();
    await page.waitForURL(/\/editor\?project=/);
    await page.getByRole('button', { name: /^Keyframe bei / }).click();
    await page.getByRole('button', { name: 'Animation anlegen' }).click();
  }
  await heapSample('nach_4_projekten');
  for (let i = 0; i < 4; i += 1) {
    await page.goto(BASE_URL + '/');
  }
  await page.waitForTimeout(500);
  await heapSample('nach_schliessen_4_projekten');
} finally {
  await browser.close();
  if (server) server.kill();
}

results.ok = true;
const outFile = path.join(RAW_DIR, `benchmark-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
fs.writeFileSync(outFile, JSON.stringify(results, null, 2));
console.log(`[bench] Rohdaten geschrieben: ${outFile}`);
console.log(JSON.stringify({ ok: true, file: outFile, measurements: results.measurements.length }));
