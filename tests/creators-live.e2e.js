/* Find creators UI (js/creators-live.js, HC-05.06/05.07/05.09/05.10) against fixture RPC answers on the
 * stub project: filters from facets reach search_creators, paging, cards link to #/in/<uuid>, compare
 * two to four (table), shortlists (create, save, note, remove), viewers read only, creator accounts
 * pointed at Find Deals, the signed-out demo keeps the sample directory. Behaviour against the real
 * database is tests/live-discovery.e2e.js.
 * Run: python3 -m http.server 8765 & node tests/creators-live.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const id = n => '00000000-0000-4000-8000-0000000000' + String(10 + n);
const ORG = '00000000-0000-4000-8000-00000000aaaa';
function creator(n) { return { creator_id: id(n), name: 'Fixture ' + n, headline: 'Head ' + n, location: 'Austin', niches: ['Beauty'], formats: ['Short video'], languages: ['English'], skills: [], rate_usd: 100 * n, turnaround_days: n, availability: 'available', open_to_deals: true, portfolio_count: n, updated_at: '2026-12-01', total_count: 45 }; }

async function open(b, { role = 'business', viewer = false, notBusiness = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await signedIn(ctx, { role, name: 'Fixture User' });
  const calls = []; const lists = []; const roster = [];
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()); const body = r.request().postDataJSON ? (() => { try { return r.request().postDataJSON(); } catch (e) { return null; } })() : null;
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    if (fn) calls.push({ fn, body });
    if (notBusiness && (fn === 'creator_search_facets' || fn === 'search_creators')) return j({ message: 'Creator search is for business accounts.', code: '42501' }, 403);
    if (fn === 'creator_search_facets') return j({ niches: [{ value: 'Beauty', count: 40 }, { value: 'Food', count: 5 }], formats: [{ value: 'Short video', count: 45 }], languages: [{ value: 'English', count: 45 }] });
    if (fn === 'search_creators') { const off = body.page_offset || 0; return j(Array.from({ length: off >= 40 ? 5 : 20 }, (_, i) => creator(off + i + 1 > 89 ? 1 : (off + i) % 80 + 1))); }
    if (fn === 'compare_creators') return j(body.target_creators.map(x => ({ creator_id: x, name: 'Fixture ' + Number(x.slice(-2) - 10), headline: '', rate: 100, turn: 3, availability: 'limited', open_to_deals: true, niches: ['Beauty'], formats: [], languages: [], skills: [], usage: ['Organic'], portfolio_count: 2, public_cards: 1, deals_with_us: 0 })));
    if (fn === 'creator_delivery_records') return j(body.target_creators.map(x => x === id(1)
      ? { creator_id: x, counted: 0, delivered: 0, on_time: 0, on_time_pct: null, median_days_early: null, extended: 0, missed: 0 }
      : { creator_id: x, counted: 4, delivered: 4, on_time: 3, on_time_pct: 75, median_days_early: 1.5, extended: 1, missed: 0 }));
    if (fn === 'my_workspaces') return j([{ org_id: ORG, role: viewer ? 'viewer' : 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'org_roster') return j(roster.map(r => Object.assign({}, r, { can_edit: !viewer })));
    if (fn === 'set_roster_entry') { const i = roster.findIndex(r => r.creator_id === body.target_creator); const base = i >= 0 ? roster[i] : { creator_id: body.target_creator, name: 'Fixture ' + Number(body.target_creator.slice(-2) - 10), headline: '', deals: 0, last_brief: null, last_title: null, last_approved_at: null, added_by_hand: true };
      const row = Object.assign(base, { note: body.entry_note, preferred: body.is_preferred }); if (i < 0) roster.push(row); return j(null); }
    if (fn === 'clear_roster_entry') { const i = roster.findIndex(r => r.creator_id === body.target_creator); if (i >= 0 && roster[i].added_by_hand) roster.splice(i, 1); else if (i >= 0) Object.assign(roster[i], { note: '', preferred: false }); return j(null); }
    if (fn === 'rehire_creator') return j('00000000-0000-4000-8000-0000000000bb');
    if (fn === 'org_shortlists') return j(lists.map(l => Object.assign({}, l, { can_edit: !viewer })));
    if (fn === 'create_shortlist') { const l = { id: 'list-' + (lists.length + 1), name: body.list_name, entries: [] }; lists.unshift(l); return j(l.id); }
    if (fn === 'shortlist_creator') { const l = lists.find(x => x.id === body.target_list); l.entries = l.entries.filter(e => e.creator_id !== body.target_creator); l.entries.unshift({ creator_id: body.target_creator, visible: true, name: 'Fixture 1', headline: 'Head 1', rate: 100, turn: 1, note: body.entry_note }); return j(null); }
    if (fn === 'unshortlist_creator') { const l = lists.find(x => x.id === body.target_list); l.entries = l.entries.filter(e => e.creator_id !== body.target_creator); return j(null); }
    if (/\/rest\/v1\/org_memberships/.test(u.pathname)) return j([{ role: viewer ? 'viewer' : 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (/\/rest\/v1\/profiles/.test(u.pathname)) return j([{ id: '00000000-0000-4000-8000-000000000001', account_type: notBusiness ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j({});
  });
  roster.push({ creator_id: id(7), name: 'Fixture 7', headline: 'Head 7', deals: 2, last_brief: '00000000-0000-4000-8000-0000000000aa', last_title: 'Spring launch', last_approved_at: '2026-11-20T12:00:00Z', note: 'Fast', preferred: true, added_by_hand: false });
  if (viewer) lists.push({ id: 'list-v', name: 'Team picks', entries: [{ creator_id: id(1), visible: true, name: 'Fixture 1', note: 'Great hooks', rate: 100, turn: 1 }, { creator_id: id(2), visible: false, note: '' }] });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '#/creators');
  await p.waitForSelector('[data-creators-live][data-cl-ready="1"], [data-cl-creator]', { timeout: 15000 }).catch(() => {});
  return { ctx, p, calls, lists };
}
const ready = p => p.waitForSelector('[data-creators-live][data-cl-ready="1"]', { timeout: 10000 });

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b); const p = s.p;
    ok(await p.locator('#view h1').innerText() === 'Find creators', 'business: live Find creators screen');
    ok(await p.locator('[data-sample-note]').count() === 0, 'no sample note, no sample cards', await p.locator('a[href="#/in/jules"]').count());
    ok(await p.locator('[data-cl-card]').count() === 20, '20 cards on the first page');
    ok(await p.locator(`[data-cl-card="${id(1)}"] a[href="#/in/${id(1)}"]`).count() === 1, 'card links to #/in/<uuid>');
    ok(/45 creators · showing 1–20/.test(await p.locator('[data-cl-count]').innerText()), 'count and range from total_count');
    ok(await p.locator('#clNiche option[value="Beauty"]').innerText() === 'Beauty (40)', 'niche filter from facets with counts');
    await p.selectOption('#clNiche', 'Food'); await ready(p);
    await p.fill('#clQ', 'skincare'); await p.fill('#clRate', '300'); await p.selectOption('#clAvail', 'not_unavailable'); await p.selectOption('#clSort', 'rate_low');
    await p.locator('[data-cl-form] button[type=submit]').click(); await ready(p);
    const last = s.calls.filter(c => c.fn === 'search_creators').pop().body;
    ok(last.search_text === 'skincare' && last.niche_filter === 'Food' && last.max_rate_usd === 300 && last.availability_filter === 'not_unavailable' && last.sort_by === 'rate_low' && last.open_only === true && last.page_offset === 0 && last.page_size === 20, 'filters reach search_creators', JSON.stringify(last));
    await p.locator('[data-cl-next]').click(); await ready(p);
    ok(s.calls.filter(c => c.fn === 'search_creators').pop().body.page_offset === 20 && /Page 2 of 3/.test(await p.locator('.cl-pager').innerText()), 'Next asks for the second page');
    await p.locator('[data-cl-prev]').click(); await ready(p);
    ok(s.calls.filter(c => c.fn === 'search_creators').pop().body.page_offset === 0, 'Previous goes back');
    // track record (competitor item 4): filled from creator_delivery_records in one batched call
    await p.waitForSelector(`[data-cl-card="${id(2)}"] [data-track-c][data-track-done="1"]`, { timeout: 5000 }).catch(() => {});
    ok(/New creator, no deliveries yet/.test(await p.locator(`[data-cl-card="${id(1)}"] [data-track-c]`).innerText()) && !/0%/.test(await p.locator(`[data-cl-card="${id(1)}"]`).innerText()), 'track record: new creator shows no percentage');
    ok(/On time: 3 of 4 deals \(75%\) · typically 1\.5 days early/.test(await p.locator(`[data-cl-card="${id(2)}"] [data-track-c]`).innerText()), 'track record: on-time share and median on the card');
    ok(s.calls.filter(c => c.fn === 'creator_delivery_records').length <= 2, 'track record: batched, not one call per card', s.calls.filter(c => c.fn === 'creator_delivery_records').length);
    // compare
    await p.locator(`[data-cl-cmp="${id(1)}"]`).first().check();
    ok(await p.locator('[data-cl-docompare]').isDisabled(), 'one picked: compare disabled (pick at least two)');
    for (const n of [2, 3, 4]) await p.locator(`[data-cl-cmp="${id(n)}"]`).first().check();
    ok(await p.locator(`[data-cl-card="${id(5)}"] [data-cl-cmp]`).isDisabled(), 'a fifth creator cannot be picked');
    await p.locator('[data-cl-docompare]').click(); await p.waitForSelector('[data-cl-compare-table]');
    ok(await p.locator('[data-cl-compare-table] thead th').count() === 5, 'compare table: four creator columns');
    ok(/Signed deals with you/.test(await p.locator('[data-cl-compare-table]').innerText()), 'compare shows deals with your organizations');
    await p.waitForFunction(() => [...document.querySelectorAll('[data-cl-compare-table] [data-track-c]')].every(n => n.getAttribute('data-track-done') === '1'), null, { timeout: 5000 }).catch(() => {});
    ok(/On-time delivery/.test(await p.locator('[data-cl-compare-table]').innerText()) && /extension/.test(await p.locator('[data-cl-compare-table]').innerText()), 'compare: on-time delivery row with the full record');
    await p.locator(`[data-cl-uncmp="${id(4)}"]`).click();
    ok(await p.locator('[data-cl-compare-table]').count() === 0 && /Compare 3 creators/.test(await p.locator('[data-cl-docompare]').innerText()), 'removing one clears the stale table');
    // shortlists
    ok(await p.locator('[data-cl-nolists]').count() === 1, 'no shortlists yet');
    await p.fill('#clNewList', 'Spring launch'); await p.locator('[data-cl-newlist] button').click(); await ready(p);
    await p.waitForFunction(() => /created/.test(document.querySelector('[data-cl-msg]').innerText));
    await p.locator(`[data-cl-add="${id(1)}"]`).click();
    await p.waitForSelector(`[data-cl-entry="${id(1)}"]`);
    ok(await p.locator(`[data-cl-card="${id(1)}"] [data-cl-in-list]`).count() === 1, 'saved card shows it is on the list');
    await p.fill(`[data-cl-note="${id(1)}"]`, 'Loves skincare'); await p.locator(`[data-cl-savenote="${id(1)}"]`).click();
    await p.waitForFunction(() => /Note saved/.test(document.querySelector('[data-cl-msg]').innerText));
    ok(s.calls.filter(c => c.fn === 'shortlist_creator').pop().body.entry_note === 'Loves skincare', 'note saved through shortlist_creator');
    await p.locator(`[data-cl-remove="${id(1)}"]`).click(); await p.waitForSelector('[data-cl-listempty]');
    ok(true, 'remove empties the list');
    // private roster (HC-05.12)
    await p.waitForSelector('[data-ro-ready="1"]', { timeout: 10000 });
    ok(/Fixture 7/.test(await p.locator('[data-ro-list]').innerText()) && /2 approved collaborations/.test(await p.locator('[data-ro-list]').innerText()) && await p.locator(`[data-ro-id="${id(7)}"] [data-ro-preferred]`).count() === 1, 'roster: past collaborator with deals, last work and the preferred star');
    ok(/private to your team/.test(await p.locator('.ro-roster').innerText()), 'roster: says it is private');
    await p.locator(`[data-cl-roster-add="${id(1)}"]`).first().click();
    await p.waitForSelector(`[data-ro-id="${id(1)}"]`);
    ok(await p.locator(`[data-cl-card="${id(1)}"] [data-cl-in-roster]`).count() === 1, 'roster: card shows it is on the roster after Add to roster');
    await p.fill(`[data-ro-id="${id(1)}"] input[name="note"]`, 'Met at the workshop'); await p.locator(`[data-ro-id="${id(1)}"] input[name="preferred"]`).check();
    await p.locator(`[data-ro-id="${id(1)}"] [data-ro-save] button[type="submit"]`).click();
    await p.waitForSelector(`[data-ro-id="${id(1)}"][data-ro-pref="1"]`);
    ok(s.calls.filter(c => c.fn === 'set_roster_entry').pop().body.entry_note === 'Met at the workshop' && /Met at the workshop/.test(await p.locator(`[data-ro-id="${id(1)}"] [data-ro-note]`).innerText()), 'roster: note and star saved through set_roster_entry');
    ok(await p.locator(`[data-ro-id="${id(1)}"] [data-ro-hire]`).count() === 0 && await p.locator(`[data-ro-id="${id(7)}"] [data-ro-hire]`).count() === 1, 'roster: Hire again only where there is approved work');
    await p.locator(`[data-ro-id="${id(1)}"] [data-ro-act="clear"]`).click();
    await p.waitForFunction(n => !document.querySelector(`[data-ro-id="${n}"]`), id(1));
    ok(true, 'roster: a creator added by hand leaves when removed');
    await p.locator(`[data-ro-id="${id(7)}"] [data-ro-hire] button[type="submit"]`).click();
    await p.waitForFunction(() => /#\/deal-room\/live\/00000000-0000-4000-8000-0000000000bb\//.test(location.hash));
    ok(s.calls.filter(c => c.fn === 'rehire_creator').pop().body.source_brief === '00000000-0000-4000-8000-0000000000aa', 'roster: Hire again rehires from the last approved brief and opens the new deal');
    await s.ctx.close();

    s = await open(b, { viewer: true });
    await s.p.waitForSelector('[data-ro-ready="1"]', { timeout: 10000 });
    ok(await s.p.locator('[data-ro-readonly]').count() === 1 && await s.p.locator('[data-ro-save], [data-ro-hire], [data-cl-roster-add]').count() === 0 && /Fast/.test(await s.p.locator('[data-ro-list]').innerText()), 'viewer: roster is read-only but readable');
    ok(await s.p.locator('[data-cl-readonly]').count() === 1 && await s.p.locator('[data-cl-newlist], [data-cl-add], [data-cl-remove], [data-cl-dellist]').count() === 0, 'viewer: read-only shortlists, no edit controls');
    ok(/Great hooks/.test(await s.p.locator('[data-cl-entries]').innerText()) && /No longer listed/.test(await s.p.locator(`[data-cl-entry="${id(2)}"]`).innerText()), 'viewer sees notes; unlisted creator shows no details');
    await s.ctx.close();

    s = await open(b, { role: 'creator', notBusiness: true });
    ok(/business accounts/.test(await s.p.locator('[data-cl-creator]').innerText()) && await s.p.locator('[data-cl-creator] a[href="#/campaigns"]').count() === 1, 'creator account: pointed at Find Deals');
    await s.ctx.close();

    // signed-out demo keeps the sample directory
    const d = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await d.route('https://*.supabase.co/**', r => r.abort());
    await d.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: "window.CH_AUTH_CONFIG={url:'',publishableKey:''};" }));
    const dp = await d.newPage(); dp.on('pageerror', e => errs.push('demo: ' + e.message));
    await dp.goto(BASE.replace('index.html', 'index.html?demo=1') + '#/creators'); await dp.waitForTimeout(600);
    ok(await dp.locator('[data-creators-live]').count() === 0 && await dp.locator('.creator-grid a[href^="#/in/"]').count() > 3, 'signed-out demo: sample directory unchanged');
    await d.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
