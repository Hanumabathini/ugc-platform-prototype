/* Deal Room desks on the REAL shared record (js/deal-real.js), against creator-hub-beta.
 *
 * Signed-in accounts must see their real deals, with a source label, on every desk page:
 * overview (pipeline), deals, calendar, payments, usage rights, analytics and team.
 * Sample walkthrough data must not appear for them. Uses the same three accounts as
 * tests/live-deal.e2e.js (run that first so the brand and creator share deals):
 *   brand    sees its deals, its team (names + roles) and the workroom milestones
 *   creator  sees the same deals as the brand, from its side
 *   third    an unrelated account: sees none of the brand's deals on any page
 * Signed-out visitors keep the labelled local walkthrough.
 *   LIVE_CREDS=/path/to/test-login.txt node tests/live-desk.e2e.js [shots-dir]
 * Serve the repo first: python3 -m http.server 8765 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
function ok(c, name, info) { if (c) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, info === undefined ? '' : ':: ' + info); } }

function creds() {
  const txt = fs.readFileSync(process.env.LIVE_CREDS, 'utf8');
  const blocks = txt.split(/\n\s*\n/).map(b => ({
    role: (b.match(/^Role:\s*(.+)$/m) || [])[1], name: (b.match(/^Full name:\s*(.+)$/m) || [])[1],
    email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1]
  })).filter(b => b.email && b.password);
  const third = blocks.find(b => /Unrelated/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third), creator: blocks.find(b => b.role === 'creator'), third };
}
const PAGES = ['', 'deals', 'chat', 'history', 'calendar', 'payments', 'usage-rights', 'analytics'];

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third, 'three test accounts in the credentials file');
  const browser = await chromium.launch();
  const errs = [];
  const calls = {};
  async function session(who, acct, viewport) {
    const ctx = await browser.newContext({ viewport: viewport || { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ': ' + e.message));
    p.on('request', rq => { const u = rq.url(); if (/\/rest\/v1\/rpc\/payment_summaries\b/.test(u)) calls[who + ':batch'] = (calls[who + ':batch'] || 0) + 1; else if (/\/rest\/v1\/rpc\/payment_summary(\?|$)/.test(u)) calls[who + ':single'] = (calls[who + ':single'] || 0) + 1; });
    if (acct) {
      await p.goto(BASE + '/auth.html');
      await p.fill('#loginEmail', acct.email); await p.fill('#loginPassword', acct.password);
      await p.click('#loginSubmit'); await p.waitForURL(/index\.html/, { timeout: 30000 });
    } else await p.goto(BASE + '/index.html');
    return { ctx, p };
  }
  async function visit(p, pg) {
    await p.evaluate(h => { location.hash = h; }, '#/deal-room' + (pg ? '/' + pg : ''));
    await p.waitForFunction(pg => {
      const v = document.querySelector('#view .ccx.dr'); if (!v || v.getAttribute('data-page') !== (pg.split('?')[0] || 'overview')) return false;
      const r = document.querySelector('#drReal'); return !r || r.hasAttribute('data-real-ready') || r.hasAttribute('data-real-error');
    }, pg, { timeout: 30000 }).catch(() => {});
    return p.evaluate(() => {
      const r = document.querySelector('#drReal');
      if (!r) return { real: false, text: (document.querySelector('#view') || document.body).innerText };
      const src = r.querySelector('.dr-source[data-source="shared"]');
      const rest = r.cloneNode(true); rest.querySelectorAll('.dr-source').forEach(n => n.remove());
      return { real: true, ready: r.hasAttribute('data-real-ready'), error: r.getAttribute('data-real-error'), source: src ? src.innerText : '',
        text: rest.innerText, links: [...r.querySelectorAll('a[href^="#/deal-room/live/"]')].map(a => a.getAttribute('href')),
        rows: r.querySelectorAll('tbody tr').length, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
  }
  const shot = async (p, n) => { if (!OUT) return; await p.waitForTimeout(900); await p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }); };
  const key = h => h.split('?')[0];

  // Brand
  const B = await session('brand', C.brand);
  const truth = await B.p.evaluate(async () => { const d = await DealData.live.deals(); return Array.isArray(d) ? d.map(r => ({ title: r.title, href: '#/deal-room/live/' + r.brief_id + '/' + r.creator_id })) : null; });
  ok(Array.isArray(truth) && truth.length > 0, 'brand: my_deals() returns real deals', truth && truth.length);
  const brandLinks = new Set();
  for (const pg of PAGES) {
    const r = await visit(B.p, pg); const n = pg || 'overview';
    ok(r.real && r.ready, 'brand ' + n + ': renders from the shared record', r.error || (r.real ? 'busy' : 'local'));
    ok(/Source: the shared deal record/.test(r.source || ''), 'brand ' + n + ': source label present');
    ok(!/sample/i.test(r.text || ''), 'brand ' + n + ': no sample data', (r.text || '').match(/.{0,40}sample.{0,40}/i));
    (r.links || []).forEach(h => brandLinks.add(key(h)));
    await shot(B.p, 'brand-' + n + '-1440');
  }
  const dl = await visit(B.p, 'deals');
  // The desk reads the latest 40 deals in detail (deal-real.js) and says so; the connected-deals page lists all.
  const shown = truth ? truth.slice(0, 40) : [];
  const titles = [...new Set(shown.map(t => t.title))];
  ok((calls['brand:single'] || 0) === 0 && (calls['brand:batch'] || 0) >= 1, 'brand desk: payment summaries come from one batched call, not one per deal', JSON.stringify(calls));
  ok(titles.every(t => dl.text.includes(t)), 'brand deals: every real deal title (latest 40) is listed');
  ok(truth && shown.every(t => dl.links.map(key).includes(t.href)), 'brand deals: every listed real deal links to its workroom', dl.links.length);
  if (truth && truth.length > 40) ok((dl.source || '').includes('showing the latest 40 of ' + truth.length), 'brand deals: source line says it shows the latest 40 of ' + truth.length, dl.source);
  const tm = await visit(B.p, 'team');
  ok(tm.real && tm.ready, 'brand team: renders from org_team()');
  ok(/Owner|Admin|Member|Viewer/.test(tm.text) && /Signs terms|read only|Prepares terms/i.test(tm.text), 'brand team: names, roles and permissions shown');
  ok(tm.text.includes('You'), 'brand team: marks the signed-in member');
  await shot(B.p, 'brand-team-1440');
  // Stage filter on the deals page (the filter form writes the stage into the URL)
  const all = await visit(B.p, 'deals');
  await B.p.selectOption('[data-real-filter="deals"] select[name="stage"]', 'paid');
  await B.p.waitForFunction(() => /stage=paid/.test(location.hash), null, { timeout: 10000 }).catch(() => {});
  const paid = await visit(B.p, 'deals?stage=paid');
  ok(paid.ready && paid.rows > 0 && paid.rows <= all.rows && /stage=paid/.test(await B.p.evaluate(() => location.hash)), 'brand deals: stage filter narrows the list', all.rows + ' -> ' + paid.rows);
  // Workroom milestones
  if (truth && truth[0]) {
    await B.p.evaluate(h => { location.hash = h; }, truth[0].href);
    await B.p.waitForSelector('[data-milestones]', { timeout: 30000 }).catch(() => {});
    const ms = await B.p.evaluate(() => { const s = document.querySelector('[data-milestones]'); return s ? s.innerText : ''; });
    ok(/Milestones/.test(ms) && /Stage:/.test(ms), 'brand workroom: milestones section from the record');
    await shot(B.p, 'brand-workroom-milestones-1440');
  }

  // Creator
  const Cr = await session('creator', C.creator);
  const crLinks = new Set();
  for (const pg of PAGES) {
    const r = await visit(Cr.p, pg); const n = pg || 'overview';
    ok(r.real && r.ready, 'creator ' + n + ': renders from the shared record', r.error || (r.real ? 'busy' : 'local'));
    ok(/Source: the shared deal record/.test(r.source || ''), 'creator ' + n + ': source label present');
    ok(!/sample/i.test(r.text || ''), 'creator ' + n + ': no sample data');
    (r.links || []).forEach(h => crLinks.add(key(h)));
    await shot(Cr.p, 'creator-' + n + '-1440');
  }
  const shared = truth ? truth.filter(t => crLinks.has(t.href)) : [];
  ok(shared.length > 0, 'creator: sees the deals shared with the brand', shared.length);
  // Creator on a phone
  const Cm = await session('creator-390', C.creator, { width: 390, height: 844 });
  for (const pg of ['', 'deals', 'calendar', 'payments']) {
    const r = await visit(Cm.p, pg);
    ok(r.real && r.ready && r.overflow <= 1, 'creator 390 ' + (pg || 'overview') + ': real and no sideways scroll', r.overflow);
    await shot(Cm.p, 'creator-' + (pg || 'overview') + '-390');
  }

  // Third account
  const T = await session('third', C.third);
  for (const pg of PAGES.concat(['team'])) {
    const r = await visit(T.p, pg); const n = pg || 'overview';
    ok(r.real && r.ready, 'third ' + n + ': renders from the shared record');
    const leaked = (r.links || []).map(key).filter(h => brandLinks.has(h));
    ok(leaked.length === 0, 'third ' + n + ': none of the brand\'s deals', leaked.join(','));
    ok(!titles.some(t => (r.text || '').includes(t)), 'third ' + n + ': no brand deal titles');
    await shot(T.p, 'third-' + n + '-1440');
  }

  // Signed out keeps the labelled walkthrough
  const O = await session('signed-out', null);
  const so = await visit(O.p, '');
  ok(!so.real, 'signed out: local walkthrough, no shared record');
  await shot(O.p, 'signed-out-overview-1440');

  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
