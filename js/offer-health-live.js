/* Offer health check inside the Digital Handshake (research idea B1).
 * While terms are drafted (send, counter and amendment forms on the deal page) and when an open offer is reviewed, flag
 * the clauses people most often dispute, in plain language: very long or perpetual paid usage, AI and likeness rights,
 * no real revision cap, long payment terms, missing cancellation terms, exclusivity wider than the work, and
 * whitelisting that does not match the usage. Each flag says why it matters, links to "Reading an offer" in Help and,
 * where there is one, offers a safer preset that fills the form field. Flags inform; they never block sending or
 * accepting. Both sides see the same checks. Rules run in the browser on the terms already on screen; nothing is stored.
 * Signed out (the demo) the review panel does not run; the drafting panel works on any terms form. */
(function (root) {
  "use strict";
  // Feature switch (js/auth-config.js CH_FEATURES): false turns this feature off everywhere.
  if (root.CH_FEATURES && root.CH_FEATURES.offer_health === false) return;
  var HELP = "help.html#reading-an-offer";
  var SAFE_CANCEL = "Either side may cancel in writing before production starts; after that, agreed work to date is paid.";
  var PERPETUAL = /perpetu|in perpetuity|forever|irrevocabl|unlimited (usage|use|rights)|all media|any media|buy-?out|full (ownership|rights)|transfer of (copyright|ownership)/i;
  var UNLIMITED_REV = /unlimited (revisions|edits|changes|rounds)|as many (revisions|edits|changes|rounds)|until (the brand is |we are |client is )?(happy|satisfied)/i;
  var WIDE_EXCL = /any (other )?brand|all brands|any competitor|all competitors|entire (industry|category)|whole (industry|category)|worldwide|no other (brand|work|sponsor)/i;
  var NO_CANCEL = /^(none|n\/?a|no|not applicable|-+|no cancell?ations?( allowed)?\.?)$/i;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function num(v) { var n = parseInt(v, 10); return isFinite(n) ? n : null; }

  /* terms: the agreement_versions shape (amount_minor, payment_due_days, revision_allowance, usage, paid_usage_days,
   * whitelisting, ai_and_likeness, exclusivity, exclusivity_days, category, cancellation_terms, deliverables).
   * Returns [{ key, level: "high"|"watch", title, why, preset: { field: value } | null, presetLabel }]. */
  function check(t) {
    t = t || {};
    var out = [], usage = t.usage || "organic", paid = usage !== "organic", pd = num(t.paid_usage_days), due = num(t.payment_due_days),
      rev = num(t.revision_allowance), xd = num(t.exclusivity_days), text = [t.deliverables, t.exclusivity, t.cancellation_terms, t.dispute_procedure].join(" \n ");
    function add(key, level, title, why, preset, label) { out.push({ key: key, level: level, title: title, why: why, preset: preset || null, presetLabel: label || "" }); }

    if (PERPETUAL.test(text)) add("perpetual", "high", "Wording suggests perpetual or unlimited usage",
      "Usage here is licensed for a set window. Words like \u201cperpetual\u201d, \u201cbuyout\u201d or \u201cunlimited usage\u201d in the free text can be read as rights that never end. If that is the intent, price it as a buyout and say so plainly; otherwise remove the wording.", null);
    if (paid && pd != null && pd > 365) add("usage_long", pd >= 730 ? "high" : "watch", "Paid usage for " + pd + " days",
      "More than a year of paid ads is close to perpetual for most creators, and it is usually priced as a buyout. A 90-day window, renewed at the agreed price if the ads work, is the common starting point.", { paidDays: "90" }, "Use 90 days");
    if (t.ai_and_likeness === "permitted") add("likeness", "high", "AI and likeness use is permitted",
      "This lets the brand use the creator\u2019s face, voice or likeness with AI tools, for example to make new videos the creator never filmed. Creators flag this more than any other clause. Leave it off unless both sides have agreed exactly what is allowed.", { ai: "not_permitted" }, "Set to not permitted");
    if (UNLIMITED_REV.test(text)) add("revisions_unlimited", "high", "Wording suggests unlimited revisions",
      "Revisions are counted in these terms. Phrases like \u201cunlimited revisions\u201d or \u201cuntil the brand is happy\u201d leave no cap. Agree a number and price extra rounds as add-ons.", null);
    else if (rev != null && rev >= 5) add("revisions_many", "watch", rev + " revisions included",
      "Five or more included rounds is far above the usual one or two, and each round costs filming and editing time. Consider two, with extra rounds priced as add-ons.", { revisions: "2" }, "Use 2 revisions");
    if (due != null && due > 30) add("payment_long", due > 60 ? "high" : "watch", "Payment due " + due + " days after the invoice",
      "Most creators ask for payment within 15 to 30 days. Long terms leave the creator carrying the cost of the work; if the brand needs longer, a deposit up front is common.", { dueDays: "30" }, "Use 30 days");
    var cancel = String(t.cancellation_terms || "").trim();
    if (cancel.length < 15 || NO_CANCEL.test(cancel)) add("no_cancellation", "high", "No real cancellation terms",
      "Without them, nobody knows what happens if the brand pulls out mid-production or the creator cannot deliver. A short clause saying work done to date is paid (a kill fee) protects both sides.", { cancellation: SAFE_CANCEL }, "Use the standard clause");
    if (WIDE_EXCL.test(String(t.exclusivity || ""))) add("excl_wide", "high", "Exclusivity reaches beyond this product",
      "Exclusivity that covers \u201cany brand\u201d, a whole industry or the world stops the creator taking other paid work. Limit it to the product category and a set number of days, and price it (often +25%).", null);
    if (xd != null && xd > 90) add("excl_long", "watch", "Category exclusivity for " + xd + " days",
      "More than 90 days out of a category is a lot of lost work for a creator. 30 days is common; longer is usually priced on top.", { exclDays: "30" }, "Use 30 days");
    if (t.whitelisting === "permitted" && !paid) add("whitelist_mismatch", "watch", "Whitelisting is permitted, but usage is organic only",
      "Whitelisting means running paid ads from the creator\u2019s account. With organic-only usage that is a contradiction; pick paid usage with a window, or turn whitelisting off.", { whitelisting: "not_permitted" }, "Turn whitelisting off");
    return out;
  }

  function panel(flags, mode) {
    var high = flags.filter(function (f) { return f.level === "high"; }).length;
    var h = '<div class="oh-panel" data-oh-panel="' + mode + '" data-oh-count="' + flags.length + '" role="status" aria-live="polite">';
    if (!flags.length) return h + '<p class="oh-clear" data-oh-clear><b>Offer health:</b> nothing we usually see disputed. Still read every term before ' + (mode === "draft" ? "sending" : "accepting") + '. <a href="' + HELP + '">Reading an offer</a></p></div>';
    h += '<p class="oh-head"><b>Offer health:</b> ' + flags.length + " thing" + (flags.length === 1 ? "" : "s") + " people often dispute" + (high ? " (" + high + " worth a close look)" : "") +
      '. These are pointers, not legal advice, and they never block ' + (mode === "draft" ? "sending" : "accepting") + '. <a href="' + HELP + '">Reading an offer</a></p><ul class="oh-list">';
    flags.forEach(function (f) {
      h += '<li class="oh-flag oh-' + f.level + '" data-oh-flag="' + esc(f.key) + '"><span class="oh-tag">' + (f.level === "high" ? "Look closely" : "Worth checking") + "</span> <b>" + esc(f.title) + "</b>" +
        '<details><summary>Why it matters</summary><p>' + esc(f.why) + "</p></details>" +
        (mode === "draft" && f.preset ? '<button type="button" class="ccx-btn small ghost" data-oh-preset="' + esc(f.key) + '">' + esc(f.presetLabel) + "</button>" : "") + "</li>";
    });
    return h + "</ul></div>";
  }

  /* Drafting: read the form the same way deal-live.js does. */
  function formTerms(f) {
    var g = function (n) { var el = f.elements[n]; return el ? String(el.value || "").trim() : ""; };
    return { payment_due_days: g("dueDays"), revision_allowance: g("revisions"), usage: g("usage"), paid_usage_days: g("paidDays"), whitelisting: g("whitelisting"),
      ai_and_likeness: g("ai"), exclusivity: g("exclusivity"), exclusivity_days: g("exclDays"), category: g("category"), cancellation_terms: g("cancellation"),
      deliverables: g("deliverables"), dispute_procedure: g("disputes") };
  }
  function termsForms() { return Array.prototype.filter.call(document.querySelectorAll("form[data-live-form]"), function (f) { return f.elements.cancellation && f.elements.dueDays; }); }
  function refresh(f) {
    var flags = check(formTerms(f)), old = f.querySelector(":scope > [data-oh-panel]"), html = panel(flags, "draft");
    f.__ohFlags = flags;
    if (old && old.outerHTML === html) return;
    var openKeys = old ? Array.prototype.map.call(old.querySelectorAll("details[open]"), function (d) { return d.parentNode.getAttribute("data-oh-flag"); }) : [];
    if (old) old.outerHTML = html;
    else { var row = f.querySelector(":scope > .dr-row:last-of-type"); if (row) row.insertAdjacentHTML("beforebegin", html); else f.insertAdjacentHTML("beforeend", html); }
    openKeys.forEach(function (k) { var d = f.querySelector('[data-oh-flag="' + k + '"] details'); if (d) d.open = true; });
  }
  function mountForms() { termsForms().forEach(function (f) { if (!f.querySelector(":scope > [data-oh-panel]")) refresh(f); }); }

  /* Reviewing: open offers on the deal page, from the stored versions. */
  var S = { versions: {}, busy: {} };
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function dealIds() { var m = /^#\/deal-room\/live\/([0-9a-f-]{36})\/([0-9a-f-]{36})/i.exec(location.hash || ""); return m ? [decodeURIComponent(m[1]), decodeURIComponent(m[2])] : null; }
  function mountReview() {
    var ids = dealIds(), c = client(); if (!ids || !c) return;
    var arts = Array.prototype.filter.call(document.querySelectorAll('[data-live-ready="deal"] article[data-version][data-status="pending"], [data-live-ready="deal"] article[data-version][data-status="partially_accepted"]'),
      function (a) { return !a.querySelector("[data-oh-panel]"); });
    if (!arts.length) return;
    var key = ids.join("/"), list = S.versions[key];
    if (!list) {
      if (S.busy[key]) return; S.busy[key] = 1;
      c.from("agreement_versions").select("*").eq("brief_id", ids[0]).eq("creator_id", ids[1]).then(function (r) { delete S.busy[key]; if (!r.error) { S.versions[key] = r.data || []; mountReview(); } }, function () { delete S.busy[key]; });
      return;
    }
    arts.forEach(function (a) {
      var v = list.filter(function (x) { return String(x.version) === a.getAttribute("data-version"); })[0];
      if (!v) { if (!S.versions[key + ":again"]) { S.versions[key + ":again"] = 1; delete S.versions[key]; soon(); } return; }
      var tbl = a.querySelector("table"), html = panel(check(v), "review");
      if (tbl) tbl.insertAdjacentHTML("afterend", html); else a.insertAdjacentHTML("beforeend", html);
    });
  }

  function mount() { try { mountForms(); mountReview(); } catch (e) { /* never break the page */ } }
  var t = 0;
  function soon() { if (t) return; t = setTimeout(function () { t = 0; mount(); }, 60); }
  function onEdit(ev) { var f = ev.target && ev.target.form; if (f && f.elements.cancellation && f.elements.dueDays) refresh(f); }
  document.addEventListener("input", onEdit);
  document.addEventListener("change", onEdit);
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-oh-preset]"); if (!b) return;
    var f = b.closest("form"), flag = (f.__ohFlags || []).filter(function (x) { return x.key === b.getAttribute("data-oh-preset"); })[0];
    if (!flag || !flag.preset) return;
    Object.keys(flag.preset).forEach(function (n) { var el = f.elements[n]; if (el) { el.value = flag.preset[n]; el.dispatchEvent(new Event("change", { bubbles: true })); } });
    refresh(f);
  });
  root.addEventListener("hashchange", function () { S.versions = {}; soon(); });
  if (typeof MutationObserver !== "undefined") new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  root.CH_OFFER_HEALTH = { check: check };
  soon();
})(window);
