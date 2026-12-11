/* Deal Room desk actions on the REAL shared record (creator-hub-beta):
 * invoices, team management, chat and decision history (js/deal-real.js).
 *
 *   invoices  the creator issues an invoice from a signed payment item: server number
 *             INV-<year>-<seq>, document view, PDF download (%PDF-), idempotent; the brand
 *             reads the same document but cannot issue; the third account cannot read it.
 *   team      the brand owner invites the third account by email (viewer); the pending row
 *             shows; the third accepts on its Team page, sees the roster read-only and is
 *             refused a role change; the owner changes it to member, then removes it.
 *             Invite-then-revoke on an unknown address. Cleanup always removes the third.
 *   chat      the brand sends a message from the desk; the creator reads it; the third
 *             sees no brand conversation.
 *   history   every decision across deals, filter by kind, CSV export; the issued
 *             invoice appears for both parties.
 * Uses the accounts of tests/live-deal.e2e.js (run it first so a signed deal exists).
 *   LIVE_CREDS=/path/to/test-login.txt node tests/live-desk-actions.e2e.js [shots-dir]
 * Serve the repo first: python3 -m http.server 8765 (or set BASE_URL). */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8765';
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
function ok(c, name, info) { if (c) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, info === undefined ? '' : ':: ' + info); } }

function creds() {
  const txt = fs.readFileSync(process.env.LIVE_CREDS, 'utf8');
  const blocks = txt.split(/\n\s*\n/).map(b => ({
    role: (b.match(/^Role:\s*(.+)$/m) || [])[1], name: (b.match(/^Full name:\s*(.+)$/m) || [])[1],
    email: (b.match(/^Email:\s*(.+)$/m) || [])[1], password: (b.match(/^Password:\s*(.+)$/m) || [])[1]
  })).filter(b => b.email && b.password);
  const third = blocks.find(b => /Unrelated/.test(b.name || ''));
  return { brand: blocks.find(b => b.role === 'business' && b !== third), creator: blocks.find(b => b.role === 'creator'), third };
}

(async () => {
  const C = creds();
  ok(C.brand && C.creator && C.third, 'three test accounts in the credentials file');
  const browser = await chromium.launch();
  const errs = [];
  async function session(who, acct, viewport) {
    const ctx = await browser.newContext({ viewport: viewport || { width: 1440, height: 900 }, acceptDownloads: true });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(who + ': ' + e.message));
    if (acct) {
      await p.goto(BASE + '/auth.html');
      await p.fill('#loginEmail', acct.email); await p.fill('#loginPassword', acct.password);
      await p.click('#loginSubmit'); await p.waitForURL(/index\.html/, { timeout: 30000 });
    } else await p.goto(BASE + '/index.html?demo=1');
    return { ctx, p };
  }
  async function visit(p, pg) {
    // Same hash: no hashchange fires, so ask the router to render again (fresh read).
    await p.evaluate(h => { if (location.hash === h) window.CH_route(true); else location.hash = h; }, '#/deal-room' + (pg ? '/' + pg : ''));
    await p.waitForTimeout(150);
    return ready(p, pg);
  }
  async function ready(p, pg) {
    await p.waitForFunction(page => {
      const v = document.querySelector('#view .ccx.dr'); if (!v || v.getAttribute('data-page') !== (page.split(/[?/]/)[0] || 'overview')) return false;
      const r = document.querySelector('#drReal'); return !r || ((r.hasAttribute('data-real-ready') || r.hasAttribute('data-real-error')) && !r.hasAttribute('aria-busy'));
    }, pg, { timeout: 30000 }).catch(() => {});
    return p.evaluate(() => { const r = document.querySelector('#drReal'); return { real: !!r, ready: !!(r && r.hasAttribute('data-real-ready')), error: r && r.getAttribute('data-real-error'), text: r ? r.innerText : (document.querySelector('#view') || document.body).innerText, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  }
  // After an action the page re-mounts: wait for the status line, then for the fresh render.
  async function acted(p, pg, re) {
    await p.waitForFunction(rx => { const s = document.querySelector('#ccxStatus'); return s && new RegExp(rx).test(s.textContent); }, re.source, { timeout: 30000 }).catch(() => {});
    const status = await p.evaluate(() => (document.querySelector('#ccxStatus') || {}).textContent || '');
    const r = await ready(p, pg); r.status = status; return r;
  }
  const shot = async (p, n) => { if (!OUT) return; await p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); window.scrollTo(0, 0); }); await p.waitForTimeout(700); await p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }); };
  const lum = async (p, sel) => p.evaluate(s => { const n = document.querySelector(s); if (!n) return null; const bg = getComputedStyle(n).backgroundColor; let m = bg.match(/[\d.]+/g).map(Number); if (/^color\(srgb/.test(bg)) m = m.map((v, i) => i < 3 ? v * 255 : v); if (m.length > 3 && m[3] === 0) return 1; const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); }, sel);
  async function download(p, click) { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click(click)]); const f = await d.path(); return { name: d.suggestedFilename(), bytes: fs.readFileSync(f) }; }

  const B = await session('brand', C.brand), Cr = await session('creator', C.creator), T = await session('third', C.third);
  const thirdId = await T.p.evaluate(async () => (await DealData.live.me()).id);
  let orgId = null;
  try {
    /* ---------------- invoices ---------------- */
    let pay = await visit(Cr.p, 'payments');
    ok(pay.ready && /Invoices/.test(pay.text) && /CreatorsHire does not collect, hold or transfer funds/.test(pay.text), 'creator payments: invoices section with the no-funds statement');
    const forms = await Cr.p.$$eval('[data-issue]', fs => fs.map(f => f.getAttribute('data-issue')));
    ok(forms.length > 0, 'creator payments: a signed payment item is ready to invoice', forms.length);
    await shot(Cr.p, 'creator-payments-invoices-1440');
    let invId = null, number = null, obId = forms[0];
    if (obId) {
      await Cr.p.fill(`[data-issue="${obId}"] textarea`, 'Bank transfer to the account on file; quote the invoice number.');
      await Cr.p.click(`[data-issue="${obId}"] button[type=submit]`);
      await Cr.p.waitForFunction(() => /#\/deal-room\/invoices\//.test(location.hash), null, { timeout: 30000 }).catch(() => {});
      await Cr.p.waitForSelector('[data-real-invoice-doc]', { timeout: 30000 }).catch(() => {});
      invId = await Cr.p.evaluate(() => decodeURIComponent(location.hash.split('/').pop()));
      number = await Cr.p.evaluate(() => { const n = document.querySelector('[data-inv-number]'); return n ? n.textContent : null; });
      ok(/^INV-\d{4}-\d{4,}$/.test(number || ''), 'creator: invoice issued with a server number', number);
      const doc = await Cr.p.evaluate(() => document.querySelector('[data-real-invoice-doc]').innerText);
      ok(/Bill to/i.test(doc) && /Total due/i.test(doc) && /quote the invoice number/.test(doc) && /not a payment/.test(doc), 'creator: invoice document has parties, total, how to pay and the not-a-payment note');
      ok(/Unpaid|past due|Brand reported paying|disputed by the creator|confirmed by the creator/.test(doc), 'creator: invoice state comes from the payment record');
      ok(await Cr.p.$('[data-inv-print]') !== null, 'creator: print control present');
      const pdf = await download(Cr.p, '[data-inv-pdf]');
      ok(pdf.bytes.slice(0, 5).toString() === '%PDF-' && pdf.name === number + '.pdf', 'creator: PDF download is a real PDF named by number', pdf.name);
      ok(pdf.bytes.toString('latin1').includes(number), 'creator: PDF carries the same number');
      if (OUT) fs.writeFileSync(path.join(OUT, 'invoice.pdf'), pdf.bytes);
      ok(await lum(Cr.p, '.inv-doc') > 0.85, 'creator: invoice document is light');
      await shot(Cr.p, 'creator-invoice-doc-1440');
      await Cr.p.emulateMedia({ media: 'print' });
      const hidden = await Cr.p.evaluate(() => ['.dr-nav', '.inv-actions', '.dr-source'].every(s => { const n = document.querySelector(s); return !n || getComputedStyle(n).display === 'none'; }));
      ok(hidden, 'creator: print view hides navigation, buttons and the source note');
      await shot(Cr.p, 'creator-invoice-print');
      await Cr.p.emulateMedia({ media: 'screen' });
      const again = await Cr.p.evaluate(async ob => { try { return await DealData.live.issueInvoice(ob); } catch (e) { return 'ERR ' + e.message; } }, obId);
      ok(again === invId, 'creator: issuing twice returns the same invoice (no second number)', again);
      pay = await visit(Cr.p, 'payments');
      ok(pay.text.includes(number) && !(await Cr.p.$(`[data-issue="${obId}"]`)), 'creator payments: invoice listed, that item no longer offered');
      const csv = await download(Cr.p, '[data-csv="invoices"]');
      ok(/^Number,Brief,Creator,Brand/.test(csv.bytes.toString()) && csv.bytes.toString().includes(number), 'creator payments: invoice CSV export');
      const cm = await session('creator-390', C.creator, { width: 390, height: 844 });
      const r390 = await visit(cm.p, 'invoices/' + encodeURIComponent(invId));
      ok(r390.ready && r390.overflow <= 1, 'creator 390: invoice document fits, no sideways scroll', r390.overflow);
      await shot(cm.p, 'creator-invoice-doc-390'); await cm.ctx.close();

      const bd = await visit(B.p, 'invoices/' + encodeURIComponent(invId));
      ok(bd.ready && bd.text.includes(number) && /Payable directly to the creator/.test(bd.text), 'brand: reads the same invoice document');
      await shot(B.p, 'brand-invoice-doc-1440');
      const bIssue = await B.p.evaluate(async ob => { try { await DealData.live.issueInvoice(ob); return 'allowed'; } catch (e) { return e.message; } }, obId);
      ok(/Only the creator/i.test(bIssue), 'brand: cannot issue an invoice (server refuses)', bIssue);
      const bp = await visit(B.p, 'payments');
      ok(bp.text.includes(number) && !(await B.p.$('[data-issue]')), 'brand payments: invoice listed, no issue form');
      const td = await visit(T.p, 'invoices/' + encodeURIComponent(invId));
      ok(td.ready && /not found, or this account cannot read it/.test(td.text) && !td.text.includes(number), 'third: cannot read the invoice');
      const tRows = await T.p.evaluate(async id => { const r = await CH_AUTH.client.from('invoices').select('id').eq('id', id); return r.error ? 'ERR' : r.data.length; }, invId);
      ok(tRows === 0, 'third: direct read of the invoice returns nothing (RLS)', tRows);
      const tEdit = await B.p.evaluate(async id => { const r = await CH_AUTH.client.from('invoices').update({ amount_minor: 1 }).eq('id', id).select('id'); return r.error ? 'refused' : r.data.length; }, invId);
      ok(tEdit === 'refused' || tEdit === 0, 'brand: cannot edit an issued invoice', tEdit);
    }

    /* ---------------- team ---------------- */
    let tm = await visit(B.p, 'team');
    orgId = await B.p.$eval('[data-real-team]', n => n.getAttribute('data-real-team')).catch(() => null);
    ok(tm.ready && orgId && await B.p.$(`[data-invite-org="${orgId}"]`), 'brand owner: invite form on the Team page');
    await B.p.fill(`[data-invite-org="${orgId}"] input[name=email]`, C.third.email);
    await B.p.selectOption(`[data-invite-org="${orgId}"] select[name=role]`, 'viewer');
    await B.p.click(`[data-invite-org="${orgId}"] button[type=submit]`);
    tm = await acted(B.p, 'team', /Invitation recorded|refused|error/i);
    ok(/Invitation recorded/.test(tm.status) && tm.text.includes(C.third.email), 'brand owner: email invitation recorded and shown as pending', tm.status);
    await shot(B.p, 'brand-team-invited-1440');
    let tt = await visit(T.p, 'team');
    const invRow = await T.p.$('[data-org-invite]');
    ok(tt.ready && invRow && /invited you as Viewer/.test(tt.text), 'third: sees the invitation on its Team page');
    await shot(T.p, 'third-team-invitation-1440');
    await T.p.click('[data-org-invite] [data-accept="1"]');
    tt = await acted(T.p, 'team', /joined|refused|error/i);
    ok(/You joined the team/.test(tt.status) && await T.p.$(`[data-real-team="${orgId}"]`), 'third: accepts and sees the brand roster', tt.status);
    ok(/Your role: Viewer/.test(tt.text) && !(await T.p.$(`[data-invite-org="${orgId}"]`)) && !(await T.p.$(`[data-real-team="${orgId}"] [data-role-form]`)), 'third (viewer): read-only roster, no invite or role controls');
    await shot(T.p, 'third-team-viewer-1440');
    const ownerId = await B.p.evaluate(async () => (await DealData.live.me()).id);
    const denied = await T.p.evaluate(async a => { try { await DealData.live.setMemberRole(a.org, a.user, 'viewer'); return 'allowed'; } catch (e) { return e.message; } }, { org: orgId, user: ownerId });
    ok(denied !== 'allowed', 'third (viewer): server refuses a role change', denied);
    const inv2 = await T.p.evaluate(async org => { try { await DealData.live.inviteByEmail(org, 'someone@example.test', 'viewer'); return 'allowed'; } catch (e) { return e.message; } }, orgId);
    ok(inv2 !== 'allowed', 'third (viewer): server refuses an invitation', inv2);
    tm = await visit(B.p, 'team');
    const roleSel = `[data-role-form="${orgId}"][data-user="${thirdId}"]`;
    ok(await B.p.$(roleSel), 'brand owner: role control for the new teammate');
    await B.p.selectOption(roleSel + ' select', 'member');
    await B.p.click(roleSel + ' button[type=submit]');
    tm = await acted(B.p, 'team', /Role changed|refused|error/i);
    ok(/Role changed/.test(tm.status) && await B.p.$eval(roleSel + ' select', s => s.value).catch(() => '') === 'member', 'brand owner: changes the teammate to Member', tm.status);
    const rm = `[data-remove="${thirdId}"][data-org="${orgId}"]`;
    await B.p.click(rm);
    ok(/Confirm removal/.test(await B.p.$eval(rm, b => b.textContent)), 'brand owner: removal asks for confirmation in place');
    await B.p.click(rm);
    tm = await acted(B.p, 'team', /Removed|refused|error/i);
    ok(/Removed from the team/.test(tm.status) && !(await B.p.$(roleSel)), 'brand owner: removes the teammate', tm.status);
    tt = await visit(T.p, 'team');
    ok(!(await T.p.$(`[data-real-team="${orgId}"]`)), 'third: no longer sees the brand roster');
    const ghost = 'nobody-' + Date.now() + '@example.test';
    await B.p.fill(`[data-invite-org="${orgId}"] input[name=email]`, ghost);
    await B.p.click(`[data-invite-org="${orgId}"] button[type=submit]`);
    tm = await acted(B.p, 'team', /Invitation recorded|refused|error/i);
    ok(/Invitation recorded/.test(tm.status) && tm.text.includes(ghost), 'brand owner: an unknown address gets the same answer');
    const rv = await B.p.evaluate(g => { const row = [...document.querySelectorAll('[data-real-team] tr')].find(r => r.innerText.includes(g)); const b = row && row.querySelector('[data-revoke]'); if (b) b.click(); return !!b; }, ghost);
    tm = await acted(B.p, 'team', /revoked|refused|error/i);
    ok(rv && /Invitation revoked/.test(tm.status) && !tm.text.includes(ghost), 'brand owner: revokes a pending invitation', tm.status);
    await shot(B.p, 'brand-team-after-1440');

    /* ---------------- chat ---------------- */
    let ch = await visit(B.p, 'chat');
    const key = await B.p.$eval('[data-real-chat]', n => n.getAttribute('data-real-chat')).catch(() => null);
    ok(ch.ready && key, 'brand chat: a deal thread is open');
    const msg = 'Desk chat check ' + new Date().toISOString();
    await B.p.fill('#drChatBody', msg); await B.p.click('[data-chat-send] button[type=submit]');
    ch = await acted(B.p, 'chat', /Message sent|refused|error/i);
    ok(/Message sent/.test(ch.status) && await B.p.evaluate(m => [...document.querySelectorAll('.dr-msgs li.mine')].some(li => li.innerText.includes(m)), msg), 'brand chat: message sent and shown as yours', ch.status);
    await shot(B.p, 'brand-chat-1440');
    const cc = await visit(Cr.p, 'chat?deal=' + encodeURIComponent(key));
    ok(cc.ready && await Cr.p.evaluate(m => [...document.querySelectorAll('.dr-msgs li.theirs')].some(li => li.innerText.includes(m)), msg), 'creator chat: reads the brand message');
    await shot(Cr.p, 'creator-chat-1440');
    const tc = await visit(T.p, 'chat');
    const tKeys = await T.p.$$eval('[data-real-thread]', a => a.map(n => n.getAttribute('data-real-thread')));
    ok(tc.ready && !tKeys.includes(key) && !tc.text.includes(msg), 'third chat: no brand conversation', tKeys.join(','));
    const lc = await lum(B.p, '.dr-chat-list a[aria-current]'), lo = await lum(B.p, '.dr-chat-list a:not([aria-current])'), lt = await lum(B.p, '.dr-chat-thread');
    ok(lc > 0.6 && (lo === null || lo > 0.85) && lt > 0.85, 'chat: light surfaces (selected tint, list, thread)', [lc, lo, lt].map(x => x == null ? x : x.toFixed(2)).join(' / '));
    const c390 = await session('creator-390b', C.creator, { width: 390, height: 844 });
    const ch390 = await visit(c390.p, 'chat'); ok(ch390.ready && ch390.overflow <= 1, 'creator 390 chat: no sideways scroll', ch390.overflow);
    await shot(c390.p, 'creator-chat-390');
    const h390 = await visit(c390.p, 'history'); ok(h390.ready && h390.overflow <= 1, 'creator 390 history: no sideways scroll', h390.overflow);
    await c390.ctx.close();

    /* ---------------- history ---------------- */
    let hs = await visit(B.p, 'history');
    const n = await B.p.$$eval('[data-real="history-all"] tbody tr', r => r.length);
    ok(hs.ready && n > 0 && /accepted version/.test(hs.text), 'brand history: decisions across deals', n);
    ok(!number || hs.text.includes('Invoice ' + number + ' issued'), 'brand history: the issued invoice is recorded');
    await B.p.selectOption('[data-real-filter="history"] select[name="type"]', 'invoice');
    await B.p.waitForFunction(() => /type=invoice/.test(location.hash), null, { timeout: 10000 }).catch(() => {});
    hs = await ready(B.p, 'history');
    const kinds = await B.p.$$eval('[data-real="history-all"] tbody tr', r => r.map(x => x.innerText));
    ok(kinds.length > 0 && kinds.every(t => /Invoice/.test(t)), 'brand history: filter by kind', kinds.length);
    const hcsv = await download(B.p, '[data-csv="history"]');
    ok(/^When \(UTC\),Deal,Counterparty,Decision,Record/.test(hcsv.bytes.toString()), 'brand history: CSV export');
    await shot(B.p, 'brand-history-1440');
    const ch2 = await visit(Cr.p, 'history');
    ok(ch2.ready && (!number || ch2.text.includes('Invoice ' + number + ' issued')), 'creator history: same invoice decision');
    await shot(Cr.p, 'creator-history-1440');

    // Signed out: the walkthrough nav has no real-only tabs.
    const O = await session('signed-out', null);
    await visit(O.p, '');
    const tabs = await O.p.$$eval('.dr-nav a', a => a.map(x => x.textContent.trim()));
    ok(!tabs.includes('Chat') && !tabs.includes('History'), 'signed out: no Chat or History tabs in the walkthrough');
    const bt = await B.p.$$eval('.dr-nav a', a => a.map(x => x.textContent.trim()));
    ok(bt.includes('Chat') && bt.includes('History'), 'signed in: Chat and History tabs present');
  } finally {
    // Never leave the third account inside the brand (live-desk checks it sees no brand deals).
    // Also revoke any email invitation this run left pending (an interrupted run can leave one).
    if (orgId) await B.p.evaluate(async a => {
      try { await DealData.live.removeMember(a.org, a.user); } catch (e) {}
      try { const r = await DealData.live.team(a.org); for (const m of r || []) if (m.pending && m.invite_kind === 'email') { try { await DealData.live.revokeOrgInvitation(m.invitation_id, 'email'); } catch (e) {} } } catch (e) {}
    }, { org: orgId, user: thirdId }).catch(() => {});
    const still = orgId ? await T.p.evaluate(async org => { const r = await CH_AUTH.client.from('org_memberships').select('user_id').eq('org_id', org); return r.data ? r.data.length : 0; }, orgId) : 0;
    ok(still === 0, 'cleanup: third account is not a member of the brand', still);
    const left = orgId ? await B.p.evaluate(async org => (await DealData.live.team(org)).filter(m => m.pending && m.invite_kind === 'email').length, orgId).catch(() => -1) : 0;
    ok(left === 0, 'cleanup: no email invitations left pending', left);
  }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
