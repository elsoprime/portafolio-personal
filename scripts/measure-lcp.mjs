#!/usr/bin/env node
/**
 * Phone load measurement of the home (T29, D22): LCP and when the sharp hero background is really on screen, on a throttled phone.
 *
 *   npm run build && npx next start -p 3100        (a production server; never the dev server)
 *   node scripts/measure-lcp.mjs [--url http://127.0.0.1:3100/] [--network slow4g|fast4g] [--runs 5] [--keep-injected]
 *
 * Playwright with the installed Edge (as the e2e), a 390 x 844 phone at DPR 3, cache disabled, a fresh context per run, Chrome DevTools'
 * own presets through CDP (Network.emulateNetworkConditions with the values DevTools uses for "Slow 4G" / "Fast 4G") and 4x CPU slowdown.
 * Per run it records: FCP; the final LCP (and which element it is); the `load` of the hero <img fetchpriority=high>; the end of its
 * `decode()` plus two animation frames (the sharp picture painted); and the response end of its file. Prints every run and the medians.
 *
 * A local antivirus (Kaspersky, audit L33) injects a parser-blocking script into every local page (`/<GUID>/main.js`): on Slow 4G it holds
 * the first paint for ~3 s, which no real visitor has. Its two known paths are blocked with Network.setBlockedURLs (no request
 * interception, so the throttling is untouched); `--keep-injected` measures with it.
 */
import { chromium } from '@playwright/test';

/** DevTools presets (front_end/core/sdk/NetworkManager.ts): latency in ms, throughput in bytes/s. */
const NETWORKS = {
  slow4g: { latency: 150 * 3.75, downloadThroughput: ((1.6 * 1000 * 1000) / 8) * 0.9, uploadThroughput: ((750 * 1000) / 8) * 0.9 },
  fast4g: { latency: 60 * 2.75, downloadThroughput: ((9 * 1000 * 1000) / 8) * 0.9, uploadThroughput: ((1.5 * 1000 * 1000) / 8) * 0.9 },
};
const CPU_SLOWDOWN = 4;
const INJECTED = ['*/FD126C42-EBFA-4E12-B309-BB3FDD723AC1/*', '*/7D8B79A2-8974-4D7B-A76A-F4F29624C06B*'];

function option(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const url = option('url', 'http://127.0.0.1:3100/');
const networkName = option('network', 'slow4g');
const runs = Number(option('runs', '5'));
const blocked = process.argv.includes('--keep-injected') ? [] : INJECTED;
const network = NETWORKS[networkName];
if (!network) throw new Error(`--network must be one of ${Object.keys(NETWORKS).join(', ')}`);
if (!Number.isInteger(runs) || runs < 1) throw new Error('--runs must be a positive integer');

/** Runs in the page before any of its scripts. */
function observe() {
  const m = { lcp: null, fcp: null, sharpLoad: null, sharpPaint: null, sharpUrl: null };
  window.__t29 = m;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const element = entry.element;
      m.lcp = { time: entry.startTime, element: element ? `${element.tagName.toLowerCase()}.${element.className}` : '(removed)', url: entry.url.slice(0, 60), size: entry.size };
    }
  }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) if (entry.name === 'first-contentful-paint') m.fcp = entry.startTime;
  }).observe({ type: 'paint', buffered: true });
  document.addEventListener(
    'load',
    (event) => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement) || img.getAttribute('fetchpriority') !== 'high' || m.sharpLoad !== null) return;
      m.sharpLoad = performance.now();
      m.sharpUrl = img.currentSrc;
      img.decode().then(() => requestAnimationFrame(() => requestAnimationFrame(() => (m.sharpPaint = performance.now()))));
    },
    true,
  );
}

async function measureOnce(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.setBlockedURLs', { urls: blocked });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, ...network });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });
  await page.addInitScript(observe);
  await page.goto(url, { waitUntil: 'load', timeout: 120_000 });
  await page.waitForFunction(() => window.__t29?.sharpPaint !== null, undefined, { timeout: 120_000 });
  await page.waitForTimeout(1000);
  const result = await page.evaluate(() => {
    const m = window.__t29;
    const resource = performance.getEntriesByType('resource').find((entry) => entry.name === m.sharpUrl);
    return { ...m, sharpResponseEnd: resource ? resource.responseEnd : null };
  });
  await context.close();
  return result;
}

const median = (values) => {
  const sorted = values.filter((v) => typeof v === 'number').sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const ms = (value) => (typeof value === 'number' ? `${Math.round(value)} ms` : 'n/a');

const browser = await chromium.launch({ channel: process.env.MEASURE_BROWSER ?? 'msedge' });
const results = [];
try {
  for (let run = 1; run <= runs; run++) {
    const r = await measureOnce(browser);
    results.push(r);
    console.log(
      `run ${run}: FCP ${ms(r.fcp)} | LCP ${ms(r.lcp?.time)} (${r.lcp?.element}, ${r.lcp?.url || 'no url'}) | sharp response end ${ms(r.sharpResponseEnd)}, load ${ms(r.sharpLoad)}, painted ${ms(r.sharpPaint)} | ${r.sharpUrl?.replace(/^.*\/hero\//, '/hero/')}`,
    );
  }
} finally {
  await browser.close();
}
console.log(
  `${networkName}, ${CPU_SLOWDOWN}x CPU, 390x844 DPR3, ${url}, ${blocked.length ? 'antivirus injection blocked' : 'antivirus injection kept'}, median of ${runs}: FCP ${ms(median(results.map((r) => r.fcp)))} | LCP ${ms(median(results.map((r) => r.lcp?.time)))} | sharp load ${ms(median(results.map((r) => r.sharpLoad)))} | sharp painted ${ms(median(results.map((r) => r.sharpPaint)))}`,
);
