/* Verified socials (js/socials-live.js, js/admin-socials-live.js, platform upgrade 6) against fixture answers.
 *   own profile: Social accounts section; add (handle without @, optional numbers), validation, edit, remove;
 *     bio code shown with "I added the code"; screenshot upload goes start_social_proof -> storage -> request; states
 *   another creator's profile: read-only list with a Verified badge, numbers labelled self-reported / checked by Creator Hub
 *   admin console: queue shows the code or opens the screenshot through a signed link; Verify with checked numbers;
 *     Reject needs a reason
 *   switch off: nothing on either page
 * Permissions and the reset rules are enforced by the database (verified-socials.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/verified-socials.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const ROOT = process.env.BASE_URL || 'http://127.0.0.1:8765';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', C1 = '00000000-0000-4000-8000-0000000000c1';
const S1 = '00000000-0000-4000-8000-0000000000e1', S2 = '00000000-0000-4000-8000-0000000000e2';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const PROFILE = (id, own) => ({ id, own, name: own ? 'Fixture Me' : 'Fixture Ana', headline: 'Skincare UGC', about: '', loc: '', listed: true, saved: true, niches: ['Skincare'],
  skills: [], formats: [], services: [], langs: [], rate: 250, turn: 5, usage: [], openTo: true, availability: { status: 'available' }, exp: [], partners: [], portfolio: [],
  onboarding: { complete: true, done: 4, total: 4, steps: [] } });
const METHODS = [{ key: 'bio_code', label: 'Code in your bio', automated: false }, { key: 'screenshot', label: 'Screenshot of your profile', automated: false }];
const MINE = () => [
  { id: S1, platform: 'tiktok', handle: 'fixture.me', verified: false, followers: 12400, engagement_pct: 4.5, stats_as_of: '2026-12-01', stats_source: 'self_reported', status: 'unverified', bio_code: 'CH-1A2B3C', has_proof: false },
  { id: S2, platform: 'instagram', handle: 'fixture.me.ig', verified: true, followers: 8000, stats_as_of: '2026-11-20', stats_source: 'admin_checked', status: 'verified', verified_at: '2026-11-20T10:00:00Z', bio_code: 'CH-999999' }];

async function open(b, url, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: o.business ? 'business' : 'creator', name: 'Fixture Me' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], st = { mine: o.mine || MINE(), uploads: [], queue: o.queue };
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    if (/\/storage\/v1\/object\/sign\/social-proofs\//.test(u.pathname)) { calls.push('sign'); return j({ signedURL: '/object/sign/social-proofs/x.png?token=t' }); }
    if (req.method() === 'POST' && /\/storage\/v1\/object\/social-proofs\//.test(u.pathname)) { st.uploads.push(decodeURIComponent(u.pathname.split('/social-proofs/')[1])); return j({ Key: 'social-proofs/x' }); }
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = req.postData() || '{}';
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'my_creator_profile') return j(PROFILE(ME, true));
    if (fn === 'creator_profile') return j(PROFILE(C1, false));
    if (fn === 'my_socials') return j({ socials: st.mine, methods: METHODS });
    if (fn === 'save_social') {
      const a = JSON.parse(body);
      if (o.refuseSave) return j({ message: 'You can link up to 6 accounts.' }, 400);
      const ex = st.mine.find(s => s.platform === a.social_platform);
      const row = Object.assign(ex || { id: '00000000-0000-4000-8000-0000000000e9', status: 'unverified', verified: false, bio_code: 'CH-777777', stats_source: 'self_reported' },
        { platform: a.social_platform, handle: a.social_handle.toLowerCase(), followers: a.follower_count, engagement_pct: a.engagement });
      if (!ex) st.mine.push(row); return j(row);
    }
    if (fn === 'remove_social') { const a = JSON.parse(body); st.mine = st.mine.filter(s => s.id !== a.target_social); return j(null); }
    if (fn === 'start_social_proof') { const a = JSON.parse(body); return j(ME + '/' + a.target_social + '/proof.' + a.file_ext); }
    if (fn === 'request_social_verification') {
      const a = JSON.parse(body);
      if (o.refuseReq) return j({ message: 'Upload the screenshot first.' }, 400);
      const s = st.mine.find(x => x.id === a.target_social); s.status = 'pending'; s.method = a.verify_method; return j(s);
    }
    if (fn === 'creator_socials_of') return j([
      { id: S2, platform: 'instagram', handle: 'ana.cooks', verified: true, followers: 1250000, engagement_pct: 3.1, stats_as_of: '2026-11-20', stats_source: 'admin_checked', verified_at: '2026-11-20T10:00:00Z' },
      { id: S1, platform: 'tiktok', handle: 'ana', verified: false, followers: 9800, stats_as_of: '2026-12-01', stats_source: 'self_reported' }]);
    if (fn === 'platform_role') return j(o.role === undefined ? 'moderator' : o.role);
    if (fn === 'admin_social_queue') return j(st.queue || [
      { id: S1, creator_id: C1, creator_name: 'Fixture Ana', platform: 'tiktok', handle: 'ana', method: 'bio_code', bio_code: 'CH-1A2B3C', proof_path: null, followers: 9800, engagement_pct: 4.5, status: 'pending', requested_at: '2026-12-04T10:00:00Z' },
      { id: S2, creator_id: C1, creator_name: 'Fixture Ana', platform: 'instagram', handle: 'ana.cooks', method: 'screenshot', bio_code: 'CH-999999', proof_path: C1 + '/' + S2 + '/p.png', followers: null, engagement_pct: null, status: 'pending', requested_at: '2026-12-04T11:00:00Z' }]);
    if (fn === 'admin_review_social') { const a = JSON.parse(body); st.queue = []; return j(a.approve ? 'verified' : 'rejected'); }
    if (fn === 'admin_overview') return j({});
    if (fn === 'my_workspaces') return j([]);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'profiles') return j([{ id: ME, account_type: o.business ? 'business' : 'creator', display_name: 'Fixture Me' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(url + ': ' + e.message));
  p.on('dialog', d => d.accept());
  await p.goto(ROOT + '/' + url);
  return { ctx, p, calls, bodies, st };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? JSON.parse(x[1]) : null; };

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, 'index.html#/profile');
    await s.p.waitForSelector('[data-socials] .sv-list, [data-socials] [data-sv-empty]', { timeout: 15000 }).catch(() => {});
    let t = await s.p.locator('[data-socials]').innerText();
    ok(/Social accounts/.test(t) && /TikTok/.test(t) && /@fixture\.me/.test(t) && /12\.4K/.test(t) && /4\.5%/.test(t) && /self-reported/.test(t), 'own: accounts with self-reported numbers', t.slice(0, 300));
    ok(await s.p.locator('[data-sv="instagram"] [data-sv-verified]').count() === 1 && /checked by Creator Hub/.test(await s.p.locator('[data-sv="instagram"]').innerText()), 'own: verified account has the badge and checked numbers');
    ok((await s.p.locator('[data-sv-code]').first().innerText()) === 'CH-1A2B3C', 'own: bio code shown for the unverified account');
    ok((await s.p.getAttribute('[data-sv="tiktok"] a', 'href')) === 'https://www.tiktok.com/@fixture.me' && (await s.p.getAttribute('[data-sv="tiktok"] a', 'rel')) === 'noopener nofollow', 'own: handle links to the account safely');
    ok(await s.p.locator('[data-socials] img').count() === 0, 'no platform logos');
    // add
    await s.p.click('[data-sv-add]');
    await s.p.selectOption('[data-sv-form] [name=platform]', 'youtube');
    await s.p.fill('[data-sv-form] [name=handle]', '@bad handle');
    await s.p.click('[data-sv-form] button[type=submit]');
    ok(/without spaces/.test(await s.p.locator('[data-sv-form-error]').innerText()) && !s.calls.includes('save_social'), 'add: a bad handle is refused before sending');
    await s.p.fill('[data-sv-form] [name=handle]', '@Fixture.Tube'); await s.p.fill('[data-sv-form] [name=followers]', '3200');
    await s.p.click('[data-sv-form] button[type=submit]');
    await s.p.waitForSelector('[data-sv="youtube"]', { timeout: 5000 }).catch(() => {});
    const a1 = last(s, 'save_social');
    ok(a1 && a1.social_platform === 'youtube' && a1.social_handle === 'Fixture.Tube' && a1.follower_count === 3200 && a1.engagement === null, 'add: save_social without the @; empty engagement is null', JSON.stringify(a1));
    ok(await s.p.locator('[data-sv="youtube"]').count() === 1 && /@fixture\.tube/.test(await s.p.locator('[data-sv="youtube"]').innerText()), 'add: the new account is listed');
    // bio code request
    await s.p.click('[data-sv="tiktok"] [data-sv-req="bio_code"]');
    await s.p.waitForSelector('[data-sv="tiktok"] [data-sv-status="pending"]', { timeout: 5000 }).catch(() => {});
    ok(last(s, 'request_social_verification').verify_method === 'bio_code' && /Keep CH-1A2B3C in your bio/.test(await s.p.locator('[data-sv="tiktok"]').innerText()), 'bio code: request sent; pending says to keep the code');
    // screenshot on the new account
    await s.p.setInputFiles('[data-sv="youtube"] [data-sv-shot]', { name: 'shot.png', mimeType: 'image/png', buffer: PNG });
    await s.p.waitForSelector('[data-sv="youtube"] [data-sv-status="pending"]', { timeout: 5000 }).catch(() => {});
    const sp = last(s, 'start_social_proof');
    ok(sp && sp.file_ext === 'png' && s.st.uploads.length === 1 && s.st.uploads[0].endsWith('/proof.png') && last(s, 'request_social_verification').verify_method === 'screenshot', 'screenshot: path reserved, uploaded privately, then review requested', JSON.stringify(s.st.uploads));
    // edit and remove
    await s.p.click('[data-sv-edit="' + S2 + '"]');
    ok(await s.p.locator('[data-sv-form] [name=platform]').isDisabled() && (await s.p.locator('[data-sv-form] [name=handle]').inputValue()) === '@fixture.me.ig', 'edit: platform fixed, handle prefilled');
    await s.p.fill('[data-sv-form] [name=followers]', '8100');
    await s.p.click('[data-sv-form] button[type=submit]');
    await s.p.waitForTimeout(300);
    ok(last(s, 'save_social').follower_count === 8100 && last(s, 'save_social').social_platform === 'instagram', 'edit: new numbers saved');
    await s.p.click('[data-sv-remove="' + S1 + '"]');
    await s.p.waitForTimeout(300);
    ok(last(s, 'remove_social').target_social === S1 && await s.p.locator('[data-sv="tiktok"]').count() === 0, 'remove: confirmed and gone');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'own: no sideways scroll at 1280');
    await s.ctx.close();

    s = await open(b, 'index.html#/profile', { refuseReq: true, w: 390 });
    await s.p.waitForSelector('[data-socials] .sv-list', { timeout: 15000 }).catch(() => {});
    await s.p.click('[data-sv="tiktok"] [data-sv-req="bio_code"]');
    await s.p.waitForTimeout(400);
    ok(/Upload the screenshot first/.test(await s.p.locator('[data-sv-error="' + S1 + '"]').innerText()), 'a refusal shows the reason');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'own: no sideways scroll at 390');
    await s.ctx.close();

    // someone else's profile
    s = await open(b, 'index.html#/in/' + C1, { business: true });
    await s.p.waitForSelector('[data-socials-view]:not([hidden])', { timeout: 15000 }).catch(() => {});
    t = await s.p.locator('[data-socials-view]').innerText().catch(() => '');
    ok(/Instagram/.test(t) && /@ana\.cooks/.test(t) && /Verified/.test(t) && /1\.3M followers/.test(t) && /checked by Creator Hub/.test(t), 'public: verified account with checked numbers', t);
    ok(/9\.8K followers/.test(t) && /self-reported/.test(t) && await s.p.locator('[data-sv="tiktok"] [data-sv-verified]').count() === 0, 'public: unverified account has no badge and says self-reported');
    ok(!/CH-/.test(t) && await s.p.locator('[data-socials-view] input, [data-socials-view] button').count() === 0, 'public: no codes, nothing editable');
    await s.ctx.close();

    // admin console
    s = await open(b, 'admin.html', { business: true });
    await s.p.waitForSelector('#live-socials-list li', { timeout: 15000 }).catch(() => {});
    t = await s.p.locator('#live-socials').innerText().catch(() => '');
    ok(/Social verification/.test(t) && /CH-1A2B3C/.test(t) && /Fixture Ana/.test(t) && /9,800 followers/.test(t) && /2 waiting/.test(t), 'admin: queue with the code to look for and the creator\'s numbers', t.slice(0, 300));
    ok(await s.p.locator('.admin-sections a[href="#live-socials"]').count() === 1, 'admin: nav link');
    await s.p.click('[data-soc-shot]');
    await s.p.waitForSelector('[data-soc-link]', { timeout: 5000 }).catch(() => {});
    ok(s.calls.includes('sign') && /object\/sign\/social-proofs/.test(await s.p.getAttribute('[data-soc-link]', 'href')), 'admin: screenshot opens through a short signed link');
    await s.p.click('[data-soc-form="' + S2 + '"] button[value=reject]');
    ok(/Say what is missing/.test(await s.p.locator('#live-socials-msg').innerText()) && !s.calls.includes('admin_review_social'), 'admin: reject needs a reason');
    await s.p.fill('[data-soc-form="' + S1 + '"] [name=followers]', '9750');
    await s.p.click('[data-soc-form="' + S1 + '"] button[value=approve]');
    await s.p.waitForTimeout(400);
    const ar = last(s, 'admin_review_social');
    ok(ar && ar.target_social === S1 && ar.approve === true && ar.checked_followers === 9750 && ar.checked_engagement === null, 'admin: verify sends the checked numbers', JSON.stringify(ar));
    ok(/Verified\. The creator was notified/.test(await s.p.locator('#live-socials-msg').innerText()), 'admin: confirmation');
    await s.ctx.close();

    s = await open(b, 'index.html#/profile', { off: 'verified_socials' });
    await s.p.waitForSelector('#pfRoot .pf-hero', { timeout: 15000 }).catch(() => {});
    await s.p.waitForTimeout(500);
    ok(await s.p.locator('[data-socials]').count() === 0 && !s.calls.includes('my_socials'), 'switch off: no section on the profile');
    await s.ctx.close();
    s = await open(b, 'admin.html', { business: true, off: 'verified_socials' });
    await s.p.waitForSelector('#admin-live[data-live-ready]', { timeout: 15000 }).catch(() => {});
    ok(await s.p.locator('#live-socials').count() === 0 && !s.calls.includes('admin_social_queue'), 'switch off: no admin queue');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
