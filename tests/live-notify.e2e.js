/* In-app notifications (HC-13) and usage rights (HC-12), end to end, against the REAL
 * Supabase project, with four accounts:
 *   creator  sends a deal message -> the brand gets a server notification (badge + page);
 *            the brand marks it read; categories and per-deal mutes stop new ones; the brand's
 *            reply notifies the creator
 *   third    (unrelated) cannot read anyone else's notifications or write one
 *   admin    removes a post the third account reported -> the author and the reporter are told
 *   both     usage-rights table matches my_usage_rights(); email note is honest
 * Every preference it changes is restored at the end.
 * LIVE_CREDS=/path/to/test-login.txt node tests/live-notify.e2e.js [shots-dir]   (BASE_URL optional) */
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
  return { brand: blocks.find(b => b.role === 'business' && b !== third && b !== admin), creator: blocks.find(b => b.role === 'creator'), third, admin };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third && C.admin, 'brand, creator, unrelated and admin test accounts present');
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
    await p.click('#loginSubmit');
    await p.waitForURL(/index\.html/, { timeout: 30000 });
    await p.waitForFunction(() => window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.client, null, { timeout: 20000 });
    return { ctx, p, me: await p.evaluate(() => window.CH_AUTH.user.id) };
  }
  const rpc = (s, name, args) => s.p.evaluate(async ([n, a]) => {
    const r = await window.CH_AUTH.client.rpc(n, a || {});
    return { data: r.data, error: r.error ? r.error.message : null };
  }, [name, args]);

  let brand, creator, third, admin, deal, post;
  const stamp = 'n' + Date.now().toString(36);
  const inbox = async s => { const r = await rpc(s, 'my_notifications', { page_size: 100 }); return r.data || []; };
  const unread = async s => (await rpc(s, 'unread_notification_count')).data;
  const forDeal = (list, kind) => list.filter(n => n.kind === kind && n.brief_id === deal.brief_id && n.creator_id === deal.creator_id);
  try {
    [brand, creator, third, admin] = await Promise.all([session('brand'), session('creator'), session('third'), session('admin')]);
    const deals = (await rpc(brand, 'my_deals')).data || [];
    deal = deals.filter(d => d.creator_id === creator.me).sort((a, b) => String(b.last_activity).localeCompare(String(a.last_activity)))[0];
    ok(!!deal, 'brand has a real deal with the test creator', deals.length);
    // clean start for this deal on the brand side
    await rpc(brand, 'set_deal_mute', { target_brief: deal.brief_id, target_creator: deal.creator_id, muted: false });
    await rpc(brand, 'set_notification_category', { target_category: 'messages', enabled: true });
    await rpc(brand, 'mark_notifications_read', { ids: null });
    ok((await unread(brand)) === 0, 'brand: everything read before the test');

    // 1. creator message -> brand notification
    const sent = await rpc(creator, 'send_message', { target_brief: deal.brief_id, target_creator: deal.creator_id, message_body: 'Notification check ' + stamp });
    ok(!sent.error, 'creator: message sent', sent.error);
    let msg = forDeal(await inbox(brand), 'message.new').find(n => !n.read_at);
    ok(msg && msg.body === 'Notification check ' + stamp && /^New message from /.test(msg.title), 'brand: server notification for the message', JSON.stringify(msg));
    ok((await unread(brand)) === 1, 'brand: unread count is 1');
    await brand.p.evaluate(() => { location.hash = '#/notifications'; });
    await brand.p.waitForSelector('[data-nl-list]', { timeout: 20000 });
    await brand.p.evaluate(() => window.NotifyLive.refreshUnread());
    await brand.p.waitForTimeout(400);
    const badge = await brand.p.evaluate(() => { const b = document.getElementById('notifCount'); return b && !b.hidden ? Number(b.textContent) : 0; });
    ok(badge === 1, 'brand: sidebar badge shows the server count', badge);
    const item = brand.p.locator(`[data-nl-id="${msg.id}"]`);
    ok(await item.count() === 1 && /Notification check/.test(await item.innerText()), 'brand: notification listed on the page');
    ok(await item.getAttribute('data-nl-unread') !== null, 'brand: shown as unread');
    const open = await item.locator('[data-nl-open]').getAttribute('href');
    ok(open === `#/deal-room/live/${deal.brief_id}/${deal.creator_id}`, 'brand: Open links to the deal', open);
    ok(await brand.p.locator('[data-sample-note]').count() === 0, 'brand: no sample note on real notifications');
    if (OUT) await brand.p.screenshot({ path: path.join(OUT, 'brand-notifications-1280.png') });
    const more = brand.p.locator('[data-nl-more]');
    if (await more.count()) { await more.click(); await brand.p.waitForSelector('[data-nl-more]', { state: 'detached', timeout: 15000 }); }
    ok(await brand.p.locator('[data-nl-more]').count() === 0, 'brand: Show older lists the rest');
    await item.locator('[data-nl-read]').click();
    await brand.p.waitForFunction(id => { const e = document.querySelector(`[data-nl-id="${id}"]`); return e && !e.hasAttribute('data-nl-unread'); }, msg.id, { timeout: 15000 });
    ok((await unread(brand)) === 0, 'brand: Mark read saved on the server');

    // 2. category off (through the page) -> no notification; back on
    const saved = () => brand.p.waitForResponse(r => /rpc\/my_usage_rights/.test(r.url()), { timeout: 15000 });
    let w = saved();
    await brand.p.locator('[data-nl-cat="messages"]').uncheck();
    await w; await brand.p.waitForTimeout(200);
    const st = (await rpc(brand, 'my_notification_settings')).data;
    ok(st.disabled_categories.includes('messages'), 'brand: messages switched off on the server');
    await rpc(creator, 'send_message', { target_brief: deal.brief_id, target_creator: deal.creator_id, message_body: 'Should be silent ' + stamp });
    ok((await unread(brand)) === 0, 'brand: no notification while messages are off');
    w = saved();
    await brand.p.locator('[data-nl-cat="messages"]').check();
    await w; await brand.p.waitForTimeout(200);
    ok(await brand.p.locator('[data-nl-cat="messages"]').isChecked(), 'brand: page shows messages on after reload of settings');
    ok(!((await rpc(brand, 'my_notification_settings')).data.disabled_categories || []).includes('messages'), 'brand: messages back on');

    // 3. per-deal mute -> silent; unmute -> notifies again
    const m = await rpc(brand, 'set_deal_mute', { target_brief: deal.brief_id, target_creator: deal.creator_id, muted: true });
    ok(m.data === true, 'brand: deal muted', m.error);
    await rpc(creator, 'send_message', { target_brief: deal.brief_id, target_creator: deal.creator_id, message_body: 'Muted ' + stamp });
    ok((await unread(brand)) === 0, 'brand: muted deal does not notify');
    await brand.p.evaluate(() => { location.hash = '#/feed'; });
    await brand.p.evaluate(() => { location.hash = '#/notifications'; });
    await brand.p.waitForSelector('[data-nl-unmute]', { timeout: 20000 });
    await brand.p.locator(`[data-nl-unmute="${deal.brief_id}"]`).first().click();
    await brand.p.waitForFunction(() => /unmuted/i.test((document.querySelector('[data-nl-status]') || {}).textContent || ''), null, { timeout: 15000 });
    await rpc(creator, 'send_message', { target_brief: deal.brief_id, target_creator: deal.creator_id, message_body: 'After unmute ' + stamp });
    msg = forDeal(await inbox(brand), 'message.new').find(n => !n.read_at);
    ok(msg && msg.body === 'After unmute ' + stamp, 'brand: unmuted deal notifies again');

    // 4. brand reply -> creator notification
    await rpc(brand, 'send_message', { target_brief: deal.brief_id, target_creator: deal.creator_id, message_body: 'Reply ' + stamp });
    const cm = forDeal(await inbox(creator), 'message.new').find(n => !n.read_at && n.body === 'Reply ' + stamp);
    ok(!!cm, 'creator: notified of the brand reply');
    ok(!forDeal(await inbox(brand), 'message.new').some(n => n.body === 'Reply ' + stamp), 'brand: not notified of its own message');

    // 5. isolation
    const peek = await third.p.evaluate(async () => { const r = await window.CH_AUTH.client.from('notifications').select('user_id'); return r.error ? { error: r.error.message } : { ids: [...new Set(r.data.map(x => x.user_id))] }; });
    ok(!peek.error && peek.ids.every(id => id === third.me), 'third: reads only its own notifications', JSON.stringify(peek));
    const forge = await third.p.evaluate(async uid => { const r = await window.CH_AUTH.client.from('notifications').insert({ user_id: uid, category: 'messages', kind: 'x', title: 'fake' }); return r.error ? r.error.message : 'INSERTED'; }, brand.me);
    ok(/permission denied|row-level security/i.test(forge), 'third: cannot write a notification', forge);
    const mark = await rpc(third, 'mark_notifications_read', { ids: [msg.id] });
    ok(mark.data === 0, 'third: cannot mark the brand notification read', JSON.stringify(mark));
    ok((await unread(brand)) >= 1, 'brand: its unread notification is untouched');
    const muteOther = await rpc(third, 'set_deal_mute', { target_brief: deal.brief_id, target_creator: deal.creator_id, muted: true });
    ok(/not a party/.test(muteOther.error || ''), 'third: cannot mute a deal it is not part of', muteOther.error);

    // 6. moderation outcome -> author and reporter
    const pc = await rpc(creator, 'create_post', { post_body: 'Moderation notice check ' + stamp });
    post = pc.data;
    ok(!pc.error && post, 'creator: post created', pc.error);
    const rep = await rpc(third, 'report_post', { target_post: post, report_reason: 'Test report ' + stamp });
    ok(!rep.error, 'third: post reported', rep.error);
    const mod = await rpc(admin, 'admin_moderate', { target_post: post, target_comment: null, decision: 'remove', moderation_note: 'notification e2e' });
    ok(!mod.error && mod.data >= 1, 'admin: post removed', mod.error);
    const au = (await inbox(creator)).find(n => n.kind === 'content.removed' && n.post_id === post);
    ok(au && au.title === 'A moderator removed your post', 'creator: told the post was removed', JSON.stringify(au));
    const rp = (await inbox(third)).find(n => n.kind === 'report.removed' && n.post_id === post);
    ok(!!rp, 'third: told the report was acted on');

    // 7. creator page: usage rights and the honest email note
    await creator.p.evaluate(() => { location.hash = '#/notifications'; });
    await creator.p.waitForSelector('[data-nl-usage]', { timeout: 20000 });
    const rights = (await rpc(creator, 'my_usage_rights')).data || [];
    const rows = await creator.p.locator('[data-nl-right]').count();
    ok(rows === rights.length, 'creator: usage-rights table matches my_usage_rights()', rows + ' vs ' + rights.length);
    ok(rights.every(r => ['perpetual', 'not_started', 'active', 'expiring', 'expired'].includes(r.state)), 'creator: every right has a state', JSON.stringify(rights.map(r => r.state)));
    ok(/not switched on yet/.test(await creator.p.innerText('[data-nl-email-note]')), 'creator: email note says email is not on yet');
    ok(await creator.p.locator(`[data-nl-kind="content.removed"]`).count() >= 1, 'creator: moderation notice listed');
    if (OUT) { await creator.p.screenshot({ path: path.join(OUT, 'creator-notifications-1280.png') }); await creator.p.locator('[data-nl-usage]').screenshot({ path: path.join(OUT, 'creator-usage-rights-1280.png') }); }
    await creator.p.setViewportSize({ width: 390, height: 844 });
    await creator.p.waitForTimeout(300);
    const wide = await creator.p.evaluate(() => document.documentElement.scrollWidth);
    ok(wide <= 392, 'creator: no horizontal scroll at 390 px', wide);
    if (OUT) await creator.p.screenshot({ path: path.join(OUT, 'creator-notifications-390.png') });
  } catch (e) {
    ok(false, 'run', e.stack);
  } finally {
    try {
      if (brand && deal) {
        await rpc(brand, 'set_deal_mute', { target_brief: deal.brief_id, target_creator: deal.creator_id, muted: false });
        await rpc(brand, 'set_notification_category', { target_category: 'messages', enabled: true });
        await rpc(brand, 'mark_notifications_read', { ids: null });
      }
      if (creator) await rpc(creator, 'mark_notifications_read', { ids: null });
      if (third) await rpc(third, 'mark_notifications_read', { ids: null });
      if (creator && post) await rpc(creator, 'delete_post', { target_post: post });
    } catch (e) { console.log('cleanup:', e.message); }
    ok(errs.length === 0, 'no page errors', errs.join(' | '));
    await browser.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
