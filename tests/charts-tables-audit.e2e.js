/* HC-17.09 audit charts and table responsiveness. Local only, fictional demo data, no backend.
 * Serve the repo: python3 -m http.server 8765      Run: node tests/charts-tables-audit.e2e.js
 * At 390, 768 and 1280 px:
 *  - every Deal Room chart type (bars, funnel, breakdown, gantt, expiry) keeps axis text at 11px or more, sits in a
 *    named scroll region that is a keyboard stop when it overflows, scrolls from the keyboard, and never widens the page;
 *  - chart marks announce their value and their tooltip stays inside the screen;
 *  - every kind of table the app draws (real markup and class names, wide fixtures) scrolls inside its own box,
 *    the box is a named keyboard stop when it overflows, cell text is 12px or more, and nothing leaks past the screen;
 *  - the real tables on the demo routes and on the admin console behave the same. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:8765');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'This audit must only run locally');
let pass = 0, fail = 0;
const ok = (c, name, info) => { if (c) pass++; else { fail++; console.log('FAIL ' + name + (info ? ' :: ' + info : '')); } };
const START = new URL('/index.html?demo=1#/feed', base).href;

const CHARTS = `(() => {
  const C = window.DRCharts, rows = [];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  rows.push(C.bars({ title: 'Money by month', desc: 'Confirmed payments', fmt: v => '$' + v, series: [{ key: 'a', label: 'Paid', cls: 's0' }, { key: 'b', label: 'Due', cls: 's2' }], data: months.map((m, i) => ({ label: m, values: { a: 100 + i * 40, b: 60 + (i % 4) * 30 }, href: '#/deal-room/payments' })) }));
  rows.push(C.funnel({ title: 'Pipeline', desc: 'Where deals are', stages: [{ label: 'Applied', count: 40 }, { label: 'Shortlisted', count: 22 }, { label: 'Signed', count: 9 }, { label: 'Delivered', count: 4 }] }));
  rows.push(C.breakdown({ title: 'Spend split', desc: 'By status', fmt: v => '$' + v, parts: [{ label: 'Paid', value: 500, cls: 's-a' }, { label: 'Due', value: 300, cls: 's-b' }, { label: 'Overdue', value: 80, cls: 's-a' }] }));
  rows.push(C.gantt({ title: 'Deadlines', desc: 'Next 60 days', from: '2026-12-01', to: '2027-01-30', today: '2026-12-05', rows: [{ label: 'Glow serum reel', sub: 'GlowLab', items: [{ date: '2026-12-12', label: 'Draft', kind: 'draft' }, { date: '2027-01-05', label: 'Final', kind: 'final' }] }, { label: 'Trail mix unboxing', sub: 'Peak Snacks', items: [{ date: '2026-12-20', label: 'Draft', kind: 'draft' }] }] }));
  rows.push(C.expiry({ title: 'Licence expiry', desc: 'Days left', windows: [30, 60, 90], items: [{ title: 'Glow serum reel, 30 days paid usage', who: 'GlowLab', endLabel: 'Jan 4', daysLeft: 30 }, { title: 'Trail mix unboxing', who: 'Peak Snacks', endLabel: 'Feb 9', daysLeft: 66 }] }));
  const v = document.querySelector('#view'); v.innerHTML = '<div id="fx">' + rows.join('') + '</div>'; C.bind(v);
  return rows.length;
})()`;

const TABLES = `(() => {
  const cols = n => Array.from({ length: n }, (_, i) => 'Column ' + (i + 1) + ' heading');
  const body = n => Array.from({ length: 3 }, (_, r) => '<tr>' + cols(n).map(c => '<td>Row ' + r + ' value for ' + c + '</td>').join('') + '</tr>').join('');
  const t = (cls, n, extra) => '<table class="' + cls + '"' + (extra || '') + '><thead><tr>' + cols(n).map(c => '<th scope="col">' + c + '</th>').join('') + '</tr></thead><tbody>' + body(n) + '</tbody></table>';
  const sec = (h, inner) => '<section><h2>' + h + '</h2>' + inner + '</section>';
  const html = [
    sec('Deals table', t('ccx-table', 9)),
    sec('Months table', t('an-months', 9)),
    sec('Per deal', '<div class="an-scroll">' + t('an-deals', 9) + '</div>'),
    sec('Notification rights', '<div class="nl-table-wrap">' + t('nl-table', 9) + '</div>'),
    sec('Invoice lines', t('inv-lines', 9)),
    sec('Compare applicants', '<div class="hd-table-wrap">' + t('hd-table', 9) + '</div>'),
    sec('Compare creators', '<div class="cl-table-wrap">' + t('nl-table cl-table', 9) + '</div>'),
    sec('Admin style', '<div class="admin-table-wrap">' + t('admin-table', 9) + '</div>'),
    sec('Plain table', t('', 9)),
  ].join('');
  document.querySelector('#view').innerHTML = '<div id="fx">' + html + '</div>';
  return document.querySelectorAll('#fx table').length;
})()`;

// Runs in the page. Returns problems found for every table and scroll region inside root.
const inspect = (root) => {
  const R = document.querySelector(root) || document.body;
  const vw = document.documentElement.clientWidth;
  const out = { leaks: [], tables: [], regions: [] };
  const scroller = el => { for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return p; } return null; };
  const name = el => el.getAttribute('aria-label') || (el.getAttribute('aria-labelledby') && (document.getElementById(el.getAttribute('aria-labelledby')) || {}).textContent) || '';
  for (const el of R.querySelectorAll('*')) {
    if (!el.getClientRects().length || el.closest('svg') || el.closest('.sr, .sr-only, .drc-tip')) continue;
    const r = el.getBoundingClientRect();
    if (r.width && r.right > vw + 1 && !scroller(el)) out.leaks.push(el.tagName.toLowerCase() + '.' + String(el.className).split(' ')[0] + ' right=' + Math.round(r.right));
  }
  for (const t of R.querySelectorAll('table')) {
    if (!t.getClientRects().length) continue;
    const box = scroller(t);
    const info = { id: (t.className || t.id || 'table').toString().slice(0, 24), box: !!box, over: false, tab: false, role: '', name: '', small: 0 };
    if (box) { info.over = box.scrollWidth > box.clientWidth + 1; info.tab = box.getAttribute('tabindex') === '0'; info.role = box.getAttribute('role') || ''; info.name = name(box); }
    for (const c of t.querySelectorAll('th,td')) if (parseFloat(getComputedStyle(c).fontSize) < 12) info.small++;
    out.tables.push(info);
  }
  for (const f of R.querySelectorAll('figure.drc')) {
    const box = f.querySelector('.drc-scroll'), svg = f.querySelector('svg');
    if (!svg) continue;
    const vb = svg.viewBox.baseVal.width, scale = svg.getBoundingClientRect().width / vb;
    const marks = [...f.querySelectorAll('.drc-mark')];
    out.regions.push({ title: (f.querySelector('figcaption b') || {}).textContent, box: !!box, over: box ? box.scrollWidth > box.clientWidth + 1 : false, tab: box ? box.getAttribute('tabindex') === '0' : false, role: box ? box.getAttribute('role') : '', name: box ? name(box) : '', text: Math.round(12 * scale * 10) / 10, figRight: Math.round(f.getBoundingClientRect().right), vw, marks: marks.length, unlabeled: marks.filter(m => !m.getAttribute('aria-label')).length, unfocusable: marks.filter(m => m.getAttribute('tabindex') !== '0').length });
  }
  return out;
};

(async () => {
  const browser = await chromium.launch({ headless: true });
  for (const w of [390, 768, 1280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'application/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(START);
    await page.waitForFunction(() => typeof window.CH_setRole === 'function' && !!window.DRCharts);
    await page.evaluate(() => { window.CH_setRole('brand', true); location.hash = '#/deal-room'; });
    await page.waitForTimeout(400);

    // charts
    ok(await page.evaluate(CHARTS) === 5, 'five chart types drawn', 'w' + w);
    await page.waitForTimeout(400);
    const c = await page.evaluate(inspect, '#fx');
    for (const g of c.regions) {
      const W = w + ' chart "' + g.title + '"';
      ok(g.box && g.role === 'region' && g.name.length > 5, 'chart sits in a named scroll region', W + ' ' + JSON.stringify(g));
      ok(!g.over || g.tab, 'an overflowing chart box is a keyboard stop', W);
      ok(g.text >= 11, 'chart text is at least 11px', W + ' ' + g.text + 'px');
      ok(g.figRight <= g.vw + 1, 'chart stays inside the screen', W + ' right=' + g.figRight);
      ok(g.marks === 0 || (g.unlabeled === 0 && g.unfocusable === 0), 'chart marks are labelled keyboard stops', W);
    }
    ok(c.regions.length === 5, 'inspected five charts', w + ' ' + c.regions.length);
    ok(c.leaks.length === 0, 'chart page has nothing past the screen edge', w + ' ' + c.leaks.slice(0, 3).join(', '));
    if (w === 390) {
      const box = await page.$('#fx .drc-scroll[tabindex="0"]');
      ok(!!box, 'a chart box is focusable on a phone', 'w' + w);
      if (box) { await box.focus(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150); ok(await box.evaluate(b => b.scrollLeft > 0), 'arrow keys scroll the chart', 'w' + w); }
    }
    const mark = await page.$('#fx .drc-mark');
    if (mark) {
      await mark.focus(); await page.waitForTimeout(150);
      const tip = await page.evaluate(() => { const t = document.getElementById('drcTip'); if (!t) return null; const r = t.getBoundingClientRect(); return { l: r.left, r: r.right, vw: document.documentElement.clientWidth }; });
      ok(tip && tip.l >= -1 && tip.r <= tip.vw + 1, 'chart tooltip stays on screen', w + ' ' + JSON.stringify(tip));
    }
    // the table alternative inside a chart
    await page.evaluate(() => document.querySelectorAll('#fx details.drc-table').forEach(d => { d.open = true; }));
    await page.waitForTimeout(250);
    const alt = await page.evaluate(inspect, '#fx');
    ok(alt.leaks.length === 0, 'chart tables leave the page edge alone', w + ' ' + alt.leaks.slice(0, 3).join(', '));
    for (const t of alt.tables) ok(t.box && (!t.over || (t.tab && t.role === 'region' && t.name)), 'chart table is in a scroll box, focusable if it overflows', w + ' ' + JSON.stringify(t));

    // every table kind
    ok(await page.evaluate(TABLES) === 9, 'nine table kinds drawn', 'w' + w);
    await page.waitForTimeout(500);
    const tb = await page.evaluate(inspect, '#fx');
    ok(tb.leaks.length === 0, 'tables leave the page edge alone', w + ' ' + tb.leaks.slice(0, 4).join(', '));
    for (const t of tb.tables) {
      const W = w + ' table ' + t.id;
      ok(t.box, 'table is inside a scroll box', W);
      ok(!t.over || t.tab, 'an overflowing table box is a keyboard stop', W);
      ok(!t.over || (t.role === 'region' && t.name.length > 3), 'an overflowing table box is a named region', W + ' ' + JSON.stringify(t));
      ok(t.small === 0, 'table text is at least 12px', W + ' ' + t.small + ' cells');
    }
    if (w === 390) ok(tb.tables.filter(t => t.over).length >= 8, 'wide tables really overflow on a phone (fixtures are wide enough)', String(tb.tables.filter(t => t.over).length));

    // real routes with tables (brand)
    for (const r of ['deal-room/team', 'deal-room/library']) {
      await page.evaluate(h => { window.CH_setRole('brand', true); location.hash = h; }, '#/' + r);
      await page.waitForTimeout(500);
      const d = await page.evaluate(inspect, '#view');
      ok(d.leaks.length === 0, 'route leaves the page edge alone', w + ' ' + r + ' ' + d.leaks.slice(0, 3).join(', '));
      for (const t of d.tables) ok(t.box && (!t.over || (t.tab && t.role === 'region' && t.name)), 'route table is in a scroll box, focusable if it overflows', w + ' ' + r + ' ' + JSON.stringify(t));
    }
    // admin console static tables (demo)
    await page.goto(new URL('/admin.html?demo=1', base).href, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(900);
    const a = await page.evaluate(inspect, 'body');
    ok(a.tables.length > 0, 'admin console tables found', w + ' ' + a.tables.length);
    ok(a.leaks.length === 0, 'admin console leaves the page edge alone', w + ' ' + a.leaks.slice(0, 3).join(', '));
    for (const t of a.tables) ok(t.box && (!t.over || (t.tab && t.role === 'region' && t.name)), 'admin table is in a scroll box, focusable if it overflows', w + ' ' + JSON.stringify(t));
    ok(errors.length === 0, 'no page errors', w + ' ' + errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
