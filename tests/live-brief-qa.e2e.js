/* Brief Q&A and screening question (research idea A2) against the REAL Supabase project. Read-only.
 * Needs migration 20261203131000_brief_qa.sql applied. The brand and the creator read the questions and the summary
 * for a brief, a question with contact details is refused before anything is saved, the third account cannot set a
 * screening question, and the desks show the new parts. Nothing is asked, answered or changed.
 * LIVE_CREDS=... node tests/live-brief-qa.e2e.js [shots-dir]   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
function ok(c, name, info) { if (c) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, info === undefined ? '' : ':: ' + info); } }
function creds() {
  const blocks = fs.readFileSync(process.env.LIVE_CREDS, 'utf8').split(/\n\s*\n/).map(b => ({
    role: (b.match(/^Role:\s*(.+)$/m) || [])[1], name: (b.match(/^Full name:\s*(.+)$/m) || [])[1],
    email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1]
  })).filter(b => b.email && b.password);
  const third = blocks.find(b => /Unrelated/.test(b.name || ''));
  const admin = blocks.find(b => /Test Admin/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator'), admin, third };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third, 'brand, creator and third test accounts present');
  const browser = await chromium.launch();
  const errs = [];
  async function session(who) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    await ctx.route('**/fonts.g*/**', r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ' pageerror: ' + e.message));
    await p.goto(BASE + '/auth.html');
    await p.fill('#loginEmail', C[who].email);
    await p.fill('#loginPassword', C[who].password);
    const t0 = Date.now();
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    console.log('sign-in', who, (Date.now() - t0) + ' ms');
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    return { ctx, p };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);
  const ready = (p, kind) => p.waitForSelector('[data-live-ready' + (kind ? '="' + kind + '"' : '') + '], [data-live-unavailable], [data-live-denied]', { timeout: 30000 });
  async function desk(s) {
    await s.p.evaluate(() => { location.hash = '#/settings'; }); await s.p.waitForTimeout(150);
    await s.p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(s.p, 'desk');
  }
  let brand, creator, third;
  try {
    [brand, creator, third] = [await session('brand'), await session('creator'), await session('third')];
    const briefId = await brand.p.evaluate(async () => { const o = await DealData.live.orgs(); const b = o[0] ? await DealData.live.orgBriefs(o[0].id) : []; return b[0] && b[0].id; });
    if (!briefId) console.log('skip: the brand test account has no brief');
    else {
      const q = await rpc(brand, 'brief_questions', { target_brief: briefId });
      ok(!q.error && Array.isArray(q.data), 'brand: questions on its newest brief', q.error);
      const s = await rpc(brand, 'brief_qa_summary', { target_briefs: [briefId] });
      ok(!s.error && s.data.length === 1 && 'screening_question' in s.data[0], 'brand: summary with the screening question', s.error);
      const a = await rpc(brand, 'brief_screening_answers', { target_brief: briefId });
      ok(!a.error && Array.isArray(a.data), 'brand: screening answers', a.error);
      const t = await rpc(third, 'set_screening_question', { target_brief: briefId, question: 'Which city are you in?' });
      ok(!!t.error, 'third account: cannot set a screening question', t.error);
    }
    const open = await creator.p.evaluate(async () => { const r = await DealData.live.searchBriefs({}); return r[0] && r[0].brief_id; });
    if (open) {
      const bad = await rpc(creator, 'ask_brief_question', { target_brief: open, question: 'Write to me at someone@example.org' });
      ok(!!bad.error && /contact details/i.test(bad.error), 'a question with an email address is refused (nothing saved)', bad.error);
      const c = await rpc(creator, 'brief_questions', { target_brief: open });
      ok(!c.error && Array.isArray(c.data), 'creator: questions on an open brief', c.error);
      await desk(creator);
      await creator.p.waitForSelector('[data-qa-b] [data-qa-sum]', { timeout: 30000 }).catch(() => {});
      ok(await creator.p.locator('[data-qa-b]').count() > 0, 'creator desk: Questions on open briefs');
      if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'brief-qa-creator.png'), fullPage: true });
    } else console.log('skip: no open brief for the creator');
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
