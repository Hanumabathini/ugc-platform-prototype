/* Timestamped video notes in the deal room (js/video-notes-live.js, platform upgrade 3) against fixture answers on the stub project.
 *   brand (manager), round in review: each video gets a notes panel; "Add a note at mm:ss" pins the paused moment (add_video_note with at_ms);
 *     notes list by moment with replies under them; clicking a time seeks the video; resolve/reopen; delete in the first 10 minutes;
 *     "Request changes" carries the open notes in its feedback ("Timestamped notes:" lines) unless unticked; a refusal shows the reason
 *   creator: no new notes (only replies); reply sends reply_to; photos get no panel
 *   closed deal / brand viewer: read only
 * Permissions are enforced by the database (delivery-video-notes.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/video-notes.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
// 20 s, 64x48, 2 fps VP8 (ffmpeg colour source), embedded so the repo holds no binaries
const WEBM = Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAW1EU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggWf7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhA04gAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIXwfevzfhSCacgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QdzWUA4JCwgUC6gTCagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WIXwfevzfhSCZnyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjIwLjAwMDAwMDAwMAAfQ7Z1QSLngQCjroEAAICwAgCdASpAADAAAEcIhYWIhYSIAgIABo5WudPoTZkA/v9z2D/w7ubr0rCjloEB9ADRAQABEBAAGAAYWC/0AAiMAACjloED6ADRAQABEBAAGAAYWC/0AAiMAACjloEF3ADRAQABEBAAGAAYWC/0AAiMAACjloEH0ADRAQABEBAAGAAYWC/0AAiMAACjloEJxADRAQABEBAAGAAYWC/0AAiMAACjloELuADRAQABEBAAGAAYWC/0AAiMAACjlYENrACxAQABEBAUYABhYL/QACIwAKOWgQ+gANEBAAEQEAAYABhYL/QACIwAAKOWgRGUANEBAAEQEAAYABhYL/QACIwAAKOWgROIANEBAAEQEAAYABhYL/QACIwAAB9DtnVBC+eCFXyjloEAAADRAQABEBAAGAAYWC/0AAiMAACjloEB9ADRAQABEBAAGAAYWC/0AAiMAACjloED6ADRAQABEBAAGAAYWC/0AAiMAACjloEF3ADRAQABEBAAGAAYWC/0AAiMAACjloEH0ADRAQABEBAAGAAYWC/0AAiMAACjloEJxADRAQABEBAAGAAYWC/0AAiMAACjloELuADRAQABEBAAGAAYWC/0AAiMAACjlYENrACxAQABEBAUYABhYL/QACIwAKOWgQ+gANEBAAEQEAAYABhYL/QACIwAAKOWgRGUANEBAAEQEAAYABhYL/QACIwAAKOWgROIANEBAAEQEAAYABhYL/QACIwAAB9DtnVBC+eCKvijloEAAADRAQABEBAAGAAYWC/0AAiMAACjloEB9ADRAQABEBAAGAAYWC/0AAiMAACjloED6ADRAQABEBAAGAAYWC/0AAiMAACjloEF3ADRAQABEBAAGAAYWC/0AAiMAACjloEH0ADRAQABEBAAGAAYWC/0AAiMAACjloEJxADRAQABEBAAGAAYWC/0AAiMAACjloELuADRAQABEBAAGAAYWC/0AAiMAACjlYENrACxAQABEBAUYABhYL/QACIwAKOWgQ+gANEBAAEQEAAYABhYL/QACIwAAKOWgRGUANEBAAEQEAAYABhYL/QACIwAAKOWgROIANEBAAEQEAAYABhYL/QACIwAAB9DtnVArOeCQHSjloEAAADRAQABEBAAGAAYWC/0AAiMAACjloEB9ADRAQABEBAAGAAYWC/0AAiMAACjloED6ADRAQABEBAAGAAYWC/0AAiMAACjloEF3ADRAQABEBAAGAAYWC/0AAiMAACjloEH0ADRAQABEBAAGAAYWC/0AAiMAACjloEJxADRAQABEBAAGAAYWC/0AAiMAACjloELuADRAQABEBAAGAAYWC/0AAiMAAAcU7trkbuPs4EAt4r3gQHxggGj8IED', 'base64');
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001';
const ORG = '00000000-0000-4000-8000-00000000aaaa';
const BR = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1', AG = '00000000-0000-4000-8000-0000000000a1';
const SUB = '00000000-0000-4000-8000-0000000000d1', VID = '00000000-0000-4000-8000-0000000000e1', IMG = '00000000-0000-4000-8000-0000000000e2';
const N1 = '00000000-0000-4000-8000-0000000000f1', R1 = '00000000-0000-4000-8000-0000000000f2', N2 = '00000000-0000-4000-8000-0000000000f3';
const now = new Date().toISOString(), old = '2026-12-01T10:00:00Z';
const NOTES = () => [
  { id: N1, media_id: VID, parent_id: null, author_name: 'Fixture Brand', author_side: 'business', mine: true, at_ms: 12500, body: 'Logo is cut off here', created_at: old, resolved_at: null },
  { id: R1, media_id: VID, parent_id: N1, author_name: 'Fixture Creator', author_side: 'creator', mine: false, at_ms: 12500, body: 'Will reframe in V2', created_at: old, resolved_at: null },
  { id: N2, media_id: VID, parent_id: null, author_name: 'Fixture Brand', author_side: 'business', mine: true, at_ms: 3000, body: 'Hook is great', created_at: old, resolved_at: old }];

async function open(b, side, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], state = { notes: o.notes || NOTES() };
  const me = side === 'creator' ? CR : ME;
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    if (req.method() === 'POST' && /\/storage\/v1\/object\/sign\//.test(u.pathname)) return j([{ path: BR + '/' + CR + '/' + VID, signedURL: '/object/sign/deal-media/' + VID + '?token=t', error: null }, { path: BR + '/' + CR + '/' + IMG, signedURL: '/object/sign/deal-media/' + IMG + '?token=t', error: null }]);
    if (/\/storage\/v1\/object\/sign\/deal-media\//.test(u.pathname) || /deal-media\/0000/.test(u.pathname)) {
      if (u.pathname.endsWith(VID)) {
        const m = /bytes=(\d+)-(\d*)/.exec(req.headers().range || '');
        if (!m) return r.fulfill({ status: 200, headers: { 'content-type': 'video/webm', 'accept-ranges': 'bytes' }, body: WEBM });
        const a = +m[1], z = m[2] ? Math.min(+m[2], WEBM.length - 1) : WEBM.length - 1;
        return r.fulfill({ status: 206, headers: { 'content-type': 'video/webm', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${WEBM.length}` }, body: WEBM.subarray(a, z + 1) });
      }
      return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>' });
    }
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = req.postData() || '{}';
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role: o.role || 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j([{ brief_id: BR, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Creator', title: 'Serum demo', brief_status: 'open',
      my_side: side === 'creator' ? 'creator' : 'business', my_org_role: side === 'creator' ? null : (o.role || 'owner'), executed_agreement_id: AG, latest_agreement_id: AG, latest_version: 1,
      delivery_status: o.reviewed ? 'changes_requested' : 'in_review', payment_status: 'not_due', application_status: null, invitation_status: 'accepted', latest_round: 1 }]);
    if (fn === 'deal_dates') return j(o.closed ? { closed: 'completed' } : null);
    if (fn === 'video_notes') { if (o.failList && !state.listed) { state.listed = 1; return j({ message: 'Delivery not found.' }, 400); } return j(state.notes); }
    if (fn === 'add_video_note') {
      const a = JSON.parse(body);
      if (o.refuse) return j({ message: 'This round is already reviewed. Pin notes on the next round.' }, 400);
      const parent = a.reply_to ? state.notes.find(n => n.id === a.reply_to) : null;
      state.notes.push({ id: '00000000-0000-4000-8000-0000000001' + String(state.notes.length).padStart(2, '0'), media_id: a.target_media, parent_id: a.reply_to, author_name: side === 'creator' ? 'Fixture Creator' : 'Fixture Brand',
        author_side: side === 'creator' ? 'creator' : 'business', mine: true, at_ms: parent ? parent.at_ms : a.at_ms, body: a.note_body, created_at: now, resolved_at: null });
      return j(state.notes[state.notes.length - 1].id);
    }
    if (fn === 'resolve_video_note') { const a = JSON.parse(body); const n = state.notes.find(x => x.id === a.target_note); n.resolved_at = a.is_resolved ? now : null; return j(n.resolved_at); }
    if (fn === 'delete_video_note') { const a = JSON.parse(body); state.notes = state.notes.filter(x => x.id !== a.target_note); return j(null); }
    if (fn === 'review_delivery') return j('changes_requested');
    if (fn === 'my_concept_studio') return j({ side: side === 'creator' ? 'creator' : 'business', versions: [], rounds_used: 0, round_cap: 3, can_review: false, draft: null, library: [] });
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary') return j(null);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    const V = { id: AG, brief_id: BR, creator_id: CR, version: 1, proposed_by: ME, amount_minor: 60000, currency: 'USD', payment_due_days: 15, deliverables: 'Two vertical videos', production_deadline: '2026-12-30',
      revision_allowance: 2, usage: 'organic', whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'x', dispute_procedure: 'y', terms_hash: 'h', created_at: old };
    if (t === 'briefs') return j([{ id: BR, org_id: ORG, status: 'open', current_version: 1, brief_versions: [{ version: 1, title: 'Serum demo', description: '', budget_minor: 60000, currency: 'USD', deadline: '2026-12-30', deadline_time_zone: 'UTC', usage: 'organic', paid_usage_days: null, deliverable_count: 2, revision_allowance: 2, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }]);
    if (t === 'agreement_versions') return j([V]);
    if (t === 'agreement_acceptances') return j([{ agreement_id: AG, party: 'creator', user_id: CR, terms_hash: 'h', accepted_at: old }, { agreement_id: AG, party: 'business', user_id: ME, terms_hash: 'h', accepted_at: old }]);
    if (t === 'delivery_submissions') return j([{ id: SUB, brief_id: BR, creator_id: CR, round: 1, agreement_id: AG, note: 'Round one', content_url: null, asset_ids: [VID, IMG], created_at: old }]);
    if (t === 'delivery_reviews') return j(o.reviewed ? [{ submission_id: SUB, decision: 'changes_requested', feedback: 'Timestamped notes:\n00:12 Logo is cut off here', reviewed_by: ME, created_at: old }] : []);
    if (t === 'deal_media') return j([{ id: VID, brief_id: BR, creator_id: CR, org_id: ORG, agreement_id: AG, uploader_id: CR, object_path: BR + '/' + CR + '/' + VID, display_name: 'cut-a.mp4', mime_type: 'video/mp4', byte_size: 1509, state: 'verified', created_at: old },
      { id: IMG, brief_id: BR, creator_id: CR, org_id: ORG, agreement_id: AG, uploader_id: CR, object_path: BR + '/' + CR + '/' + IMG, display_name: 'still.jpg', mime_type: 'image/jpeg', byte_size: 100, state: 'verified', created_at: old }]);
    if (t === 'org_memberships') return j(side === 'creator' ? [] : [{ role: o.role || 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: me, account_type: side === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: me, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(side + ': ' + e.message + (process.env.VN_DEBUG ? ' @ ' + String(e.stack).split('\n').slice(1, 3).join(' ') : '')));
  await p.goto(BASE + '#/deal-room/live/' + BR + '/' + CR);
  await p.waitForSelector('[data-live-ready="deal"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  await p.waitForSelector('[data-vn] .vn-title, [data-vn-load-error]', { timeout: 8000 }).catch(() => {});
  return { ctx, p, calls, bodies, state };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? JSON.parse(x[1]) : null; };
const panel = '[data-vn="' + VID + '"]';

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b, 'owner');
    ok(await s.p.locator('[data-live-ready="deal"]').count() === 1, 'deal page renders', await s.p.locator('#main').innerText().catch(() => '').then(t => t.slice(0, 200)));
    ok(await s.p.locator(panel).count() === 1 && await s.p.locator('[data-vn="' + IMG + '"]').count() === 0, 'the video gets a notes panel; the photo does not');
    ok(JSON.parse(s.bodies.find(x => x[0] === 'video_notes')[1]).target_submission === SUB, 'notes are read for this round');
    const times = await s.p.locator(panel + ' .vn-list > li .vn-time').allInnerTexts();
    ok(JSON.stringify(times.map(t => t.trim())) === JSON.stringify(['00:03', '00:12']), 'notes show their moments as mm:ss', JSON.stringify(times));
    ok(/2 notes, 1 open/.test(await s.p.locator(panel + ' .vn-title').innerText()), 'count of notes and open ones');
    ok(/Will reframe in V2/.test(await s.p.locator('[data-vn-note="' + N1 + '"] .vn-replies').innerText()), 'replies are threaded under their note');
    ok(await s.p.locator('[data-vn-note="' + N2 + '"] [data-vn-resolved]').count() === 1, 'resolved notes are labelled');
    await s.p.waitForFunction(() => { const v = document.querySelector('figure[data-file-kind="video"] video'); return v && v.readyState >= 1 && v.duration > 0; }, null, { timeout: 8000 }).catch(() => {});
    await s.p.click('[data-vn-note="' + N1 + '"] [data-vn-seek]');
    await s.p.waitForTimeout(300);
    const t1 = await s.p.evaluate(() => document.querySelector('figure[data-file-kind="video"] video').currentTime);
    ok(Math.abs(t1 - 12.5) < 0.6, 'clicking 00:12 seeks the video there', t1);
    await s.p.evaluate(() => { const v = document.querySelector('figure[data-file-kind="video"] video'); v.currentTime = 7.2; });
    await s.p.waitForTimeout(400);
    const addTxt = await s.p.locator(panel + ' [data-vn-add]').innerText();
    ok(/Add a note at 00:07/.test(addTxt), 'the add button follows the video position', addTxt);
    await s.p.fill(panel + ' [data-vn-form="note"] textarea', 'Product label is blurry');
    await s.p.click(panel + ' [data-vn-add]');
    await s.p.waitForSelector(panel + ' .vn-body:has-text("Product label is blurry")', { timeout: 5000 }).catch(() => {});
    const a = last(s, 'add_video_note');
    ok(a && a.target_submission === SUB && a.target_media === VID && Math.abs(a.at_ms - 7200) < 600 && a.note_body === 'Product label is blurry' && a.reply_to === null, 'pins the note at the paused moment', JSON.stringify(a));
    ok(JSON.stringify((await s.p.locator(panel + ' .vn-list > li .vn-time').allInnerTexts()).map(x => x.trim())) === JSON.stringify(['00:03', '00:07', '00:12']), 'the new note takes its place by moment');
    ok(/Product label is blurry/.test(await s.p.locator(panel).innerText()) && (await s.p.locator(panel + ' [data-vn-form="note"] textarea').inputValue()) === '', 'the new note appears and the box clears');
    await s.p.click('[data-vn-resolve="' + N2 + '"]');
    await s.p.waitForTimeout(300);
    ok(last(s, 'resolve_video_note').is_resolved === false && await s.p.locator('[data-vn-note="' + N2 + '"] [data-vn-resolved]').count() === 0, 'Reopen clears resolved');
    const fresh = await s.p.locator(panel + ' [data-vn-delete]').count();
    ok(fresh === 1, 'only the fresh own note without replies can be deleted', fresh);
    const inc = await s.p.locator('[data-vn-include-wrap]').innerText();
    ok(/Add the 3 open timestamped notes/.test(inc) && await s.p.locator('[data-vn-include]').isChecked(), 'the review form offers the open notes', inc);
    await s.p.fill('form[data-live-form="review"] textarea[name="feedback"]', 'Close, two fixes.');
    await s.p.click('form[data-live-form="review"] button[value="changes"]');
    await s.p.waitForTimeout(600);
    const rv = last(s, 'review_delivery');
    ok(rv && rv.approve === false && rv.review_feedback === 'Close, two fixes.\n\nTimestamped notes:\n00:03 Hook is great\n00:07 Product label is blurry\n00:12 Logo is cut off here',
      'Request changes carries the open notes with their moments', rv && JSON.stringify(rv.review_feedback));
    await s.ctx.close();

    s = await open(b, 'owner');
    await s.p.fill('form[data-live-form="review"] textarea[name="feedback"]', 'Only this.');
    await s.p.uncheck('[data-vn-include]');
    await s.p.click('form[data-live-form="review"] button[value="changes"]');
    await s.p.waitForTimeout(600);
    ok(last(s, 'review_delivery').review_feedback === 'Only this.', 'unticked: the notes are left out');
    await s.ctx.close();

    s = await open(b, 'owner', { refuse: true });
    await s.p.fill(panel + ' [data-vn-form="note"] textarea', 'Too late');
    await s.p.click(panel + ' [data-vn-add]');
    await s.p.waitForSelector(panel + ' [data-vn-error]:has-text("already reviewed")', { timeout: 5000 }).catch(() => {});
    ok(/already reviewed/.test(await s.p.locator(panel + ' [data-vn-error]').innerText()) && (await s.p.locator(panel + ' [data-vn-form="note"] textarea').inputValue()) === 'Too late', 'a refusal shows the reason and keeps the text');
    await s.ctx.close();

    s = await open(b, 'creator');
    ok(await s.p.locator(panel + ' [data-vn-form="note"]').count() === 0 && await s.p.locator(panel + ' .vn-reply').count() === 2, 'creator: no new notes, a Reply on each note');
    await s.p.click('[data-vn-note="' + N1 + '"] .vn-reply summary');
    await s.p.fill('[data-vn-form="reply"][data-vn-parent="' + N1 + '"] textarea', 'Reframed, see V2');
    await s.p.click('[data-vn-form="reply"][data-vn-parent="' + N1 + '"] button');
    await s.p.waitForSelector('[data-vn-note="' + N1 + '"] .vn-replies:has-text("Reframed, see V2")', { timeout: 5000 }).catch(() => {});
    const rp = last(s, 'add_video_note');
    ok(rp && rp.reply_to === N1 && rp.at_ms === null && /Reframed, see V2/.test(await s.p.locator('[data-vn-note="' + N1 + '"] .vn-replies').innerText()), 'creator reply goes under the note', JSON.stringify(rp));
    ok(await s.p.locator('[data-vn-include]').count() === 0, 'creator: no review form, no notes checkbox');
    await s.ctx.close();

    s = await open(b, 'owner', { role: 'viewer' });
    ok(await s.p.locator(panel + ' .vn-list > li').count() === 2 && await s.p.locator(panel + ' form, ' + panel + ' [data-vn-resolve]').count() === 0, 'brand viewer: reads notes, cannot write or resolve');
    await s.ctx.close();

    s = await open(b, 'owner', { closed: true });
    ok(await s.p.locator(panel + ' .vn-list > li').count() === 2 && await s.p.locator(panel + ' form, ' + panel + ' [data-vn-resolve]').count() === 0, 'closed deal: notes stay readable, nothing can be added');
    await s.ctx.close();

    s = await open(b, 'owner', { reviewed: true });
    ok(await s.p.locator(panel + ' [data-vn-form="note"]').count() === 0 && await s.p.locator(panel + ' .vn-reply').count() === 2, 'reviewed round: replies only');
    await s.ctx.close();

    s = await open(b, 'owner', { failList: true, w: 390 });
    ok(/Notes did not load: Delivery not found/.test(await s.p.locator('[data-vn-load-error]').innerText().catch(() => '')), 'a failed load says why');
    await s.p.click('[data-vn-retry]');
    await s.p.waitForSelector(panel + ' .vn-title', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator(panel + ' .vn-list > li').count() === 2, 'Try again loads them');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), '390px: no sideways scroll');
    await s.ctx.close();
    s = await open(b, 'owner', { off: 'video_notes' });
    ok(await s.p.locator('[data-live-ready="deal"]').count() === 1 && await s.p.locator('[data-vn]').count() === 0 && !s.calls.includes('video_notes') && await s.p.locator('[data-vn-include]').count() === 0, 'feature switch off: no notes panel, nothing fetched');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
