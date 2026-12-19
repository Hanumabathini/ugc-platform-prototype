/* Brand kit on briefs (js/brand-kit-live.js, research idea R3), fixture answers on the stub project.
 *   business desk (owner): "Brand kit" above Your briefs; empty state; add: upload a logo (to brand-kit/<org>/logo-*.png),
 *     add and remove colours, tone, do's and don'ts; save_brand_kit gets exactly that; the saved kit is shown with a
 *     signed logo link; a wrong file type or a refused save shows the reason; members see it read-only (no edit button)
 *   creator desk: a "Brand kit" panel only on open briefs whose brand has a kit (one brief_brand_kits call for the list)
 *   deal page: the brand kit card for that deal's brief; none when there is no kit
 *   390px: no sideways scroll; switch off (brand_kit): nothing added, nothing read
 * Fixture logo is a generated plain square, not a real brand. Access rules are enforced by the database (brand-kits.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/brand-kit.e2e.js */
const { chromium } = require('playwright');
const zlib = require('zlib');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa';
const B1 = '00000000-0000-4000-8000-0000000000b1', B2 = '00000000-0000-4000-8000-0000000000b2', C1 = '00000000-0000-4000-8000-0000000000c1';
// a 4x4 teal PNG, generated here (no real logo)
function png() {
  const crc = b => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(4, 0); ihdr.writeUInt32BE(4, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.concat(Array.from({ length: 4 }, () => Buffer.from([0, 26, 127, 134, 26, 127, 134, 26, 127, 134, 26, 127, 134])));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const PNG = png();
const KIT = { org_id: ORG, org_name: 'Fixture Brand', logo_path: ORG + '/logo-fixture1.png', colours: ['#1a7f86', '#f4c542'], tone: 'Warm, plain, no hype.', dos: 'Show the texture in daylight.', donts: 'No before/after claims.', updated_at: '2026-12-01T10:00:00Z' };
const bv = t => [{ version: 1, title: t, description: '', budget_minor: 60000, currency: 'USD', deadline: '2026-12-30', deadline_time_zone: 'UTC', usage: 'organic', paid_usage_days: null, deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', compensation: 'paid', product_details: '' }];
const BRIEFS = [{ id: B1, org_id: ORG, status: 'open', current_version: 1, created_at: '2026-12-01T10:00:00Z', applicant_cap: null, brief_versions: bv('Serum demo') }];
const OB = (id, title) => ({ brief_id: id, version: 1, org_name: 'Fixture Brand', title, description: '', budget_minor: 60000, currency: 'USD', deadline: '2026-12-30', deadline_time_zone: 'UTC', usage: 'organic',
  paid_usage_days: null, deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', published_at: '2026-12-01T10:00:00Z', i_applied: false, i_am_staff: false, i_saved: false, total_count: 2,
  compensation: 'paid', product_details: '', applicant_cap: null, applicant_count: null, accepting: true });

async function open(b, role, hash, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: role === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], uploads = [], st = { kit: o.kit === undefined ? null : o.kit };
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    if (/\/storage\/v1\/object\/sign\/brand-kit\//.test(u.pathname)) {
      if (req.method() === 'POST') { calls.push('sign'); return j({ signedURL: u.pathname.replace('/storage/v1', '') + '?token=t' }); }
      return r.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    }
    if (/\/storage\/v1\/object\/brand-kit\//.test(u.pathname)) { const key = u.pathname.split('/storage/v1/object/')[1]; uploads.push(key); return j({ Key: key, Id: 'obj1' }); }
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = (() => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } })();
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    if (fn === 'my_brand_kit') return j(st.kit);
    if (fn === 'save_brand_kit') { if (o.refuse) return j({ message: 'Colours are hex codes like #1a7f86.' }, 400); st.kit = Object.assign({ org_id: ORG, org_name: 'Fixture Brand', updated_at: '2026-12-05T10:00:00Z' }, body.kit); return j(st.kit); }
    if (fn === 'brief_brand_kits') return j(o.noKits ? [] : body.target_briefs.filter(x => x === B1).map(x => ({ brief_id: x, kit: KIT })));
    if (fn === 'search_open_briefs' || fn === 'open_briefs') return j(role === 'creator' ? [OB(B1, 'Serum demo'), OB(B2, 'Gaming chair')] : []);
    if (fn === 'my_workspaces') return j(role === 'creator' ? [] : [{ org_id: ORG, role: role === 'member' ? 'member' : 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j([{ brief_id: B1, creator_id: C1, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Ana', title: 'Serum demo', brief_status: 'open', my_side: role === 'creator' ? 'creator' : 'business', my_org_role: 'owner',
      executed_agreement_id: null, latest_agreement_id: null, latest_version: null, latest_status: null, delivery_status: 'not_submitted', payment_status: null, application_status: null, invitation_status: 'accepted', latest_round: null }]);
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'payment_summary' || fn === 'deal_dates') return j(null);
    if (fn === 'my_concept_studio') return j({ side: 'business', rounds_used: 0, round_cap: 2, versions: [], can_review: true });
    if (fn === 'brief_hints') return j([{ low_budget_per_deliverable_minor: 0, website: null }]);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    if (t === 'briefs') return j(role === 'creator' ? [] : BRIEFS);
    if (t === 'invitations') return j([{ id: 'i1', brief_id: B1, creator_id: C1, status: 'accepted', brief_version: 1, created_at: '2026-12-01T10:00:00Z' }]);
    if (t === 'org_memberships') return j(role === 'creator' ? [] : [{ role: role === 'member' ? 'member' : 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: ME, account_type: role === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: ME, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(role + ' ' + hash + ': ' + e.message));
  await p.goto(BASE + hash);
  await p.waitForSelector('[data-live-ready]', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(900);
  return { ctx, p, calls, bodies, uploads, st };
}
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';
const imgOk = (s, sel) => s.p.locator(sel).first().evaluate(i => i.complete && i.naturalWidth > 0).catch(() => false);

(async () => {
  const b = await chromium.launch();
  const fs = require('fs'), os = require('os'), path = require('path');
  const logoFile = path.join(os.tmpdir(), 'bk-fixture-logo.png'); fs.writeFileSync(logoFile, PNG);
  const txtFile = path.join(os.tmpdir(), 'bk-not-image.txt'); fs.writeFileSync(txtFile, 'not an image');
  try {
    let s = await open(b, 'owner', '#/deal-room/live');
    await s.p.waitForSelector('[data-bk-own][data-bk-ready]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator('[data-bk-own]').count() === 1, 'business desk: Brand kit is there');
    ok(await s.p.evaluate(() => { const a = document.querySelector('[data-bk-own]'), l = document.getElementById('lvBriefs'); return !!(a && l && (a.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING)); }), 'it sits above Your briefs');
    ok(/No brand kit yet/.test(await txt(s, '[data-bk-empty]')) && s.bodies.find(x => x[0] === 'my_brand_kit')[1].target_org === ORG, 'empty state for the active workspace');
    await s.p.click('[data-bk-edit]');
    await s.p.setInputFiles('[data-bk-file]', txtFile);
    ok(/Choose a PNG, JPG or WebP image/.test(await txt(s, '[data-bk-error]')) && s.uploads.length === 0, 'a wrong file type is refused before upload');
    await s.p.setInputFiles('[data-bk-file]', logoFile);
    await s.p.waitForSelector('[data-bk-form] img[data-bk-logo]', { timeout: 5000 }).catch(() => {});
    ok(s.uploads.length === 1 && new RegExp('^brand-kit/' + ORG + '/logo-[a-z0-9]+\\.png$').test(s.uploads[0]), 'logo uploaded to the workspace folder', JSON.stringify(s.uploads));
    ok(/Logo uploaded/.test(await txt(s, '[data-bk-status]')), 'says to save');
    await s.p.click('[data-bk-addcol]'); await s.p.click('[data-bk-addcol]'); await s.p.click('[data-bk-addcol]');
    await s.p.locator('[data-bk-colour="1"]').evaluate(i => { i.value = '#f4c542'; });
    await s.p.click('[data-bk-delcol="2"]');
    await s.p.fill('[data-bk-form] [name="tone"]', 'Warm, plain, no hype.');
    await s.p.fill('[data-bk-form] [name="dos"]', 'Show the texture in daylight.');
    await s.p.fill('[data-bk-form] [name="donts"]', 'No before/after claims.');
    await s.p.click('[data-bk-save]');
    await s.p.waitForSelector('[data-bk-own] .bk-view', { timeout: 5000 }).catch(() => {});
    const sent = (s.bodies.filter(x => x[0] === 'save_brand_kit').pop() || [])[1] || {};
    ok(sent.target_org === ORG && sent.kit.logo_path === s.uploads[0].replace('brand-kit/', '') && JSON.stringify(sent.kit.colours) === JSON.stringify(['#1a7f86', '#f4c542']) &&
      sent.kit.tone === 'Warm, plain, no hype.' && sent.kit.dos === 'Show the texture in daylight.' && sent.kit.donts === 'No before/after claims.', 'save_brand_kit gets exactly the kit', JSON.stringify(sent));
    const v = await txt(s, '[data-bk-own] .bk-view');
    ok(/#1a7f86/.test(v) && /#f4c542/.test(v) && /Warm, plain/.test(v) && /Show the texture/.test(v) && /No before\/after/.test(v) && /Saved/.test(await txt(s, '[data-bk-status]')), 'the saved kit is shown', v);
    await s.p.waitForTimeout(400);
    ok(await imgOk(s, '[data-bk-own] img.bk-logo') && s.calls.includes('sign'), 'the logo shows through a signed link');
    await s.ctx.close();

    s = await open(b, 'owner', '#/deal-room/live', { refuse: true });
    await s.p.waitForSelector('[data-bk-ready]', { timeout: 5000 }).catch(() => {});
    await s.p.click('[data-bk-edit]'); await s.p.fill('[data-bk-form] [name="tone"]', 'x'); await s.p.click('[data-bk-save]');
    await s.p.waitForTimeout(500);
    ok(/hex codes/.test(await txt(s, '[data-bk-error]')) && await s.p.isEnabled('[data-bk-save]'), 'a refused save shows the reason and can be retried');
    await s.ctx.close();

    s = await open(b, 'member', '#/deal-room/live', { kit: KIT });
    await s.p.waitForSelector('[data-bk-ready]', { timeout: 5000 }).catch(() => {});
    ok(/Warm, plain/.test(await txt(s, '[data-bk-own]')) && await s.p.locator('[data-bk-edit]').count() === 0, 'a member sees the kit read-only');
    await s.ctx.close();

    s = await open(b, 'creator', '#/deal-room/live');
    await s.p.waitForSelector('[data-bk-b]', { timeout: 5000 }).catch(() => {});
    const kc = s.bodies.filter(x => x[0] === 'brief_brand_kits');
    ok(kc.length === 1 && kc[0][1].target_briefs.includes(B1) && kc[0][1].target_briefs.includes(B2), 'creator desk: one call for the listed briefs', JSON.stringify(kc));
    ok(await s.p.locator('[data-bk-b="' + B1 + '"]').count() === 1 && await s.p.locator('[data-bk-b="' + B2 + '"]').count() === 0, 'a Brand kit panel only on the brief with a kit');
    await s.p.click('[data-bk-b="' + B1 + '"] > summary');
    await s.p.waitForTimeout(500);
    ok(/Warm, plain/.test(await txt(s, '[data-bk-b="' + B1 + '"]')) && await imgOk(s, '[data-bk-b="' + B1 + '"] img.bk-logo'), 'opening it shows the kit and logo');
    ok(await s.p.locator('[data-bk-own]').count() === 0, 'creators get no workspace kit card');
    await s.ctx.close();

    s = await open(b, 'creator', '#/deal-room/live', { w: 390 });
    await s.p.waitForSelector('[data-bk-b]', { timeout: 5000 }).catch(() => {});
    await s.p.click('[data-bk-b="' + B1 + '"] > summary').catch(() => {});
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), '390px: no sideways scroll');
    await s.ctx.close();

    s = await open(b, 'owner', '#/deal-room/live/' + B1 + '/' + C1);
    await s.p.waitForSelector('[data-bk-deal]:not([hidden])', { timeout: 5000 }).catch(() => {});
    ok(/Fixture Brand brand kit/.test(await txt(s, '[data-bk-deal]')) && /No before\/after/.test(await txt(s, '[data-bk-deal]')), 'deal page: the brand kit card');
    ok(await s.p.evaluate(() => { const a = document.querySelector('[data-bk-deal]'), h = document.getElementById('lvHs'); return !!(a && h && (a.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING)); }), 'it sits above the Digital Handshake');
    await s.ctx.close();
    s = await open(b, 'owner', '#/deal-room/live/' + B1 + '/' + C1, { noKits: true });
    ok(await s.p.locator('[data-bk-deal]:not([hidden])').count() === 0, 'deal page: no card without a kit');
    await s.ctx.close();

    for (const [role, hash] of [['owner', '#/deal-room/live'], ['creator', '#/deal-room/live'], ['owner', '#/deal-room/live/' + B1 + '/' + C1]]) {
      s = await open(b, role, hash, { off: 'brand_kit' });
      ok(await s.p.locator('[data-bk-own], [data-bk-b], [data-bk-deal]').count() === 0 && !s.calls.some(c => /brand_kit/.test(c)), 'switch off ' + role + ' ' + hash + ': nothing added, nothing read');
      await s.ctx.close();
    }
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
