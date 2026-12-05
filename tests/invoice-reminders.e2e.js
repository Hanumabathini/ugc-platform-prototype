/* Invoices on the deal page + polite late-payment reminders (js/invoice-reminders-live.js, platform upgrade 8) against fixture answers.
 *   creator, signed deal: each payment item shows its invoice (number, Print or PDF link) or "Issue invoice"; the reminder
 *     panel reads invoice_reminder_status: open amount from the payment record, due date, overdue pill; "Send a polite
 *     reminder" opens a preview that follows the note; sending calls send_invoice_reminder and lists the reminder;
 *     server refusals show; blocked states (recent, paid, not due) explain why; Issue invoice calls issue_invoice
 *   brand side: sees the invoice, the open amount and the reminders sent, never a send button, never Issue invoice
 *   invoice page: the same panel sits under the document and is not printed
 *   switch off: nothing added; the payment section is unchanged
 * Rules (who, when, how often) are enforced by the database (invoice-reminders.dbtest.cjs).
 * Run: python3 -m http.server 8765 & node tests/invoice-reminders.e2e.js */
const { chromium } = require('playwright');
const signedIn = require('./helpers/signed-in.js');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8765') + '/index.html';
const STUB = 'https://stub-project.supabase.test';
let pass = 0, fail = 0; const errs = [];
function ok(c, n, i) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n, i === undefined ? '' : ':: ' + i); } }
const ME = '00000000-0000-4000-8000-000000000001', ORG = '00000000-0000-4000-8000-00000000aaaa';
const BR = '00000000-0000-4000-8000-0000000000b1', CR = '00000000-0000-4000-8000-0000000000c1', AG = '00000000-0000-4000-8000-0000000000a1';
const OB1 = '00000000-0000-4000-8000-0000000000e1', OB2 = '00000000-0000-4000-8000-0000000000e2', INV = '00000000-0000-4000-8000-0000000000f1';
const old = '2026-11-01T10:00:00Z';
const INVOICE = { id: INV, number: 'INV-2026-0007', creator_id: CR, org_id: ORG, agreement_id: AG, obligation_id: OB1, kind: 'deposit', amount_minor: 30000, currency: 'USD',
  due_date: '2026-11-28', issued_at: old, agreement_version: 1, brief_title: 'Serum demo', creator_name: 'Fixture Creator', org_name: 'Fixture Brand', deliverables: 'Two videos.', usage_summary: 'organic', payment_instructions: 'ACH' };
function status(o, side, sent) {
  const base = { invoice_id: INV, number: INVOICE.number, currency: 'USD', amount_minor: 30000, outstanding_minor: 20000, due_date: '2026-11-28', days_overdue: 7,
    is_creator: side === 'creator', can_send: side === 'creator', blocked_reason: null, next_allowed_at: null, sent_count: sent.length, max_count: 5, reminders: sent.slice().reverse() };
  if (o.block) Object.assign(base, { can_send: false, blocked_reason: o.block, next_allowed_at: o.block === 'recent' ? '2026-12-07T15:00:00Z' : null });
  if (o.block === 'paid') base.outstanding_minor = 0;
  if (sent.length && side === 'creator' && !o.block) Object.assign(base, { can_send: false, blocked_reason: 'recent', next_allowed_at: '2026-12-08T15:00:00Z' });
  return base;
}

async function open(b, o = {}) {
  const side = o.side || 'creator';
  const ctx = await b.newContext({ viewport: { width: o.w || 1280, height: 900 } });
  await signedIn(ctx, { role: side === 'creator' ? 'creator' : 'business', name: 'Fixture User' });
  if (o.off) await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};window.CH_FEATURES={${o.off}:false};` }));
  const calls = [], bodies = [], sent = (o.sent || []).slice();
  const me = side === 'creator' ? CR : ME;
  await ctx.route(STUB + '/**', async r => {
    const u = new URL(r.request().url()), req = r.request();
    const j = (x, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(x) });
    const fn = (u.pathname.match(/\/rest\/v1\/rpc\/(\w+)/) || [])[1];
    const body = req.postData() || '{}';
    if (fn) { calls.push(fn); bodies.push([fn, body]); }
    const deal = [{ brief_id: BR, creator_id: CR, org_id: ORG, org_name: 'Fixture Brand', creator_name: 'Fixture Creator', title: 'Serum demo', brief_status: 'open',
      my_side: side, my_org_role: side === 'creator' ? null : 'owner', executed_agreement_id: AG, latest_agreement_id: AG, latest_version: 1,
      delivery_status: null, payment_status: 'overdue', application_status: null, invitation_status: 'accepted', latest_round: null }];
    if (fn === 'my_workspaces') return j(side === 'creator' ? [] : [{ org_id: ORG, role: 'owner', name: 'Fixture Brand', kind: 'brand', is_active: true }]);
    if (fn === 'my_deals') return j(deal);
    if (fn === 'invoice_reminder_status') { if (o.statusFail) return j({ message: 'Invoice not found.' }, 400); return j(status(o, side, sent)); }
    if (fn === 'send_invoice_reminder') { if (o.refuse) return j({ message: 'You sent a reminder in the last 3 days.' }, 400); const a = JSON.parse(body); sent.push({ id: 'r' + sent.length, note: a.note, outstanding_minor: 20000, days_overdue: 7, created_at: '2026-12-05T15:00:00Z' }); return j('r'); }
    if (fn === 'issue_invoice') return j('00000000-0000-4000-8000-0000000000f2');
    if (fn === 'payment_summary') return j([{ owed_minor: 100000, currency: 'USD', reported_unconfirmed_minor: 0, confirmed_minor: 10000, outstanding_minor: 90000, disputed_minor: 0 }]);
    if (fn === 'my_concept_studio') return j({ side, versions: [], rounds_used: 0, round_cap: 3, can_review: false, draft: null, library: [] });
    if (fn === 'deal_usage' || fn === 'deal_exclusivity' || fn === 'deal_dates') return j(null);
    if (fn) return j([]);
    const t = (u.pathname.match(/\/rest\/v1\/(\w+)/) || [])[1];
    const V = { id: AG, brief_id: BR, creator_id: CR, version: 1, proposed_by: ME, amount_minor: 100000, currency: 'USD', payment_due_days: 15, deliverables: 'Two videos.', production_deadline: '2026-11-20',
      revision_allowance: 1, usage: 'organic', paid_usage_days: null, whitelisting: 'not_permitted', ai_and_likeness: 'not_permitted', cancellation_terms: 'x', dispute_procedure: 'y', terms_hash: 'h', created_at: old };
    if (t === 'briefs') return j([{ id: BR, org_id: ORG, status: 'open', current_version: 1, brief_versions: [{ version: 1, title: 'Serum demo', description: '', budget_minor: 100000, currency: 'USD', deadline: '2026-11-20', deadline_time_zone: 'UTC', usage: 'organic', deliverable_count: 2, revision_allowance: 1, platforms: 'TikTok', compensation: 'paid', product_details: '' }] }]);
    if (t === 'agreement_versions') return j([V]);
    if (t === 'agreement_acceptances') return j([{ agreement_id: AG, party: 'creator', user_id: CR, terms_hash: 'h', accepted_at: old }, { agreement_id: AG, party: 'business', user_id: ME, terms_hash: 'h', accepted_at: old }]);
    if (t === 'payment_obligations') return j([{ id: OB1, agreement_id: AG, org_id: ORG, creator_id: CR, kind: 'deposit', amount_minor: 30000, currency: 'USD', due_date: '2026-11-28', created_at: old },
      { id: OB2, agreement_id: AG, org_id: ORG, creator_id: CR, kind: 'balance', amount_minor: 70000, currency: 'USD', due_date: '2026-12-20', created_at: old }]);
    if (t === 'payment_reports') return j([{ id: 'p1', obligation_id: OB1, amount_minor: 10000, paid_on: '2026-11-27', method: 'Bank transfer', reference: null, reported_by: ME, reported_at: old }]);
    if (t === 'payment_receipts') return j([{ report_id: 'p1', status: 'confirmed', note: null, responded_by: CR, responded_at: old }]);
    if (t === 'invoices') return j([INVOICE]);
    if (t === 'org_memberships') return j(side === 'creator' ? [] : [{ role: 'owner', org_id: ORG, organizations: { id: ORG, name: 'Fixture Brand', kind: 'brand' } }]);
    if (t === 'profiles') return j([{ id: me, account_type: side === 'creator' ? 'creator' : 'business', display_name: 'Fixture User' }]);
    if (/\/auth\/v1\/user/.test(u.pathname)) return j({ id: me, aud: 'authenticated', email: 'member@example.com', user_metadata: {} });
    return j([]);
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  if (o.doc) {
    await p.goto(BASE + '#/deal-room/invoices/' + INV);
    await p.waitForSelector('[data-real-invoice-doc], [data-real-missing]', { timeout: 15000 }).catch(() => {});
  } else {
    await p.goto(BASE + '#/deal-room/live/' + BR + '/' + CR);
    await p.waitForSelector('[data-live-ready="deal"], [data-live-denied], [data-live-unavailable]', { timeout: 15000 }).catch(() => {});
  }
  await p.waitForTimeout(500);
  return { ctx, p, calls, bodies };
}
const last = (s, fn) => { const x = s.bodies.filter(y => y[0] === fn).pop(); return x ? JSON.parse(x[1]) : null; };
const txt = async (s, sel) => (await s.p.locator(sel).count()) ? s.p.locator(sel).first().innerText() : '';

(async () => {
  const b = await chromium.launch();
  try {
    let s = await open(b);
    ok(await s.p.locator('li[data-obligation-row]').count() === 2, 'fixture: the signed deal lists two payment items');
    const box1 = '[data-inv-box="' + OB1 + '"]', box2 = '[data-inv-box="' + OB2 + '"]';
    await s.p.waitForSelector(box1 + ' [data-ir-panel]', { timeout: 5000 }).catch(() => {});
    ok(await s.p.locator(box1 + ' a[data-ir-invoice]').getAttribute('href') === '#/deal-room/invoices/' + INV && /INV-2026-0007/.test(await txt(s, box1 + ' [data-ir-invoice]')), 'the deposit shows its invoice number, linked to the invoice page');
    ok(await s.p.locator(box1 + ' a[data-ir-print]').count() === 1, 'with a Print or PDF link');
    ok(JSON.parse(s.bodies.find(x => x[0] === 'invoice_reminder_status')[1]).target_invoice === INV, 'reads invoice_reminder_status for that invoice');
    const sum = await txt(s, box1 + ' [data-ir-summary]');
    ok(/\$200 still open/.test(sum) && /of \$300/.test(sum) && /due Nov 28, 2026 \(7 days ago\)/.test(sum) && /only payments the creator confirmed count/.test(sum), 'open amount from the payment record, due date and days overdue', sum);
    ok(await s.p.locator(box1 + ' [data-ir-late]').count() === 1, 'an Overdue pill');
    ok(await s.p.locator(box2 + ' [data-ir-issue]').count() === 1, 'the balance has no invoice yet: Issue invoice (creator)');
    ok(!s.calls.includes('send_invoice_reminder'), 'nothing is sent until asked');
    ok(/5 of 5 left/.test(await txt(s, box1)), 'shows how many reminders are left');
    await s.p.click(box1 + ' [data-ir-start]');
    const pv = await txt(s, box1 + ' [data-ir-preview]');
    ok(/A friendly reminder: invoice INV-2026-0007 has \$200 still open, due Nov 28, 2026 \(7 days ago\)\. If it is already on its way, thank you/.test(pv), 'the preview is courteous and specific', pv);
    await s.p.fill(box1 + ' textarea[name=note]', 'Happy to resend the bank details.');
    ok(/Note: Happy to resend the bank details\.$/.test(await txt(s, box1 + ' [data-ir-preview]')), 'the preview follows the note');
    await s.p.click(box1 + ' [data-ir-form] button[type=submit]');
    await s.p.waitForSelector(box1 + ' [data-ir-list]', { timeout: 5000 }).catch(() => {});
    const a = last(s, 'send_invoice_reminder');
    ok(a && a.target_invoice === INV && a.note === 'Happy to resend the bank details.', 'sends send_invoice_reminder with the note', JSON.stringify(a));
    ok(/Reminder sent to the brand team/.test(await txt(s, box1 + ' [data-ir-ok]')), 'confirms it was sent');
    const li = await txt(s, box1 + ' [data-ir-list]');
    ok(/1 reminder sent/.test(li), 'the reminder is listed on the record', li);
    ok(await s.p.locator(box1 + ' [data-ir-blocked="recent"]').count() === 1 && /next one can go after/.test(await txt(s, box1 + ' [data-ir-blocked]')), 'then it waits 3 days and says when');
    await s.p.click(box2 + ' [data-ir-issue]');
    await s.p.waitForTimeout(500);
    ok(last(s, 'issue_invoice') && last(s, 'issue_invoice').target_obligation === OB2, 'Issue invoice calls issue_invoice for that payment item');
    await s.ctx.close();

    s = await open(b, { refuse: true, w: 390 });
    const b1 = '[data-inv-box="' + OB1 + '"]';
    await s.p.waitForSelector(b1 + ' [data-ir-start]', { timeout: 5000 }).catch(() => {});
    await s.p.click(b1 + ' [data-ir-start]');
    ok(!(await s.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'no sideways scroll at 390 with the reminder form open');
    await s.p.click(b1 + ' [data-ir-form] button[type=submit]');
    await s.p.waitForTimeout(400);
    ok(/last 3 days/.test(await txt(s, b1 + ' [data-ir-error]')) && !(await s.p.locator(b1 + ' [data-ir-form] button[type=submit]').isDisabled()), 'a refusal shows the reason');
    await s.p.click(b1 + ' [data-ir-cancel]');
    ok(await s.p.locator(b1 + ' [data-ir-form]').count() === 0 && await s.p.locator(b1 + ' [data-ir-start]').count() === 1, 'Cancel closes the form');
    await s.ctx.close();

    for (const [blk, re] of [['paid', /Paid in full/], ['not_due', /3 days before the due date/], ['limit', /5 reminders/]]) {
      s = await open(b, { block: blk });
      await s.p.waitForSelector('[data-ir-blocked]', { timeout: 5000 }).catch(() => {});
      ok(re.test(await txt(s, '[data-ir-blocked]')) && await s.p.locator('[data-ir-start]').count() === 0, 'blocked (' + blk + ') explains why, with no send button');
      await s.ctx.close();
    }

    s = await open(b, { side: 'business', sent: [{ id: 'r0', note: 'Bank details attached.', outstanding_minor: 20000, days_overdue: 5, created_at: '2026-12-03T15:00:00Z' }] });
    await s.p.waitForSelector('[data-ir-panel]', { timeout: 5000 }).catch(() => {});
    ok(/INV-2026-0007/.test(await txt(s, '[data-ir-invoice]')) && /\$200 still open/.test(await txt(s, '[data-ir-summary]')), 'brand side sees the invoice and the open amount');
    ok(/1 reminder sent/.test(await txt(s, '[data-ir-list]')) && /Bank details attached/.test(await txt(s, '[data-ir-list]')), 'and the reminders sent, with the note');
    ok(await s.p.locator('[data-ir-start], [data-ir-issue]').count() === 0 && /report it on the payment item above/.test(await txt(s, '[data-ir-brand]')), 'never a send or issue button; told how to record payment');
    ok(await s.p.locator('[data-ir-none]').count() === 1, 'an item without an invoice says the creator issues it');
    await s.ctx.close();

    s = await open(b, { statusFail: true });
    await s.p.waitForSelector('[data-ir-unavailable]', { timeout: 5000 }).catch(() => {});
    ok(/not available right now/.test(await txt(s, '[data-ir-unavailable]')), 'a failed status read says so without breaking the page');
    await s.ctx.close();

    s = await open(b, { doc: true });
    await s.p.waitForSelector('[data-ir-doc] [data-ir-panel]', { timeout: 8000 }).catch(() => {});
    ok(await s.p.locator('[data-real-invoice-doc] + [data-ir-doc]').count() === 1, 'invoice page: the reminder panel sits under the document');
    ok(await s.p.locator('[data-ir-doc] [data-ir-start]').count() === 1, 'invoice page: the creator can send from there');
    await s.p.emulateMedia({ media: 'print' });
    ok(!(await s.p.locator('[data-ir-doc]').isVisible()) && await s.p.locator('[data-real-invoice-doc]').isVisible(), 'invoice page: the panel is not printed; the invoice is');
    await s.ctx.close();

    s = await open(b, { off: 'invoice_reminders' });
    ok(await s.p.locator('li[data-obligation-row]').count() === 2 && await s.p.locator('[data-inv-box]').count() === 0 && !s.calls.includes('invoice_reminder_status'), 'switch off: the payment section is unchanged; nothing is read');
    await s.ctx.close();
  } catch (e) { ok(false, 'run', e.stack); }
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
