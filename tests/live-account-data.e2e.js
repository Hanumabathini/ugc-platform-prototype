/* Your data: export and account deletion (HC-03.12) end to end against the REAL Supabase project.
 * - Creator: Settings shows Your data with its illustration and icons; Download my data saves one
 *   JSON file for this account (format, own id, own profile, own deals; no other account's id as
 *   "account"); the delete form is replaced by the server's blockers (open signed deals), and
 *   delete_my_account refuses on the server too.
 * - Signed out: export and delete are refused.
 * - DISPOSABLE account (DISPOSABLE_CREDS, created for this run): posts and follows, then deletes
 *   itself from Settings. The button stays disabled until DELETE is typed exactly; it lands on
 *   the sign-in page with the "account is deleted" notice; it can no longer sign in; its post is
 *   gone from the feed; the creator lost the follower.
 * - Settings fits a phone.
 * LIVE_CREDS=... DISPOSABLE_CREDS=... node tests/live-account-data.e2e.js [shots-dir]   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); };
const TEST_ALLOWANCE = 10000;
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
    const t0 = Date.now();
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    console.log('sign-in', who, (Date.now() - t0) + ' ms');
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    return { ctx, p, me: await p.evaluate(() => window.CH_AUTH.user.id) };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);

  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const dblock = (() => { const b = fs.readFileSync(process.env.DISPOSABLE_CREDS, 'utf8');
    return { email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1] }; })();
  C.disposable = dblock;
  const settings = async s => {
    await s.p.evaluate(() => { location.hash = '#/settings'; });
    await s.p.waitForSelector('[data-account-data-live][data-account-ready]:not([hidden])', { timeout: 30000 });
    await s.p.waitForFunction(() => !document.querySelector('[data-acct-checking]'), null, { timeout: 20000 });
  };
  let creator, third, disp;
  try {
    ok(!!(dblock.email && dblock.password), 'disposable account credentials present');
    [creator, third] = await Promise.all([session('creator'), session('third')]);

    // ---- creator: export
    await settings(creator);
    const art = await creator.p.evaluate(async () => { const i = document.querySelector('[data-account-data-live] .ch-sec-art img'); i.loading = 'eager'; i.scrollIntoView(); if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 8000); }); return { src: i.getAttribute('src'), w: i.naturalWidth }; });
    ok(/account-data\.svg$/.test(art.src) && art.w > 0, 'creator: Your data shows its illustration', JSON.stringify(art));
    const ico = await creator.p.evaluate(() => [...document.querySelectorAll('[data-account-data-live] .ch-ico')].map(i => getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage).join(' '));
    ok(/download\.svg/.test(ico) && /trash\.svg/.test(ico), 'creator: download and trash icons', ico.slice(0, 200));
    const [dl] = await Promise.all([creator.p.waitForEvent('download', { timeout: 30000 }), creator.p.click('[data-acct-export]')]);
    ok(/^creatorshire-data-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), 'creator: file name has the date', dl.suggestedFilename());
    const doc = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    ok(doc.format === 'creator-hub-export/1' && doc.account && doc.account.id === creator.me && doc.account.email === C.creator.email, 'creator: export is this account');
    ok(doc.profile && doc.profile.id === creator.me && doc.deals_as_creator.agreement_versions.count > 0, 'creator: profile and own deals included', doc.deals_as_creator.agreement_versions.count);
    ok(!JSON.stringify(doc).includes(C.creator.password), 'creator: export holds no password');
    await creator.p.waitForSelector('[data-acct-exported]', { timeout: 10000 });
    ok(true, 'creator: page confirms the download');

    // ---- creator: blocked by open signed deals (UI and server)
    await creator.p.click('[data-acct-delete] > summary');
    const blk = await creator.p.$$eval('[data-acct-blocker]', els => els.map(e => e.getAttribute('data-acct-blocker')));
    ok(blk.length > 0 && blk.every(c => c === 'open_deal'), 'creator: blockers listed (open signed deals)', blk.length + ' ' + [...new Set(blk)].join(','));
    ok(!(await creator.p.$('[data-acct-form]')), 'creator: no delete form while blocked');
    ok(!!(await creator.p.$('[data-acct-blocker] a[href^="#/deal-room/live/"]')), 'creator: each blocker links to its deal');
    const refused = await rpc(creator, 'delete_my_account', { confirm: 'DELETE' });
    ok(/cannot be deleted yet/.test(refused.error || ''), 'server: refuses to delete while deals are open', refused.error);
    await shot(creator.p, 'account-data-creator');
    await creator.p.setViewportSize({ width: 390, height: 844 });
    const over = await creator.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, 'phone: Settings with Your data fits without sideways scroll', over);
    await shot(creator.p, 'account-data-creator-390');

    // ---- signed out: refused
    const anon = await creator.p.evaluate(async () => {
      const url = window.CH_AUTH.client.supabaseUrl || window.CH_AUTH.url, key = window.CH_AUTH.client.supabaseKey || window.CH_AUTH.anonKey;
      const r1 = await fetch(url + '/rest/v1/rpc/export_my_data', { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: '{}' });
      const r2 = await fetch(url + '/rest/v1/rpc/delete_my_account', { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: '{"confirm":"DELETE"}' });
      return [r1.status, r2.status];
    });
    ok(anon[0] >= 400 && anon[1] >= 400, 'signed out: export and delete refused', anon.join(','));

    // ---- disposable account: content, then delete from Settings
    disp = await session('disposable');
    const post = await rpc(disp, 'create_post', { post_body: 'Temporary post from the deletion test.' });
    ok(!post.error && post.data, 'disposable: post created', post.error);
    const fol = await rpc(disp, 'set_follow', { target_profile: creator.me, following: true });
    ok(!fol.error, 'disposable: follows the creator', fol.error);
    await settings(disp);
    await disp.p.click('[data-acct-delete] > summary');
    ok(!!(await disp.p.$('[data-acct-form]')) && !(await disp.p.$('[data-acct-blockers]')), 'disposable: nothing blocks deletion, form shown');
    ok(await disp.p.isDisabled('[data-acct-delete-btn]'), 'disposable: button disabled before typing');
    await disp.p.fill('#acctConfirm', 'delete');
    ok(await disp.p.isDisabled('[data-acct-delete-btn]'), 'disposable: lowercase "delete" keeps it disabled');
    await disp.p.fill('#acctConfirm', 'DELETE');
    ok(!(await disp.p.isDisabled('[data-acct-delete-btn]')), 'disposable: DELETE enables it');
    await shot(disp.p, 'account-data-disposable-confirm');
    await Promise.all([disp.p.waitForURL(/auth\.html\?deleted=1/, { timeout: 40000 }), disp.p.click('[data-acct-delete-btn]')]);
    await disp.p.waitForSelector('#accountDeleted:not([hidden])', { timeout: 15000 });
    ok(/Your account is deleted/.test(await disp.p.textContent('#accountDeleted')), 'disposable: lands on sign-in with the deleted notice');
    await shot(disp.p, 'account-data-deleted-notice');
    const relog = await disp.p.evaluate(async ([e, pw]) => {
      const A = window.CH_AUTH || {}; const c = A.client || (window.supabase && A.url ? window.supabase.createClient(A.url, A.anonKey) : null);
      if (!c) return 'no client';
      const r = await c.auth.signInWithPassword({ email: e, password: pw });
      return r.error ? 'error: ' + r.error.message : 'signed in';
    }, [dblock.email, dblock.password]);
    ok(/^error/.test(relog), 'disposable: can no longer sign in', relog);
    const visible = await third.p.evaluate(async id => { const r = await window.CH_AUTH.client.from('posts').select('id, deleted_at').eq('id', id); return r.data || []; }, post.data);
    ok(visible.length === 0 || visible.every(p => p.deleted_at), 'third: the post is gone', JSON.stringify(visible));
    const followers = await creator.p.evaluate(async ([me, other]) => { const r = await window.CH_AUTH.client.from('follows').select('follower_id').eq('followee_id', me).eq('follower_id', other); return r.data ? r.data.length : -1; }, [creator.me, disp.me]);
    ok(followers === 0, 'creator: the deleted account no longer follows them', followers);
    console.log('disposable id', disp.me);
  } catch (e) {
    ok(false, 'run completed', e.message);
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
