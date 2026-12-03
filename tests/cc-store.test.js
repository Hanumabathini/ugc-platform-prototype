/* Command Center store rules. Run: node tests/cc-store.test.js  (no dependencies) */
"use strict";
const assert = require("assert");
global.localStorage = { _s: {}, getItem(k) { return this._s[k] || null; }, setItem(k, v) { this._s[k] = String(v); } };
require("../command-center/cc-store.js");
const S = globalThis.CCStore;
let n = 0;
function t(name, fn) { fn(); n++; console.log("ok  " + name); }

t("toCents parses money into integer cents", () => {
  assert.strictEqual(S.toCents("1,250.50"), 125050);
  assert.strictEqual(S.toCents("$300"), 30000);
  assert.strictEqual(S.toCents("0.1"), 10);
  assert.strictEqual(S.toCents("19.99"), 1999);
  assert.strictEqual(S.toCents(""), 0);
  assert.strictEqual(S.toCents("12.345"), null);
  assert.strictEqual(S.toCents("-5"), null);
  assert.strictEqual(S.toCents("abc"), null);
  assert.strictEqual(S.fmt(125050), "$1,250.50");
  assert.strictEqual(S.fmt(30000), "$300");
});

function setup() {
  S.load();
  const d = S.newDeal({ title: "T", creatorName: "C", creatorLocal: true, businessName: "B", businessLocal: true });
  S.state.deals.push(d);
  return d;
}
const terms = (o) => Object.assign({ feeCents: 50000, usageFeeCents: 10000, depositCents: 0, deadline: "2099-01-01", revisionsIncluded: 1, usageMonths: 3, usagePaid: true, licenseAfterPayment: true }, o);

t("an offer is potential money until both sides accept the same version", () => {
  const d = setup();
  S.propose(d, terms(), "business");
  let m = S.money(d);
  assert.strictEqual(m.potential, 60000); assert.strictEqual(m.contracted, 0);
  assert.strictEqual(S.status(d).key, "proposal");
  assert.ok(S.accept(d, "creator").ok);
  m = S.money(d);
  assert.strictEqual(m.potential, 0); assert.strictEqual(m.contracted, 60000);
  assert.strictEqual(S.status(d).key, "production");
});

t("a changed version needs fresh acceptance and the old one stays binding", () => {
  const d = setup();
  S.propose(d, terms(), "business"); S.accept(d, "creator");
  assert.strictEqual(S.propose(d, terms(), "creator").ok, false, "identical terms are refused");
  S.propose(d, terms({ feeCents: 70000 }), "creator");
  assert.strictEqual(S.agreed(d).n, 1);
  assert.strictEqual(S.pending(d).n, 2);
  assert.strictEqual(S.pending(d).accepted.business, "");
  const m = S.money(d);
  assert.strictEqual(m.contracted, 60000); assert.strictEqual(m.potential, 20000);
  S.accept(d, "business");
  assert.strictEqual(S.agreed(d).n, 2); assert.strictEqual(S.money(d).contracted, 80000);
});

t("invoiced, reported and confirmed are separate; only confirmation completes the deal", () => {
  const d = setup();
  S.propose(d, terms(), "business"); S.accept(d, "creator");
  d.drafts.push({ n: 1, submittedOn: "2026-01-01", status: "approved", decidedOn: "2026-01-02" });
  d.invoices.push({ id: "i1", amountCents: 60000, issuedOn: "2026-01-02", dueOn: "2000-01-01", reportedOn: "", confirmedOn: "" });
  let m = S.money(d);
  assert.strictEqual(m.open, 60000); assert.strictEqual(m.overdue, 60000); assert.strictEqual(m.notInvoiced, 0);
  assert.strictEqual(S.status(d).key, "payment");
  d.invoices[0].reportedOn = "2026-01-05";
  m = S.money(d);
  assert.strictEqual(m.open, 0); assert.strictEqual(m.overdue, 0); assert.strictEqual(m.reported, 60000); assert.strictEqual(m.confirmed, 0);
  assert.strictEqual(S.status(d).key, "payment", "a business report alone does not complete the deal");
  assert.strictEqual(S.rights(d).start, "", "licence waits for confirmed payment");
  d.invoices[0].confirmedOn = "2026-01-06";
  m = S.money(d);
  assert.strictEqual(m.reported, 0); assert.strictEqual(m.confirmed, 60000);
  assert.strictEqual(S.status(d).key, "completed");
  assert.strictEqual(S.rights(d).start, "2026-01-06"); assert.strictEqual(S.rights(d).end, "2026-04-06");
});

t("cancelled deals carry no contracted money", () => {
  const d = setup(); S.propose(d, terms(), "business"); S.accept(d, "creator"); d.closed = "cancelled";
  assert.strictEqual(S.money(d).contracted, 0); assert.strictEqual(S.status(d).key, "cancelled");
});

t("visibility and acting on behalf follow which parties are on this device", () => {
  S.load(); S.state.deals.length = 0;
  const a = S.newDeal({ creatorName: "C", creatorLocal: true, businessName: "Ext" });
  const b = S.newDeal({ creatorName: "Ext", businessName: "B", businessLocal: true });
  const c = S.newDeal({ creatorName: "C", creatorLocal: true, businessName: "B", businessLocal: true });
  S.state.deals.push(a, b, c);
  assert.deepStrictEqual(S.dealsFor("creator"), [a, c]);
  assert.deepStrictEqual(S.dealsFor("business"), [b, c]);
  assert.ok(S.canAct(a, "business", "creator"), "creator may record an external brand's step");
  assert.ok(!S.canAct(c, "business", "creator"), "but not a step that belongs to the local business workspace");
});

t("unreadable saved data is kept aside, not silently dropped", () => {
  /* Unreadable data only exists under a signed-in account's namespaced key. */
  S.setAccount("test-account");
  localStorage._s = { [S.KEY]: "{not json" };
  S.load();
  assert.ok(S.error.indexOf("could not be read") > -1);
  assert.ok(Object.keys(localStorage._s).some((k) => k.indexOf(".unreadable.") > -1));
});

t("addMonths clamps to month end", () => {
  assert.strictEqual(S.addMonths("2026-01-31", 1), "2026-02-28");
  assert.strictEqual(S.addMonths("2026-11-15", 3), "2027-02-15");
});
console.log(n + " tests passed");
