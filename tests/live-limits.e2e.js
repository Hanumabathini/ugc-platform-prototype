/* Per-account limit overrides for the named e2e test accounts (20261203077000_account_limit_overrides.sql),
 * against the REAL Supabase project. Repeated e2e runs used up the daily limits of the test accounts
 * (briefs 100/day blocked the live-deal rehire step; reports 30/day blocked live-feed). This run:
 *   brand / creator / third   cannot set or list overrides (admin only), cannot read the table
 *   admin                     sets raised limits for exactly these three test accounts, 90 days, with a note
 *                             (audited as admin.limit_override_set); re-running renews them
 *   all                       no account other than the three test accounts has an override,
 *                             so real users keep the defaults
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-limits.e2e.js   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const LIMITS = { briefs: 2000, invitations: 2000, applications: 2000, messages: 2000, org_email_invitations: 500, post_reports: 2000, support_grants: 200, posts: 200 };
const NOTE = 'CreatorsHire e2e test account: raised so repeated test runs are not blocked';
let pass = 0, fail = 0;
function ok(c, name, info) { if (c) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, info === undefined ? '' : ':: ' + info); } }
function creds() {
  const blocks = fs.readFileSync(process.env.LIVE_CREDS, 'utf8').split(/\n\s*\n/).map(b => ({
    role: (b.match(/^Role:\s*(.+)$/m) || [])[1], name: (b.match(/^Full name:\s*(.+)$/m) || [])[1],
    email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1]
  })).filter(b => b.email && b.password);
  const third = blocks.find(b => /Unrelated/.test(b.name || ''));
  const admin = blocks.find(b => /Test Admin/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator'), third, admin };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third && C.admin, 'brand, creator, third and admin test accounts present');
  const browser = await chromium.launch();
  const errs = [];
  async function session(who) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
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
  try {
    const S = {};
    for (const who of ['brand', 'creator', 'third', 'admin']) S[who] = await session(who);
    const tests = ['brand', 'creator', 'third'];
    for (const who of tests) {
      const r = await rpc(S[who], 'admin_set_limit_override', { target_user: S[who].me, key: 'briefs', new_max: 100000, override_note: 'self raise', days: 365 });
      const l = await rpc(S[who], 'admin_limit_overrides');
      const t = await S[who].p.evaluate(async () => { const r = await window.CH_AUTH.client.from('account_limit_overrides').select('*'); return r.error ? 'refused' : (r.data || []).length; });
      ok(/platform administrators/.test(r.error || '') && /platform administrators/.test(l.error || '') && (t === 'refused' || t === 0), who + ': cannot set, list or read limit overrides', JSON.stringify([r.error, l.error, t]));
    }
    for (const who of tests) {
      let bad = [];
      for (const [key, max] of Object.entries(LIMITS)) {
        const r = await rpc(S.admin, 'admin_set_limit_override', { target_user: S[who].me, key, new_max: max, override_note: NOTE, days: 90 });
        if (r.error) bad.push(key + ': ' + r.error);
      }
      ok(!bad.length, 'admin: raised limits set for the ' + who + ' test account (90 days)', bad.join('; '));
    }
    const list = await rpc(S.admin, 'admin_limit_overrides');
    const ids = tests.map(w => S[w].me);
    ok(!list.error && list.data.length === tests.length * Object.keys(LIMITS).length, 'admin: ' + tests.length * Object.keys(LIMITS).length + ' overrides listed', list.error || list.data.length);
    ok(!list.error && list.data.every(r => ids.includes(r.user_id)), 'only the three named test accounts have overrides (real users keep the defaults)',
      JSON.stringify((list.data || []).filter(r => !ids.includes(r.user_id)).map(r => r.display_name)));
    ok(!list.error && list.data.every(r => r.max_count === LIMITS[r.limit_key] && new Date(r.expires_at) > new Date(Date.now() + 85 * 864e5)), 'overrides carry the set values and expire in ~90 days');
    for (const w of Object.keys(S)) await S[w].ctx.close();
  } catch (e) {
    ok(false, 'run', e.stack);
  } finally {
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
