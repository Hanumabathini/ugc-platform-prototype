/* HC-13.06 realtime updates end to end against the REAL Supabase project.
 * - Each signed-in page subscribes to its own notifications (data-realtime="subscribed").
 * - Brand invites the creator: the creator's unread badge and desk update within seconds, with no
 *   reload and well before the 60 s poll; the desk says it changed and "Show the latest" lists it.
 * - Brand proposes terms: the creator's open deal page says so within seconds; the button shows them.
 * - The page is never reloaded under the person: a draft being typed stays, and the notice stays in view.
 * - Privacy: the unrelated account subscribing with the creator's user_id receives nothing.
 * LIVE_CREDS=... node tests/live-realtime.e2e.js [shots-dir]   (BASE_URL optional) */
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
  const tag = 'RT' + Date.now().toString(36);
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const must = r => { if (r.error) throw new Error(r.error); return r.data; };
  const TERMS = { amount_minor: 12000, currency: 'USD', payment_due_days: 15, deliverables: 'One vertical video (realtime test).',
    revision_allowance: 1, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted',
    cancellation_terms: 'Either party may cancel before production with written notice.', dispute_procedure: 'Written resolution attempt within 10 business days.' };
  const made = [];
  let brand, creator, third;
  const subscribed = s => s.p.waitForFunction(() => document.documentElement.getAttribute('data-realtime') === 'subscribed', null, { timeout: 30000 }).then(() => true, () => false);
  const badge = s => s.p.evaluate(() => window.CH_NOTIF_UNREAD);
  try {
    [brand, creator, third] = await Promise.all([session('brand'), session('creator'), session('third')]);
    const me = await creator.p.evaluate(() => window.CH_AUTH.user.id);
    const ws = must(await rpc(brand, 'my_workspaces'));
    const org = (ws.find(w => w.is_active) || ws[0]).org_id;
    ok(await subscribed(creator), 'creator: realtime subscribed');
    ok(await subscribed(brand), 'brand: realtime subscribed');

    // privacy probe: the third account listens with the creator's id
    await third.p.evaluate(id => {
      window.__leak = 0;
      window.__probe = window.CH_AUTH.client.channel('probe-' + Date.now())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + id }, () => { window.__leak++; })
        .subscribe(s => { window.__probeState = s; });
    }, me);
    await third.p.waitForFunction(() => window.__probeState === 'SUBSCRIBED', null, { timeout: 30000 }).catch(() => {});

    // desk updates on invitation
    const brief = must(await rpc(brand, 'create_brief', { target_org: org, terms: { title: tag + ' deal', budget_minor: 12000, currency: 'USD', deadline: day(20), usage: 'organic' } }));
    made.push(brief);
    must(await rpc(brand, 'set_brief_status', { target_brief: brief, next_status: 'open' }));
    await creator.p.evaluate(() => { location.hash = '#/settings'; }); await creator.p.waitForTimeout(150);
    await creator.p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(creator.p, 'desk');
    const before = await badge(creator);
    const t0 = Date.now();
    const inv = must(await rpc(brand, 'invite_creator', { target_brief: brief, target_creator: me }));
    const gotBadge = await creator.p.waitForFunction(b => window.CH_NOTIF_UNREAD > b, before, { timeout: 15000 }).then(() => true, () => false);
    const ms = Date.now() - t0;
    ok(gotBadge && ms < 15000, 'creator: badge updated by realtime in ' + ms + ' ms (poll is 60 s)', ms);
    ok(await creator.p.waitForSelector('#drLive [data-live-changed]', { timeout: 15000 }).then(() => true, () => false), 'creator desk: "Your deals changed" notice');
    await creator.p.click('#drLive [data-live="live-latest"]');
    const desk = await creator.p.waitForFunction(t => { const e = document.querySelector('#drLive'); return e && e.hasAttribute('data-live-ready') && e.innerText.includes(t); }, tag + ' deal', { timeout: 15000 }).then(() => true, () => false);
    ok(desk, 'creator desk: "Show the latest" lists the new invitation without a page reload');
    if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'rt-01-desk.png') });

    // deal page reloads itself when the brand proposes terms
    must(await rpc(creator, 'respond_to_invitation', { target_invitation: inv, seen_version: 1, accept: true }));
    await creator.p.evaluate(([b, c]) => { location.hash = '#/deal-room/live/' + b + '/' + c; }, [brief, me]);
    await ready(creator.p);
    must(await rpc(brand, 'propose_agreement', { target_brief: brief, target_creator: me, terms: Object.assign({}, TERMS, { production_deadline: day(20) }) }));
    ok(await creator.p.waitForSelector('#drLive [data-live-changed]', { timeout: 15000 }).then(() => true, () => false), 'creator deal: "This deal changed" notice after the brand proposed terms');
    await creator.p.click('#drLive [data-live="live-latest"]');
    await creator.p.waitForSelector('#drLive [data-live-changed]', { state: 'detached', timeout: 20000 });
    await ready(creator.p);
    ok(/realtime test/.test(await creator.p.locator('#drLive').innerText()), 'creator deal: "Show the latest" shows the proposed terms');

    // typing protection
    const first = creator.p.locator('#drLive textarea:visible').first();
    const hasBox = await first.count() > 0;
    if (hasBox) await first.evaluate(e => e.setAttribute('data-rt-box', '1'));
    const box = creator.p.locator('#drLive [data-rt-box]');
    ok(hasBox, 'creator deal: has a text box to type in');
    if (hasBox) {
      await box.fill(tag + ' draft in progress');
      const ag2 = must(await rpc(brand, 'propose_agreement', { target_brief: brief, target_creator: me, terms: Object.assign({}, TERMS, { amount_minor: 13000, production_deadline: day(21) }) }));
      ok(!!ag2, 'brand: second version proposed');
      const notice = await creator.p.waitForSelector('[data-live-changed]', { timeout: 15000 }).then(() => true, () => false);
      ok(notice, 'creator deal: "Show the latest" notice while typing');
      await creator.p.waitForTimeout(200);
      const seen = await creator.p.evaluate(() => { const n = document.querySelector('[data-live-changed]'), r = n.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + 20, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && !!hit && n.contains(hit); });
      ok(seen, 'creator deal: notice stays in view while scrolled to the draft');
      const v2 = await box.inputValue().catch(e => 'ERR ' + e.message);
      ok(v2 === tag + ' draft in progress', 'creator deal: draft kept, no reload', v2);
      if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'rt-02-notice.png') });
      await creator.p.click('[data-live-changed] button');
      await creator.p.waitForSelector('[data-live-changed]', { state: 'detached', timeout: 20000 });
      await ready(creator.p);
      ok(/130\.00|\$130/.test(await creator.p.locator('#drLive').innerText()), 'creator deal: "Show the latest" loads the new version');
    }

    await third.p.waitForTimeout(3000);
    ok(await third.p.evaluate(() => window.__leak) === 0, 'third: receives none of the creator\'s notifications', await third.p.evaluate(() => window.__leak));
    ok(await third.p.evaluate(() => typeof window.CH_NOTIF_UNREAD === 'number'), 'third: own badge still works');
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
