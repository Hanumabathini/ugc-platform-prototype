/* Private creator roster and rehiring (HC-05.12) end to end against the REAL Supabase project.
 * The brand and creator sign a deal, the creator delivers and the brand approves. Then on #/creators:
 * - the roster lists the creator (approved work, last brief) for the brand; a creator who has not worked with the brand is not on it;
 * - the brand saves a private note and the preferred star; the creator cannot read the roster table, call roster functions or see a notice;
 * - an unrelated third account cannot read the roster or write to it (server);
 * - "Hire again" starts a new deal from the last approved brief with a new deadline and opens it;
 * - clearing the note and star keeps the past collaborator on the roster; the page fits a phone.
 * Both test briefs are closed afterwards.
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-roster.e2e.js [shots-dir]   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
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

  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  let brand, creator, third, briefId, newBrief;
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const org = ((await rpc(brand, 'my_hire_allowances')).data || [])[0];
    ok(org && org.org_id, 'brand: organization found');
    const before = ((await rpc(brand, 'org_roster', { target_org: org.org_id })).data || []);
    const title = 'E2E roster check ' + new Date().toISOString().slice(0, 16);
    const brief = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: { title, description: 'Test deal for the private roster.',
      budget_minor: 10000, currency: 'usd', deadline: day(20), deadline_time_zone: 'America/Chicago', usage: 'organic', deliverable_count: 1, revision_allowance: 1, platforms: 'TikTok' } });
    briefId = brief.data;
    await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'open' });
    const inv = await rpc(brand, 'invite_creator', { target_brief: briefId, target_creator: creator.me });
    await rpc(creator, 'respond_to_invitation', { target_invitation: inv.data, seen_version: 1, accept: true });
    const terms = { amount_minor: 10000, currency: 'USD', payment_due_days: 15, deliverables: 'One 30-second video.', production_deadline: day(20), revision_allowance: 1, usage: 'organic',
      whitelisting: 'not_permitted', exclusivity: 'None.', ai_and_likeness: 'not_permitted', cancellation_terms: 'Either party may cancel before production.',
      dispute_procedure: 'Resolve in writing within 10 business days.' };
    const ag = await rpc(brand, 'propose_agreement', { target_brief: briefId, target_creator: creator.me, terms });
    ok(!ag.error, 'brand: proposes terms', ag.error);
    const hash = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, ag.data);
    await rpc(brand, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    await rpc(creator, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    const mid = ((await rpc(brand, 'org_roster', { target_org: org.org_id })).data || []);
    ok(mid.length === before.length && !mid.some(r => r.last_brief === briefId), 'before approved work: this creator is not newly on the roster', mid.length + '/' + before.length);
    const sub = await rpc(creator, 'submit_delivery', { target_agreement: ag.data, submission_note: 'Round one', url: 'https://example.com/creator-hub-test/roster', assets: [] });
    ok(!sub.error, 'creator: delivers', sub.error);
    const ap = await rpc(brand, 'review_delivery', { target_submission: sub.data, approve: true, review_feedback: '' });
    ok(!ap.error, 'brand: approves the delivery', ap.error);

    // the roster in the UI
    const go = async (s, h) => { await s.p.evaluate(x => { location.hash = x; }, h); await s.p.waitForSelector('[data-creators-live][data-cl-ready="1"]', { timeout: 30000 }); };
    await go(brand, '#/creators');
    await brand.p.waitForSelector('[data-ro-ready]', { timeout: 30000 });
    const li = `[data-ro-id="${creator.me}"]`;
    await brand.p.waitForSelector(li, { timeout: 20000 });
    ok(/approved collaboration/.test(await brand.p.textContent(li)) && new RegExp(title.slice(0, 20)).test(await brand.p.textContent(li)), 'brand: roster shows the creator with the approved work');
    ok(!!(await brand.p.$(li + ' [data-ro-hire]')), 'brand: Hire again is offered');
    await brand.p.fill(li + ' input[name="note"]', 'Reliable, great hooks. Rehire for the spring launch.');
    await brand.p.check(li + ' input[name="preferred"]');
    await brand.p.click(li + ' [data-ro-save] button[type="submit"]');
    await brand.p.waitForSelector(li + '[data-ro-pref="1"]', { timeout: 20000 });
    ok(/Reliable, great hooks/.test(await brand.p.textContent(li + ' [data-ro-note]')) && !!(await brand.p.$(li + ' [data-ro-preferred]')), 'brand: private note and preferred star saved');
    await shot(brand.p, 'roster-brand-1280');

    // privacy and access
    const ct = await creator.p.evaluate(async () => { const x = await window.CH_AUTH.client.from('org_roster_notes').select('*'); return { n: (x.data || []).length, e: x.error && x.error.message }; });
    ok(ct.n === 0, 'creator: reads no roster rows', JSON.stringify(ct));
    const cr = await rpc(creator, 'org_roster', { target_org: org.org_id });
    ok(/not found/i.test(cr.error || ''), 'creator: cannot call the roster', cr.error);
    const cs = await rpc(creator, 'set_roster_entry', { target_org: org.org_id, target_creator: creator.me, entry_note: 'self', is_preferred: true });
    ok(/not found/i.test(cs.error || ''), 'creator: cannot write to the roster', cs.error);
    const cn = ((await rpc(creator, 'my_notifications', { page_size: 100 })).data || []).map(n => n.title + ' ' + n.body).join(' ');
    ok(!/roster|Reliable, great hooks/i.test(cn), 'creator: not told about the roster');
    const tr = await rpc(third, 'org_roster', { target_org: org.org_id });
    ok(/not found/i.test(tr.error || ''), 'third: cannot read the roster', tr.error);
    const tw = await rpc(third, 'set_roster_entry', { target_org: org.org_id, target_creator: creator.me, entry_note: 'x', is_preferred: false });
    ok(/not found/i.test(tw.error || ''), 'third: cannot write to the roster', tw.error);
    const tt = await third.p.evaluate(async () => (await window.CH_AUTH.client.from('org_roster_notes').select('org_id')).data.length);
    ok(tt === 0, 'third: reads no rows from the table', tt);

    // Hire again opens a new deal
    await brand.p.fill(li + ' [data-ro-hire] input[name="deadline"]', day(45));
    await brand.p.click(li + ' [data-ro-hire] button[type="submit"]');
    await brand.p.waitForFunction(c => /#\/deal-room\/live\/[0-9a-f-]{36}\/./.test(location.hash) && location.hash.includes(c), creator.me, { timeout: 30000 });
    newBrief = (brand.p.url().match(/deal-room\/live\/([0-9a-f-]{36})\//) || [])[1] || (await brand.p.evaluate(() => location.hash.match(/live\/([0-9a-f-]{36})\//)[1]));
    ok(newBrief && newBrief !== briefId, 'brand: Hire again opens a new deal (a new brief, not the old one)');
    const after = (await rpc(brand, 'org_roster', { target_org: org.org_id })).data || [];
    ok(after.some(r => r.creator_id === creator.me && r.preferred), 'roster still has the creator, starred');

    // clearing keeps a past collaborator
    await go(brand, '#/creators');
    await brand.p.waitForSelector(li, { timeout: 20000 });
    await brand.p.click(li + ' [data-ro-act="clear"]');
    await brand.p.waitForSelector(li + '[data-ro-pref="0"]', { timeout: 20000 });
    ok(!(await brand.p.$(li + ' [data-ro-note]')), 'brand: clearing the note and star keeps the past collaborator on the roster');
    await brand.p.setViewportSize({ width: 390, height: 844 });
    await go(brand, '#/creators');
    await brand.p.waitForSelector(li, { timeout: 20000 });
    const over = await brand.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'phone: roster fits without sideways scroll', over);
  } catch (e) {
    ok(false, 'run completed', e.message);
  } finally {
    for (const id of [briefId, newBrief]) if (id && brand) await rpc(brand, 'set_brief_status', { target_brief: id, next_status: 'closed' }).catch(() => {});
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
