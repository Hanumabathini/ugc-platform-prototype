/* Working milestones on a signed deal (HC-02.08, HC-08.07) end to end against the REAL Supabase project.
 * The brand and creator sign a deal. Then in the Deal Room:
 * - the brand adds a milestone; the creator sees it and is notified; the creator adds one too;
 * - the creator marks the brand's milestone done; the brand sees who finished it;
 * - only the author sees Edit/Remove; the author edits one; a finished milestone cannot be removed;
 * - the signed terms are untouched; the unrelated third account sees nothing and cannot change anything;
 * - a past date is refused with a readable message; the page fits a phone.
 * The test brief is closed afterwards.
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-milestones.e2e.js [shots-dir]   (BASE_URL optional) */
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
  let brand, creator, third, briefId;
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const org = ((await rpc(brand, 'my_hire_allowances')).data || [])[0];
    ok(org && org.org_id, 'brand: organization found');
    const title = 'E2E milestones check ' + new Date().toISOString().slice(0, 16);
    const brief = await rpc(brand, 'create_brief', { target_org: org.org_id, terms: { title, description: 'Test deal for working milestones.',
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
    const href = '#/deal-room/live/' + briefId + '/' + creator.me;
    const open = async s => {
      await s.p.evaluate(h => { location.hash = '#/deal-room/live'; setTimeout(() => { location.hash = h; }, 50); }, href);
      await s.p.waitForSelector('[data-live-ready="deal"]', { timeout: 30000 });
    };
    const early = await rpc(brand, 'add_deal_milestone', { target_brief: briefId, target_creator: creator.me, m_title: 'Too early', m_due: day(3), m_note: '' });
    ok(/once both sides have signed/.test(early.error || ''), 'server: no milestones before signing', early.error);
    const hash = await brand.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash').eq('id', id).single()).data.terms_hash, ag.data);
    await rpc(brand, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    const done = await rpc(creator, 'accept_agreement', { target_agreement: ag.data, quoted_hash: hash });
    ok(!done.error, 'both sign', done.error);

    // brand adds one in the Deal Room
    await open(brand);
    await brand.p.waitForSelector('[data-milestones-live] [data-ms-add]', { timeout: 20000 });
    ok(/No working milestones yet/.test(await brand.p.textContent('[data-milestones-live]')), 'brand: empty state before any milestone');
    const past = await rpc(brand, 'add_deal_milestone', { target_brief: briefId, target_creator: creator.me, m_title: 'Yesterday', m_due: day(-1), m_note: '' });
    ok(/from today to two years/.test(past.error || ''), 'server: a past date is refused with a readable message', past.error);
    await brand.p.fill('[data-ms-add] input[name="title"]', 'Share the script draft');
    await brand.p.fill('[data-ms-add] input[name="due"]', day(5));
    await brand.p.fill('[data-ms-add] input[name="note"]', 'Bullet points are fine.');
    await brand.p.click('[data-ms-add] button[type="submit"]');
    await brand.p.waitForSelector('[data-ms-list] [data-ms-id]', { timeout: 20000 });
    ok(/Share the script draft/.test(await brand.p.textContent('[data-ms-list]')) && /added by you/.test(await brand.p.textContent('[data-ms-list]')), 'brand: the milestone is listed as added by you');
    ok(!!(await brand.p.$('[data-ms-list] details.ms-edit')), 'brand: author sees Edit');

    // creator sees it, is notified, adds one, marks the brand one done
    await open(creator);
    await creator.p.waitForSelector('[data-ms-list] [data-ms-id]', { timeout: 20000 });
    ok(/Share the script draft/.test(await creator.p.textContent('[data-ms-list]')) && /added by the brand/.test(await creator.p.textContent('[data-ms-list]')), 'creator: sees the brand milestone');
    ok(!(await creator.p.$('[data-ms-list] details.ms-edit')), 'creator: no Edit or Remove on the brand milestone');
    const kinds = ((await rpc(creator, 'my_notifications', { page_size: 100 })).data || []).filter(n => n.brief_id === briefId).map(n => n.kind);
    ok(kinds.includes('milestone.added'), 'creator: notified of the new milestone', JSON.stringify(kinds));
    await creator.p.fill('[data-ms-add] input[name="title"]', 'Film the first take');
    await creator.p.fill('[data-ms-add] input[name="due"]', day(9));
    await creator.p.click('[data-ms-add] button[type="submit"]');
    await creator.p.waitForFunction(() => document.querySelectorAll('[data-ms-list] [data-ms-id]').length === 2, null, { timeout: 20000 });
    ok(true, 'creator: adds a milestone of their own');
    await creator.p.click('[data-ms-id][data-ms-state="open"]:has-text("Share the script draft") [data-ms-act="done"]');
    await creator.p.waitForSelector('[data-ms-id][data-ms-state="done"]', { timeout: 20000 });
    ok(/finished by you/.test(await creator.p.textContent('[data-ms-state="done"]')), 'creator: the brand milestone shows as done by you');

    // brand sees who finished it; cannot remove a finished milestone; edits its own open one
    await open(brand);
    await brand.p.waitForSelector('[data-ms-state="done"]', { timeout: 20000 });
    ok(/finished by the creator/.test(await brand.p.textContent('[data-ms-state="done"]')), 'brand: sees the creator finished it');
    ok(!(await brand.p.$('[data-ms-state="done"] details.ms-edit')), 'brand: a finished milestone has no Edit or Remove');
    const rows = (await rpc(brand, 'list_deal_milestones', { target_brief: briefId, target_creator: creator.me })).data || [];
    const finished = rows.find(r => r.done), theirs = rows.find(r => !r.done);
    const rm = await rpc(brand, 'delete_deal_milestone', { target_milestone: finished.id });
    ok(/stays on the record/.test(rm.error || ''), 'server: a finished milestone cannot be removed', rm.error);
    const edit = await rpc(brand, 'update_deal_milestone', { target_milestone: theirs.id, m_title: 'Edit by the wrong side', m_due: day(5), m_note: '' });
    ok(/Only the person who added/.test(edit.error || ''), "server: the brand cannot edit the creator's milestone", edit.error);
    await creator.p.reload(); await creator.p.waitForSelector('[data-ms-list] [data-ms-id]', { timeout: 30000 });
    await creator.p.click('[data-ms-id]:has-text("Film the first take") details.ms-edit summary');
    await creator.p.fill('[data-ms-id]:has-text("Film the first take") form[data-ms-edit] input[name="title"]', 'Film two takes');
    await creator.p.click('[data-ms-id]:has-text("Film the first take") form[data-ms-edit] button[type="submit"]');
    await creator.p.waitForSelector('[data-ms-id]:has-text("Film two takes")', { timeout: 20000 });
    ok(true, 'creator: edits own milestone');
    await shot(creator.p, 'milestones-creator');

    // signed terms untouched, third account locked out
    const after = await creator.p.evaluate(async id => (await window.CH_AUTH.client.from('agreement_versions').select('terms_hash, production_deadline').eq('id', id).single()).data, ag.data);
    ok(after.terms_hash === hash && after.production_deadline === day(20), 'signed terms and deadline are unchanged', JSON.stringify(after));
    const tl = await rpc(third, 'list_deal_milestones', { target_brief: briefId, target_creator: creator.me });
    ok(/not found/i.test(tl.error || ''), 'third: cannot list milestones', tl.error);
    const tr = await rpc(third, 'set_deal_milestone_done', { target_milestone: theirs.id, is_done: true });
    ok(/not found/i.test(tr.error || ''), 'third: cannot finish a milestone', tr.error);
    const tq = await third.p.evaluate(async () => (await window.CH_AUTH.client.from('deal_milestones').select('id')).data.length);
    ok(tq === 0, 'third: reads no rows from the table', tq);
    await brand.p.setViewportSize({ width: 390, height: 844 });
    await open(brand);
    await brand.p.waitForSelector('[data-ms-list]', { timeout: 20000 });
    const over = await brand.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'phone: milestones fit without sideways scroll', over);
  } catch (e) {
    ok(false, 'run completed', e.message);
  } finally {
    if (briefId && brand) await rpc(brand, 'set_brief_status', { target_brief: briefId, next_status: 'closed' }).catch(() => {});
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
