// CreatorsHire health check (HC-19.06 / HC-19.10). Node 18+; no dependencies, no secrets.
// Uses only public values: the Pages URL (set SITE_URL=https://creatorshire.com after go-live) and the publishable key in js/auth-config.js.
//   node ops/health-check.mjs [site-url]
// Exits 1 if any check fails, so a scheduled GitHub Actions run fails and GitHub emails
// the repository owner (default notification settings).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SITE = (process.argv[2] || process.env.SITE_URL || 'https://hanumabathini.github.io/ugc-platform-prototype').replace(/\/$/, '');
const cfg = fs.readFileSync(path.join(here, '..', 'js', 'auth-config.js'), 'utf8');
const API = (cfg.match(/url:\s*'([^']+)'/) || [])[1];
const KEY = (cfg.match(/publishableKey:\s*'([^']+)'/s) || cfg.match(/publishableKey:\s*\n?\s*'([^']+)'/) || [])[1];

const results = [];
async function check(name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, ms: Date.now() - t0, detail: detail || '' });
  } catch (e) {
    results.push({ name, ok: false, ms: Date.now() - t0, detail: e.message });
  }
}
async function get(url, init = {}) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
  return { status: r.status, text: await r.text() };
}

await check('site: home page', async () => {
  const r = await get(SITE + '/index.html');
  if (r.status !== 200 || !/CreatorsHire/.test(r.text)) throw new Error('HTTP ' + r.status);
  return 'HTTP 200';
});
await check('site: sign-in page', async () => {
  const r = await get(SITE + '/auth.html');
  if (r.status !== 200 || !/loginEmail/.test(r.text)) throw new Error('HTTP ' + r.status);
  return 'HTTP 200';
});
await check('site: deployed auth config points at the same project', async () => {
  const r = await get(SITE + '/js/auth-config.js');
  if (r.status !== 200 || !r.text.includes(API)) throw new Error('HTTP ' + r.status + ' or different project');
  return API;
});
await check('auth: Supabase Auth health', async () => {
  if (!API || !KEY) throw new Error('could not read url/publishableKey from js/auth-config.js');
  const r = await get(API + '/auth/v1/health', { headers: { apikey: KEY } });
  if (r.status !== 200) throw new Error('HTTP ' + r.status);
  return 'HTTP 200';
});
await check('database: health_check() through the REST API', async () => {
  const r = await get(API + '/rest/v1/rpc/health_check', { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: '{}' });
  if (r.status !== 200) throw new Error('HTTP ' + r.status + ' ' + r.text.slice(0, 160));
  const j = JSON.parse(r.text);
  if (!j.ok) throw new Error('not ok');
  return 'latest migration ' + (j.latest_migration || 'unknown');
});
for (const fn of ['deal-media', 'feed-media']) {
  await check(`edge function: ${fn} deployed and requires sign-in`, async () => {
    const r = await get(API + '/functions/v1/' + fn, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    if (r.status !== 401) throw new Error('expected 401 without a session, got HTTP ' + r.status);
    return 'HTTP 401 without a session';
  });
}

const failed = results.filter(r => !r.ok);
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name} (${r.ms} ms) ${r.detail}`);
console.log(`\n${results.length - failed.length}/${results.length} checks passed at ${new Date().toISOString()}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '| Check | Result | ms | Detail |\n|---|---|---|---|\n' +
    results.map(r => `| ${r.name} | ${r.ok ? 'ok' : '**FAIL**'} | ${r.ms} | ${String(r.detail).replace(/\|/g, '/')} |`).join('\n') + '\n');
}
process.exit(failed.length ? 1 : 0);
