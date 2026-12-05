/* Brief editing UI (js/deal-live.js, HC-05.05) against fixture answers on the stub project:
 * a prefilled Edit form on draft and open briefs (not closed), one reader for post and edit so the same
 * rules apply, revise_brief called with the edited terms, a no-change save shows the server's message,
 * the note says how many applicants will be told, applicants on an older version are tagged, and the edit
 * history loads from brief_changes. Behaviour against the real database is tests/live-brief-edit.e2e.js.
 * Run: python3 -m http.server 8765 & node tests/brief-edit.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ORG = '00000000-0000-4000-8000-00000000aaaa';
const OPEN = '00000000-0000-4000-8000-0000000000b1', DRAFT = '00000000-0000-4000-8000-0000000000b2', CLOSED = '00000000-0000-4000-8000-0000000000b3';
const A = '00000000-0000-4000-8000-0000000000c1', B = '00000000-0000-4000-8000-0000000000c2', C = '00000000-0000-4000-8000-0000000000c3';
const ver = (v, o) => Object.assign({ version: v, title: 'Spring serum', description: 'Show the texture.', budget_minor: 100000, currency: 'USD', deadline: '2027-01-20', deadline_time_zone: 'America/Chicago', usage: 'organic', paid_usage_days: null, deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', compensation: 'paid', product_details: '' }, o);

(async () => {
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await signedIn(ctx, { role: 'business', name: 'Fixture Owner' });
    const calls = [];
    let current = 2;
    await ctx.route(STUB + '/**', async r => {
      const u = new URL(r.request().url()); let body = null; try { body = r.request().postDataJSON(); } catch (e) {}
      const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
      const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
      if (fn) calls.push({ fn, body });
      if (fn === 'my_workspaces') return j([{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
      if (fn === 'my_deals') return j([]);
      if (fn === 'brief_hints') return j([{ low_budget_per_deliverable_minor: 0, website: 'https://x.test' }]);
      if (fn === 'brief_applicants') return j(body.target_brief === OPEN ? [
        { application_id: 'p1', creator_id: A, creator_name: 'Ana Applied', headline: '', brief_version: 1, note: 'hi', status: 'applied', applied_at: '2026-12-01T10:00:00Z', invitation_status: null },
        { application_id: 'p2', creator_id: B, creator_name: 'Bo Current', headline: '', brief_version: 2, note: '', status: 'applied', applied_at: '2026-12-02T10:00:00Z', invitation_status: null },
        { application_id: 'p3', creator_id: C, creator_name: 'Cy Invited', headline: '', brief_version: 1, note: '', status: 'applied', applied_at: '2026-12-03T10:00:00Z', invitation_status: 'accepted' }] : []);
      if (fn === 'revise_brief') {
        if (body.terms.title === 'Spring serum' && body.terms.budget_minor === 100000 && current === 2 && body.terms.deadline === '2027-01-20' && body.terms.deliverable_count === 2 && body.terms.description === 'Show the texture.') return j({ message: 'Nothing changed. Change at least one term before saving.', code: '22023' }, 400);
        current += 1; return j(current);
      }
      if (fn === 'brief_changes') return j([{ version: 2, changed_at: '2026-12-04T10:00:00Z', changes: { budget_minor: { from: 80000, to: 100000 }, description: { from: 'a', to: 'b' }, deadline: { from: '2027-01-10', to: '2027-01-20' } } }]);
      if (/\/rest\/v1\/briefs/.test(u.pathname)) return j([
        { id: OPEN, status: 'open', current_version: current, created_at: '2026-12-01T09:00:00Z', applicant_cap: null, brief_versions: [ver(1, { budget_minor: 80000 }), ver(current)] },
        { id: DRAFT, status: 'draft', current_version: 1, created_at: '2026-11-30T09:00:00Z', applicant_cap: null, brief_versions: [ver(1, { title: 'Draft idea', compensation: 'product', budget_minor: 0, product_details: 'Full-size serum' })] },
        { id: CLOSED, status: 'closed', current_version: 1, created_at: '2026-11-20T09:00:00Z', applicant_cap: null, brief_versions: [ver(1, { title: 'Old brief' })] }]);
      if (/\/rest\/v1\/org_memberships/.test(u.pathname)) return j([{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
      if (/\/rest\/v1\/profiles/.test(u.pathname)) return j([{ id: '00000000-0000-4000-8000-000000000001', account_type: 'business', display_name: 'Fixture Owner' }]);
      if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
      return j({});
    });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '#/deal-room/live');
    await p.waitForSelector('[data-live-briefs]', { timeout: 15000 });
    const item = id => p.locator(`[data-live-briefs] > li:has([data-brief-edit="${id}"])`);

    ok(await p.locator(`[data-brief-edit="${OPEN}"]`).count() === 1 && await p.locator(`[data-brief-edit="${DRAFT}"]`).count() === 1, 'open and draft briefs have an Edit form');
    ok(await p.locator('[data-live-briefs] > li', { hasText: 'Old brief' }).locator('[data-brief-edit]').count() === 0, 'a closed brief has no Edit form');
    await p.locator(`[data-brief-edit="${OPEN}"] > summary`).click();
    const f = p.locator(`[data-brief-edit="${OPEN}"] form`);
    ok(await f.locator('[name=title]').inputValue() === 'Spring serum' && await f.locator('[name=budget]').inputValue() === '1000.00' && await f.locator('[name=deadline]').inputValue() === '2027-01-20' && await f.locator('[name=count]').inputValue() === '2' && await f.locator('[name=tz]').inputValue() === 'America/Chicago' && await f.locator('[name=description]').inputValue() === 'Show the texture.', 'the form is prefilled with the current version');
    ok(/version 3/.test(await f.locator('[data-edit-note]').innerText()) && /Up to 2 creators who applied/.test(await f.locator('[data-edit-note]').innerText()) && /signed keep the terms/.test(await f.locator('[data-edit-note]').innerText()), 'note: next version and how many applicants will be told (the one already invited into a deal is not counted)', await f.locator('[data-edit-note]').innerText());
    await p.locator(`[data-brief-edit="${DRAFT}"] > summary`).click();
    const fd = p.locator(`[data-brief-edit="${DRAFT}"] form`);
    ok(await fd.locator('[name=compensation]').inputValue() === 'product' && await fd.locator('[name=budget]').inputValue() === '' && await fd.locator('[name=product]').inputValue() === 'Full-size serum' && /nobody is told/.test(await fd.locator('[data-edit-note]').innerText()), 'draft: product-only prefill, and nobody is told');

    // stale applicants
    ok(await item(OPEN).locator('[data-stale-app]').count() === 1 && /Applied on v1; terms changed/.test(await item(OPEN).locator('[data-stale-app]').first().innerText()), 'applicants who read an older version are tagged (not the one on the current version, nor the one already in a deal)');

    // client rules shared with the post form
    await f.locator('[name=budget]').fill('0');
    await f.locator('button[type=submit]').click();
    await p.waitForFunction(() => /budget above zero/.test(document.querySelector('[data-live-err]').textContent));
    ok(calls.filter(c => c.fn === 'revise_brief').length === 0, 'a paid brief with no budget is refused before any request');

    // no change: the server's message is shown
    await p.reload(); await p.waitForSelector('[data-live-briefs]');
    await p.locator(`[data-brief-edit="${OPEN}"] > summary`).click();
    await p.locator(`[data-brief-edit="${OPEN}"] form button[type=submit]`).click();
    await p.waitForFunction(() => /Nothing changed/.test(document.querySelector('[data-live-err]').textContent), null, { timeout: 5000 });
    ok(true, 'saving without a change shows "Nothing changed"');

    // a real edit
    await p.locator(`[data-brief-edit="${OPEN}"] [name=budget]`).fill('1250.50');
    await p.locator(`[data-brief-edit="${OPEN}"] [name=deadline]`).fill('2027-02-01');
    await p.locator(`[data-brief-edit="${OPEN}"] form button[type=submit]`).click();
    await p.waitForFunction(() => /v3/.test((document.querySelector('[data-live-briefs]') || { innerText: '' }).innerText), null, { timeout: 5000 });
    const sent = calls.filter(c => c.fn === 'revise_brief').pop().body;
    ok(sent.target_brief === OPEN && sent.terms.budget_minor === 125050 && sent.terms.deadline === '2027-02-01' && sent.terms.title === 'Spring serum' && sent.terms.compensation === 'paid' && sent.terms.usage === 'organic' && !('paid_usage_days' in sent.terms), 'revise_brief gets the edited terms in minor units, the rest unchanged', JSON.stringify(sent));
    ok(/v3/.test(await item(OPEN).innerText()), 'the list shows version 3 after saving');
    ok(await item(OPEN).locator('[data-stale-app]').count() === 2, 'after version 3 both applicants who read an older version are tagged; the list was reloaded');

    // history
    await p.locator(`[data-brief-history="${OPEN}"] > summary`).click();
    await p.waitForSelector(`[data-brief-history="${OPEN}"] .lv-history`);
    const h = await p.locator(`[data-brief-history="${OPEN}"] .lv-history`).innerText();
    ok(/Version 2/.test(h) && /Budget: \$800\.00 → \$1,000\.00/.test(h) && /Description: edited/.test(h) && !/Description: a/.test(h) && /Deadline: .*Jan 10, 2027 → .*Jan 20, 2027/.test(h), 'history lists what changed, names the description without printing it', h);
    ok(await p.locator(`[data-brief-history="${DRAFT}"]`).count() === 0, 'a brief never edited has no history section');
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
