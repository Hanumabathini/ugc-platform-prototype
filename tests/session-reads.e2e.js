/* Muse fixes: the Deal Room Overview, the home feed and Notifications when the session cannot be
 * confirmed or the database is slow (stub project, no network).
 *
 * The live failure: supabase-js getSession() comes back empty, without signing out, when the token is
 * within 90 s of expiry and the auth server is too slow to refresh it (AuthRetryableFetchError; the
 * failure is then cached for 60 s). The client then sent every request with the publishable key, so
 * signed-in screens ran as a signed-out visitor ("permission denied for function ...") and the Deal Room
 * said "Sign in to use connected deals." Checks:
 *   1. with the refresh failing, the three screens show "couldn't confirm your sign-in, try again",
 *      never "sign in", and no request goes out with the publishable key;
 *   2. a slow read shows "Still loading ... Try again" and then the real content;
 *   3. CH_errText wording: reads never mention a form, signed-in pages are never told to sign in;
 *   4. the guard shows "slow to answer" instead of the sign-in page when the refresh times out, and still
 *      goes to the sign-in page when the refresh token is refused;
 *   5. the Overview reads my_deals once, not twice.
 * Run: python3 -m http.server 8765 & node tests/session-reads.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
const ME = '00000000-0000-4000-8000-000000000001';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }

async function open(b, { refresh = 'ok', expiresIn = 3600, feedDelay = 0, slowMs = 0 } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await signedIn(ctx, { role: 'creator', name: 'Fixture Creator' });
  if (expiresIn !== 3600) {
    await ctx.addInitScript(sec => { try { const k = 'sb-stub-project-auth-token'; const s = JSON.parse(localStorage.getItem(k)); s.expires_at = Math.floor(Date.now() / 1000) + sec; localStorage.setItem(k, JSON.stringify(s)); } catch (e) {} }, expiresIn);
  }
  if (slowMs) await ctx.addInitScript(ms => { window.CH_SLOW_MS = ms; }, slowMs);
  const calls = [];
  const state = { refresh };
  await ctx.route(STUB + '/**', async r => {
    const req = r.request(), u = new URL(req.url());
    const auth = req.headers()['authorization'] || '';
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    if (/\/auth\/v1\/token/.test(u.pathname)) {
      calls.push({ fn: 'token' });
      if (state.refresh === 'slow') return r.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"upstream timeout"}' });
      if (state.refresh === 'refused') return j({ error: 'invalid_grant', error_description: 'Invalid Refresh Token: Refresh Token Not Found', code: 'refresh_token_not_found' }, 400);
      const exp = Math.floor(Date.now() / 1000) + 3600;
      return j({ access_token: 'e30.' + Buffer.from(JSON.stringify({ exp })).toString('base64url') + '.sig', token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'test-refresh-2',
        user: { id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: { full_name: 'Fixture Creator', role: 'creator' }, app_metadata: {} } });
    }
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const anon = auth === 'Bearer sb_publishable_test';
    if (fn || /\/rest\/v1\//.test(u.pathname)) calls.push({ fn: fn || u.pathname, anon });
    // What the live project answers a signed-out caller (checked 13:41 CST): 42501 permission denied.
    if (anon && (fn || /\/rest\/v1\//.test(u.pathname))) return j({ code: '42501', details: null, hint: null, message: 'permission denied for function ' + (fn || 'x') }, 401);
    if (fn === 'community_feed') {
      if (feedDelay) await new Promise(res => setTimeout(res, feedDelay));
      return j([{ id: '00000000-0000-4000-8000-0000000000f1', author_id: ME, author_name: 'Fixture Creator', author_type: 'creator', body: 'Hello feed', tags: [], created_at: new Date().toISOString(), reactions: {}, my_reactions: [], comment_count: 0 }]);
    }
    if (fn === 'my_deals') return j([]);
    if (fn === 'my_notifications') return j([]);
    if (fn === 'my_notification_settings') return j({ disabled_categories: [], mutes: [], email_opt_in: false });
    if (fn === 'my_usage_rights' || fn === 'my_blocks') return j([]);
    if (fn === 'unread_notification_count') return j(0);
    if (/\/rest\/v1\/profiles/.test(u.pathname)) return j([{ id: ME, account_type: 'creator', display_name: 'Fixture Creator', headline: '' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: { role: 'creator' } });
    return j(fn ? [] : {});
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  return { ctx, p, calls, state };
}
const go = async (p, hash) => { await p.evaluate(h => { if (location.hash === h) window.CH_route(true); else location.hash = h; }, hash); };

(async () => {
  const b = await chromium.launch();
  try {
    // ---- 1. refresh failing while signed in ----
    let s = await open(b);
    await s.p.goto(BASE + '#/feed');
    await s.p.waitForSelector('[data-feed-ready="for_you"]', { timeout: 15000 });
    ok(true, 'warm: the feed loads normally');
    // the token has now expired and the auth server is too slow to refresh it (503 = AuthRetryableFetchError)
    s.state.refresh = 'slow';
    await s.p.evaluate(() => { const k = 'sb-stub-project-auth-token'; const x = JSON.parse(localStorage.getItem(k)); x.expires_at = Math.floor(Date.now() / 1000) - 5; localStorage.setItem(k, JSON.stringify(x)); });
    const before = s.calls.length;
    await go(s.p, '#/notifications');
    await s.p.waitForSelector('[data-nl-error]', { timeout: 60000 });
    const nl = await s.p.locator('[data-nl-error]').innerText();
    ok(/couldn.t confirm your sign-in/i.test(nl) && /still signed in/i.test(nl), 'notifications: says the sign-in could not be confirmed', nl);
    ok(!/sign in (to|again)|check the form|not allowed/i.test(nl), 'notifications: no "sign in", no "form", no "not allowed"', nl);
    ok(await s.p.locator('[data-nl-error] [data-nl-retry]').count() === 1, 'notifications: Try again button');
    await go(s.p, '#/feed');
    await s.p.waitForSelector('[data-feed-unavailable]', { timeout: 20000 });
    const fd = await s.p.locator('[data-feed-unavailable]').innerText();
    ok(/couldn.t confirm your sign-in/i.test(fd) && !/sign in to use|sign in again|not allowed/i.test(fd), 'feed: honest session message, never "Sign in to use the community feed"', fd);
    ok(await s.p.locator('[data-feed-retry]').count() === 1, 'feed: Try again button');
    await go(s.p, '#/deal-room');
    await s.p.waitForSelector('#drReal[data-real-error], #drReal[data-real-ready], .ccx.dr:not([data-source])', { timeout: 20000 });
    const dr = await s.p.locator('#view').innerText();
    ok(await s.p.locator('#drReal[data-real-error]').count() === 1, 'deal room overview: "could not be read" state, not the demo fallback', dr.slice(0, 200));
    ok(/couldn.t confirm your sign-in/i.test(dr) && !/sign in to use connected deals/i.test(dr), 'deal room overview: never "Sign in to use connected deals"', dr.slice(0, 300));
    ok(await s.p.locator('[data-real-retry]').count() === 1, 'deal room overview: Try again button');
    await go(s.p, '#/deal-room/live');
    await s.p.waitForSelector('[data-live-unavailable]', { timeout: 20000 });
    ok(await s.p.locator('[data-live-unreachable]').count() === 1 && !/sign in to use connected deals/i.test(await s.p.locator('#view').innerText()), 'connected deals: "can\u2019t be loaded" with retry, not "Sign in"');
    const anonCalls = s.calls.slice(before).filter(c => c.anon);
    ok(anonCalls.length === 0, 'no request went out with the publishable (signed-out) key', JSON.stringify(anonCalls.slice(0, 5)));
    ok(!/auth\.html/.test(s.p.url()), 'still on the app, not sent to the sign-in page', s.p.url());
    // recovery: the auth server answers again; a reload (fresh client) loads normally
    s.state.refresh = 'ok';
    await s.p.reload(); await go(s.p, '#/feed');
    await s.p.waitForSelector('[data-feed-ready="for_you"]', { timeout: 20000 });
    ok(true, 'recovers once the auth server answers');
    await s.ctx.close();

    // ---- 2. slow read ----
    s = await open(b, { feedDelay: 2500, slowMs: 400 });
    await s.p.goto(BASE + '#/feed');
    await s.p.waitForSelector('[data-feed-live] [data-ch-slow]', { timeout: 10000 });
    const slow = await s.p.locator('[data-ch-slow]').innerText();
    ok(/still loading/i.test(slow) && /slow to answer/i.test(slow), 'slow feed: "Still loading" note', slow);
    ok(await s.p.locator('[data-ch-slow-retry]').count() === 1, 'slow feed: Try again in the note');
    await s.p.waitForSelector('[data-feed-ready="for_you"]', { timeout: 10000 });
    ok(await s.p.locator('[data-ch-slow]').count() === 0 && /Hello feed/.test(await s.p.locator('[data-feed-live]').innerText()), 'slow feed: the note goes away when the posts arrive');

    // ---- 3. wording ----
    const w = await s.p.evaluate(() => {
      const t = window.CH_errText, A = window.CH_AUTH, keep = A.user;
      const r = {
        readDup: t({ message: 'duplicate key value violates unique constraint "x"' }, 'read'),
        writeDup: t({ message: 'duplicate key value violates unique constraint "x"' }),
        signInMsg: t({ message: 'Sign in to use the community feed.' }, 'read'),
        jwt: t({ message: 'JWT expired' }, 'read'),
        session: t({ message: 'x', code: 'CH_SESSION' }, 'read'),
        missingFn: t({ message: 'Could not find the function public.foo(a) in the schema cache' }, 'read'),
        timeout: t({ message: 'canceling statement due to statement timeout' }, 'read')
      };
      A.user = null; r.signedOutJwt = t({ message: 'JWT expired' }); r.signedOutSignIn = t({ message: 'Sign in to see notifications.' }); A.user = keep;
      return r;
    });
    ok(!/form/i.test(w.readDup) && /couldn.t read this/i.test(w.readDup), 'read error never mentions a form', w.readDup);
    ok(/check the form/i.test(w.writeDup), 'write error still points at the form', w.writeDup);
    ok(/couldn.t confirm your sign-in/i.test(w.signInMsg) && /couldn.t confirm/i.test(w.jwt) && /couldn.t confirm/i.test(w.session), 'signed in: server "Sign in to ...", JWT expired and CH_SESSION all become the session message', JSON.stringify([w.signInMsg, w.jwt]));
    ok(!/busy/i.test(w.missingFn), 'a missing function is not called "busy"', w.missingFn);
    ok(/busy/i.test(w.timeout), 'a statement timeout is "busy"', w.timeout);
    ok(/sign in again/i.test(w.signedOutJwt) && /^Sign in to see notifications\.$/.test(w.signedOutSignIn), 'signed out: sign-in wording stays', JSON.stringify([w.signedOutJwt, w.signedOutSignIn]));
    await s.ctx.close();

    // ---- 4. guard: slow refresh at page load vs refused refresh token ----
    s = await open(b, { refresh: 'slow', expiresIn: -10 });
    await s.p.goto(BASE + '#/feed');
    await s.p.waitForSelector('#ch-auth-slow', { state: 'visible', timeout: 60000 }).catch(() => {});
    ok(await s.p.locator('#ch-auth-slow').isVisible().catch(() => false) && !/auth\.html/.test(s.p.url()), 'guard: slow refresh shows "slow to answer" with Reload, not the sign-in page', s.p.url());
    ok(/still signed in/i.test(await s.p.locator('#ch-auth-slow').innerText().catch(() => '')) && await s.p.locator('[data-auth-slow-reload]').count() === 1, 'guard: says you are still signed in, offers Reload');
    await s.ctx.close();
    s = await open(b, { refresh: 'refused', expiresIn: -10 });
    await s.p.goto(BASE + '#/feed');
    await s.p.waitForURL(/auth\.html/, { timeout: 20000 }).catch(() => {});
    ok(/auth\.html/.test(s.p.url()), 'guard: a refused refresh token still goes to the sign-in page', s.p.url());
    await s.ctx.close();

    // ---- 5. Overview reads my_deals once ----
    s = await open(b);
    await s.p.goto(BASE + '#/deal-room');
    await s.p.waitForSelector('#drReal[data-real-ready]', { timeout: 15000 });
    await s.p.waitForTimeout(500);
    const md = s.calls.filter(c => c.fn === 'my_deals').length;
    ok(md === 1, 'overview: my_deals read once (was twice: availability check + list)', md);
    await s.ctx.close();
  } finally { await b.close(); }
  ok(errs.length === 0, 'no page errors', errs.slice(0, 3).join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
