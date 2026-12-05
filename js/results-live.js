/* Brand-reported results on a signed deal — js/results-live.js (HC-14.06, HC-14.07, HC-14.08)
 *
 * Mounted by js/deal-live.js into the real deal page once the Handshake is signed. The brand (owner, admin or member)
 * imports an aggregate ad report as CSV (the same template as the Report desk: date, creative, channel, spend, impressions,
 * clicks, landing views, conversions, and an optional placement column that says paid or organic). Both sides read the
 * totals with PAID, ORGANIC and NOT STATED kept apart, plus per-channel totals and the rows.
 * Nothing connects to an ad account and nothing is invented: every figure is labelled "reported by the brand, not verified".
 * The CSV is checked here with ReportDesk.parse (js/report-desk.js) and again by the database
 * (20261203113000_deal_results.sql, import_deal_results / deal_results). */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { return root.CH_AUTH && root.CH_AUTH.client; }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to see results."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }
  function errText(e) { return root.CH_errText ? root.CH_errText(e) : (e && e.message) || "That did not work."; }
  function money(minor, cur) {
    var n = Number(minor || 0) / 100;
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: String(cur || "USD").toUpperCase(), maximumFractionDigits: 2 }).format(n); }
    catch (e) { return String(cur || "") + " " + n.toFixed(2); }
  }
  function num(n) { return Number(n || 0).toLocaleString("en-US"); }
  function day(iso) { if (!iso) return ""; var d = new Date(String(iso).slice(0, 10) + "T12:00:00"); return isNaN(d) ? String(iso) : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); }
  function pct(a, b) { return Number(b) > 0 ? (Math.round(Number(a) / Number(b) * 1000) / 10) + "%" : "—"; }
  function per(spend, n, cur) { return Number(n) > 0 ? money(Math.round(Number(spend) / Number(n)), cur) : "—"; }
  var LABEL = { paid: "Paid", organic: "Organic", unknown: "Not stated" };
  var TEMPLATE = "date,asset,channel,spend_usd,impressions,clicks,landing_views,conversions,placement\n2026-11-01,Hook A,TikTok,125.00,10000,420,300,18,paid\n2026-11-01,Hook A,TikTok,0,5200,260,190,9,organic\n";
  var PAGE = 25;

  function totalsTable(t, cur) {
    var order = ["paid", "organic", "unknown"].filter(function (k) { return t[k] && Number(t[k].rows) > 0; });
    if (!order.length) return "";
    return '<div class="ccx-table-wrap"><table class="ccx-table rs-totals" data-rs-totals><caption class="sr-only">Totals by placement</caption><thead><tr><th scope="col">Placement</th><th scope="col">Spend</th><th scope="col">Impressions</th><th scope="col">Clicks</th><th scope="col">Click rate</th><th scope="col">Landing views</th><th scope="col">Conversions</th><th scope="col">Cost per conversion</th></tr></thead><tbody>' +
      order.map(function (k) {
        var x = t[k];
        return '<tr data-rs-placement="' + k + '"><th scope="row">' + esc(LABEL[k]) + "</th><td>" + esc(money(x.spend_minor, cur)) + "</td><td>" + esc(num(x.impressions)) + "</td><td>" + esc(num(x.clicks)) + "</td><td>" + esc(pct(x.clicks, x.impressions)) +
          "</td><td>" + esc(num(x.landing_views)) + "</td><td>" + esc(num(x.conversions)) + "</td><td>" + esc(per(x.spend_minor, x.conversions, cur)) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }
  function rowsTable(rows, cur, all) {
    var shown = all ? rows : rows.slice(0, PAGE);
    return '<div class="ccx-table-wrap"><table class="ccx-table rs-rows" data-rs-rows><thead><tr><th scope="col">Date</th><th scope="col">Creative</th><th scope="col">Channel</th><th scope="col">Placement</th><th scope="col">Spend</th><th scope="col">Impressions</th><th scope="col">Clicks</th><th scope="col">Landing views</th><th scope="col">Conversions</th></tr></thead><tbody>' +
      shown.map(function (r) {
        return "<tr><td>" + esc(day(r.date)) + "</td><td>" + esc(r.asset) + "</td><td>" + esc(r.channel) + "</td><td>" + esc(LABEL[r.placement] || r.placement) + "</td><td>" + esc(money(r.spend_minor, cur)) + "</td><td>" + esc(num(r.impressions)) +
          "</td><td>" + esc(num(r.clicks)) + "</td><td>" + esc(num(r.landing_views)) + "</td><td>" + esc(num(r.conversions)) + "</td></tr>";
      }).join("") + "</tbody></table></div>" + (!all && rows.length > PAGE ? '<p><button type="button" class="ccx-btn small ghost" data-rs-all>Show all ' + esc(rows.length) + " rows</button></p>" : "");
  }

  function draw(el, o, d, showAll) {
    var cur = d.currency, n = Number(d.count || 0);
    var h = '<header class="dr-sec"><h2 id="rsLive"><span class="ch-ico i-network" aria-hidden="true"></span>Results</h2>' +
      "<p>Reported by the brand from its own ads and posts; Creator Hub has not verified these figures and no ad account is connected. Paid and organic results are kept apart so one never inflates the other.</p></header>";
    if (!n) h += '<p class="ccx-muted" data-rs-empty>' + (d.can_write ? "No results yet. Import a CSV report below once the content is live." : "The brand has not shared results for this deal yet.") + "</p>";
    else {
      h += '<p data-rs-source><span class="ccx-pill">Brand-reported, not verified</span> <span class="ccx-muted">' + esc(d.reported_by || "The brand") + " · " + esc(n) + " row" + (n === 1 ? "" : "s") + " · " + esc(day(d.first_date)) + " to " + esc(day(d.last_date)) +
        (d.last_reported_at ? " · last updated " + esc(day(d.last_reported_at)) : "") + "</span></p>";
      h += totalsTable(d.totals || {}, cur);
      if ((d.channels || []).length > 1 || (d.channels || []).some(function (c) { return c.placement !== "unknown"; })) {
        h += '<details class="rs-more"><summary>By channel</summary><ul class="ccx-list" data-rs-channels>' + d.channels.map(function (c) {
          return "<li><b>" + esc(c.channel) + "</b> " + esc(LABEL[c.placement] || c.placement) + " · spend " + esc(money(c.spend_minor, cur)) + " · " + esc(num(c.impressions)) + " impressions · " + esc(num(c.clicks)) + " clicks · " + esc(num(c.conversions)) + " conversions</li>";
        }).join("") + "</ul></details>";
      }
      h += '<details class="rs-more" data-rs-details' + (showAll ? " open" : "") + "><summary>All rows (" + esc(n) + ")</summary>" + rowsTable(d.rows || [], cur, showAll) + "</details>";
    }
    h += '<p class="dr-err" role="alert" data-rs-err></p>';
    if (d.can_write) {
      h += '<details class="rs-new" data-rs-new><summary>Import results (CSV)</summary><form data-rs-form class="dr-fields">' +
        '<p class="ccx-muted">Headers: date, asset, channel, spend_usd, impressions, clicks, landing_views, conversions, and optionally placement (paid or organic). Dates are YYYY-MM-DD, spend is in ' + esc(cur || "the deal currency") + ' with up to two decimals, counts are whole numbers and cannot grow from one stage to the next. <a href="#" data-rs-template download="results-template.csv">Download the template</a>.</p>' +
        '<label>CSV file <input type="file" name="file" accept=".csv,text/csv"></label>' +
        '<label>Or paste the CSV <textarea name="csv" rows="5" spellcheck="false"></textarea></label>' +
        (n ? '<label class="rs-replace"><input type="checkbox" name="replace"> Replace the ' + esc(n) + " rows already recorded</label>" : "") +
        '<div class="dr-row"><button type="submit" class="ccx-btn small">Import</button></div></form></details>';
    }
    el.innerHTML = h;
    var tpl = el.querySelector("[data-rs-template]");
    if (tpl) tpl.setAttribute("href", "data:text/csv;charset=utf-8," + encodeURIComponent(TEMPLATE));
  }

  function load(el, o, showAll) {
    return rpc("deal_results", { target_brief: o.brief, target_creator: o.creator }).then(function (d) {
      el.hidden = false; o.last = d; draw(el, o, d, !!showAll); el.setAttribute("data-rs-ready", String(d.count || 0));
    }, function (e) {
      el.hidden = false;
      el.innerHTML = '<p class="dr-err" role="alert">Results could not be loaded: ' + esc(errText(e)) + ' <button type="button" class="ccx-btn small ghost" data-rs-retry>Try again</button></p>';
      el.setAttribute("data-rs-ready", "error");
    });
  }

  function toServer(rows) {
    return rows.map(function (r) {
      return { date: r.date, asset: r.asset, channel: r.channel, placement: r.placement || "unknown", spend_minor: r.spend, impressions: r.impressions, clicks: r.clicks, landing_views: r.landing, conversions: r.conversion };
    });
  }

  function mount(el, o) {
    if (!el || !o || !o.brief || !o.creator) return;
    el.setAttribute("aria-labelledby", "rsLive");
    function fail(m) { var t = el.querySelector("[data-rs-err]"); if (t) t.textContent = m; }
    el.addEventListener("click", function (ev) {
      var t = ev.target.closest && ev.target.closest("button, a"); if (!t) return;
      if (t.matches("[data-rs-retry]")) load(el, o);
      else if (t.matches("[data-rs-all]")) load(el, o, true);
    });
    el.addEventListener("submit", function (ev) {
      var f = ev.target; if (!f.matches || !f.matches("[data-rs-form]")) return;
      ev.preventDefault(); fail("");
      var file = f.elements.file && f.elements.file.files && f.elements.file.files[0];
      function run(text) {
        var rows;
        try {
          if (!root.ReportDesk) throw new Error("The CSV reader did not load. Reload the page to try again.");
          rows = root.ReportDesk.parse(text);
        } catch (e) { fail(e.message); return; }
        var replace = !!(f.elements.replace && f.elements.replace.checked);
        var btns = f.querySelectorAll("button"); btns.forEach(function (b) { b.disabled = true; });
        rpc("import_deal_results", { target_brief: o.brief, target_creator: o.creator, result_rows: toServer(rows), replace_existing: replace }).then(function () { return load(el, o); },
          function (e) { btns.forEach(function (b) { b.disabled = false; }); fail(errText(e)); });
      }
      if (file) {
        if (file.size > 350000) { fail("The CSV must be smaller than 350 KB."); return; }
        var rd = new root.FileReader(); rd.onload = function () { run(String(rd.result || "")); }; rd.onerror = function () { fail("That file could not be read."); }; rd.readAsText(file);
      } else run(f.elements.csv.value);
    });
    load(el, o);
  }

  root.ResultsLive = { mount: mount };
})(typeof window !== "undefined" ? window : globalThis);
