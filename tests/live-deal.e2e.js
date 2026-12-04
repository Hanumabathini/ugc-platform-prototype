/* Connected deal, end to end, against the REAL Supabase project (creator-hub-beta).
 *
 * Three real accounts, each in its own fresh browser context (= its own session):
 *   brand    posts a skincare brief, invites, signs, reviews, reports payment, rehires
 *   creator  applies, accepts the invitation and terms, delivers V1 and V2, confirms receipt
 *   third    an unrelated signed-in account that must see and change nothing
 * Then brand and creator sign in again from new contexts and must see the same signed
 * version, the approval and the rehire.
 *
 * Credentials are read from a local file (never committed):
 *   LIVE_CREDS=/path/to/test-login.txt node tests/live-deal.e2e.js [shots-dir]
 * The file holds three blocks with "Role:", "Email:" and "Password:" lines; the third
 * account is the block whose Full name contains "Unrelated".
 * Serve the repo first: python3 -m http.server 8765 */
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
  const txt = fs.readFileSync(process.env.LIVE_CREDS, 'utf8');
  const blocks = txt.split(/\n\s*\n/).map(b => ({
    role: (b.match(/^Role:\s*(.+)$/m) || [])[1], name: (b.match(/^Full name:\s*(.+)$/m) || [])[1],
    email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1]
  })).filter(b => b.email && b.password);
  const third = blocks.find(b => /Unrelated/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third), creator: blocks.find(b => b.role === 'creator'), third };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third, 'three test accounts in the credentials file');
  const browser = await chromium.launch();
  const errs = [];
  async function session(who, viewport) {
    const ctx = await browser.newContext({ viewport: viewport || { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await ctx.route('**/supabase.min.js', r => r.fulfill({ path: VENDOR, contentType: 'text/javascript' }));
    await ctx.route('**/fonts.g*/**', r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ' pageerror: ' + e.message));
    p.on('dialog', d => d.accept(d.type() === 'prompt' ? 'Not the agreed fee.' : undefined));
    await p.goto(BASE + '/auth.html');
    await p.fill('#loginEmail', C[who].email);
    await p.fill('#loginPassword', C[who].password);
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 20000 });
    await p.evaluate(() => { location.hash = '#/deal-room/live'; });
    await ready(p);
    return { ctx, p };
  }
  async function ready(p, kind) {
    await p.waitForSelector('[data-live-ready' + (kind ? '="' + kind + '"' : '') + '], [data-live-unavailable], [data-live-denied]', { timeout: 20000 });
  }
  async function go(p, hash, kind) { await p.evaluate(h => { location.hash = h; }, hash); await p.waitForTimeout(150); await ready(p, kind); }
  async function reload(p, kind) { await p.reload(); await ready(p, kind); }
  async function act(p, fn, kind) {
    await fn();
    await p.waitForFunction(() => { const r = document.querySelector('#drLive'); return r && !r.hasAttribute('aria-busy'); }, null, { timeout: 20000 });
    await p.waitForTimeout(200);
    await ready(p, kind);
    const e = await p.locator('[data-live-err]').first().innerText().catch(() => '');
    return e;
  }
  const shot = async (p, name) => { if (OUT) await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
  const view = p => p.locator('#drLive').innerText();

  const stampTitle = 'Barrier serum 30s demo ' + new Date().toISOString().slice(0, 16).replace('T', ' ');

  // 1. Brand: workspace and brief
  const brand = await session('brand');
  ok(await brand.p.locator('[data-live-banner]').count() === 1, 'brand: connected banner shown');
  if (await brand.p.locator('form[data-live-form="org"]').count()) {
    const e = await act(brand.p, async () => { await brand.p.fill('form[data-live-form="org"] input[name="name"]', 'Dewline Skincare (test)'); await brand.p.click('form[data-live-form="org"] button[type="submit"]'); });
    ok(!e, 'brand: brand workspace created', e);
  }
  const bf = 'form[data-live-form="brief"] ';
  await brand.p.fill(bf + 'input[name="title"]', stampTitle);
  await brand.p.fill(bf + 'input[name="budget"]', '450');
  await brand.p.selectOption(bf + 'select[name="usage"]', 'organic_and_paid');
  await brand.p.fill(bf + 'input[name="paidDays"]', '90');
  await brand.p.fill(bf + 'input[name="platforms"]', 'Instagram Reels, TikTok');
  await brand.p.fill(bf + 'textarea[name="description"]', 'One 30-second demo of the barrier serum: texture close-up, application, one honest result line. Fictional test brief.');
  let e = await act(brand.p, () => brand.p.click(bf + 'button[type="submit"]'));
  ok(!e, 'brand: skincare brief published', e);
  ok((await view(brand.p)).includes(stampTitle), 'brand: brief listed');
  await shot(brand.p, 'live-01-brand-desk');

  // 2. Creator: apply
  const creator = await session('creator');
  let li = creator.p.locator('#lvOpen ~ ul > li, section:has(#lvOpen) li').filter({ hasText: stampTitle }).first();
  ok(await li.count() === 1, 'creator: sees the open brief with its terms');
  ok(/America|UTC|\//.test(await li.innerText()), 'creator: deadline time zone shown');
  await li.locator('input[name="note"]').fill('Two serum demos in my portfolio; available next week.');
  e = await act(creator.p, () => li.locator('button[type="submit"]').click());
  ok(!e, 'creator: applied', e);
  await shot(creator.p, 'live-02-creator-applied');

  // 3. Third account: sees the open brief (marketplace) but no deal, no applicants
  const third = await session('third');
  ok(!(await view(third.p)).includes('Two serum demos in my portfolio'), 'third: cannot see the application note');

  // 4. Brand: invite the applicant
  await reload(brand.p);
  const bLi = brand.p.locator('section:has(#lvBriefs) > ul > li').filter({ hasText: stampTitle }).first();
  ok((await bLi.innerText()).includes('Test Creator'), 'brand: applicant listed with name');
  e = await act(brand.p, () => bLi.locator('button[data-live="invite"]').click(), 'deal');
  ok(!e, 'brand: invited creator, deal opened', e);
  const dealUrl = brand.p.url();
  const dealHash = '#' + dealUrl.split('#')[1];
  ok(/#\/deal-room\/live\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/.test(dealUrl), 'brand: deal has its own URL', dealUrl);

  // 5. Creator: accept invitation (from the deal link)
  await go(creator.p, dealHash, 'deal');
  e = await act(creator.p, () => creator.p.click('button[data-live="invite-yes"]'), 'deal');
  ok(!e, 'creator: accepted invitation', e);

  // 6. Brand: send terms v1
  await reload(brand.p, 'deal');
  ok(await brand.p.locator('[data-contacts="locked"]').count() === 1, 'brand: contacts locked before Handshake');
  e = await act(brand.p, () => brand.p.click('form[data-live-form="propose"] button[type="submit"]'), 'deal');
  ok(!e, 'brand: offer v1 sent', e);

  // 7. Creator counters (v2 carries creator acceptance), brand accepts v2
  await reload(creator.p, 'deal');
  await creator.p.click('button[data-live="show-counter"]');
  await creator.p.fill('form[data-live-form="counter"] input[name="amount"]', '500');
  e = await act(creator.p, () => creator.p.click('form[data-live-form="counter"] button[type="submit"]'), 'deal');
  ok(!e, 'creator: counteroffer v2 sent', e);
  ok((await view(creator.p)).includes('Waiting on the brand'), 'creator: whose turn is shown (brand)');
  await reload(brand.p, 'deal');
  ok((await view(brand.p)).includes('Your turn'), 'brand: sees it is their turn');
  ok(await brand.p.locator('article[data-version="1"][data-status="superseded"]').count() === 1, 'v1 superseded by the counter');
  e = await act(brand.p, () => brand.p.click('article[data-version="2"] button[data-live="accept"]'), 'deal');
  ok(!e, 'brand: accepted v2', e);
  const brandSigned = await brand.p.locator('[data-signed-version]').innerText();
  const brandHash = await brand.p.locator('article[data-version="2"] [data-hash]').innerText();
  ok(/Signed version 2/.test(brandSigned), 'brand: signed version 2', brandSigned);
  await shot(brand.p, 'live-03-brand-signed');

  await reload(creator.p, 'deal');
  ok((await creator.p.locator('[data-signed-version]').innerText()) === brandSigned, 'creator: sees the same signed version');
  ok((await creator.p.locator('article[data-version="2"] [data-hash]').innerText()) === brandHash, 'creator: same terms fingerprint as brand', brandHash);
  ok((await creator.p.locator('article[data-version="2"]').innerText()).includes('$500.00'), 'signed fee is the countered fee');

  // 8. Contacts: hidden until both consent, then shown
  ok(await creator.p.locator('[data-contacts="locked"]').count() === 1, 'creator: contacts still hidden after signing, before sharing');
  for (const [s, mail] of [[creator, C.creator.email], [brand, C.brand.email]]) {
    await s.p.fill('form[data-live-form="contact"] input[name="email"]', mail);
    e = await act(s.p, () => s.p.click('form[data-live-form="contact"] button[type="submit"]'), 'deal');
    ok(!e, 'contact card saved', e);
    e = await act(s.p, () => s.p.click('button[data-live="consent"]'), 'deal');
    ok(!e, 'consent to share', e);
  }
  await reload(creator.p, 'deal');
  ok((await creator.p.locator('[data-contacts="open"]').innerText()).includes(C.brand.email), 'creator: brand contact visible after both shared');

  // 9. Third account: no rows, cannot write, direct link denied
  await go(third.p, '#/deal-room/live');
  ok(!(await view(third.p)).includes(stampTitle + '</a>') && (await third.p.locator('[data-live-deals]').count()) === 0, 'third: no connected deals listed');
  await go(third.p, dealHash);
  ok(await third.p.locator('[data-live-denied]').count() === 1, 'third: direct deal link denied');
  await shot(third.p, 'live-04-third-denied');
  const ids = dealHash.split('/').slice(-2);
  const probe = await third.p.evaluate(async ([briefId, creatorId]) => {
    const c = window.CH_AUTH.client, out = {};
    const n = async q => { const r = await q; return r.error ? 'error:' + r.error.message : (r.data || []).length; };
    out.deals = (await c.rpc('my_deals')).data.filter(d => d.brief_id === briefId).length;
    out.agreements = await n(c.from('agreement_versions').select('id').eq('brief_id', briefId));
    out.acceptances = await n(c.from('agreement_acceptances').select('agreement_id'));
    out.applications = await n(c.from('applications').select('id').eq('brief_id', briefId));
    out.invitations = await n(c.from('invitations').select('id').eq('brief_id', briefId));
    out.messages = await n(c.from('messages').select('id').eq('brief_id', briefId));
    out.obligations = await n(c.from('payment_obligations').select('id'));
    out.applicants = (await c.rpc('brief_applicants', { target_brief: briefId })).data.length;
    out.invite = (await c.rpc('invite_creator', { target_brief: briefId, target_creator: creatorId })).error ? 'refused' : 'ALLOWED';
    out.propose = (await c.rpc('propose_agreement', { target_brief: briefId, target_creator: creatorId, terms: {} })).error ? 'refused' : 'ALLOWED';
    out.msg = (await c.rpc('send_message', { target_brief: briefId, target_creator: creatorId, message_body: 'hi' })).error ? 'refused' : 'ALLOWED';
    out.status = (await c.from('briefs').update({ status: 'closed' }).eq('id', briefId).select('id'));
    out.status = out.status.error ? 'refused' : (out.status.data || []).length;
    return out;
  }, ids);
  ok(probe.deals === 0 && probe.agreements === 0 && probe.acceptances === 0 && probe.applications === 0 && probe.invitations === 0 && probe.messages === 0 && probe.obligations === 0 && probe.applicants === 0,
    'third: zero rows on every private table', JSON.stringify(probe));
  ok(probe.invite === 'refused' && probe.propose === 'refused' && probe.msg === 'refused' && (probe.status === 'refused' || probe.status === 0), 'third: every write refused', JSON.stringify(probe));

  // 10. Signed terms immutable, even for a party
  const imm = await brand.p.evaluate(async briefId => {
    const c = window.CH_AUTH.client;
    const v = (await c.from('agreement_versions').select('id, amount_minor, terms_hash').eq('brief_id', briefId).order('version')).data;
    const up = await c.from('agreement_versions').update({ amount_minor: 1 }).eq('id', v[1].id).select('id');
    const del = await c.from('agreement_acceptances').delete().eq('agreement_id', v[1].id).select('agreement_id');
    const ins = await c.from('agreement_acceptances').insert({ agreement_id: v[0].id, party: 'business', accepted_by: (await c.auth.getUser()).data.user.id, terms_hash: v[0].terms_hash });
    const stale = await c.rpc('accept_agreement', { target_agreement: v[0].id, quoted_hash: v[0].terms_hash });
    const after = (await c.from('agreement_versions').select('amount_minor').eq('id', v[1].id)).data[0].amount_minor;
    return { up: up.error ? 'refused' : (up.data || []).length, del: del.error ? 'refused' : (del.data || []).length, ins: ins.error ? 'refused' : 'ALLOWED', stale: stale.error ? 'refused' : 'ALLOWED:' + stale.data, after };
  }, ids[0]);
  ok((imm.up === 'refused' || imm.up === 0) && (imm.del === 'refused' || imm.del === 0) && imm.ins === 'refused' && imm.stale === 'refused' && imm.after === 50000,
    'signed version cannot be edited, unsigned, or replaced by a stale version', JSON.stringify(imm));

  // 11. Delivery: V1, changes, V2, approve
  await reload(creator.p, 'deal');
  await creator.p.fill('form[data-live-form="submit"] input[name="url"]', 'https://example.com/creator-hub-test/v1');
  e = await act(creator.p, () => creator.p.click('form[data-live-form="submit"] button[type="submit"]'), 'deal');
  ok(!e, 'creator: V1 submitted', e);
  await reload(brand.p, 'deal');
  e = await act(brand.p, () => brand.p.click('form[data-live-form="review"] button[value="changes"]'), 'deal');
  ok(/Write what should change/.test(e), 'brand: change request needs written feedback', e);
  await brand.p.fill('form[data-live-form="review"] textarea[name="feedback"]', 'Open on the texture close-up; the hook lands late.');
  e = await act(brand.p, () => brand.p.click('form[data-live-form="review"] button[value="changes"]'), 'deal');
  ok(!e, 'brand: requested changes on V1', e);
  // HC-09.10: the brand approves concept v1 before V2, so V2 (not V1) is linked to it
  const cv = await creator.p.evaluate(async ([briefId, creatorId]) => {
    const c = window.CH_AUTH.client;
    const d = await c.rpc('save_concept_draft', { target_brief: briefId, draft: { deliverable: 'One video', hooks: ['E2E hook'], beats: ['Open on the texture'], shots: ['Close-up'], cta: 'Shop now', captions: '', onScreen: '', notes: '' } });
    if (d.error) return { error: d.error.message };
    const n = await c.rpc('save_concept_version', { target_brief: briefId, version_label: 'E2E concept' });
    if (n.error) return { error: n.error.message };
    const st = await c.rpc('my_concept_studio', { target_brief: briefId, target_creator: creatorId });
    const v = st.data.versions.find(x => x.version === n.data);
    const sh = await c.rpc('share_concept_version', { target_version: v.id });
    return { id: v.id, version: n.data, error: sh.error && sh.error.message };
  }, ids);
  ok(cv && !cv.error && cv.id, 'creator: concept version shared for review', JSON.stringify(cv));
  const dec = await brand.p.evaluate(async id => { const r = await window.CH_AUTH.client.rpc('decide_concept', { target_version: id, approve: true, decision_feedback: 'Approved by the e2e run' }); return r.error ? r.error.message : r.data; }, cv.id);
  ok(dec === 'approved', 'brand: concept approved', dec);
  await reload(creator.p, 'deal');
  await creator.p.fill('form[data-live-form="submit"] input[name="url"]', 'https://example.com/creator-hub-test/v2');
  e = await act(creator.p, () => creator.p.click('form[data-live-form="submit"] button[type="submit"]'), 'deal');
  ok(!e, 'creator: V2 submitted', e);
  ok(await creator.p.locator('[data-rounds] li').count() === 2 && (await view(creator.p)).includes('/v1'), 'V1 kept alongside V2');
  ok(await creator.p.locator('[data-round="1"] [data-concept-link]').count() === 0 && (await creator.p.locator('[data-round="2"] [data-concept-link]').getAttribute('data-concept-link')) === String(cv.version),
    'HC-09.10: V2 shows "Built on approved concept v' + cv.version + '", V1 (before approval) shows none');
  const links = await brand.p.evaluate(async ([briefId, creatorId]) => (await window.CH_AUTH.client.from('delivery_submissions').select('round, concept_version_id, concept_version').eq('brief_id', briefId).eq('creator_id', creatorId).order('round')).data, ids);
  ok(links.length === 2 && links[0].concept_version_id === null && links[1].concept_version_id === cv.id, 'HC-09.10: server links V2 to the approved concept id (brand reads it too)', JSON.stringify(links));
  await reload(brand.p, 'deal');
  e = await act(brand.p, () => brand.p.click('form[data-live-form="review"] button[value="approve"]'), 'deal');
  ok(!e, 'brand: approved V2', e);
  await reload(creator.p, 'deal');
  ok(await creator.p.locator('[data-work="entry"]').count() === 1, "creator: approval shows on the creator's side with a Work History entry");

  // 12. Money: reported is not received until the creator confirms
  e = await act(brand.p, () => brand.p.click('form[data-live-form="pay"] button[type="submit"]'), 'deal');
  ok(!e, 'brand: payment reported', e);
  await reload(creator.p, 'deal');
  let sum = await creator.p.locator('[data-pay-summary]').innerText();
  ok(/not yet confirmed \$500\.00/.test(sum) && /Confirmed received \$0\.00/.test(sum), 'creator: reported shown separately from received', sum);
  e = await act(creator.p, () => creator.p.click('button[data-live="received"]'), 'deal');
  ok(!e, 'creator: confirmed receipt', e);
  sum = await creator.p.locator('[data-pay-summary]').innerText();
  ok(/Confirmed received \$500\.00/.test(sum), 'creator: confirmed amount counted', sum);
  await shot(creator.p, 'live-05-creator-approved-paid');

  // 12b. HC-04.06 portfolio permission on this fresh deal: hidden until the brand agrees, withdrawable, ask again
  {
    const call = (s, n, a) => s.p.evaluate(async ([n, a]) => { const r = await window.CH_AUTH.client.rpc(n, a); return { data: r.data, error: r.error && r.error.message }; }, [n, a || {}]);
    const orig = (await call(creator, 'my_creator_profile')).data;
    const shape = o => ({ name: o.name, headline: o.headline, about: o.about, loc: o.loc, listed: !!o.listed, pron: o.pron, niches: o.niches, skills: o.skills,
      formats: o.formats, services: o.services, langs: o.langs, rate: o.rate, turn: o.turn, usage: o.usage, openTo: o.openTo, availability: o.availability,
      portfolio: (o.portfolio || []).filter(x => !/^E2E paid piece /.test(x.title)).map(x => ({ title: x.title, type: x.type, brand: x.brand, format: x.format, link: x.link, result: x.result,
        media: x.media ? x.media.id : '', deal: x.deal || '', attested: !!x.attested })), exp: o.exp, partners: o.partners });
    const back = shape(orig), title = 'E2E paid piece ' + Date.now();
    const brandSees = async () => ((await call(brand, 'creator_profile', { target: ids[1] })).data || { portfolio: [] }).portfolio.some(x => x.title === title);
    const pcState = async (pg) => { await pg.waitForSelector('[data-consent-live][data-pc-ready]', { timeout: 20000 }); return pg.getAttribute('[data-consent-live]', 'data-pc-ready'); };
    try {
      const sv = await call(creator, 'save_creator_profile', { profile: Object.assign({}, back, { portfolio: back.portfolio.slice(0, 5).concat([{ title, type: 'paid', deal: ids[0], format: '9:16' }]) }) });
      const mine = sv.data && sv.data.portfolio.find(x => x.title === title);
      ok(!sv.error && mine && mine.shown === false && mine.consent === 'pending' && mine.deal === ids[0], 'HC-04.06 creator: paid piece linked to the deal is pending and hidden', sv.error || JSON.stringify(mine));
      ok(!(await brandSees()), 'HC-04.06 brand: the pending piece is not on the creator profile');
      await reload(brand.p, 'deal');
      ok(await pcState(brand.p) === 'pending' && (await brand.p.innerText('[data-consent-live]')).includes(title), 'HC-04.06 brand: deal page shows the request with the piece');
      await shot(brand.p, 'live-05b-portfolio-permission-request');
      await brand.p.click('[data-consent-live] [data-pc-act="grant"]');
      await brand.p.waitForSelector('[data-consent-live][data-pc-ready="granted"]', { timeout: 20000 });
      ok(await brandSees(), 'HC-04.06 brand: granted piece now shows on the creator profile');
      const nk = ((await call(creator, 'my_notifications')).data || []).map(n => n.kind);
      ok(nk.includes('portfolio.consent_granted'), 'HC-04.06 creator: notified that the brand agreed', nk.slice(0, 6).join(','));
      // the confirm() is accepted by the page-wide dialog handler
      await brand.p.fill('[data-consent-live] [data-pc-note]', 'Embargoed until launch');
      await brand.p.click('[data-consent-live] [data-pc-act="revoke"]');
      await brand.p.waitForSelector('[data-consent-live][data-pc-ready="revoked"]', { timeout: 20000 });
      ok(!(await brandSees()), 'HC-04.06 brand: withdrawing hides the piece again');
      await reload(creator.p, 'deal');
      ok(await pcState(creator.p) === 'revoked' && /Embargoed until launch/.test(await creator.p.innerText('[data-consent-live]')), 'HC-04.06 creator: sees the withdrawal and the brand note');
      await creator.p.click('[data-consent-live] [data-pc-act="ask"]');
      await creator.p.waitForSelector('[data-consent-live][data-pc-ready="pending"]', { timeout: 20000 });
      ok(true, 'HC-04.06 creator: asked again');
      const tp = await call(third, 'portfolio_consent', { target_brief: ids[0], target_creator: ids[1] });
      const td = await call(third, 'decide_portfolio_consent', { target_brief: ids[0], target_creator: ids[1], grant_consent: true });
      ok(/Deal not found/.test(tp.error || '') && /not found/.test(td.error || ''), 'HC-04.06 third: cannot read or decide the request', (tp.error || 'ALLOWED') + ' / ' + (td.error || 'ALLOWED'));
      const cd = await call(creator, 'decide_portfolio_consent', { target_brief: ids[0], target_creator: ids[1], grant_consent: true });
      ok(/not found/.test(cd.error || ''), 'HC-04.06 creator: cannot approve their own request', cd.error || 'ALLOWED');
    } finally {
      const r = await call(creator, 'save_creator_profile', { profile: back });
      ok(!r.error, 'cleanup: creator portfolio restored', r.error);
    }
  }

  // 13. Public card opt-in: both approve exact text
  await brand.p.reload(); await ready(brand.p, 'deal');
  e = await act(brand.p, () => brand.p.click('form[data-live-form="card"] button[type="submit"]'), 'deal');
  ok(!e, 'brand: card text saved', e);
  e = await act(brand.p, () => brand.p.click('button[data-live="card-yes"]'), 'deal');
  ok(!e, 'brand: approved card', e);
  const pubBefore = await third.p.evaluate(async id => (await window.CH_AUTH.client.rpc('public_work_cards', { target_creator: id })).data.length, ids[1]);
  ok(pubBefore === 0, 'card not public with only one approval (and creator not discoverable)');
  // HC-12.09: both approve -> public on the creator's own portfolio view; the creator withdraws -> gone at once
  const myCards = () => creator.p.evaluate(async id => ((await window.CH_AUTH.client.rpc('public_work_cards', { target_creator: id })).data || []).length, ids[1]);
  await creator.p.evaluate(h => { location.hash = '#/deal-room/live'; setTimeout(() => { location.hash = h; }, 50); }, dealHash); await ready(creator.p, 'deal');
  ok(await myCards() === 0, 'HC-12.09 creator: card not public before the creator approves');
  e = await act(creator.p, () => creator.p.click('button[data-live="card-yes"]'), 'deal');
  ok(!e && await creator.p.getAttribute('[data-card-public]', 'data-card-public') === '1', 'HC-12.09 creator: both approved, card shown as public', e);
  ok(await myCards() === 1, 'HC-12.09 server: the card is on the public portfolio');
  e = await act(creator.p, () => creator.p.click('button[data-live="card-no"]'), 'deal');
  ok(!e && await creator.p.getAttribute('[data-card-public]', 'data-card-public') === '0', 'HC-12.09 creator: withdrawn, card shown as private', e);
  ok(await myCards() === 0, 'HC-12.09 server: the card left the public portfolio at once');
  ok(!!(await creator.p.$('button[data-live="card-yes"]')) && !(await creator.p.$('button[data-live="card-no"]')), 'HC-12.09 creator: can approve again; no withdraw button without an approval');
  await reload(brand.p, 'deal');
  ok(/Creator not approved/.test(await brand.p.innerText('[data-card-public]')), 'HC-12.09 brand: sees the creator withdrew');

  // 14. Rehire: new brief + invitation, no terms carried over
  await reload(brand.p, 'deal');
  e = await act(brand.p, () => brand.p.click('form[data-live-form="rehire"] button[type="submit"]'), 'deal');
  ok(!e, 'brand: rehired', e);
  const rehireHash = '#' + brand.p.url().split('#')[1];
  ok(rehireHash !== dealHash, 'rehire is a new deal');
  ok((await view(brand.p)).includes('Invitation: pending') && await brand.p.locator('article[data-version]').count() === 0, 'rehire: invitation pending, no agreement carried over');
  await shot(brand.p, 'live-06-brand-rehire');

  // 15. Fresh sign-ins: everything persisted
  for (const s of [brand, creator, third]) await s.ctx.close();
  const brand2 = await session('brand');
  const creator2 = await session('creator', { width: 390, height: 844 });
  for (const [s, who] of [[brand2, 'brand'], [creator2, 'creator']]) {
    const t = await view(s.p);
    ok(t.includes(stampTitle), who + ' (fresh sign-in): both deals listed');
    await go(s.p, dealHash, 'deal');
    ok((await s.p.locator('[data-signed-version]').innerText()) === brandSigned, who + ' (fresh sign-in): same signed version');
    ok((await s.p.locator('article[data-version="2"] [data-hash]').innerText()) === brandHash, who + ' (fresh sign-in): same fingerprint');
    ok(await s.p.locator('[data-work="entry"]').count() === 1, who + ' (fresh sign-in): approval and Work History persisted');
    await go(s.p, rehireHash, 'deal');
    ok((await view(s.p)).includes('Invitation: pending'), who + ' (fresh sign-in): rehire invitation persisted');
  }
  await go(creator2.p, dealHash, 'deal');
  await shot(creator2.p, 'live-07-creator-mobile-fresh');
  ok(await creator2.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'creator 390px: no horizontal overflow');

  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
