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
  localStorage._s = { [S.KEY]: "{not json" };
  S.load();
  assert.ok(S.error.indexOf("could not be read") > -1);
  assert.ok(Object.keys(localStorage._s).some((k) => k.indexOf(".unreadable.") > -1));
});

t("addMonths clamps to month end", () => {
  assert.strictEqual(S.addMonths("2026-01-31", 1), "2026-02-28");
  assert.strictEqual(S.addMonths("2026-11-15", 3), "2027-02-15");
});

t("workroom milestones require an accepted agreement and a valid owner and date", () => {
  const d=setup(); const v={title:"Script",owner:"creator",due:"2098-12-20"};
  assert.notStrictEqual(S.addMilestone(d,"creator",v),"");
  S.propose(d,terms(),"business"); S.accept(d,"creator");
  assert.notStrictEqual(S.addMilestone(d,"creator",{...v,due:"2098-02-30"}),"");
  assert.notStrictEqual(S.addMilestone(d,"creator",{...v,due:"2099-01-02"}),"");
  assert.notStrictEqual(S.addMilestone(d,"creator",{...v,owner:"unknown"}),"");
  assert.strictEqual(S.addMilestone(d,"creator",v),"");
  assert.strictEqual(S.milestones(d).length,1);
});
t("both desks see the same timeline; owners and prerequisites are enforced", () => {
  const d=setup(); S.propose(d,terms(),"business"); S.accept(d,"creator");
  assert.strictEqual(S.addMilestone(d,"business",{title:"Ship",owner:"business",due:"2098-12-18"}),"");
  const a=S.milestones(d)[0];
  assert.strictEqual(S.addMilestone(d,"creator",{title:"Film",owner:"creator",due:"2098-12-21",dep:a.id}),"");
  const b=S.milestones(d)[1];
  assert.notStrictEqual(S.updateMilestone(d,"creator",a.id,"complete"),"");
  assert.notStrictEqual(S.updateMilestone(d,"creator",b.id,"complete"),"");
  assert.strictEqual(S.updateMilestone(d,"business",a.id,"block","Carrier delayed"),"");
  assert.strictEqual(a.blockedReason,"Carrier delayed");
  assert.strictEqual(S.updateMilestone(d,"business",a.id,"complete"),"");
  assert.strictEqual(S.updateMilestone(d,"creator",b.id,"complete"),"");
  assert.ok(b.completedAt); assert.strictEqual(a.blockedReason,"");
  assert.notStrictEqual(S.updateMilestone(d,"creator",b.id,"complete"),"");
  assert.strictEqual(S.dealsFor("creator").find(x=>x.id===d.id),S.dealsFor("business").find(x=>x.id===d.id));
  assert.ok(S.save()); S.load(); assert.ok(S.milestones(S.state.deals.find(x=>x.id===d.id))[1].completedAt);
});
t("review comments are version-specific and require independent resolution", () => {
  const d=setup(); S.propose(d,terms(),"business"); S.accept(d,"creator");
  d.drafts.push({n:1,status:"pending",submittedOn:"2026-12-01"});
  assert.notStrictEqual(S.addReviewNote(d,"creator",1,"00:03","Hook"),"");
  assert.notStrictEqual(S.addReviewNote(d,"business",1,"00:99","Hook"),"");
  assert.strictEqual(S.addReviewNote(d,"business",1,"00:03","Improve hook"),"");
  const note=S.reviewNotes(d.drafts[0])[0];
  assert.notStrictEqual(S.updateReviewNote(d,"business",1,note.id),"");
  assert.strictEqual(S.updateReviewNote(d,"creator",1,note.id),"");
  assert.ok(note.addressedAt); assert.strictEqual(note.resolvedAt,"");
  assert.strictEqual(S.updateReviewNote(d,"business",1,note.id),"");
  assert.ok(note.resolvedAt); assert.strictEqual(d.drafts[0].status,"pending");
  d.drafts[0].status="changes";d.drafts.push({n:2,status:"pending",submittedOn:"2026-12-02"});
  assert.notStrictEqual(S.addReviewNote(d,"business",1,"00:04","Old draft"),"");
  assert.strictEqual(S.reviewNotes(d.drafts[1]).length,0);
  d.closed="cancelled";
  assert.notStrictEqual(S.addReviewNote(d,"business",2,"00:04","Closed"),"");
});


t("milestones can start, block, and resume without losing the original start time", () => {
  const d=setup(); S.propose(d,terms(),"business"); S.accept(d,"creator");
  assert.strictEqual(S.addMilestone(d,"creator",{title:"Film",owner:"creator",due:"2098-12-20"}),"");
  const m=S.milestones(d)[0];
  assert.notStrictEqual(S.updateMilestone(d,"business",m.id,"start"),"");
  assert.strictEqual(S.updateMilestone(d,"creator",m.id,"start"),"");
  const started=m.startedAt; assert.ok(started);
  assert.notStrictEqual(S.updateMilestone(d,"creator",m.id,"start"),"");
  assert.strictEqual(S.updateMilestone(d,"creator",m.id,"block","Product delayed"),"");
  assert.strictEqual(S.updateMilestone(d,"creator",m.id,"start"),"");
  assert.strictEqual(m.startedAt,started); assert.strictEqual(m.blockedReason,"");
});
t("final approval cannot silently bypass unresolved time-coded feedback", () => {
  const d=setup(); S.propose(d,terms(),"business"); S.accept(d,"creator");
  d.drafts.push({n:1,status:"pending"});
  assert.strictEqual(S.addReviewNote(d,"business",1,"00:03","Improve hook"),"");
  assert.notStrictEqual(S.approvalProblem(d),"");
  const n=S.reviewNotes(d.drafts[0])[0];
  S.updateReviewNote(d,"creator",1,n.id);
  assert.notStrictEqual(S.approvalProblem(d),"");
  S.updateReviewNote(d,"business",1,n.id);
  assert.strictEqual(S.approvalProblem(d),"");
});
t("collaboration reviews require confirmed completion, are single submission and reveal after both", () => {
  const d=setup(); S.propose(d,terms(),"business"); S.accept(d,"creator");
  assert.notStrictEqual(S.submitCollaborationReview(d,"creator",{score:5,body:"Good"}),"");
  d.drafts.push({n:1,status:"approved",decidedOn:"2026-12-01"});
  d.invoices.push({amountCents:60000,reportedOn:"2026-12-01",confirmedOn:""});
  assert.notStrictEqual(S.submitCollaborationReview(d,"creator",{score:5,body:"Good"}),"");
  d.invoices[0].confirmedOn="2026-12-02";
  assert.notStrictEqual(S.submitCollaborationReview(d,"creator",{score:6,body:"Bad score"}),"");
  assert.strictEqual(S.submitCollaborationReview(d,"creator",{score:5,body:"Clear brief"}),"");
  assert.strictEqual(S.visibleCollaborationReviews(d,"business").length,0);
  assert.strictEqual(S.visibleCollaborationReviews(d,"creator").length,1);
  assert.notStrictEqual(S.submitCollaborationReview(d,"creator",{score:4,body:"Duplicate"}),"");
  assert.strictEqual(S.submitCollaborationReview(d,"business",{score:4,body:"Good work"}),"");
  assert.strictEqual(S.visibleCollaborationReviews(d,"creator").length,2);
  assert.strictEqual(S.visibleCollaborationReviews(d,"business").length,2);
  assert.ok(S.save()); S.load(); assert.strictEqual(S.visibleCollaborationReviews(S.state.deals.find(x=>x.id===d.id),"creator").length,2);
});

console.log(n + " tests passed");
