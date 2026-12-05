/* Verified business badge (js/verified-business-live.js, research idea A3) against fixture answers.
 *   brand desk: the card says what to do for each state: work email matches (one click, verified), another domain
 *     (a note of 10+ characters to the admin queue, refusals shown), pending, refused with the reason, website
 *     changed, no website, members who cannot request, verified with its domain
 *   creator desk: the badge shows next to verified brands on open briefs, in one batched call
 *   admin console: queue with the note and the website; refuse needs a reason; verify; revoke from Verified
 *   switch off: nothing added, nothing fetched
 * Run: python3 -m http.server 8765 & node tests/verified-business.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const ROOT = process.env.BASE_URL || 'http://127.0.0.1:8765';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa', O2 = '00000000-0000-4000-8000-00000000aab2';
const B = n => '00000000-0000-4000-8000-0000000000b' + n;
const V = x => Object.assign({ org_id: ORG, status: 'none', method: null, domain: null, website_domain: 'glowlab.example', request_note: '', review_note: null, requested_at: null, verified_at: null, email_domain: 'glowlab.example', email_matches: true, can_request: true }, x);

async function open(b, url, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: o.side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], st = { v: o.v || V({}), queue: o.queue };
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'my_org_verification') return j(st.v);
    if (fn === 'request_org_verification') {
      if (o.refuse) return j({ message: 'Only owners and admins can verify the business.' }, 400);
      st.v = st.v.email_matches ? V({ status: 'verified', method: 'work_email', domain: st.v.website_domain, verified_at: '2026-12-05T18:00:00Z', can_request: false })
        : V(Object.assign({}, st.v, { status: 'pending', method: 'admin_review', domain: st.v.website_domain, request_note: body.note, requested_at: '2026-12-05T18:00:00Z', can_request: false }));
      return j(st.v);
    }
    if (fn === 'brief_business_badges') return j(body.target_briefs.map(x => ({ brief_id: x, verified: x === B(1) || x === B(3), domain: x === B(1) ? 'glowlab.example' : x === B(3) ? 'lamp.example' : null })));
    if (fn === 'platform_role') return j('moderator');
    if (fn === 'admin_org_verification_queue') return j(body.queue_status === 'verified'
      ? [{ org_id: O2, org_name: 'Lamp Co', website: 'https://lamp.example', domain: 'lamp.example', status: 'verified', method: 'work_email', request_note: '', requested_by_name: 'Lee', requested_at: '2026-12-01T10:00:00Z', review_note: null, briefs: 3, members: 2 }]
      : (st.queue || [{ org_id: ORG, org_name: 'Glow Lab', website: 'https://glowlab.example', domain: 'glowlab.example', status: 'pending', method: 'admin_review', request_note: 'We use the parent company domain.', requested_by_name: 'Sam', requested_at: '2026-12-05T10:00:00Z', review_note: null, briefs: 1, members: 3 }]));
    if (fn === 'admin_review_org') { st.queue = []; return j(body.approve ? 'verified' : 'rejected'); }
    if (fn === 'my_workspaces') return j(o.side === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'search_open_briefs') return j([1, 2, 3].map(n => ({ brief_id: B(n), title: 'Brief ' + n, org_name: 'Brand ' + n, compensation: 'paid', budget_minor: 50000, currency: 'USD', deliverable_count: 1, deadline: '2026-12-28', deadline_time_zone: 'UTC', usage: 'organic', version: 1, total_count: 3, accepting: true, i_applied: false })));
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'org_memberships') return j(o.side === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: o.side === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(url + ': ' + e.message));
  await p.goto(ROOT + '/' + url);
  if (/deal-room/.test(url)) await p.waitForSelector('[data-live-ready="desk"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(700);
  return { ctx, p, calls, bodies, st };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? x[1] : null; };
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';
const DESK = 'index.html#/deal-room/live';

(async () => {
  const b = await chromium.launch();
  try {
    // work email matches: one click
    let s = await open(b, DESK);
    await s.p.waitForSelector('[data-vb-card] [data-vb-state]', { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator('[data-track-own]').count() === 1 && await s.p.locator('section:has([data-track-own]) + [data-vb-card]').count() === 1, 'the card sits under the workspace card');
    ok(/matches glowlab\.example/.test(await txt(s, '[data-vb-state="ready"]')) && await s.p.locator('[data-vb-request]').count() === 1, 'work email on the domain: one button');
    await s.p.click('[data-vb-request]');
    await s.p.waitForSelector('[data-vb-state="verified"]', { timeout: 5000 }).catch(() => {});
    ok(last(s, 'request_org_verification') && last(s, 'request_org_verification').target_org === ORG && last(s, 'request_org_verification').note === '', 'sends request_org_verification for the workspace');
    ok(/Verified business\s+glowlab\.example/.test(await txt(s, '[data-vb-state="verified"]')) && /Confirmed with a work email/.test(await txt(s, '[data-vb-card]')) && /Creators now see the badge/.test(await txt(s, '[data-vb-msg]')), 'verified: badge, method and confirmation', await txt(s, '[data-vb-card]'));
    const n = s.calls.length; await s.p.waitForTimeout(800);
    ok(s.calls.length === n, 'settles: no repeated reads while idle', s.calls.length - n);
    await s.ctx.close();

    // another domain: note to the admin queue
    s = await open(b, DESK, { v: V({ email_domain: 'gmail.com', email_matches: false }), w: 390 });
    await s.p.waitForSelector('[data-vb-form]', { timeout: 6000 }).catch(() => {});
    ok(/is on gmail\.com, not glowlab\.example/.test(await txt(s, '[data-vb-state="review"]')), 'another domain: says why');
    await s.p.fill('[data-vb-form] textarea', 'short');
    await s.p.evaluate(() => { const f = document.querySelector('[data-vb-form]'); f.querySelector('textarea').removeAttribute('minlength'); f.requestSubmit(); });
    ok(/10 characters or more/.test(await txt(s, '[data-vb-msg]')) && !s.calls.includes('request_org_verification') && await s.p.inputValue('[data-vb-form] textarea') === 'short', 'a short note is refused locally and kept');
    await s.p.fill('[data-vb-form] textarea', 'We use the parent company domain, see its team page.');
    await s.p.click('[data-vb-form] button[type=submit]');
    await s.p.waitForSelector('[data-vb-state="pending"]', { timeout: 5000 }).catch(() => {});
    ok(last(s, 'request_org_verification').note === 'We use the parent company domain, see its team page.' && /Waiting for an admin/.test(await txt(s, '[data-vb-card]')) && /An admin will check/.test(await txt(s, '[data-vb-msg]')), 'sends the note; pending shows');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 390');
    await s.ctx.close();

    // other states
    s = await open(b, DESK, { v: V({ status: 'rejected', review_note: 'Send a link to the parent company page.', email_matches: false, email_domain: 'gmail.com' }) });
    await s.p.waitForSelector('[data-vb-note]', { timeout: 6000 }).catch(() => {});
    ok(/An admin needs another look: Send a link/.test(await txt(s, '[data-vb-note]')) && await s.p.locator('[data-vb-form]').count() === 1, 'refused: the reason and the form again');
    await s.ctx.close();
    s = await open(b, DESK, { v: V({ review_note: 'The website changed to other.example; verify again.' }) });
    await s.p.waitForSelector('[data-vb-note]', { timeout: 6000 }).catch(() => {});
    ok(/website changed to other\.example/.test(await txt(s, '[data-vb-note]')) && !/another look/.test(await txt(s, '[data-vb-note]')), 'website changed: says so');
    await s.ctx.close();
    s = await open(b, DESK, { v: V({ website_domain: null, can_request: false }) });
    await s.p.waitForSelector('[data-vb-state]', { timeout: 6000 }).catch(() => {});
    ok(/Add the company website first/.test(await txt(s, '[data-vb-state="no-website"]')), 'no website: asks for it first');
    await s.ctx.close();
    s = await open(b, DESK, { v: V({ can_request: false }), refuse: true });
    await s.p.waitForSelector('[data-vb-state]', { timeout: 6000 }).catch(() => {});
    ok(/Owners and admins can verify/.test(await txt(s, '[data-vb-state="not-allowed"]')) && await s.p.locator('[data-vb-request], [data-vb-form]').count() === 0, 'members: told who can, no controls');
    await s.ctx.close();
    s = await open(b, DESK, { refuse: true });
    await s.p.waitForSelector('[data-vb-request]', { timeout: 6000 }).catch(() => {});
    await s.p.click('[data-vb-request]'); await s.p.waitForTimeout(400);
    ok(/Only owners and admins/.test(await txt(s, '[data-vb-msg]')) && await s.p.locator('[data-vb-request]:not([disabled])').count() === 1, 'a refusal shows and the button works again');
    await s.ctx.close();

    // creator: badges on open briefs
    s = await open(b, DESK, { side: 'creator' });
    await s.p.waitForSelector('[data-vb-b] [data-vb-verified]', { timeout: 6000 }).catch(() => {});
    ok(await s.p.locator('[data-vb-b] [data-vb-verified]').count() === 2 && /Verified business\s+glowlab\.example/.test(await txt(s, `[data-vb-b="${B(1)}"]`)) && (await txt(s, `[data-vb-b="${B(2)}"]`)) === '', 'creator: badge only on verified brands', JSON.stringify([await s.p.locator('[data-vb-b] [data-vb-verified]').count(), await txt(s, `[data-vb-b="${B(1)}"]`), await txt(s, `[data-vb-b="${B(2)}"]`)]));
    ok(s.calls.filter(c => c === 'brief_business_badges').length === 1 && !s.calls.includes('my_org_verification'), 'one batched call; no workspace card for creators');
    await s.ctx.close();

    // admin console
    s = await open(b, 'admin.html');
    await s.p.waitForSelector('#live-business-list li', { timeout: 15000 }).catch(() => {});
    let t = await txt(s, '#live-business');
    ok(/Business verification/.test(t) && /Glow Lab/.test(t) && /parent company domain/.test(t) && /1 waiting/.test(t) && await s.p.locator('.admin-sections a[href="#live-business"]').count() === 1, 'admin: queue with the note, and a nav link', t.slice(0, 200));
    ok((await s.p.getAttribute('#live-business a[target=_blank]', 'rel')) === 'noopener nofollow noreferrer', 'admin: website opens safely');
    await s.p.click('#live-business button[value=reject]');
    ok(/Say what is missing/.test(await txt(s, '#live-business-msg')) && !s.calls.includes('admin_review_org'), 'admin: refuse needs a reason');
    await s.p.click('#live-business button[value=approve]');
    await s.p.waitForTimeout(400);
    ok(last(s, 'admin_review_org') && last(s, 'admin_review_org').target_org === ORG && last(s, 'admin_review_org').approve === true, 'admin: verify sends admin_review_org');
    ok(/Verified\. The business was notified/.test(await txt(s, '#live-business-msg')) && await s.p.locator('#live-business-list li').count() === 0, 'admin: confirmation and the queue empties');
    await s.p.selectOption('#live-business-status', 'verified'); await s.p.waitForTimeout(400);
    ok(/Lamp Co/.test(await txt(s, '#live-business')) && await s.p.locator('#live-business button[value=reject]').innerText() === 'Revoke', 'admin: Verified list offers Revoke');
    await s.p.fill('#live-business [name=note]', 'Domain lapsed.');
    await s.p.click('#live-business button[value=reject]'); await s.p.waitForTimeout(400);
    ok(last(s, 'admin_review_org').approve === false && last(s, 'admin_review_org').note === 'Domain lapsed.' && /told why/.test(await txt(s, '#live-business-msg')), 'admin: revoke with the reason');
    await s.ctx.close();

    s = await open(b, DESK, { off: 'verified_business' });
    ok(await s.p.locator('[data-track-own]').count() === 1 && await s.p.locator('[data-vb-card], [data-vb-b]').count() === 0 && !s.calls.some(c => /verification|badges/.test(c)), 'switch off: nothing added, nothing fetched');
    await s.ctx.close();
    s = await open(b, 'admin.html', { off: 'verified_business' });
    await s.p.waitForSelector('#admin-live[data-live-ready]', { timeout: 15000 }).catch(() => {});
    ok(await s.p.locator('#live-business').count() === 0 && !s.calls.includes('admin_org_verification_queue'), 'switch off: no admin queue');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
