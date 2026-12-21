#!/usr/bin/env node
/**
 * Lighthouse pass for the D23 gate (T18): Performance, Best Practices and Accessibility >= 95, SEO >= 98.
 *
 *   npm run build && npx next start -p 3100        (a production server; never the dev server)
 *   node scripts/lighthouse.mjs [--base http://localhost:3100] [--runs 3] [--pages /,/proyectos,/cocina] [--presets mobile,desktop] [--out <dir>]
 *
 * Runs the Lighthouse CLI through npx at a pinned version (not a project dependency) with the installed Microsoft Edge
 * (CHROME_PATH overrides the path). Mobile is Lighthouse's default (Moto G Power, simulated Slow 4G, 4x CPU); desktop is
 * `--preset=desktop`. JSON reports go to the OS temp directory (or --out), never to the repository. Prints the median of each
 * category and metric per page and preset, and every audit that is not passing in at least one run, with its first items.
 * In Git Bash, prefix MSYS_NO_PATHCONV=1 when passing `--pages /` (otherwise `/` is rewritten to a Windows path).
 *
 * A local antivirus (Kaspersky, audit L33) injects a script and a 220 KB stylesheet from its own http host into every local page;
 * no real visitor has them. Both are blocked (the script patterns are the ones in scripts/measure-lcp.mjs, plus the host).
 * Lighthouse still lists the blocked http requests in `is-on-https`, which then scores 0; the summary prints the raw Best
 * Practices score and, next to it, the score with `is-on-https` counted as passing when every insecure request it lists is on the
 * antivirus host (localhost itself is a secure context, production is HTTPS).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const LIGHTHOUSE = 'lighthouse@13.9.1';
const INJECTED = ['*/FD126C42-EBFA-4E12-B309-BB3FDD723AC1/*', '*/7D8B79A2-8974-4D7B-A76A-F4F29624C06B*', '*kaspersky-labs.com/*'];
const INJECTED_HOST = /^https?:\/\/[^/]*kaspersky-labs\.com\//;
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];
const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'];
const METRICS = { LCP: 'largest-contentful-paint', FCP: 'first-contentful-paint', TBT: 'total-blocking-time', CLS: 'cumulative-layout-shift', SI: 'speed-index' };

function option(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const base = option('base', 'http://localhost:3100').replace(/\/$/, '');
const runs = Number(option('runs', '3'));
const pages = option('pages', '/,/proyectos,/cocina').split(',');
const presets = option('presets', 'mobile,desktop').split(',');
const out = option('out', join(tmpdir(), `lighthouse-${new Date().toISOString().replace(/[:.]/g, '-')}`));
const chromePath = process.env.CHROME_PATH ?? EDGE.find((path) => existsSync(path));
if (!chromePath) throw new Error('Microsoft Edge not found; set CHROME_PATH');
if (!Number.isInteger(runs) || runs < 1) throw new Error('--runs must be a positive integer');
if (presets.some((preset) => preset !== 'mobile' && preset !== 'desktop')) throw new Error('--presets takes mobile and/or desktop');
mkdirSync(out, { recursive: true });

const quote = (value) => `"${value}"`;
const median = (values) => {
  const sorted = values.filter((v) => typeof v === 'number').sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** One Lighthouse run; a report already in --out is reused (resumes an interrupted pass). Returns the report or the error. */
function runOnce(url, preset, file) {
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const args = [
    '--yes',
    LIGHTHOUSE,
    quote(url),
    '--output=json',
    `--output-path=${quote(file)}`,
    `--chrome-path=${quote(chromePath)}`,
    '--chrome-flags="--headless=new"',
    ...INJECTED.map((pattern) => `--blocked-url-patterns=${quote(pattern)}`),
    '--quiet',
    ...(preset === 'desktop' ? ['--preset=desktop'] : []),
  ];
  // npx is a .cmd on Windows, which needs a shell; every argument above is quoted for it.
  const result = spawnSync(['npx', ...args].join(' '), { shell: true, encoding: 'utf8' });
  if (result.status !== 0 || !existsSync(file)) return { error: (result.stderr || result.stdout).split('\n').find((line) => line.includes('error')) ?? `exit ${result.status}` };
  return JSON.parse(readFileSync(file, 'utf8'));
}

function itemLabel(item) {
  const node = item.node ?? (item.subItems?.items?.[0]?.relatedNode);
  if (node?.selector) return `${node.selector}${node.explanation ? ` — ${node.explanation.split('\n').slice(0, 2).join(' ')}` : ''}`;
  if (typeof item.url === 'string') return item.url;
  if (item.source?.url) return `${item.source.url}:${item.source.line ?? ''}`;
  if (typeof item.description === 'string') return item.description;
  return JSON.stringify(item).slice(0, 160);
}

/** Best Practices with `is-on-https` passing when its only insecure requests are the antivirus injection. */
function adjustedBestPractices(report) {
  const category = report.categories['best-practices'];
  let total = 0;
  let sum = 0;
  for (const ref of category.auditRefs) {
    const audit = report.audits[ref.id];
    if (!audit || audit.score === null || ref.weight === 0) continue;
    const items = Array.isArray(audit.details?.items) ? audit.details.items : [];
    const onlyInjected = ref.id === 'is-on-https' && items.length > 0 && items.every((item) => INJECTED_HOST.test(String(item.url)));
    total += ref.weight;
    sum += ref.weight * (onlyInjected ? 1 : audit.score);
  }
  return total ? Math.round((sum / total) * 100) : null;
}

const summary = [];
for (const path of pages) {
  for (const preset of presets) {
    const reports = [];
    const errors = [];
    for (let run = 1; run <= runs; run++) {
      const slug = path === '/' ? 'home' : path.replace(/\W+/g, '');
      const file = join(out, `${slug}-${preset}-${run}.json`);
      const report = runOnce(`${base}${path}`, preset, file);
      if ('error' in report) errors.push(report.error);
      else reports.push(report);
      console.log(`${'error' in report ? 'FAILED' : 'done'} ${path} ${preset} run ${run}: ${'error' in report ? report.error : file}`);
    }
    if (reports.length === 0) {
      summary.push({ path, preset, errors });
      continue;
    }
    const scores = Object.fromEntries(CATEGORIES.map((id) => [id, median(reports.map((r) => Math.round((r.categories[id]?.score ?? NaN) * 100)))]));
    scores['best-practices (antivirus-adjusted)'] = median(reports.map(adjustedBestPractices));
    const metrics = Object.fromEntries(Object.entries(METRICS).map(([label, id]) => [label, median(reports.map((r) => r.audits[id]?.numericValue))]));
    const failing = new Map();
    for (const report of reports) {
      for (const audit of Object.values(report.audits)) {
        if (audit.score === null || audit.score >= 0.9 || audit.scoreDisplayMode === 'informative' || audit.scoreDisplayMode === 'manual') continue;
        if (Object.values(METRICS).includes(audit.id)) continue;
        const entry = failing.get(audit.id) ?? { title: audit.title, runs: 0, display: audit.displayValue ?? '', items: [] };
        entry.runs += 1;
        const items = Array.isArray(audit.details?.items) ? audit.details.items : [];
        if (entry.items.length === 0) entry.items = items.slice(0, 4).map(itemLabel);
        failing.set(audit.id, entry);
      }
    }
    summary.push({ path, preset, scores, metrics, failing, errors });
  }
}

console.log(`\nLighthouse ${LIGHTHOUSE}, Edge ${chromePath}, ${base}, median of ${runs}, antivirus injection blocked. Reports: ${out}`);
for (const { path, preset, scores, metrics, failing, errors } of summary) {
  if (!scores) {
    console.log(`\n${path} ${preset}: every run failed: ${errors.join(' / ')}`);
    continue;
  }
  if (errors.length) console.log(`\n${path} ${preset}: ${errors.length} failed run(s): ${errors.join(' / ')}`);
  const s = Object.entries(scores).map(([id, score]) => `${id} ${score ?? 'n/a'}`).join(' | ');
  const m = `LCP ${Math.round(metrics.LCP)} ms | FCP ${Math.round(metrics.FCP)} ms | TBT ${Math.round(metrics.TBT)} ms | CLS ${metrics.CLS?.toFixed(3)} | SI ${Math.round(metrics.SI)} ms`;
  console.log(`\n${path} ${preset}: ${s}\n  ${m}`);
  for (const [id, audit] of failing) {
    console.log(`  - ${id} (${audit.runs}/${runs} runs) ${audit.title}${audit.display ? ` [${audit.display}]` : ''}`);
    for (const item of audit.items) console.log(`      ${item}`);
  }
}
