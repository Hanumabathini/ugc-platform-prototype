/* Licence territories (js/deal-live.js, HC-12.01) against fixture answers on the stub project.
 *   the offer form: Not specified by default; Worldwide; named regions (ticked + other codes); invalid codes and an empty
 *   region list are refused in the browser and nothing is sent
 *   the signed terms and the Usage rights card show the territories in words
 * Behaviour against the real database is tests/live-territories.e2e.js and usage-licences.dbtest.
 * Run: python3 -m http.server 8765 & node tests/territories.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const ORG = '00000000-0000-4000-8000-00000000aaaa', BRIEF = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1';
const AG = '00000000-0000-4000-8000-0000000000a1', SUB = '00000000-0000-4000-8000-0000000000d1';

const dealRow = signed => ({ brief_id: BRIEF, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Cara Creator', title: 'Spring serum', brief_status: 'open', brief_version: 1, my_side: 'business', my_org_role: 'owner', application_status: 'applied', applied_at: '2026-11-30T10:00:00Z', invitation_id: 'i1', invitation_status: 'accepted', invitation_version: 1,
  latest_agreement_id: signed ? AG : null, latest_version: signed ? 1 : null, latest_status: signed ? 'executed' : null, latest_turn: null, latest_hash: signed ? 'h1' : null, executed_agreement_id: signed ? AG : null, executed_version: signed ? 1 : null, delivery_status: null, last_activity: '2026-12-02T10:00:00Z' });
const version = { id: AG, brief_id: BRIEF, creator_id: CR, org_id: ORG, version: 1, amount_minor: 100000, currency: 'USD', payment_due_days: 15, deliverables: 'Two vertical videos.', production_deadline: '2027-02-01', revision_allowance: 1, usage: 'organic_and_paid', paid_usage_days: 60, territories: ['DE', 'US'], whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either side may cancel in writing.', dispute_procedure: 'Written attempt first.', terms_hash: 'h1', proposed_by: ME, created_at: '2026-12-01T10:00:00Z' };

async function open(b, signed) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await signedIn(ctx, { role: 'business', name: 'Fixture User' });
  const calls = [];
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()); let body = null; try { body = r.request().postDataJSON(); } catch (e) {}
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if (fn) calls.push({ fn, body });
    if (fn === 'my_workspaces') return j([{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j([dealRow(signed)]);
    if (fn === 'propose_agreement') return j(AG);
    if (fn === 'deal_usage') return j(signed ? { signed: true, my_side: 'business', can_answer: true, usage: 'organic_and_paid', paid_usage_days: 60, currency: 'USD', territories: ['DE', 'US'], starts_on: null, ends_on: null, days_left: null, state: 'not_started', renewed_days: 0, renewals: [] } : { signed: false, my_side: 'business' });
    if (fn === 'deal_dates' || fn === 'deal_exclusivity' || fn === 'payment_summary') return j({});
    if (fn === 'deal_contacts') return j([]);
    if (fn === 'my_concept_studio') return j({ side: 'business', draft: null, library: null, versions: [], round_cap: 2 });
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'briefs') return j([{ id: BRIEF, status: 'open', current_version: 1, brief_versions: [{ version: 1, title: 'Spring serum', description: '', budget_minor: 100000, currency: 'USD', deadline: '2027-02-01', deadline_time_zone: 'UTC', usage: 'organic_and_paid', paid_usage_days: 60, deliverable_count: 1, revision_allowance: 1 }] }]);
    if (t === 'agreement_versions') return j(signed ? [version] : []);
    if (t === 'org_memberships') return j([{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '#/deal-room/live/' + BRIEF + '/' + CR);
  await p.waitForSelector(signed ? '[data-usage-live]' : 'form[data-live-form="propose"]', { timeout: 15000 }).catch(() => {});
  return { ctx, p, calls };
}
const F = 'form[data-live-form="propose"] ';
const sent = s => (s.calls.filter(c => c.fn === 'propose_agreement').pop() || {}).body;
async function submit(s) { await s.p.fill(F + 'textarea[name=deliverables]', 'One vertical video.'); await s.p.click(F + 'button[type=submit]'); await s.p.waitForTimeout(500); }

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, false);
    ok(await s.p.inputValue(F + 'select[name=territoryMode]') === '', 'form: territories start as Not specified');
    ok(/avoids a dispute/.test(await s.p.locator('[data-terr-hint]').innerText()), 'form: hint explains why to name places');
    ok(await s.p.locator(F + 'input[name=region]').count() === 20, 'form: twenty regions to tick');
    await submit(s);
    ok(sent(s) && !('territories' in sent(s).terms), 'Not specified: no territories key is sent', JSON.stringify(sent(s)));
    await s.ctx.close();

    s = await open(b, false);
    await s.p.selectOption(F + 'select[name=territoryMode]', 'worldwide'); await submit(s);
    ok(sent(s) && JSON.stringify(sent(s).terms.territories) === '["worldwide"]', 'Worldwide: ["worldwide"] is sent', JSON.stringify(sent(s)));
    await s.ctx.close();

    s = await open(b, false);
    await s.p.selectOption(F + 'select[name=territoryMode]', 'regions');
    await s.p.check(F + 'input[name=region][value=US]'); await s.p.check(F + 'input[name=region][value=GB]');
    await s.p.fill(F + 'input[name=regionOther]', 'pl, za, US'); await submit(s);
    ok(sent(s) && JSON.stringify(sent(s).terms.territories.slice().sort()) === '["GB","PL","US","ZA"]', 'Regions: ticked and other codes, upper-cased, no duplicates', JSON.stringify(sent(s)));
    await s.ctx.close();

    s = await open(b, false);
    await s.p.selectOption(F + 'select[name=territoryMode]', 'regions'); await submit(s);
    ok(!sent(s) && /Tick at least one region/.test(await s.p.locator('[data-live-err]').first().innerText()), 'Regions with none ticked: refused, nothing sent');
    await s.p.fill(F + 'input[name=regionOther]', 'USA'); await submit(s);
    ok(!sent(s) && /two letters/.test(await s.p.locator('[data-live-err]').first().innerText()), 'A three-letter code is refused, nothing sent');
    await s.ctx.close();

    s = await open(b, true);
    const txt = await s.p.locator('main, body').first().innerText();
    ok(/Territories\s*Germany, United States/.test(txt), 'signed terms: territories in words');
    ok(/Territories: Germany, United States/.test(await s.p.locator('[data-usage-territories]').innerText()), 'Usage rights card: territories in words');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
