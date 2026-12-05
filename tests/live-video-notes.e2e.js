/* Timestamped video notes (platform upgrade 3) end to end against the REAL Supabase project.
 * Uses the newest deal between the brand and creator test accounts whose latest round has a video and no review yet
 * (live-media.e2e.js leaves one). The brand pins a note at 00:02 on the deal page, the creator replies, the brand resolves it;
 * the creator cannot pin a new note; the third account cannot read the notes. Nothing is reviewed.
 * Cleanup: the reply and note are deleted while still inside the 10-minute window (reply first).
 * LIVE_CREDS=... node tests/live-video-notes.e2e.js [shots-dir]   (BASE_URL optional) */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const VENDOR = path.join(__dirname, '..', 'js', 'vendor', 'supabase-js-2.119.0.min.js');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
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
    return { ctx, p };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);
  const ready = (p, kind) => p.waitForSelector('[data-live-ready' + (kind ? '="' + kind + '"' : '') + '], [data-live-unavailable], [data-live-denied]', { timeout: 30000 });
  async function desk(s) {
    await s.p.evaluate(() => { location.hash = '#/settings'; }); await s.p.waitForTimeout(150);
    await s.p.evaluate(() => { location.hash = '#/deal-room/live'; }); await ready(s.p, 'desk');
  }

  const tag = 'VN' + Date.now().toString(36);
  let brand, creator, third, sub = null, media = null, deal = null, note = null, reply = null;
  try {
    brand = await session('brand'); creator = await session('creator'); third = await session('third');
    const deals = ((await rpc(brand, 'my_deals')).data || []).filter(d => d.executed_agreement_id && d.delivery_status === 'in_review');
    for (const d of deals) {
      const subs = await brand.p.evaluate(async ([b, c]) => (await window.CH_AUTH.client.from('delivery_submissions').select('id, round, asset_ids').eq('brief_id', b).eq('creator_id', c).order('round', { ascending: false }).limit(1)).data || [], [d.brief_id, d.creator_id]);
      if (!subs[0] || !subs[0].asset_ids.length) continue;
      const vids = await brand.p.evaluate(async ids => (await window.CH_AUTH.client.from('deal_media').select('id, mime_type').in('id', ids)).data || [], subs[0].asset_ids);
      const v = vids.find(x => /^video\//.test(x.mime_type));
      if (v) { deal = d; sub = subs[0].id; media = v.id; break; }
    }
    ok(!!sub, 'found a deal in review with a video (run live-media.e2e.js first if not)');
    if (sub) {
      await brand.p.evaluate(([b, c]) => { location.hash = '#/deal-room/live/' + b + '/' + c; }, [deal.brief_id, deal.creator_id]);
      await ready(brand.p, 'deal');
      const panel = brand.p.locator('[data-vn="' + media + '"]');
      await panel.locator('.vn-title').waitFor({ timeout: 30000 });
      await brand.p.waitForFunction(m => { const f = document.querySelector('figure[data-file="' + m + '"] video'); return f && f.readyState >= 1; }, media, { timeout: 30000 }).catch(() => {});
      await brand.p.evaluate(m => { const v = document.querySelector('figure[data-file="' + m + '"] video'); v.currentTime = Math.min(2, (v.duration || 1) * 0.5); }, media);
      await brand.p.waitForTimeout(500);
      await panel.locator('[data-vn-form="note"] textarea').fill(tag + ' brand note');
      await panel.locator('[data-vn-add]').click();
      await panel.locator('.vn-body', { hasText: tag + ' brand note' }).waitFor({ timeout: 30000 });
      const rows = (await rpc(brand, 'video_notes', { target_submission: sub })).data || [];
      note = (rows.find(r => r.body === tag + ' brand note') || {}).id;
      ok(note && rows.find(r => r.id === note).at_ms > 0, 'brand: note pinned at the paused moment', JSON.stringify(rows.find(r => r.id === note)));
      ok(/Only the brand pins/.test((await rpc(creator, 'add_video_note', { target_submission: sub, target_media: media, at_ms: 1000, note_body: tag + ' x', reply_to: null })).error || ''), 'creator: cannot pin a new note');
      const rp = await rpc(creator, 'add_video_note', { target_submission: sub, target_media: media, at_ms: null, note_body: tag + ' reply', reply_to: note });
      reply = rp.data;
      ok(reply && !rp.error, 'creator: replies', rp.error);
      ok(/Delivery not found/.test((await rpc(third, 'video_notes', { target_submission: sub })).error || ''), 'third account: cannot read');
      ok(!(await rpc(brand, 'resolve_video_note', { target_note: note, is_resolved: true })).error, 'brand: resolves');
      if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'video-notes.png'), fullPage: false });
    }
  } catch (e) { ok(false, 'run', e.stack); }
  finally {
    try { if (reply && creator) await rpc(creator, 'delete_video_note', { target_note: reply }); } catch (e) {}
    try { if (note && brand) await rpc(brand, 'delete_video_note', { target_note: note }); } catch (e) {}
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
