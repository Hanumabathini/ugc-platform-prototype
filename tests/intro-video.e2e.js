/* Intro video link (js/intro-video-live.js, research idea E1), fixture answers on the stub project.
 *   own profile: add (link and length checked before sending), shown, change, remove
 *   public profile: the intro with host and length; the link opens on the host's site, safely
 *   open briefs: Apply attaches the profile intro or another link right after applying; a bad link stops the
 *     application with a message; a refusal says the application is in; no intro means no extra call
 *   business desk: applicants with an intro show it
 *   switch off: nothing added, nothing read
 * Run: python3 -m http.server 8765 & node tests/intro-video.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const ROOT = process.env.BASE_URL || 'http://127.0.0.1:8765';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa', CR = '00000000-0000-4000-8000-0000000000c1', C2 = '00000000-0000-4000-8000-0000000000c2';
const B = n => '00000000-0000-4000-8000-0000000000b' + n;
const LOOM = 'https://www.loom.com/share/0123456789abcdef', YT = 'https://youtu.be/abcDEF12345';
const old = '2026-12-01T10:00:00Z';

async function open(b, url, o = {}) {
  const side = o.side || 'creator';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side, name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], st = { mine: o.mine === undefined ? null : o.mine, applied: {} };
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'my_creator_profile') return j(side === 'creator' ? { id: ME, display_name: 'Maya Lee', headline: 'Skincare UGC', saved: true, onboarding: { complete: true, done: 4, total: 4, steps: [] } } : null);
    if (fn === 'creator_profile') return j({ id: CR, display_name: 'Ravi Kumar', headline: 'Food UGC' });
    if (fn === 'my_intro_video') return j(st.mine);
    if (fn === 'set_intro_video') {
      if (o.refuseSet) return j({ message: 'Use an https link to a video on YouTube, Vimeo, Loom, TikTok or Instagram.' }, 400);
      st.mine = body.video_url ? { url: body.video_url, host: 'Loom', seconds: body.video_seconds, caption: body.video_caption, updated_at: old } : null; return j(st.mine);
    }
    if (fn === 'creator_intro_videos') return j((body.target_creators || []).filter(id => id === CR && !o.noPublic).map(id => ({ creator_id: id, url: YT, host: 'YouTube', seconds: 40, caption: 'Hi, I cook fast', updated_at: old })));
    if (fn === 'apply_to_brief') { st.applied[body.target_brief] = true; return j('00000000-0000-4000-8000-0000000000a9'); }
    if (fn === 'attach_application_intro_video') return o.refuseAttach ? j({ message: 'This application was withdrawn.' }, 400)
      : j({ url: body.use_profile ? st.mine.url : body.video_url, host: 'x', seconds: body.use_profile ? st.mine.seconds : body.video_seconds, caption: '', application_id: 'a', from_profile: !!body.use_profile });
    if (fn === 'brief_intro_videos') return j((body.target_briefs || []).filter(x => x === B(1)).map(x => ({ application_id: 'a1', brief_id: x, creator_id: CR, url: LOOM, host: 'Loom', seconds: 50, caption: '', from_profile: true, updated_at: old })));
    if (fn === 'brief_applicants') return j(body.target_brief === B(1) ? [
      { application_id: 'a1', creator_id: CR, creator_name: 'Ravi Kumar', headline: 'Food UGC', brief_version: 1, note: 'Fast turnaround', status: 'applied', applied_at: old, invitation_status: null },
      { application_id: 'a2', creator_id: C2, creator_name: 'Lena Ortiz', headline: '', brief_version: 1, note: '', status: 'applied', applied_at: old, invitation_status: null }] : []);
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'search_open_briefs') return j([1, 2].map(n => ({ brief_id: B(n), title: 'Brief ' + n, org_name: 'Brand ' + n, compensation: 'paid', budget_minor: 50000, currency: 'USD', deliverable_count: 1, deadline: '2026-12-28', deadline_time_zone: 'UTC', usage: 'organic', version: 1, total_count: 2, accepting: true, i_applied: !!st.applied[B(n)] })));
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'briefs') return j(side === 'creator' ? [] : [{ id: B(1), org_id: ORG, status: 'open', current_version: 1, created_at: old, applicant_cap: null, brief_versions: [{ version: 1, title: 'Serum demo', description: '', budget_minor: 80000, currency: 'USD', deadline: '2026-12-20', deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 2, revision_allowance: 2, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }]);
    if (t === 'org_memberships') return j(side === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: side === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(url + ': ' + e.message));
  await p.goto(ROOT + '/index.html' + url);
  if (/deal-room/.test(url)) await p.waitForSelector('[data-live-ready="desk"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(900);
  return { ctx, p, calls, bodies, st };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? x[1] : null; };
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';
const DESK = '#/deal-room/live';

(async () => {
  const b = await chromium.launch();
  try {
    // own profile: add
    let s = await open(b, '#/profile');
    await s.p.waitForSelector('[data-iv-own] [data-iv-form]', { timeout: 8000 }).catch(() => {});
    ok(/No intro video yet/.test(await txt(s, '[data-iv-own]')) && await s.p.locator('#pfRoot .pf-card + [data-iv-own]').count() === 1, 'own profile: Intro video card, empty', await txt(s, '#pfRoot'));
    await s.p.fill('[data-iv-form] input[name=url]', 'https://evil.example/v/1');
    await s.p.click('[data-iv-form] button[type=submit]');
    ok(/YouTube, Vimeo, Loom, TikTok or Instagram/.test(await txt(s, '[data-iv-msg]')) && !s.calls.includes('set_intro_video'), 'a link on another site: told, nothing sent');
    await s.p.fill('[data-iv-form] input[name=url]', LOOM); await s.p.fill('[data-iv-form] input[name=seconds]', '90');
    await s.p.click('[data-iv-form] button[type=submit]');
    ok(/30 to 60 seconds/.test(await txt(s, '[data-iv-msg]')) && !s.calls.includes('set_intro_video'), 'too long: told, nothing sent');
    await s.p.fill('[data-iv-form] input[name=seconds]', '45'); await s.p.fill('[data-iv-form] input[name=caption]', 'Skincare, natural light');
    await s.p.click('[data-iv-form] button[type=submit]');
    await s.p.waitForSelector('[data-iv-current]', { timeout: 5000 }).catch(() => {});
    ok(JSON.stringify(last(s, 'set_intro_video')) === JSON.stringify({ video_url: LOOM, video_seconds: 45, video_caption: 'Skincare, natural light' }), 'saves link, length and caption', JSON.stringify(last(s, 'set_intro_video')));
    ok(/Your intro\s+Loom · 45 s · Skincare, natural light/.test(await txt(s, '[data-iv-current]')) && /Saved/.test(await txt(s, '[data-iv-msg]')), 'shows the saved intro', await txt(s, '[data-iv-current]'));
    ok((await s.p.getAttribute('[data-iv-current] a', 'rel')) === 'noopener nofollow noreferrer' && (await s.p.getAttribute('[data-iv-current] a', 'target')) === '_blank', 'opens on the host site, safely');
    await s.p.click('[data-iv-remove]');
    await s.p.waitForSelector('[data-iv-none]', { timeout: 5000 }).catch(() => {});
    ok(last(s, 'set_intro_video').video_url === '' && /Removed/.test(await txt(s, '[data-iv-msg]')), 'remove');
    let n = s.calls.length; await s.p.waitForTimeout(800);
    ok(s.calls.length === n, 'settles: no repeated reads', s.calls.slice(n).join(','));
    await s.ctx.close();

    // public profile
    s = await open(b, '#/in/' + CR, { side: 'business' });
    await s.p.waitForSelector('[data-iv-public]:not([hidden])', { timeout: 8000 }).catch(() => {});
    ok(/Watch the intro\s+YouTube · 40 s · Hi, I cook fast/.test(await txt(s, '[data-iv-public]')) && (await s.p.getAttribute('[data-iv-public] a', 'href')) === YT, 'public profile: the intro with host and length', await txt(s, '#pfRoot'));
    ok(await s.p.locator('[data-iv-own]').count() === 0, 'no editor on someone else\'s profile');
    await s.ctx.close();
    s = await open(b, '#/in/' + CR, { side: 'business', noPublic: true });
    ok(await s.p.locator('[data-iv-public]:not([hidden])').count() === 0, 'no intro: nothing shown');
    await s.ctx.close();

    // open briefs: profile intro attached
    s = await open(b, DESK, { mine: { url: LOOM, host: 'Loom', seconds: 50, caption: '' } });
    await s.p.waitForSelector('form[data-live-form="apply"] [data-iv-apply]', { timeout: 8000 }).catch(() => {});
    ok(await s.p.locator('form[data-live-form="apply"] [data-iv-apply]').count() === 2 && /Attach my profile intro \(Loom, 50 s\)/.test(await s.p.locator('[data-iv-apply]').first().textContent()), 'each Apply form offers the profile intro');
    let f = s.p.locator(`form[data-live-form="apply"][data-brief="${B(1)}"]`);
    await f.locator('summary').click(); await f.locator('[data-iv-use-profile]').check();
    await f.locator('button[type=submit]').click();
    await s.p.waitForSelector('[data-iv-sent]', { timeout: 6000 }).catch(() => {});
    ok(s.calls.indexOf('attach_application_intro_video') > s.calls.indexOf('apply_to_brief') && s.calls.indexOf('apply_to_brief') > -1, 'apply first, then the intro');
    ok(last(s, 'attach_application_intro_video').use_profile === true && last(s, 'attach_application_intro_video').target_brief === B(1), 'profile intro attached to that brief');
    ok(/Intro video attached: Loom, 50 s/.test(await txt(s, '[data-iv-sent]')), 'confirmation under the brief', await txt(s, '[data-live-open]'));
    // second brief: another link, bad first
    f = s.p.locator(`form[data-live-form="apply"][data-brief="${B(2)}"]`);
    await f.locator('summary').click(); await f.locator('input[name=ivUrl]').fill('https://youtu.be/x');
    const before = s.calls.filter(c => c === 'apply_to_brief').length;
    await f.locator('button[type=submit]').click(); await s.p.waitForTimeout(300);
    ok(/YouTube, Vimeo/.test(await txt(s, '[data-iv-apply-err]')) && s.calls.filter(c => c === 'apply_to_brief').length === before, 'a bad link stops the application, with a message');
    await f.locator('input[name=ivUrl]').fill(YT); await f.locator('input[name=ivSeconds]').fill('35');
    await f.locator('button[type=submit]').click();
    await s.p.waitForFunction(() => document.querySelectorAll('[data-iv-sent]').length === 2, null, { timeout: 6000 }).catch(() => {});
    ok(last(s, 'attach_application_intro_video').video_url === YT && last(s, 'attach_application_intro_video').video_seconds === 35 && last(s, 'attach_application_intro_video').use_profile === false, 'another link attached');
    await s.ctx.close();

    // nothing chosen: no attach call; refusal message
    s = await open(b, DESK, { w: 390 });
    await s.p.waitForSelector('form[data-live-form="apply"] [data-iv-apply]', { timeout: 8000 }).catch(() => {});
    ok(await s.p.locator('[data-iv-use-profile]').count() === 0, 'no profile intro: only the link field');
    ok(await s.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'phone: no sideways scroll');
    await s.p.locator(`form[data-live-form="apply"][data-brief="${B(1)}"] button[type=submit]`).click();
    await s.p.waitForTimeout(900);
    ok(s.calls.includes('apply_to_brief') && !s.calls.includes('attach_application_intro_video'), 'no intro chosen: the application alone');
    await s.ctx.close();
    s = await open(b, DESK, { refuseAttach: true });
    await s.p.waitForSelector('form[data-live-form="apply"] [data-iv-apply]', { timeout: 8000 }).catch(() => {});
    f = s.p.locator(`form[data-live-form="apply"][data-brief="${B(1)}"]`);
    await f.locator('summary').click(); await f.locator('input[name=ivUrl]').fill(LOOM);
    await f.locator('button[type=submit]').click();
    await s.p.waitForSelector('[data-iv-err]', { timeout: 6000 }).catch(() => {});
    ok(/You applied, but the intro video was not attached: This application was withdrawn/.test(await txt(s, '[data-iv-err]')), 'a refusal says the application is in');
    await s.ctx.close();

    // business desk
    s = await open(b, DESK, { side: 'business' });
    await s.p.waitForSelector('[data-iv-applicant]', { timeout: 8000 }).catch(() => {});
    ok(await s.p.locator('[data-iv-applicant]').count() === 1 && /Intro video\s+Loom · 50 s/.test(await txt(s, '[data-live-briefs]')), 'business desk: the applicant with an intro shows it', await txt(s, '[data-live-briefs]'));
    ok(last(s, 'brief_intro_videos') && last(s, 'brief_intro_videos').target_briefs[0] === B(1), 'one read for the listed briefs');
    n = s.calls.length; await s.p.waitForTimeout(800);
    ok(s.calls.length === n, 'business desk settles', s.calls.slice(n).join(','));
    await s.ctx.close();

    // switch off
    for (const [url, side] of [['#/profile', 'creator'], [DESK, 'creator'], [DESK, 'business'], ['#/in/' + CR, 'business']]) {
      s = await open(b, url, { side, off: 'intro_video', mine: { url: LOOM, host: 'Loom', seconds: 50, caption: '' } });
      ok(await s.p.locator('[data-iv-own], [data-iv-public], [data-iv-apply], [data-iv-applicant]').count() === 0 && !s.calls.some(c => /intro_video/.test(c)), 'switch off: nothing on ' + url + ' (' + side + ')');
      await s.ctx.close();
    }
  } catch (e) { fail++; console.log('FAIL crashed', e.stack); }
  ok(!errs.length, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
