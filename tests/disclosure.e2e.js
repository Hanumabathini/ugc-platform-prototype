/* Disclosure requirement and delivery check (js/disclosure-live.js, research idea B4), fixture answers.
 *   post a brief: disclosure words (default "#ad") and placements, saved with set_brief_disclosure right after
 *     create_brief; a refused save says the brief is published but the disclosure did not save
 *   brand brief rows: "Disclosure" opens, saves and removes
 *   creator open briefs: "Disclosure needed" loads when opened; a brief without one says so
 *   deal page: creator ticks each placement per round (reviewed rounds are read-only); brand sees the ticks
 *   switch off: nothing added, nothing read
 * Run: python3 -m http.server 8765 & node tests/disclosure.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa', NEW = '00000000-0000-4000-8000-0000000000bf';
const BR = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1', AG = '00000000-0000-4000-8000-0000000000a1';
const B = n => '00000000-0000-4000-8000-0000000000b' + n, S = n => '00000000-0000-4000-8000-0000000000d' + n;
const old = '2026-12-01T10:00:00Z';
const DS = { words: '#ad', placements: ['caption_start', 'spoken'], note: 'In the first 3 seconds', updated_at: old };

async function open(b, o = {}) {
  const side = o.side || 'business';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], me = side === 'creator' ? CR : ME;
  const st = { ds: { [BR]: Object.assign({}, DS), [B(1)]: Object.assign({}, DS) }, rounds: [
    { submission_id: S(1), round: 1, reviewed: true, placements: ['spoken'], required: ['caption_start', 'spoken'], words: '#ad', confirmed_at: old, complete: false },
    { submission_id: S(2), round: 2, reviewed: false, placements: [], required: ['caption_start', 'spoken'], words: null, confirmed_at: null, complete: false }] };
  const dealX = () => ({ brief_id: BR, creator_id: CR, disclosure: o.noDisclosure ? null : st.ds[BR], can_confirm: side === 'creator', rounds: st.rounds });
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'create_brief') return j(NEW);
    if (fn === 'set_brief_status') return j(null);
    if (fn === 'set_brief_disclosure') {
      if (o.refuse) return j({ message: 'A platform label alone can be easy to miss. Add the caption, spoken or on-screen disclosure too.' }, 400);
      st.ds[body.target_brief] = body.words ? { words: body.words, placements: body.placements, note: body.note, updated_at: old } : null;
      return j({ brief_id: body.target_brief, disclosure: st.ds[body.target_brief], can_edit: true });
    }
    if (fn === 'brief_disclosure') return j({ brief_id: body.target_brief, disclosure: st.ds[body.target_brief] || null, can_edit: side !== 'creator' });
    if (fn === 'deal_disclosure') return j(dealX());
    if (fn === 'confirm_delivery_disclosure') {
      const rr = st.rounds.find(x => x.submission_id === body.target_submission); rr.placements = body.placements; rr.complete = rr.required.every(p => body.placements.includes(p)); rr.words = '#ad';
      return j(dealX());
    }
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j(o.deal ? [{ brief_id: BR, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Creator', title: 'Serum demo', brief_status: 'open', my_side: side, my_org_role: side === 'creator' ? null : 'owner',
      executed_agreement_id: AG, latest_agreement_id: AG, latest_version: 1, latest_status: 'executed', delivery_status: 'in_review', payment_status: null, application_status: null, invitation_status: 'accepted', latest_round: 2 }] : []);
    if (fn === 'my_concept_studio') return j({ side, versions: [], rounds_used: 0, round_cap: 3, can_review: false, draft: null, library: [] });
    if (fn === 'search_open_briefs') return j([1, 2].map(n => ({ brief_id: B(n), title: 'Brief ' + n, org_name: 'Brand ' + n, compensation: 'paid', budget_minor: 50000, currency: 'USD', deliverable_count: 1, deadline: '2026-12-28', deadline_time_zone: 'UTC', usage: 'organic', version: 1, total_count: 2, accepting: true, i_applied: false })));
    if (fn === 'brief_applicants') return j([]);
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary' || fn === 'deal_dates') return j(null);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    const V = { id: AG, brief_id: BR, creator_id: CR, org_id: ORG, version: 1, proposed_by: ME, amount_minor: 80000, currency: 'USD', payment_due_days: 30, deliverables: 'Two videos.', production_deadline: '2026-12-20',
      revision_allowance: 2, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'x', dispute_procedure: 'y', terms_hash: 'h', created_at: old };
    if (t === 'briefs') return j([{ id: BR, org_id: ORG, status: 'open', current_version: 1, created_at: old, applicant_cap: null, brief_versions: [{ version: 1, title: 'Serum demo', description: '', budget_minor: 80000, currency: 'USD', deadline: '2026-12-20', deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 2, revision_allowance: 2, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }]);
    if (t === 'agreement_versions') return j(o.deal ? [V] : []);
    if (t === 'agreement_acceptances') return j(o.deal ? [{ agreement_id: AG, party: 'creator', user_id: CR, terms_hash: 'h', accepted_at: old }, { agreement_id: AG, party: 'business', user_id: ME, terms_hash: 'h', accepted_at: old }] : []);
    if (t === 'org_memberships') return j(side === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: me, account_type: side === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: me, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + (o.deal ? '#/deal-room/live/' + BR + '/' + CR : '#/deal-room/live'));
  await p.waitForSelector('[data-live-ready="desk"], [data-live-ready="deal"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(700);
  return { ctx, p, calls, bodies, st };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? x[1] : null; };
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';
const F = 'form[data-live-form="brief"]';

(async () => {
  const b = await chromium.launch();
  try {
    // Brand: post a brief
    let s = await open(b, { w: 390 });
    await s.p.waitForSelector(F + ' [data-ds-new]', { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator(F + ' [data-ds-new]').count() === 1 && await s.p.inputValue(F + ' [name=dsWords]') === '#ad', 'post a brief: disclosure block, "#ad" by default');
    ok(await s.p.isChecked(F + ' [name=dsPlace][value=caption_start]') && await s.p.isChecked(F + ' [name=dsPlace][value=spoken]') && !(await s.p.isChecked(F + ' [name=dsPlace][value=platform_label]')), 'default placements: caption start and spoken');
    ok(/easy to miss/.test(await txt(s, F + ' [data-ds-new]')) && await s.p.locator(F + ' [data-ds-new] a[href="help.html#disclosure"]').count() === 1, 'guidance and a Help link');
    ok(!s.calls.some(c => /disclosure/.test(c)), 'nothing read before publishing');
    await s.p.fill(F + ' [name=title]', 'Serum demo for winter');
    await s.p.fill(F + ' [name=dsWords]', 'Paid partnership with Fixture Brand');
    await s.p.check(F + ' [name=dsPlace][value=on_screen]');
    await s.p.fill(F + ' [name=dsNote]', 'In the first 3 seconds');
    await s.p.fill(F + ' [name=budget]', '400');
    await s.p.click(F + ' button[type=submit]');
    await s.p.waitForTimeout(900);
    const sd = last(s, 'set_brief_disclosure');
    ok(s.calls.indexOf('create_brief') >= 0 && s.calls.indexOf('set_brief_disclosure') > s.calls.indexOf('create_brief'), 'saved right after create_brief', s.calls.join(','));
    ok(sd && sd.target_brief === NEW && sd.words === 'Paid partnership with Fixture Brand' && sd.placements.join() === 'caption_start,spoken,on_screen' && sd.note === 'In the first 3 seconds', 'words, placements and note sent', JSON.stringify(sd));
    ok(errs.length === 0, 'no page errors (post)', errs.join(' | '));
    // Brand brief row
    const R = `[data-ds-brand="${BR}"]`;
    ok(await s.p.locator(R).count() === 1 && !s.calls.includes('brief_disclosure'), 'brand brief row: Disclosure, loaded only when opened');
    await s.p.click(R + ' summary');
    await s.p.waitForSelector(R + ' form[data-ds-form]', { timeout: 4000 }).catch(() => {});
    ok(/Now: #ad/.test(await txt(s, R)) && await s.p.inputValue(R + ' [name=dsNote]') === 'In the first 3 seconds', 'opens with the current disclosure in the form');
    await s.p.fill(R + ' [name=dsWords]', '#ad #sponsored');
    await s.p.click(R + ' button[type=submit]');
    await s.p.waitForTimeout(500);
    ok(last(s, 'set_brief_disclosure').words === '#ad #sponsored' && /Saved\./.test(await txt(s, R + ' [data-ds-msg]')) && /Now: #ad #sponsored/.test(await txt(s, R)), 'save: sent, confirmed, shown');
    await s.p.click(R + ' [data-ds-remove]');
    await s.p.waitForTimeout(500);
    ok(last(s, 'set_brief_disclosure').words === '' && /No disclosure set/.test(await txt(s, R)), 'remove: empty words sent, shows none');
    await s.ctx.close();

    s = await open(b, { refuse: true });
    await s.p.waitForSelector(F + ' [data-ds-new]', { timeout: 6000 }).catch(() => {});
    await s.p.fill(F + ' [name=title]', 'Serum demo for winter');
    await s.p.fill(F + ' [name=budget]', '100');
    await s.p.click(F + ' button[type=submit]');
    await s.p.waitForSelector('[data-ds-err]', { timeout: 5000 }).catch(() => {});
    ok(/The brief is published, but its disclosure did not save: A platform label alone/.test(await txt(s, '[data-ds-err]')), 'a refused save is reported, the brief stays published');
    await s.ctx.close();

    // Creator: open briefs
    s = await open(b, { side: 'creator' });
    await s.p.waitForSelector('[data-ds-view]', { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator('[data-live-open] [data-ds-view]').count() === 2 && !s.calls.includes('brief_disclosure'), 'creator: "Disclosure needed" on each open brief, loaded when opened');
    await s.p.click(`[data-ds-view="${B(1)}"] summary`);
    await s.p.waitForTimeout(400);
    ok(/#ad · at the start of the caption, said out loud in the video/.test(await txt(s, `[data-ds-view="${B(1)}"]`)) && await s.p.locator(`[data-ds-view="${B(1)}"] form`).count() === 0, 'shows the words and placements, read-only');
    await s.p.click(`[data-ds-view="${B(2)}"] summary`);
    await s.p.waitForTimeout(400);
    ok(/sets no disclosure/.test(await txt(s, `[data-ds-view="${B(2)}"]`)), 'a brief without one says so');
    await s.ctx.close();

    // Deal page: creator ticks
    s = await open(b, { side: 'creator', deal: true });
    await s.p.waitForSelector('[data-ds-deal] [data-ds-req]', { timeout: 6000 }).catch(() => {});
    ok(/Needed: #ad · at the start of the caption, said out loud in the video/.test(await txt(s, '[data-ds-deal] [data-ds-req]')), 'deal page: the requirement');
    ok(await s.p.locator(`[data-ds-round="${S(2)}"]`).count() === 1 && await s.p.locator(`[data-ds-round="${S(1)}"]`).count() === 0 && /Creator confirmed 1 of 2/.test(await txt(s, `[data-ds-status="${S(1)}"]`)), 'reviewed V1 read-only; V2 has tick boxes');
    await s.p.check(`[data-ds-round="${S(2)}"] [value=caption_start]`); await s.p.check(`[data-ds-round="${S(2)}"] [value=spoken]`);
    await s.p.click(`[data-ds-round="${S(2)}"] button`);
    await s.p.waitForTimeout(500);
    ok(last(s, 'confirm_delivery_disclosure').placements.join() === 'caption_start,spoken' && /Saved\./.test(await txt(s, '[data-ds-deal] [data-ds-msg]')), 'ticks saved and confirmed');
    ok(s.calls.filter(c => c === 'deal_disclosure').length === 1, 'deal_disclosure read once');
    ok(errs.length === 0, 'no page errors (creator deal)', errs.join(' | '));
    await s.ctx.close();

    s = await open(b, { deal: true });
    await s.p.waitForSelector('[data-ds-deal] [data-ds-req]', { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator('[data-ds-deal] form').count() === 0 && /Not confirmed yet/.test(await txt(s, `[data-ds-status="${S(2)}"]`)) && /said out loud in the video ✓/i.test(await txt(s, `[data-ds-status="${S(1)}"]`)), 'brand: sees the ticks per round, no tick boxes');
    await s.ctx.close();

    s = await open(b, { deal: true, noDisclosure: true });
    await s.p.waitForSelector('[data-ds-none]', { timeout: 6000 }).catch(() => {});
    ok(/sets no disclosure/.test(await txt(s, '[data-ds-deal]')), 'deal without a requirement says so');
    await s.ctx.close();

    // Switch off
    s = await open(b, { off: 'disclosure' });
    await s.p.waitForTimeout(500);
    ok(await s.p.locator('[data-ds-new], [data-ds-brand]').count() === 0 && !s.calls.some(c => /disclosure/.test(c)), 'switch off (brand): nothing added, nothing read');
    await s.ctx.close();
    s = await open(b, { off: 'disclosure', deal: true, side: 'creator' });
    await s.p.waitForTimeout(500);
    ok(await s.p.locator('[data-ds-deal]').count() === 0 && !s.calls.some(c => /disclosure/.test(c)), 'switch off (deal): nothing added, nothing read');
    await s.ctx.close();
  } catch (e) { fail++; console.log('FAIL exception', e && e.stack); }
  await b.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
