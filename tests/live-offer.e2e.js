/* Offer expiry and withdrawal (HC-07.09) end to end against the REAL Supabase project.
 * PHASE=setup (default):
 *   Deal W: the brand sends terms from the Deal Room with "Offer open for 5 days". Both sides see the
 *     open-until date. The brand withdraws the offer with a reason; the creator sees Withdrawn and cannot
 *     accept, counter or withdraw it; the brand can send revised terms. The third account sees nothing.
 *   Deal E: the brand sends terms open for 1 day. Its id is written to OFFER_STATE for the check phase.
 * Between phases the E offer window is moved into the past by SQL (the test cannot wait a day).
 * PHASE=check: the creator sees Expired, cannot accept (server says "expired on"), counters with new terms
 *   from the Deal Room, and the counteroffer is open for 14 days. Test briefs are closed afterwards.
 * LIVE_CREDS=... [BASE_URL=...] [PHASE=setup|check] [OFFER_STATE=file] node tests/live-offer.e2e.js [shots-dir] */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
const PHASE = process.env.PHASE || 'setup';
const STATE = process.env.OFFER_STATE || path.join(OUT || '/tmp', 'offer-state.json');
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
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
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    return { ctx, p, me: await p.evaluate(() => window.CH_AUTH.user.id) };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);
  const hashOf = (s, id) => s.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, id);
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const terms = { amount_minor: 10000, currency: 'USD', payment_due_days: 15, deliverables: 'One 30-second video.', production_deadline: day(10), revision_allowance: 1, usage: 'organic',
    whitelisting: 'not_permitted', exclusivity: 'None.', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production.', dispute_procedure: 'Resolve in writing within 10 business days.' };

  let brand, creator, third; const briefs = [];
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const open = async (s, briefId) => {
      const href = '#/deal-room/live/' + briefId + '/' + creator.me;
      await s.p.evaluate(h => { location.hash = '#/deal-room/live'; setTimeout(() => { location.hash = h; }, 50); }, href);
      await s.p.waitForSelector('[data-live-ready="deal"] [data-live-status]', { timeout: 30000 });
    };
    const txt = (s, sel) => s.p.textContent(sel);

    if (PHASE === 'setup') {
      const org = ((await rpc(brand, 'my_hire_allowances')).data || [])[0];
      ok(org && org.org_id, 'brand: organization found');
      async function invited(tag) {
        const title = 'E2E offer ' + tag + ' ' + new Date().toISOString().slice(0, 16);
        const brief = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: { title, description: 'Test deal for offer expiry and withdrawal.',
          budget_minor: 10000, currency: 'usd', deadline: day(10), deadline_time_zone: 'America/Chicago', usage: 'organic', deliverable_count: 1, revision_allowance: 1, platforms: 'TikTok' } });
        const briefId = brief.data; briefs.push(briefId);
        await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' });
        const inv = await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creator.me });
        const r = await rpc(creator, 'respond_to_invitation', { target_invitation: inv.data, seen_version: 1, accept: true });
        ok(!brief.error && !r.error, 'deal ' + tag + ': brief created and invitation accepted', brief.error || r.error);
        return { briefId, title };
      }

      // ---- Deal W: offer sent from the Deal Room, open 5 days, then withdrawn
      const W = await invited('W');
      await open(brand, W.briefId);
      const form = 'form[data-live-form="propose"]';
      ok(await brand.p.$(form + ' input[name="offerDays"]'), 'W brand: terms form asks how long the offer stays open');
      ok((await brand.p.inputValue(form + ' input[name="offerDays"]')) === '14', 'W brand: 14 days by default');
      await brand.p.fill(form + ' input[name="offerDays"]', '5');
      await brand.p.click(form + ' button[type="submit"]');
      await brand.p.waitForSelector('[data-offer-until]', { timeout: 20000 });
      ok((await brand.p.getAttribute('[data-offer-until]', 'data-offer-until')) === day(5), 'W brand: open until today + 5 days', await brand.p.getAttribute('[data-offer-until]', 'data-offer-until'));
      const wRow = ((await rpc(brand, 'my_deals')).data || []).find(d => d.brief_id === W.briefId);
      const wAg = wRow && wRow.latest_agreement_id;
      await open(creator, W.briefId);
      ok(/Offer open until/.test(await txt(creator, '[data-offer-until]')), 'W creator: sees the open-until date');
      ok(!(await creator.p.$('[data-live="offer-withdraw"]')), 'W creator: no Withdraw on the brand\'s offer');
      const cw = await rpc(creator, 'withdraw_offer', { target_agreement: wAg, reason: '' });
      ok(/Only the side that made this offer/.test(cw.error || ''), 'W server: the creator cannot withdraw the brand\'s offer', cw.error);
      const tw = await rpc(third, 'withdraw_offer', { target_agreement: wAg, reason: '' });
      ok(/not found/i.test(tw.error || ''), 'third: cannot withdraw it', tw.error);
      await open(brand, W.briefId);
      brand.p.once('dialog', d => d.accept('Budget moved to next month'));
      await brand.p.click('[data-live="offer-withdraw"]');
      await brand.p.waitForSelector('[data-offer-withdrawn]', { timeout: 20000 });
      ok(/Withdrawn by the brand/.test(await txt(brand, '[data-offer-withdrawn]')) && /Budget moved/.test(await txt(brand, '[data-offer-withdrawn]')), 'W brand: shows Withdrawn with the reason');
      ok(!!(await brand.p.$('details form[data-live-form="propose"]')), 'W brand: can send revised terms');
      await open(creator, W.briefId);
      ok(/Withdrawn/.test(await txt(creator, '[data-version] h3')), 'W creator: version shows Withdrawn');
      ok(!(await creator.p.$('[data-live="accept"]')) && !(await creator.p.$('form[data-live-form="counter"]')), 'W creator: no Accept or Counter on a withdrawn offer');
      const wa = await rpc(creator, 'accept_agreement', { target_agreement: wAg, quoted_hash: await hashOf(creator, wAg) });
      ok(/withdrawn/.test(wa.error || ''), 'W server: accepting a withdrawn offer is refused', wa.error);
      ok(/withdrew version 1/.test(await txt(creator, '[data-live-ready="deal"]')), 'W creator: timeline records the withdrawal');
      const cn = ((await rpc(creator, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === W.briefId).map(n => n.kind);
      ok(cn.includes('offer.withdrawn'), 'W creator: notified of the withdrawal', JSON.stringify(cn));
      const tD = await third.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_withdrawals').select('*').eq('agreement_id', id)).data, wAg);
      ok(Array.isArray(tD) && tD.length === 0, 'third: cannot read the withdrawal', JSON.stringify(tD));
      await shot(creator.p, 'offer-withdrawn-creator');

      // ---- Deal E: open 1 day; the check phase runs after the window is moved into the past
      const E = await invited('E');
      const e = await rpc(brand, 'propose_agreement', { target_brief: E.briefId, target_creator: creator.me, terms: { ...terms, offer_valid_days: 1 } });
      ok(!e.error, 'E: offer open for 1 day sent', e.error);
      const bad = await rpc(brand, 'propose_agreement', { target_brief: E.briefId, target_creator: creator.me, terms: { ...terms, offer_valid_days: 61 } });
      ok(/1 to 60 days/.test(bad.error || ''), 'E server: more than 60 days refused', bad.error);
      fs.writeFileSync(STATE, JSON.stringify({ briefE: E.briefId, agE: e.data, briefW: W.briefId }));
      console.log('OFFER_STATE ' + STATE + ' agreement ' + e.data);
      briefs.splice(briefs.indexOf(E.briefId), 1); // keep E open for the check phase
    } else {
      const st = JSON.parse(fs.readFileSync(STATE, 'utf8'));
      briefs.push(st.briefE);
      await open(creator, st.briefE);
      ok(/Expired/.test(await txt(creator, '[data-version] h3')), 'E creator: version shows Expired');
      ok(!!(await creator.p.$('[data-offer-expired]')) && /expired at the end of/.test(await txt(creator, '[data-offer-expired]')), 'E creator: says when it expired');
      ok(!(await creator.p.$('[data-live="accept"]')), 'E creator: no Accept button');
      const ea = await rpc(creator, 'accept_agreement', { target_agreement: st.agE, quoted_hash: await hashOf(creator, st.agE) });
      ok(/expired on/.test(ea.error || ''), 'E server: accepting an expired offer is refused', ea.error);
      const row = ((await rpc(creator, 'my_deals')).data || []).find(d => d.brief_id === st.briefE);
      ok(row && row.latest_status === 'expired', 'E server: my_deals shows expired', row && row.latest_status);
      await creator.p.click('[data-live="show-counter"]');
      const cf = 'form[data-live-form="counter"]';
      await creator.p.fill(cf + ' input[name="amount"]', '120');
      await creator.p.click(cf + ' button[type="submit"]');
      await creator.p.waitForSelector('[data-version="2"] [data-offer-until]', { timeout: 20000 });
      ok((await creator.p.getAttribute('[data-version="2"] [data-offer-until]', 'data-offer-until')) === day(14), 'E creator: the counteroffer is open for 14 days');
      await open(brand, st.briefE);
      ok(/One side accepted/.test(await txt(brand, '[data-version="2"] h3')) && !!(await brand.p.$('[data-version="2"] [data-live="accept"]')), 'E brand: can accept the counteroffer');
      ok(/Expired/.test(await txt(brand, '[data-version="1"] h3')) || /Replaced/.test(await txt(brand, '[data-version="1"] h3')), 'E brand: version 1 no longer open');
      await shot(brand.p, 'offer-countered-brand');
      await creator.p.setViewportSize({ width: 390, height: 844 });
      const ov = await creator.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      ok(ov <= 1, 'phone: deal room fits without sideways scroll', ov);
      if (st.briefW) briefs.push(st.briefW);
    }
  } catch (e) {
    ok(false, 'run completed', e.message);
  } finally {
    for (const b of briefs) if (brand) await rpc(brand, 'set_brief_status', { target_brief: b, next_status: 'closed' }).catch(() => {});
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
