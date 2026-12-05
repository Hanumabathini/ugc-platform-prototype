/* Basic analytics from the shared database (HC-14), for signed-in accounts.
 *
 * window.AnalyticsLive.mount(el) renders "Your numbers" into el from my_analytics()
 * (20261203074000_basic_analytics.sql): money per currency, confirmed payments by month, per-deal
 * figures, the application / invitation funnel, delivery completion and the next 30 days.
 * Everything comes from records both sides keep in Creator Hub. No sample data is ever mixed in,
 * and payments are what the parties recorded: the business pays the creator directly. */
(function (root) {
  "use strict";
  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function money(minor, cur) {
    var n = Number(minor || 0) / 100;
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: String(cur || "USD").toUpperCase(), maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); }
    catch (e) { return String(cur || "") + " " + n.toFixed(2); }
  }
  function day(iso) {
    if (!iso) return "";
    var d = new Date(String(iso).slice(0, 10) + "T12:00:00");
    return isNaN(d) ? String(iso) : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
  }
  function monthLabel(ym) { var d = new Date(ym + "-15T12:00:00"); return isNaN(d) ? ym : d.toLocaleDateString(undefined, { month: "short", year: "numeric" }); }
  function pct(v) { return v == null ? "—" : esc(v) + "%"; }
  var DELIVERY = { approved: "Approved", in_review: "In review", changes_requested: "Changes requested", not_submitted: "Not submitted yet" };
  var KIND = { deadline: "Deadline", payment: "Payment", licence: "Licence" };
  function dealHref(b, c) { return "#/deal-room/live/" + encodeURIComponent(b) + "/" + encodeURIComponent(c); }

  function last6() {
    var out = [], d = new Date(); d.setDate(1);
    for (var i = 5; i >= 0; i--) { var x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0")); }
    return out;
  }
  var CLOSED = { completed: "Completed", cancelled: "Cancelled" };
  function csv(a) {
    var rows = [["Deal", a.side === "creator" ? "Brand" : "Creator", "Currency", "Agreed", "Confirmed paid", "Outstanding", "Waived by cancellation", "Delivery", "Closed"]];
    (a.deals || []).forEach(function (d) { rows.push([d.title, d.counterparty, d.currency, (d.agreed / 100).toFixed(2), (d.confirmed / 100).toFixed(2), (d.outstanding / 100).toFixed(2), (Number(d.waived || 0) / 100).toFixed(2), DELIVERY[d.delivery] || d.delivery, CLOSED[d.closed] || ""]); });
    return rows.map(function (r) { return r.map(function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) || /^[=+\-@]/.test(v) ? '"' + v.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : v; }).join(","); }).join("\n");
  }


  /* HC-14.10 chart filters: currency, months, delivery and payment state. They narrow the money tiles, the monthly chart,
     the per-deal table and the CSV (what you see is what you download); funnel, completion and upcoming stay whole. */
  var PAY = { owing: "Still to pay", paid: "Paid in full", closed: "Closed early" };
  function owes(creator) { return creator ? "Still to be paid" : "Still to pay"; }
  function applyFilters(a, st) {
    var cur = st.cur || "";
    var b = Object.assign({}, a, { _period: st.period === 3 ? 3 : 6, _dealsTotal: (a.deals || []).length });
    b.money = (a.money || []).filter(function (m) { return !cur || m.currency === cur; });
    b.months = (a.months || []).filter(function (m) { return !cur || m.currency === cur; });
    b.deals = (a.deals || []).filter(function (d) {
      if (cur && d.currency !== cur) return false;
      if (st.delivery && d.delivery !== st.delivery) return false;
      if (st.pay === "owing" && !(+d.outstanding > 0)) return false;
      if (st.pay === "paid" && !(+d.outstanding === 0 && +d.agreed > 0 && !d.closed)) return false;
      if (st.pay === "closed" && !d.closed) return false;
      return true;
    });
    return b;
  }
  function sel(name, label, options, cur) {
    return '<label class="an-f">' + esc(label) + ' <select name="' + name + '" data-an-f="' + name + '">' + options.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label>";
  }
  function filterBar(a, st) {
    var cs = {}; (a.money || []).forEach(function (m) { cs[m.currency] = 1; }); cs = Object.keys(cs).sort();
    if (!(a.deals || []).length && !(a.money || []).length) return "";
    var creator = a.side === "creator";
    var PAYL = { owing: owes(creator), paid: PAY.paid, closed: PAY.closed };
    return '<div class="an-filters" data-an-filters role="group" aria-label="Filter your numbers">' +
      (cs.length > 1 ? sel("cur", "Currency", [["", "All currencies"]].concat(cs.map(function (c) { return [c, c]; })), st.cur || "") : "") +
      sel("period", "Months", [["6", "Last 6 months"], ["3", "Last 3 months"]], st.period === 3 ? "3" : "6") +
      sel("delivery", "Delivery", [["", "Any"]].concat(Object.keys(DELIVERY).map(function (k) { return [k, DELIVERY[k]]; })), st.delivery || "") +
      sel("pay", "Payment", [["", "Any"]].concat(Object.keys(PAYL).map(function (k) { return [k, PAYL[k]]; })), st.pay || "") +
      ' <button type="button" class="btn small ghost" data-an-reset' + (st.cur || st.delivery || st.pay || st.period === 3 ? "" : " hidden") + '>Clear filters</button>' +
      '<span class="ccx-muted an-fine">Filters change the money tiles, the monthly chart, the per-deal table and the CSV.</span></div>';
  }

  function html(a, bar) {
    var creator = a.side === "creator";
    var h = '<header class="dr-sec"><h2 id="anTitle">' + (creator ? "Your earnings and deals" : "Your spend and hiring") + "</h2>" +
      "<p>From the deals, payments and approvals recorded in Creator Hub for this account. No sample data. Payments are what both sides recorded; the business pays the creator directly.</p></header>";
    h += bar || "";
    // money
    var L = creator ? ["Agreed", "Confirmed received", "Reported, waiting for your confirmation", "Disputed", "Still to be paid"]
      : ["Committed", "Confirmed paid", "Reported, waiting for the creator", "Disputed", "Still to pay"];
    if (!(a.money || []).length) h += '<p class="ccx-muted" data-an-empty="money">No signed deals yet, so nothing is owed or paid.</p>';
    (a.money || []).forEach(function (m) {
      h += '<div class="an-tiles" data-an-money="' + esc(m.currency) + '">' +
        [[L[0], m.agreed, "agreed"], [L[1], m.confirmed, "confirmed"], [L[2], m.awaiting, "awaiting"], [L[3], m.disputed, "disputed"], [L[4], m.outstanding, "outstanding"]].map(function (t) {
          return '<div class="an-tile" data-an="' + t[2] + '"><span class="k">' + esc(t[0]) + '</span><span class="v">' + esc(money(t[1], m.currency)) + "</span>" +
            (t[2] === "outstanding" && +m.overdue > 0 ? '<span class="an-warn" data-an="overdue">' + esc(money(m.overdue, m.currency)) + " overdue</span>" : "") + "</div>";
        }).join("") + (+m.waived > 0 ? '<div class="an-tile" data-an="waived"><span class="k">Waived by cancellation</span><span class="v">' + esc(money(m.waived, m.currency)) + "</span></div>" : "") + "</div>";
    });
    // months
    var months = last6().slice(-(a._period === 3 ? 3 : 6)), byM = {}, cur = ((a.money || [])[0] || {}).currency;
    (a.months || []).forEach(function (x) { if (x.currency === cur) byM[x.month] = +x.confirmed; });
    if (cur) {
      var max = Math.max.apply(null, months.map(function (m) { return byM[m] || 0; }).concat([1]));
      h += '<h3 class="an-h3">' + (creator ? "Confirmed payments received" : "Confirmed payments made") + " by month (" + esc(cur) + ')</h3><table class="an-months" data-an-months><thead><tr><th scope="col">Month</th><th scope="col">Confirmed</th><th scope="col"><span class="sr-only">Share</span></th></tr></thead><tbody>' +
        months.map(function (m) { var v = byM[m] || 0; return '<tr><th scope="row">' + esc(monthLabel(m)) + "</th><td>" + esc(money(v, cur)) + '</td><td><span class="an-bar" style="width:' + Math.round(100 * v / max) + '%"></span></td></tr>'; }).join("") + "</tbody></table>";
    }
    // funnel + completion
    var f = a.funnel || {}, c = a.completion || {};
    var fun = creator
      ? [["Applications sent", f.applications], ["Invitations received", f.invitations], ["Invitations accepted", f.invitations_accepted], ["In negotiation", f.in_negotiation], ["Signed deals", f.signed], ["Applications that became deals", pct(f.application_to_signed_pct)], ["Invitations that became deals", pct(f.invitation_to_signed_pct)]]
      : [["Open briefs", f.open_briefs], ["Applications received", f.applications], ["Invitations sent", f.invitations], ["In negotiation", f.in_negotiation], ["Signed deals", f.signed], ["Applications that became deals", pct(f.application_to_signed_pct)], ["Invitations that became deals", pct(f.invitation_to_signed_pct)]];
    h += '<div class="an-cols"><div><h3 class="an-h3">' + (creator ? "From application to deal" : "From brief to hire") + '</h3><dl class="an-dl" data-an-funnel>' +
      fun.map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + (typeof r[1] === "string" ? r[1] : esc(r[1] == null ? 0 : r[1])) + "</dd></div>"; }).join("") + "</dl></div>" +
      '<div><h3 class="an-h3">Signed deals by delivery</h3><dl class="an-dl" data-an-completion>' +
      [["Signed", c.signed], ["Delivery approved", c.approved], ["In review", c.in_review], ["Changes requested", c.changes_requested], ["Not submitted yet", c.not_submitted], ["Paid in full", c.paid_in_full]]
        .map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1] || 0) + "</dd></div>"; }).join("") + "</dl></div></div>";
    // upcoming
    h += '<h3 class="an-h3">Next 30 days and overdue</h3>' + ((a.upcoming || []).length ? '<ul class="ccx-list" data-an-upcoming>' + a.upcoming.map(function (u) {
      return '<li data-an-kind="' + esc(u.kind) + '"><b>' + esc(day(u.on_date)) + "</b> · " + esc(KIND[u.kind] || u.kind) + ' · <a href="' + dealHref(u.brief_id, u.creator_id) + '">' + esc(u.title) + "</a>" +
        ' <span class="ccx-muted">' + esc(u.counterparty) + " · " + esc(u.detail) + "</span></li>";
    }).join("") + "</ul>" : '<p class="ccx-muted" data-an-empty="upcoming">Nothing due in the next 30 days.</p>');
    // per deal
    var anyWaived = (a.deals || []).some(function (d) { return +d.waived > 0; });
    if ((a.deals || []).length) {
      h += '<h3 class="an-h3">Per deal</h3><div class="an-scroll"><table class="an-deals" data-an-deals><thead><tr><th scope="col">Deal</th><th scope="col">' + (creator ? "Brand" : "Creator") +
        '</th><th scope="col">Agreed</th><th scope="col">Confirmed</th><th scope="col">Outstanding</th>' + (anyWaived ? '<th scope="col">Waived</th>' : "") + '<th scope="col">Delivery</th></tr></thead><tbody>' +
        a.deals.map(function (d) {
          return '<tr><th scope="row"><a href="' + dealHref(d.brief_id, d.creator_id) + '">' + esc(d.title) + "</a></th><td>" + esc(d.counterparty) + "</td><td>" + esc(money(d.agreed, d.currency)) +
            "</td><td>" + esc(money(d.confirmed, d.currency)) + "</td><td>" + esc(money(d.outstanding, d.currency)) + "</td>" + (anyWaived ? "<td>" + esc(money(d.waived || 0, d.currency)) + "</td>" : "") + "<td>" + esc(DELIVERY[d.delivery] || d.delivery) + (d.closed ? " · " + esc(CLOSED[d.closed] || d.closed) : "") + "</td></tr>";
        }).join("") + '</tbody></table></div><p><button type="button" class="btn small ghost" data-an-csv>Download per-deal CSV</button></p>';
    } else if (a._dealsTotal) h += '<h3 class="an-h3">Per deal</h3><p class="ccx-muted" data-an-empty="deals">No deals match these filters.</p>';
    h += '<p class="ccx-muted an-fine">Updated ' + esc(new Date(a.generated_at || Date.now()).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })) + ". Performance results (views, sales) are not tracked here.</p>";
    return h;
  }

  function mount(el) {
    if (!el) return Promise.resolve();
    var c = client();
    if (!c) { el.innerHTML = ""; el.hidden = true; return Promise.resolve(); }
    el.setAttribute("aria-busy", "true");
    el.innerHTML = '<p class="dr-skel">Loading your numbers…</p>';
    return c.rpc("my_analytics").then(function (r) {
      el.removeAttribute("aria-busy");
      if (r.error || !r.data || !r.data.side) { el.innerHTML = '<p class="dr-err" data-an-error>Your numbers could not be loaded: ' + esc(r.error ? (root.CH_errText ? root.CH_errText(r.error) : r.error.message) : "no data") + "</p>"; return; }
      var A = el._an = { data: r.data, st: { cur: "", period: 6, delivery: "", pay: "" }, shown: r.data };
      A.draw = function (focusName) {
        A.shown = applyFilters(A.data, A.st);
        el.innerHTML = html(A.shown, filterBar(A.data, A.st));
        el.setAttribute("data-an-ready", A.data.side);
        if (focusName) { var f = el.querySelector('[data-an-f="' + focusName + '"]'); if (f) f.focus(); }
      };
      A.draw();
      if (!el._anBound) {
        el._anBound = true;
        el.addEventListener("change", function (ev) {
          var f = ev.target && ev.target.getAttribute && ev.target.getAttribute("data-an-f"); if (!f || !el._an) return;
          el._an.st[f] = f === "period" ? parseInt(ev.target.value, 10) : ev.target.value; el._an.draw(f);
        });
        el.addEventListener("click", function (ev) {
          var t = ev.target.closest && ev.target.closest("[data-an-reset],[data-an-csv]"); if (!t || !el._an) return;
          if (t.hasAttribute("data-an-reset")) { el._an.st = { cur: "", period: 6, delivery: "", pay: "" }; el._an.draw("period"); return; }
          var blob = new Blob([csv(el._an.shown)], { type: "text/csv" }), a = document.createElement("a");
          a.href = URL.createObjectURL(blob); a.download = "creator-hub-deals-" + new Date().toISOString().slice(0, 10) + ".csv";
          document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
        });
      }
    }, function (e) { el.removeAttribute("aria-busy"); el.innerHTML = '<p class="dr-err" data-an-error>Your numbers could not be loaded: ' + esc(root.CH_errText ? root.CH_errText(e) : e && e.message) + "</p>"; });
  }
  if (typeof document !== "undefined") document.addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("[data-an-jump]"); if (!b) return;
    var t = document.querySelector("[data-analytics-live]"); if (!t) return;
    t.scrollIntoView({ block: "start" }); var h = t.querySelector("h2"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
  });
  root.AnalyticsLive = { mount: mount, _csv: csv, _html: html, _apply: applyFilters, _bar: filterBar };
})(typeof window !== "undefined" ? window : this);
