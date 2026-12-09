/* End-to-end test of the sign-in pages and the app lock.
   Runs the real supabase-js against a stubbed Supabase Auth API (Playwright route interception),
   so it needs no Supabase project and never touches real accounts.
   Run: python3 -m http.server 8765 &   then   node tests/auth.e2e.js   (SHOTS=dir to save screenshots) */
const { chromium } = require('playwright');
const crypto = require('crypto');
// BASE_URL is what every other suite (and tests/run-offline-suite.sh) sets; BASE is kept for old commands.
// Without this the suite ignored BASE_URL and opened whatever happened to answer on port 8765.
const BASE = (process.env.BASE || process.env.BASE_URL || 'http://localhost:8765').replace(/\/?$/, '/');
const STUB = 'https://stub-project.supabase.test';
const SHOTS = process.env.SHOTS || '';

/* ---- stubbed Auth API: in-memory users, email links captured instead of sent ---- */
const users = {}, codes = {}; let mail = {};
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const pub = u => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.confirmed ? new Date().toISOString() : null, user_metadata: u.meta, app_metadata: { provider: 'email' }, identities: [{ id: u.id, provider: 'email' }], created_at: u.created });
const session = u => { const exp = Math.floor(Date.now() / 1000) + 3600; return { access_token: b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: u.id, exp, role: 'authenticated' }) + '.sig', token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: crypto.randomUUID(), user: pub(u) }; };
async function authApi(route) {
  const req = route.request(), url = new URL(req.url()), p = url.pathname;
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,OPTIONS' };
  const send = (status, body) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const fail = (status, code, msg) => send(status, { code: status, error_code: code, msg });
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  let j = {}; try { j = JSON.parse(req.postData() || '{}'); } catch (e) {}
  let sub = null; try { sub = JSON.parse(Buffer.from((req.headers().authorization || '').split('.')[1], 'base64url')).sub; } catch (e) {}
  if (p === '/auth/v1/signup') {
    const e = j.email.toLowerCase();
    if (users[e]) return send(200, { ...pub(users[e]), identities: [] }); // Supabase hides existing accounts
    const u = { id: crypto.randomUUID(), email: e, pw: j.password, meta: j.data || {}, confirmed: false, created: new Date().toISOString() };
    users[e] = u; const c = crypto.randomUUID(); codes[c] = e;
    mail = { type: 'signup', code: c, email: e, redirect: url.searchParams.get('redirect_to'), meta: u.meta };
    return send(200, pub(u));
  }
  if (p === '/auth/v1/token') {
    const g = url.searchParams.get('grant_type');
    if (g === 'password') {
      const u = users[(j.email || '').toLowerCase()];
      if (!u || u.pw !== j.password) return fail(400, 'invalid_credentials', 'Invalid login credentials');
      if (!u.confirmed) return fail(400, 'email_not_confirmed', 'Email not confirmed');
      return send(200, session(u));
    }
    if (g === 'pkce') {
      const e = codes[j.auth_code]; if (!e) return fail(403, 'flow_state_not_found', 'invalid flow state');
      delete codes[j.auth_code]; users[e].confirmed = true; return send(200, session(users[e]));
    }
    return fail(400, 'refresh_token_not_found', 'not found');
  }
  if (p === '/auth/v1/recover') {
    const e = (j.email || '').toLowerCase();
    if (users[e]) { const c = crypto.randomUUID(); codes[c] = e; mail = { type: 'recovery', code: c, email: e, redirect: url.searchParams.get('redirect_to') }; }
    else mail = { type: 'none', email: e };
    return send(200, {});
  }
  if (p === '/auth/v1/resend') { mail = { ...mail, resent: (mail.resent || 0) + 1 }; return send(200, {}); }
  if (p === '/auth/v1/user') {
    const u = Object.values(users).find(x => x.id === sub); if (!u) return fail(401, 'bad_jwt', 'invalid');
    if (req.method() === 'PUT' && j.password) { if (j.password === u.pw) return fail(422, 'same_password', 'same'); u.pw = j.password; }
    return send(200, pub(u));
  }
  if (p === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cors });
  // Database surfaces (the shared feed, HC-06) get empty results: this stub only models auth.
  if (p.startsWith('/rest/v1/') || p.startsWith('/storage/v1/') || p.startsWith('/functions/v1/')) return send(200, []);
  return fail(404, 'not_found', p);
}

let failures = 0;
function check(name, ok, extra) { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || !extra ? '' : '  → ' + extra)); if (!ok) failures++; }

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function newPage(configured, viewport) {
    const ctx = await browser.newContext({ viewport: viewport || { width: 1280, height: 900 } });
    await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
    await ctx.route('https://fonts.gstatic.com/**', r => r.abort());
    await ctx.route(STUB + '/**', authApi);
    if (ctx.routeWebSocket) await ctx.routeWebSocket(/stub-project\.supabase\.test/, () => {}); // no Realtime server behind the stub (HC-13.06)
    // The committed js/auth-config.js points at the real project, so BOTH modes serve their own
    // config: the stub project, or an explicitly empty one for the "not connected yet" checks.
    // Requests to any real *.supabase.co host are refused, so this suite can never touch real accounts.
    await ctx.route('https://*.supabase.co/**', r => r.abort());
    await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: configured
      ? `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};`
      : `window.CH_AUTH_CONFIG={url:'',publishableKey:''};` }));
    const page = await ctx.newPage();
    // Wrong-password and unconfirmed logins are deliberate 400s from the Auth API; the browser logs those as network
    // errors. Anything else (script errors, missing files) counts.
    page.on('console', m => { const src = m.location().url || ''; if (m.type() === 'error' && !/fonts\.g|ERR_FAILED/.test(m.text() + src) && !(src.startsWith(STUB) && /status of 400/.test(m.text()))) errors.push(page.url() + ' :: ' + m.text() + ' @ ' + src); });
    page.on('pageerror', e => errors.push(page.url() + ' :: ' + e.message));
    return page;
  }
  const visible = (page, sel) => page.locator(sel).isVisible();
  const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };

  /* 1. Not connected yet: app is locked, forms are off */
  let page = await newPage(false);
  await page.goto(BASE + 'index.html#/network');
  await page.waitForURL(/auth\.html\?view=login/);
  check('unconfigured: app redirects to login', /next=%23%2Fnetwork/.test(page.url()), page.url());
  check('unconfigured: notice shown', await visible(page, '#notConfigured'));
  check('unconfigured: log in button disabled', await page.locator('#loginSubmit').isDisabled());
  await page.goto(BASE + 'admin.html'); await page.waitForURL(/auth\.html/);
  check('unconfigured: admin.html locked too', /auth\.html/.test(page.url()));
  await page.context().close();

  /* 2. Connected (stubbed Auth API) */
  page = await newPage(true);
  await page.goto(BASE + 'index.html#/network');
  await page.waitForURL(/auth\.html\?view=login/);
  check('signed out: app redirects to login with return route', /next=%23%2Fnetwork/.test(page.url()), page.url());
  check('signed out: no connection notice', !(await visible(page, '#notConfigured')));

  // validation on login
  await page.click('#loginSubmit');
  check('login empty: both fields flagged', (await page.textContent('#loginEmailErr')) === 'Enter your email.' && (await page.textContent('#loginPasswordErr')) === 'Enter your password.');
  await page.fill('#loginEmail', 'not-an-email'); await page.click('#loginSubmit');
  check('login bad email: says what to fix', /name@example\.com/.test(await page.textContent('#loginEmailErr')));
  await page.fill('#loginPassword', 'abc'); await page.click('.pw-toggle[aria-controls=loginPassword]');
  check('show/hide password', (await page.getAttribute('#loginPassword', 'type')) === 'text');

  // signup: creator
  await page.click('a[href="auth.html?view=signup"]'); await page.waitForURL(/view=signup/);
  await page.click('#roleForm button[type=submit]');
  check('signup: role is required first', /Choose Creator or Business/.test(await page.textContent('#roleErr')));
  check('signup: details hidden before role', !(await visible(page, '#signupForm')));
  await page.check('input[name=role][value=creator]'); await page.click('#roleForm button[type=submit]');
  check('signup: step 2 for creator, no company field', (await visible(page, '#signupForm')) && !(await visible(page, '#companyField')));
  await page.click('#signupSubmit');
  check('signup empty: errors on name/email/password', !!(await page.textContent('#suNameErr')) && !!(await page.textContent('#suEmailErr')) && !!(await page.textContent('#suPasswordErr')));
  await page.fill('#suName', 'Ada Creator'); await page.fill('#suEmail', 'ada@example.com'); await page.fill('#suPassword', 'short');
  check('password rules tick live', (await page.locator('#suRules li.ok').count()) === 1);
  await page.click('#signupSubmit');
  check('signup weak password blocked', /every rule/.test(await page.textContent('#suPasswordErr')));
  await page.fill('#suPassword', 'goodpass123');
  check('all rules ticked', (await page.locator('#suRules li.ok').count()) === 3);
  await page.click('#signupSubmit');
  await page.waitForSelector('#view-verify:not([hidden])');
  check('signup → check your email', (await page.textContent('#verifyEmail')) === 'ada@example.com');
  check('signup sent role + name as metadata', mail.meta && mail.meta.role === 'creator' && mail.meta.full_name === 'Ada Creator', JSON.stringify(mail));
  check('confirmation link returns to welcome view', /auth\.html\?view=welcome$/.test(mail.redirect || ''), mail.redirect);
  check('resend waits visibly', (await page.locator('#resendBtn').isDisabled()) && /Send again in \d+s/.test(await page.textContent('#resendBtn')));
  check('no password or token in URL', !/goodpass|token|code=/.test(page.url()), page.url());
  await shot(page, 'verify-1280');
  const signupCode = mail.code;

  // login before confirming → verify state
  await page.goto(BASE + 'auth.html?view=login');
  await page.fill('#loginEmail', 'ada@example.com'); await page.fill('#loginPassword', 'goodpass123'); await page.click('#loginSubmit');
  await page.waitForSelector('#view-verify:not([hidden])');
  check('unconfirmed login → check your email', true);

  // expired link
  await page.goto(BASE + 'auth.html?view=welcome&error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  await page.waitForSelector('#view-link:not([hidden])');
  check('expired link → explains and offers next steps', !/error_description/.test(page.url()));

  // open the confirmation link → lands in creator layout
  await page.goto(BASE + 'auth.html?view=welcome&code=' + signupCode);
  await page.waitForURL(/index\.html#\/feed/, { timeout: 8000 });
  await page.waitForFunction(() => !document.documentElement.classList.contains('ch-locked'));
  check('confirmed → creator layout', (await page.evaluate(() => document.body.dataset.mode)) === 'creator');
  check('real name in the sidebar account', (await page.textContent('#identityName')) === 'Ada Creator', await page.textContent('#identityName'));
  check('sign out shown in the sidebar', await page.locator('[data-auth-signout]').isVisible());
  // reload keeps session
  await page.reload(); await page.waitForFunction(() => !document.documentElement.classList.contains('ch-locked'));
  check('session survives reload', page.url().includes('index.html'));
  // signed-in user visiting login goes to app
  await page.goto(BASE + 'auth.html?view=login'); await page.waitForURL(/index\.html/);
  check('signed in: login page sends you to the app', true);
  await page.waitForFunction(() => !document.documentElement.classList.contains('ch-locked'));
  await page.click('[data-auth-signout]');
  await page.waitForURL(/auth\.html\?view=login/);
  check('sign out → login', true);
  await page.goto(BASE + 'index.html#/feed'); await page.waitForURL(/auth\.html/);
  check('after sign out the app is locked again', true);

  // wrong password: generic message
  await page.fill('#loginEmail', 'ada@example.com'); await page.fill('#loginPassword', 'wrongpass1'); await page.click('#loginSubmit');
  await page.waitForFunction(() => document.getElementById('loginMsg').textContent.length > 0);
  const wrong = await page.textContent('#loginMsg');
  await page.fill('#loginEmail', 'nobody@example.com'); await page.click('#loginSubmit');
  await page.waitForFunction(w => document.getElementById('loginMsg').textContent === w, wrong);
  check('wrong password and unknown email get the same message', /don't match an account/.test(wrong));
  await shot(page, 'login-error-1280');

  // correct login returns to the route you asked for
  await page.goto(BASE + 'index.html#/network'); await page.waitForURL(/auth\.html/);
  await page.fill('#loginEmail', 'ada@example.com'); await page.fill('#loginPassword', 'goodpass123'); await page.click('#loginSubmit');
  await page.waitForURL(/index\.html#\/network/);
  check('login returns to requested route', true);
  check('open redirect blocked', (await page.evaluate(() => CH_AUTH.safeNext('https://evil.example'))) === '#/feed');
  await page.evaluate(() => CH_AUTH.signOut()); await page.waitForURL(/auth\.html/);

  // forgot password: unknown and known give the same answer
  await page.goto(BASE + 'auth.html?view=forgot');
  await page.fill('#fgEmail', 'nobody@example.com'); await page.click('#forgotSubmit');
  await page.waitForSelector('#forgotDone:not([hidden])');
  const unknownMsg = (await page.textContent('#forgotDone')).replace('nobody@example.com', 'X');
  await page.goto(BASE + 'auth.html?view=forgot');
  await page.fill('#fgEmail', 'ada@example.com'); await page.click('#forgotSubmit');
  await page.waitForSelector('#forgotDone:not([hidden])');
  check('forgot: same answer whether or not the account exists', unknownMsg === (await page.textContent('#forgotDone')).replace('ada@example.com', 'X'));
  check('reset link returns to reset view', /auth\.html\?view=reset$/.test(mail.redirect || ''), mail.redirect);
  await page.goto(BASE + 'auth.html?view=reset&code=' + mail.code);
  await page.waitForSelector('#view-reset:not([hidden])');
  check('reset link opens new-password form, code removed from URL', !/code=/.test(page.url()), page.url());
  await page.fill('#rsPassword', 'newpass456'); await page.fill('#rsConfirm', 'newpass457'); await page.click('#resetSubmit');
  check('reset: mismatch caught', /don't match/.test(await page.textContent('#rsConfirmErr')));
  await page.fill('#rsConfirm', 'newpass456'); await page.click('#resetSubmit');
  await page.waitForSelector('#resetDone:not([hidden])');
  check('reset: success links on', (await page.getAttribute('#resetContinue', 'href')) === 'index.html#/feed');
  // reset link used twice
  await page.goto(BASE + 'auth.html?view=reset'); // still signed in from recovery: allowed to change again
  await page.evaluate(() => CH_AUTH.client.auth.signOut());
  await page.goto(BASE + 'auth.html?view=reset&code=used-code');
  await page.waitForSelector('#view-link:not([hidden])');
  check('reset: used/invalid code → link expired view', true);
  await page.goto(BASE + 'auth.html?view=login');
  await page.fill('#loginEmail', 'ada@example.com'); await page.fill('#loginPassword', 'newpass456'); await page.click('#loginSubmit');
  await page.waitForURL(/index\.html/);
  check('login with the new password', true);
  await page.evaluate(() => CH_AUTH.signOut()); await page.waitForURL(/auth\.html/);

  // business signup → business layout
  await page.goto(BASE + 'auth.html?view=signup');
  await page.check('input[name=role][value=business]'); await page.click('#roleForm button[type=submit]');
  check('business step 2 asks for company', await visible(page, '#companyField'));
  await page.fill('#suName', 'Ben Brand'); await page.fill('#suEmail', 'ben@example.com'); await page.fill('#suPassword', 'brandpass9');
  await page.click('#signupSubmit');
  check('business: company required', /brand or company/.test(await page.textContent('#suCompanyErr')));
  await page.fill('#suCompany', 'Glow Lab'); await page.click('#signupSubmit');
  await page.waitForSelector('#view-verify:not([hidden])');
  check('business metadata', mail.meta.role === 'business' && mail.meta.company_name === 'Glow Lab', JSON.stringify(mail.meta));
  await page.goto(BASE + 'auth.html?view=welcome&code=' + mail.code);
  await page.waitForURL(/index\.html#\/feed/, { timeout: 8000 });
  await page.waitForFunction(() => !document.documentElement.classList.contains('ch-locked'));
  check('confirmed → business layout', (await page.evaluate(() => document.body.dataset.mode)) === 'brand');
  await page.context().close();

  /* 3. Layout at three widths: no horizontal overflow */
  for (const w of [390, 768, 1280]) {
    page = await newPage(true, { width: w, height: 860 });
    for (const v of ['login', 'signup', 'forgot', 'verify', 'link']) {
      await page.goto(BASE + 'auth.html?view=' + v);
      await page.waitForSelector('#view-' + v + ':not([hidden])');
      if (v === 'signup' && w !== 1280) { await page.check('input[name=role][value=business]'); }
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`${w}px ${v}: no sideways scroll`, over <= 0, over + 'px');
      await shot(page, `${v}-${w}`);
      if (v === 'signup') { await page.check('input[name=role][value=business]'); await page.click('#roleForm button[type=submit]'); await shot(page, `signup-step2-${w}`); }
    }
    await page.context().close();
  }

  check('zero console errors', errors.length === 0, errors.join('\n'));
  await browser.close();
  console.log(failures ? `\n${failures} failed` : '\nAll passed');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
