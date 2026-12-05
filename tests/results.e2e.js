/* Brand-reported results on a signed deal (js/results-live.js, HC-14.06/07/08) against fixture answers on the stub project.
 *   brand (owner): totals with Paid, Organic and Not stated apart, the "brand-reported, not verified" label, rows, CSV import
 *   with the template, a bad CSV refused in the browser with the row number and nothing sent, a good CSV sent as rows, replace
 *   creator and viewer: read the same figures, no import form
 * The rules themselves are enforced by the database (deal-results.dbtest, tests/live-results.e2e.js).
 * Run: python3 -m http.server 8765 & node tests/results.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const ORG = '00000000-0000-4000-8000-00000000aaaa', BRIEF = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1';
const AG = '00000000-0000-4000-8000-0000000000a1', SUB = '00000000-0000-4000-8000-0000000000d1';

const dealRow = role => ({ brief_id: BRIEF, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Cara Creator', title: 'Spring serum', brief_status: 'open', brief_version: 1, my_side: role === 'creator' ? 'creator' : 'business', my_org_role: role === 'creator' ? null : role, application_status: 'applied', applied_at: '2026-11-30T10:00:00Z', invitation_id: 'i1', invitation_status: 'accepted', invitation_version: 1,
  latest_agreement_id: AG, latest_version: 1, latest_status: 'executed', latest_turn: null, latest_hash: 'h1', executed_agreement_id: AG, executed_version: 1, delivery_status: null, last_activity: '2026-12-02T10:00:00Z' });
const version = { id: AG, brief_id: BRIEF, creator_id: CR, org_id: ORG, version: 1, amount_minor: 100000, currency: 'USD', payment_due_days: 15, deliverables: 'Two vertical videos.', production_deadline: '2027-02-01', revision_allowance: 1, usage: 'organic', paid_usage_days: null, whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either side may cancel in writing.', dispute_procedure: 'Written attempt first.', terms_hash: 'h1', proposed_by: ME, created_at: '2026-12-01T10:00:00Z' };
const Z = { spend_minor: 0, impressions: 0, clicks: 0, landing_views: 0, conversions: 0, rows: 0 };
const results = (role, rows) => {
  const tot = { paid: Object.assign({}, Z), organic: Object.assign({}, Z), unknown: Object.assign({}, Z) };
  rows.forEach(r => { const t = tot[r.placement]; t.spend_minor += r.spend_minor; t.impressions += r.impressions; t.clicks += r.clicks; t.landing_views += r.landing_views; t.conversions += r.conversions; t.rows++; });
  return { my_side: role === 'creator' ? 'creator' : 'business', source: 'brand_reported', can_write: role === 'owner' || role === 'member', currency: rows.length ? 'USD' : null, count: rows.length,
    first_date: rows.length ? '2026-11-01' : null, last_date: rows.length ? '2026-11-02' : null, last_reported_at: rows.length ? '2026-12-03T10:00:00Z' : null, reported_by: rows.length ? 'Fixture Brand' : null,
    totals: tot, channels: rows.map(r => ({ channel: r.channel, placement: r.placement, spend_minor: r.spend_minor, impressions: r.impressions, clicks: r.clicks, landing_views: r.landing_views, conversions: r.conversions, rows: 1 })), rows };
};
const R1 = { id: 'r1', date: '2026-11-01', asset: 'Hook A', channel: 'TikTok', placement: 'paid', spend_minor: 12500, impressions: 10000, clicks: 400, landing_views: 300, conversions: 20 };
const R2 = { id: 'r2', date: '2026-11-02', asset: 'Hook A', channel: 'TikTok', placement: 'organic', spend_minor: 0, impressions: 5000, clicks: 250, landing_views: 200, conversions: 10 };

async function open(b, role, rows) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await signedIn(ctx, { role: role === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  const calls = []; let store = rows.slice();
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()); let body = null; try { body = r.request().postDataJSON(); } catch (e) {}
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if (fn) calls.push({ fn, body });
    if (fn === 'my_workspaces') return j(role === 'creator' ? [] : [{ org_id: ORG, role, name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j([dealRow(role)]);
    if (fn === 'deal_results') return j(results(role, store));
    if (fn === 'import_deal_results') { store = body.replace_existing ? [] : store; body.result_rows.forEach((x, i) => store.push({ id: 'n' + store.length + i, date: x.date, asset: x.asset, channel: x.channel, placement: x.placement, spend_minor: x.spend_minor, impressions: x.impressions, clicks: x.clicks, landing_views: x.landing_views, conversions: x.conversions })); return j(body.result_rows.length); }
    if (fn === 'deal_dates' || fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary') return j({});
    if (fn === 'deal_contacts') return j([]);
    if (fn === 'my_concept_studio') return j({ side: role === 'creator' ? 'creator' : 'business', draft: null, library: null, versions: [], round_cap: 2 });
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'briefs') return j([{ id: BRIEF, status: 'open', current_version: 1, brief_versions: [{ version: 1, title: 'Spring serum', description: '', budget_minor: 100000, currency: 'USD', deadline: '2027-02-01', deadline_time_zone: 'UTC', usage: 'organic', paid_usage_days: null, deliverable_count: 1, revision_allowance: 1 }] }]);
    if (t === 'agreement_versions') return j([version]);
    if (t === 'org_memberships') return j(role === 'creator' ? [] : [{ role, org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: role === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ': ' + e.message));
  await p.goto(BASE + '#/deal-room/live/' + BRIEF + '/' + CR);
  await p.waitForSelector('[data-rs-ready]', { timeout: 15000 }).catch(() => {});
  return { ctx, p, calls };
}
const sent = s => (s.calls.filter(c => c.fn === 'import_deal_results').pop() || {}).body;
const HEAD = 'date,asset,channel,spend_usd,impressions,clicks,landing_views,conversions,placement\n';
async function importText(s, text, replace) {
  if (!(await s.p.locator('[data-rs-new]').evaluate(e => e.open))) await s.p.locator('[data-rs-new] summary').click();
  await s.p.fill('[data-rs-form] textarea[name=csv]', text);
  if (replace) await s.p.check('[data-rs-form] input[name=replace]');
  await s.p.click('[data-rs-form] button[type=submit]'); await s.p.waitForTimeout(500);
}

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, 'owner', []);
    ok(/No results yet/.test(await s.p.locator('[data-results-live]').innerText()), 'owner: empty state invites an import');
    ok(await s.p.locator('[data-rs-form]').count() === 1, 'owner: import form present');
    await s.p.locator('[data-rs-new] summary').click();
    ok(/Download the template/.test(await s.p.locator('[data-rs-new]').innerText()) && /date%2Casset/.test(await s.p.locator('[data-rs-template]').getAttribute('href')), 'owner: template link carries the headers');
    await importText(s, HEAD + '2026-11-01,Hook A,TikTok,10.00,100,10,5,10,paid\n');
    ok(!sent(s) && /funnel counts cannot increase|Row 2/.test(await s.p.locator('[data-rs-err]').innerText()), 'a funnel that grows is refused in the browser with the row number, nothing sent', await s.p.locator('[data-rs-err]').innerText());
    await s.p.fill('[data-rs-form] textarea[name=csv]', 'date,asset\n2026-11-01,x'); await s.p.click('[data-rs-form] button[type=submit]'); await s.p.waitForTimeout(300);
    ok(!sent(s) && /exact headers/.test(await s.p.locator('[data-rs-err]').innerText()), 'wrong headers are refused, nothing sent');
    await s.p.fill('[data-rs-form] textarea[name=csv]', HEAD + '2026-11-01,Hook A,TikTok,125.00,10000,400,300,20,paid\n2026-11-02,Hook A,TikTok,0,5000,250,200,10,organic\n2026-11-03,Hook B,Instagram,5.50,100,10,5,1,\n');
    await s.p.click('[data-rs-form] button[type=submit]'); await s.p.waitForSelector('[data-rs-ready="3"]', { timeout: 5000 });
    const sb = sent(s);
    ok(sb && sb.target_brief === BRIEF && sb.target_creator === CR && sb.replace_existing === false && sb.result_rows.length === 3, 'a good CSV is sent as three rows', JSON.stringify(sb));
    ok(sb.result_rows[0].spend_minor === 12500 && sb.result_rows[0].landing_views === 300 && sb.result_rows[0].conversions === 20 && sb.result_rows[0].placement === 'paid' && sb.result_rows[2].placement === 'unknown', 'rows carry minor-unit spend, landing_views, conversions and placement (empty = unknown)', JSON.stringify(sb.result_rows));
    const tt = await s.p.locator('[data-rs-totals]').innerText();
    ok(/Paid/.test(tt) && /Organic/.test(tt) && /Not stated/.test(tt), 'totals: Paid, Organic and Not stated are separate rows');
    ok(/\$125\.00/.test(await s.p.locator('[data-rs-placement="paid"]').innerText()) && /\$0\.00/.test(await s.p.locator('[data-rs-placement="organic"]').innerText()), 'totals: paid spend $125.00, organic spend $0.00');
    ok(/4%/.test(await s.p.locator('[data-rs-placement="paid"]').innerText()) && /\$6\.25/.test(await s.p.locator('[data-rs-placement="paid"]').innerText()), 'totals: click rate 4% and cost per conversion $6.25 for paid');
    ok(/Brand-reported, not verified/.test(await s.p.locator('[data-rs-source]').innerText()), 'labelled brand-reported, not verified');
    await s.p.locator('[data-rs-details] summary').click();
    ok(await s.p.locator('[data-rs-rows] tbody tr').count() === 3, 'all rows listed');
    await s.p.locator('[data-rs-new] summary').click();
    await s.p.fill('[data-rs-form] textarea[name=csv]', HEAD + '2026-12-01,Hook C,TikTok,1.00,10,1,1,1,paid\n'); await s.p.check('[data-rs-form] input[name=replace]');
    await s.p.click('[data-rs-form] button[type=submit]'); await s.p.waitForSelector('[data-rs-ready="1"]', { timeout: 5000 });
    ok(sent(s).replace_existing === true, 'Replace sends replace_existing');
    await s.ctx.close();

    for (const role of ['viewer', 'creator']) {
      s = await open(b, role, [R1, R2]);
      const txt = await s.p.locator('[data-results-live]').innerText();
      ok(/Paid/.test(txt) && /Organic/.test(txt) && /not verified/i.test(txt), role + ': reads the paid and organic totals with the label');
      ok(await s.p.locator('[data-rs-form]').count() === 0, role + ': no import form');
      await s.ctx.close();
    }
    s = await open(b, 'creator', []);
    ok(/has not shared results/.test(await s.p.locator('[data-results-live]').innerText()), 'creator: empty state says the brand has not shared results');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
