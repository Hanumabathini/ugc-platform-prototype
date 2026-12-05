/* Two-sided track record (competitor-study item 4) end to end against the REAL Supabase project.
 * - Server: a fresh signed deal delivered before the agreed date adds one counted, delivered, on-time
 *   deal to the creator's record; approving it, reporting payment and the creator confirming adds one
 *   on-time payment to the brand's record. The unrelated account cannot read the (unlisted) creator's
 *   record; internal row functions are not callable; more than 100 ids is refused.
 * - Creator desk: "Your delivery record" matches the server figures and lists each deal with the agreed
 *   date (and the signed date when extended). Open briefs carry the brand payment record.
 * - Business desk: "Your payment record" matches the server; applicants carry the creator record; the
 *   creator's public profile (#/in/<id>) has a Track record section. New accounts read "New creator, no
 *   deliveries yet" / "New brand, no payments due yet", never 0%. Phone: fits 390 px.
 * - Cleanup: test briefs closed.
 * LIVE_CREDS=... node tests/live-track-record.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const shot = async (p, name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
  const tag = 'TR' + Date.now().toString(36);
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const must = r => { if (r.error) throw new Error(r.error); return r.data; };
  const TERMS = { amount_minor: 20000, currency: 'USD', payment_due_days: 15, deliverables: 'One vertical video (track record test).',
    revision_allowance: 1, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted',
    cancellation_terms: 'Either party may cancel before production with written notice.', dispute_procedure: 'Written resolution attempt within 10 business days.' };
  const made = [];
  let brand, creator, third, phone;
  const filled = (s, sel) => s.p.waitForFunction(q => { const n = [...document.querySelectorAll(q)]; return n.length && n.every(x => /^(1|hidden|error)$/.test(x.getAttribute('data-track-done') || '')); }, sel, { timeout: 20000 }).then(() => true, () => false);
  const text = (s, sel) => s.p.locator(sel).first().innerText();
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const me = await creator.p.evaluate(() => window.CH_AUTH.user.id);
    const ws = must(await rpc(brand, 'my_workspaces'));
    const org = (ws.find(w => w.is_active) || ws[0]).org_id;
    const crec = async s => (must(await rpc(s, 'creator_delivery_records', { target_creators: [me] })) || [])[0];
    const orec = async () => must(await rpc(brand, 'org_payment_records', { target_orgs: [org] }))[0];
    const c0 = await crec(brand), o0 = await orec();
    ok(c0 && c0.counted >= 0 && o0 && o0.counted >= 0, 'server: both records readable by the brand', JSON.stringify([c0, o0]));

    // fresh deal, delivered early, approved, paid and confirmed
    const deadline = day(20);
    const brief = must(await rpc(brand, 'create_brief', { target_org: org, terms: { title: tag + ' deal', budget_minor: 20000, currency: 'USD', deadline, usage: 'organic' } }));
    made.push(brief);
    must(await rpc(brand, 'set_brief_status', { target_brief: brief, next_status: 'open' }));
    const inv = must(await rpc(brand, 'invite_creator', { target_brief: brief, target_creator: me }));
    must(await rpc(creator, 'respond_to_invitation', { target_invitation: inv, seen_version: 1, accept: true }));
    const ag = must(await rpc(brand, 'propose_agreement', { target_brief: brief, target_creator: me, terms: Object.assign({}, TERMS, { production_deadline: deadline }) }));
    const hash = await creator.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, ag);
    must(await rpc(creator, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }));
    must(await rpc(brand, 'accept_agreement', { target_agreement: ag, quoted_hash: hash }));
    const sub = must(await rpc(creator, 'submit_delivery', { target_agreement: ag, submission_note: 'Round one', url: 'https://example.com/creator-hub-test/track', assets: [] }));
    const c1 = await crec(brand);
    ok(c1.counted === c0.counted + 1 && c1.delivered === c0.delivered + 1 && c1.on_time === c0.on_time + 1, 'server: early delivery adds one on-time deal', JSON.stringify([c0, c1]));
    must(await rpc(brand, 'review_delivery', { target_submission: sub, approve: true, review_feedback: 'Approved (test)' }));
    const ob = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('payment_obligations').select('id').eq('agreement_id', id).eq('kind', 'balance').single()).data.id, ag);
    const rep = must(await rpc(brand, 'report_payment', { target_obligation: ob, paid_amount_minor: 20000, paid_date: day(0), paid_method: 'Bank transfer', paid_reference: tag }));
    const mid = await orec();
    ok(mid.paid === o0.paid, 'server: a reported but unconfirmed payment does not count yet');
    must(await rpc(creator, 'respond_to_payment_report', { target_report: rep, received: true, response_note: '' }));
    const o1 = await orec();
    ok(o1.counted === o0.counted + 1 && o1.paid === o0.paid + 1 && o1.on_time === o0.on_time + 1, 'server: confirmed on-time payment adds to the brand record', JSON.stringify([o0, o1]));

    // visibility and limits
    ok((must(await rpc(third, 'creator_delivery_records', { target_creators: [me] })) || []).length === 0, 'third: cannot read an unlisted creator\'s record');
    const own = (must(await rpc(creator, 'creator_delivery_records', { target_creators: [me] })) || [])[0];
    ok(own && own.counted === c1.counted, 'creator: reads own record');
    ok(/permission denied/.test((await rpc(brand, 'deal_delivery_rows', { target_creators: [me] })).error || ''), 'internal delivery rows not callable');
    ok(/permission denied/.test((await rpc(brand, 'org_payment_rows', { target_orgs: [org] })).error || ''), 'internal payment rows not callable');
    ok(/at most 100/.test((await rpc(brand, 'creator_delivery_records', { target_creators: Array(101).fill(me) })).error || ''), 'more than 100 ids refused');

    // creator desk
    await desk(creator);
    ok(await filled(creator, '[data-track-desk] [data-track-c]'), 'creator desk: record filled');
    const want = await creator.p.evaluate(r => window.CH_TRACK.creatorText(r, true).text, c1);
    ok((await text(creator, '[data-track-desk] [data-track-c]')).trim() === want, 'creator desk: matches the server figures', want);
    await creator.p.waitForSelector('[data-track-mine-ready]', { timeout: 20000 });
    ok(await creator.p.locator('[data-track-mine]').first().locator('li').count() <= 6, 'creator desk: list shows the latest six, the rest folded');
    if (await creator.p.locator('[data-track-more] summary').count()) await creator.p.click('[data-track-more] summary');
    const li = creator.p.locator(`[data-track-deal="${brief}"]`);
    ok(await li.count() === 1 && /On time, 20 days early|On time, 19 days early|On time, 21 days early/.test(await li.innerText()) && /Agreed date/.test(await li.innerText()), 'creator desk: the new deal is listed on time with its agreed date', await li.count() ? await li.innerText() : '');
    const ext = creator.p.locator('.tr-mine li', { hasText: 'extended from' });
    ok(c1.extended === 0 || await ext.count() > 0, 'creator desk: extended deals show the signed date too', c1.extended);
    if (OUT) await creator.p.locator('[data-track-desk]').screenshot({ path: path.join(OUT, 'tr-01-creator.png') });

    // open briefs carry the brand payment record
    const open = must(await rpc(brand, 'create_brief', { target_org: org, terms: { title: tag + ' open', budget_minor: 30000, currency: 'USD', deadline: day(25), usage: 'organic' } }));
    made.push(open);
    must(await rpc(brand, 'set_brief_status', { target_brief: open, next_status: 'open' }));
    await desk(creator);
    await creator.p.fill('form[data-live-form="opp-filter"] input[name="q"]', tag + ' open');
    await act(creator.p, () => creator.p.click('form[data-live-form="opp-filter"] button[type="submit"]'));
    ok(await filled(creator, '[data-live-open] [data-track-b]'), 'open brief: brand record filled');
    const bwant = await creator.p.evaluate(r => window.CH_TRACK.brandText(r, false).text, o1);
    ok((await text(creator, '[data-live-open] [data-track-b]')).trim() === bwant, 'open brief: shows the brand payment record', bwant);
    must(await rpc(creator, 'apply_to_brief', { target_brief: open, read_version: 1, application_note: 'Track record test' }));

    // business desk
    await desk(brand);
    ok(await filled(brand, '[data-track-own] [data-track-o]'), 'business desk: own payment record filled');
    const owant = await brand.p.evaluate(r => window.CH_TRACK.brandText(r, true).text, o1);
    ok((await text(brand, '[data-track-own] [data-track-o]')).trim() === owant, 'business desk: matches the server figures', owant);
    const appl = brand.p.locator('[data-live-briefs] > li', { hasText: tag + ' open' }).locator(`[data-track-c="${me}"]`);
    await filled(brand, `[data-live-briefs] [data-track-c="${me}"]`);
    ok(await appl.count() === 1 && /On time: \d+ of \d+ deals/.test(await appl.innerText()), 'business desk: applicant shows the creator record');
    if (OUT) await brand.p.locator('section:has([data-track-own])').first().screenshot({ path: path.join(OUT, 'tr-02-brand.png') });

    // public profile
    await brand.p.evaluate(id => { location.hash = '#/in/' + id; }, me);
    await brand.p.waitForSelector('[data-track-profile]', { timeout: 30000 });
    ok(await filled(brand, '[data-track-profile] [data-track-c]') && /On time: \d+ of \d+ deals/.test(await text(brand, '[data-track-profile]')), 'profile: Track record section');
    if (OUT) await brand.p.locator('[data-track-profile]').screenshot({ path: path.join(OUT, 'tr-03-profile.png') });

    // new accounts never show 0%
    const empty = await creator.p.evaluate(() => [window.CH_TRACK.creatorText(null).text, window.CH_TRACK.creatorText({ counted: 0, on_time_pct: null }).text, window.CH_TRACK.brandText({ counted: 0 }).text]);
    ok(empty[0] === 'New creator, no deliveries yet' && empty[1] === empty[0] && empty[2] === 'New brand, no payments due yet', 'new accounts: no-history wording', empty.join(' | '));
    const tws = (await rpc(third, 'my_workspaces')).data || [];
    if (tws.length) {
      const tr = (must(await rpc(third, 'org_payment_records', { target_orgs: [tws[0].org_id] })) || [])[0];
      ok(tr && tr.on_time_pct === null && tr.counted === 0, 'third: brand with no payments due has no percentage', JSON.stringify(tr));
      await desk(third);
      if (await filled(third, '[data-track-own] [data-track-o]')) ok(/New brand, no payments due yet/.test(await text(third, '[data-track-own]')), 'third desk: "New brand, no payments due yet"');
    }

    phone = await session('creator', { width: 390, height: 844 });
    await desk(phone);
    await filled(phone, '[data-track-desk] [data-track-c]');
    const over = await phone.p.evaluate(() => document.documentElement.scrollWidth - 390);
    ok(over <= 0, 'phone: delivery record fits 390 px', over);
    if (OUT) await phone.p.locator('[data-track-desk]').screenshot({ path: path.join(OUT, 'tr-04-phone.png') });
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
