/* HC-18.15 concurrent edits and duplicate requests, against the REAL Supabase project.
 * Server (real parallel requests from the browser): 5 applies, 3 proposals with the same terms,
 * 3 identical messages, 3 identical payment reports and 5 acceptances each leave ONE record and
 * every caller gets the same id back (no raw "duplicate key"); 4 parallel deliveries make one
 * round and the rest are refused in plain words.
 * Concurrent edit: the creator's open deal page still shows version 1 while the brand sends
 * version 2; accepting the stale version is refused with a plain message and nothing is signed.
 * UI: with a slow server, clicking Apply / Send three times sends one request.
 * LIVE_CREDS=... node tests/live-concurrency.e2e.js [shots-dir]   (BASE_URL optional) */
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
  async function session(who, viewport) {
    const ctx = await browser.newContext({ viewport: viewport || { width: 1280, height: 900 }, reducedMotion: 'reduce' });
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
  async function act(p, fn) {
    await fn();
    await p.waitForFunction(() => { const r = document.querySelector('#drLive'); return r && !r.hasAttribute('aria-busy'); }, null, { timeout: 20000 });
    await p.waitForTimeout(250);
    await ready(p);
    return await p.locator('[data-live-err]').first().innerText().catch(() => '');
  }
  const tag = 'CC' + Date.now().toString(36);
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const must = r => { if (r.error) throw new Error(r.error); return r.data; };
  const burst = (s, name, args, n) => s.p.evaluate(async ([fn, a, k]) => {
    const rs = await Promise.all(Array.from({ length: k }, () => window.CH_AUTH.client.rpc(fn, a)));
    return rs.map(r => r.error ? { err: (r.error.code || '') + ' ' + r.error.message } : { id: r.data });
  }, [name, args, n]);
  const rows = (s, table, filters) => s.p.evaluate(async ([t, f]) => {
    let q = window.CH_AUTH.client.from(t).select('*'); for (const [c, v] of Object.entries(f)) q = q.eq(c, v);
    const r = await q; return r.error ? [] : r.data;
  }, [table, filters]);
  const sameId = rs => rs.every(r => r.id && r.id === rs[0].id);
  const RAW = /duplicate key|violates|23505|unique constraint/i;
  const T = d => ({ amount_minor: 15000, currency: 'USD', payment_due_days: 15, deliverables: 'One vertical video (concurrency test).', production_deadline: d,
    revision_allowance: 1, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted',
    cancellation_terms: 'Either party may cancel before production with written notice.', dispute_procedure: 'Written resolution attempt within 10 business days.' });
  const made = [];
  let brand, creator;
  try {
    [brand, creator] = await Promise.all([session('brand'), session('creator')]);
    const me = await creator.p.evaluate(() => window.CH_AUTH.user.id);
    const ws = must(await rpc(brand, 'my_workspaces'));
    const org = (ws.find(w => w.is_active) || ws[0]).org_id;
    const mk = async t => { const b = must(await rpc(brand, 'create_brief', { target_org: org, terms: { title: tag + ' ' + t, budget_minor: 15000, currency: 'USD', deadline: day(20), usage: 'organic' } })); made.push(b); must(await rpc(brand, 'set_brief_status', { target_brief: b, next_status: 'open' })); return b; };
    const p = creator.p;

    // 1. Apply: triple click with a slow server sends one request; then 5 parallel applies return it
    const b1 = await mk('apply');
    await p.evaluate(() => { location.hash = '#/settings'; }); await p.waitForTimeout(150);
    await p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(p, 'desk');
    await p.fill('form[data-live-form="opp-filter"] input[name="q"]', tag + ' apply');
    await act(p, () => p.click('form[data-live-form="opp-filter"] button[type="submit"]'));
    let applyCalls = 0;
    await p.route('**/rest/v1/rpc/apply_to_brief', async r => { applyCalls++; await new Promise(x => setTimeout(x, 1500)); await r.continue(); });
    const af = `form[data-live-form="apply"][data-brief="${b1}"]`;
    ok(await p.locator(af).count() === 1, 'apply form shown for the open brief');
    await p.fill(af + ' input[name="note"]', 'Concurrency test');
    await p.locator(af + ' button[type="submit"]').click();
    for (let i = 0; i < 2; i++) await p.evaluate(sel => { const f = document.querySelector(sel); if (f) f.requestSubmit(); }, af);
    await p.waitForFunction(() => { const r = document.querySelector('#drLive'); return r && !r.hasAttribute('aria-busy'); }, null, { timeout: 20000 });
    await p.unroute('**/rest/v1/rpc/apply_to_brief');
    ok(applyCalls === 1, 'apply clicked 3 times while pending: one request sent', applyCalls);
    const apps = await rows(brand, 'applications', { brief_id: b1 });
    ok(apps.length === 1, 'server: one application', apps.length);
    const ap = await burst(creator, 'apply_to_brief', { target_brief: b1, read_version: 1, application_note: 'again' }, 5);
    ok(sameId(ap) && apps[0] && ap[0].id === apps[0].id, '5 parallel applies: all return the same application, no error', JSON.stringify(ap).slice(0, 200));
    ok((await rows(brand, 'applications', { brief_id: b1 })).length === 1, 'server: still one application');

    // 2. Proposals: 3 parallel identical proposals make one version
    const b2 = await mk('deal');
    const inv = must(await rpc(brand, 'invite_creator', { target_brief: b2, target_creator: me }));
    must(await rpc(creator, 'respond_to_invitation', { target_invitation: inv, seen_version: 1, accept: true }));
    const pr = await burst(brand, 'propose_agreement', { target_brief: b2, target_creator: me, terms: T(day(20)) }, 3);
    ok(sameId(pr), '3 parallel identical proposals: same version returned', JSON.stringify(pr).slice(0, 200));
    ok((await rows(brand, 'agreement_versions', { brief_id: b2 })).length === 1, 'server: one agreement version');
    const n1 = (must(await rpc(creator, 'my_notifications', { page_size: 100 })) || []).filter(n => n.brief_id === b2 && /agreement/.test(n.kind || '')).length;
    ok(n1 === 1, 'creator notified once about the offer', n1);

    // 3. Concurrent edit: the open page shows v1, the brand sends v2, accepting v1 is refused
    await p.evaluate(([b, c]) => { location.hash = '#/deal-room/live/' + b + '/' + c; }, [b2, me]);
    await ready(p);
    const v1 = pr[0].id;
    const acc1 = p.locator(`#drLive [data-live="accept"][data-agreement="${v1}"]`);
    ok(await acc1.count() === 1, 'creator deal page: Accept version 1 shown');
    const v2 = must(await rpc(brand, 'propose_agreement', { target_brief: b2, target_creator: me, terms: Object.assign(T(day(20)), { amount_minor: 14000 }) }));
    await p.waitForTimeout(1500);
    if (await acc1.count() === 1) await acc1.click();
    await p.waitForFunction(() => { const e = document.querySelector('#drLive [data-live-err]'); return e && e.textContent.trim(); }, null, { timeout: 15000 }).catch(() => {});
    const staleMsg = await p.locator('#drLive [data-live-err]').first().innerText().catch(() => '');
    ok(/newer version/i.test(staleMsg) && !RAW.test(staleMsg), 'stale accept: plain "newer version" message', staleMsg);
    if (OUT) await p.locator('#drLive').screenshot({ path: path.join(OUT, 'cc-01-stale-accept.png') });
    const acc = await rows(creator, 'agreement_acceptances', { agreement_id: v1 });
    ok(acc.length === 0, 'server: version 1 not accepted', acc.length);

    // 4. Acceptance x5 on each side: executed once, one obligation
    const vs = await rows(brand, 'agreement_versions', { id: v2 });
    const h2 = vs[0] && vs[0].terms_hash;
    const ca = await burst(creator, 'accept_agreement', { target_agreement: v2, quoted_hash: h2 }, 5);
    const ba = await burst(brand, 'accept_agreement', { target_agreement: v2, quoted_hash: h2 }, 5);
    ok(ca.every(r => r.id) && ba.every(r => r.id === 'executed'), '5+5 parallel acceptances: no errors, executed', JSON.stringify(ba).slice(0, 120));
    ok((await rows(brand, 'agreement_acceptances', { agreement_id: v2 })).length === 2, 'server: two acceptances (one per side)');
    const obl = await rows(brand, 'payment_obligations', { agreement_id: v2 });
    ok(obl.length === 1, 'server: one payment obligation', obl.length);

    // 5. Messages: triple Send with a slow server sends one request; 3 parallel identical sends keep one
    await p.evaluate(() => { location.hash = '#/settings'; }); await p.waitForTimeout(150);
    await p.evaluate(([b, c]) => { location.hash = '#/deal-room/live/' + b + '/' + c; }, [b2, me]); await ready(p);
    let msgCalls = 0;
    await p.route('**/rest/v1/rpc/send_message', async r => { msgCalls++; await new Promise(x => setTimeout(x, 1500)); await r.continue(); });
    await p.fill('form[data-live-form="msg"] textarea[name="body"]', tag + ' hello');
    await p.locator('form[data-live-form="msg"] button[type="submit"], form[data-live-form="msg"] button:not([type])').first().click();
    for (let i = 0; i < 2; i++) await p.evaluate(() => { const f = document.querySelector('form[data-live-form="msg"]'); if (f) f.requestSubmit(); });
    await p.waitForFunction(() => { const r = document.querySelector('#drLive'); return r && !r.hasAttribute('aria-busy'); }, null, { timeout: 20000 });
    await p.unroute('**/rest/v1/rpc/send_message');
    ok(msgCalls === 1, 'Send clicked 3 times while pending: one request sent', msgCalls);
    const ms = await burst(creator, 'send_message', { target_brief: b2, target_creator: me, message_body: tag + ' parallel' }, 3);
    ok(sameId(ms), '3 parallel identical messages: same message returned', JSON.stringify(ms).slice(0, 200));
    const msgs = (await rows(brand, 'messages', { brief_id: b2 })).filter(m => m.body.startsWith(tag));
    ok(msgs.length === 2, 'server: two messages (UI one + parallel one)', msgs.length);

    // 6. Delivery x4: one round, the rest refused plainly
    const dl = await burst(creator, 'submit_delivery', { target_agreement: v2, submission_note: 'Round one', url: 'https://example.com/creator-hub-test/cc', assets: [] }, 4);
    const okd = dl.filter(r => r.id), errd = dl.filter(r => r.err);
    ok(okd.length === 1 && errd.every(r => /still in review/.test(r.err)), '4 parallel deliveries: one round, others "still in review"', JSON.stringify(dl).slice(0, 220));

    // 7. Payment report x3 (identical): one report
    if (obl[0]) {
      const pay = await burst(brand, 'report_payment', { target_obligation: obl[0].id, paid_amount_minor: 5000, paid_date: day(0), paid_method: 'Bank transfer', paid_reference: tag }, 3);
      ok(sameId(pay), '3 parallel identical payment reports: same report returned', JSON.stringify(pay).slice(0, 200));
      ok((await rows(brand, 'payment_reports', { obligation_id: obl[0].id })).length === 1, 'server: one payment report');
    } else ok(false, 'obligation present for the payment check');
  } catch (err) {
    ok(false, 'run completed', err && err.stack);
  } finally {
    if (brand) for (const id of made) await rpc(brand, 'set_brief_status', { target_brief: id, next_status: 'closed' }).catch(() => {});
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log('\n' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
  }
})();
