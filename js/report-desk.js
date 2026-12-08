/* CreatorsHire Deal Room: results report parser (ported from the Deal Room Studio
   prototype's report-model.js). A business imports an aggregate ad report as CSV;
   nothing connects to an ad account and no figures are invented. Counts are whole
   numbers, spend is held in integer cents, and the funnel can never grow between
   stages (impressions >= clicks >= landing views >= conversions). */
(function (root) {
  "use strict";
  var H = ["date", "asset", "channel", "spend_usd", "impressions", "clicks", "landing_views", "conversions"];

  function cells(line) {
    var arr = [], col = "", state = "empty";
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (state === "quoted") { if (c === '"') { if (line[i + 1] === '"') { col += '"'; i++; } else state = "closed"; } else col += c; continue; }
      if (c === ",") { arr.push(col.trim()); col = ""; state = "empty"; continue; }
      if (c === '"' && state === "empty") { state = "quoted"; continue; }
      if (c === '"' || (state === "closed" && !/\s/.test(c))) throw new Error("The CSV has invalid quoting.");
      if (state !== "closed") { col += c; state = "plain"; }
    }
    if (state === "quoted") throw new Error("Quoted values must end on the same row.");
    arr.push(col.trim());
    return arr;
  }

  function validDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s; }

  function parse(text) {
    if (typeof text !== "string" || text.length > 350000) throw new Error("The CSV must be smaller than 350 KB.");
    var lines = text.replace(/^﻿/, "").split(/\r?\n/).filter(function (v) { return v.trim(); });
    if (lines.length < 2 || lines.length > 1201) throw new Error("Use between 1 and 1,200 data rows.");
    /* An optional ninth column, placement, says whether a row is paid or organic. */
    var head = cells(lines[0]).map(function (x) { return x.toLowerCase(); }).join(","), withPlacement = head === H.join(",") + ",placement";
    if (head !== H.join(",") && !withPlacement) throw new Error("Use the exact headers from the CSV template: " + H.join(", ") + " (placement is optional).");
    var cols = withPlacement ? 9 : 8;
    var seen = {};
    return lines.slice(1).map(function (line, i) {
      var n = i + 2, x;
      function fail(m) { throw new Error("Row " + n + ": " + m); }
      try { x = cells(line); } catch (e) { fail(e.message); }
      if (x.length !== cols) fail("expected " + (cols === 9 ? "nine" : "eight") + " columns.");
      var placement = cols === 9 ? x[8].toLowerCase() : "";
      if (placement && placement !== "paid" && placement !== "organic") fail("placement must be paid, organic or left empty.");
      var date = x[0], asset = x[1], channel = x[2], cost = x[3], counts = x.slice(4, 8);
      if (!validDate(date)) fail("the date must be a real date written YYYY-MM-DD.");
      if (!asset || asset.length > 100 || !channel || channel.length > 35 || /[\u0000-\u001f]/.test(asset + channel)) fail("enter a short creative name and channel.");
      if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(cost) || counts.some(function (k) { return !/^\d{1,9}$/.test(k); })) fail("enter spend in dollars to two decimals and whole, non-negative counts.");
      var c = counts.map(Number);
      if (c[1] > c[0] || c[2] > c[1] || c[3] > c[2]) fail("funnel counts cannot increase from one stage to the next.");
      var k = date + "\u0000" + asset + "\u0000" + channel + "\u0000" + placement;
      if (seen[k]) fail("this date, creative and channel already appear in an earlier row.");
      seen[k] = 1;
      return { date: date, asset: asset, channel: channel, spend: Math.round(Number(cost) * 100), impressions: c[0], clicks: c[1], landing: c[2], conversion: c[3], placement: placement };
    });
  }

  function empty() { return { spend: 0, impressions: 0, clicks: 0, landing: 0, conversion: 0 }; }
  function add(a, b) { for (var k in a) a[k] += b[k]; return a; }

  function summary(rows, channel) {
    var scoped = rows.filter(function (r) { return !channel || r.channel === channel; });
    var t = scoped.reduce(add, empty()), assets = {}, order = [];
    scoped.forEach(function (r) {
      var id = JSON.stringify([r.asset, r.channel]);
      if (!assets[id]) { assets[id] = Object.assign({ asset: r.asset, channel: r.channel }, empty()); order.push(id); }
      add2(assets[id], r);
    });
    function add2(slot, r) { Object.keys(empty()).forEach(function (k) { slot[k] += r[k]; }); }
    var dates = scoped.map(function (r) { return r.date; }).sort();
    var ranked = order.map(function (id) { return assets[id]; }).sort(function (a, b) { return b.conversion - a.conversion || b.clicks - a.clicks || a.asset.localeCompare(b.asset); });
    return { t: t, assets: ranked, min: dates[0], max: dates[dates.length - 1], count: scoped.length };
  }

  /* Paid / organic / not stated split of the scoped rows. */
  function placements(rows, channel) {
    var out = { paid: empty(), organic: empty(), unknown: empty() };
    rows.forEach(function (r) { if (channel && r.channel !== channel) return; var slot = out[r.placement || "unknown"] || out.unknown; Object.keys(slot).forEach(function (k) { slot[k] += r[k]; }); });
    return out;
  }

  function channels(rows) { var s = {}; rows.forEach(function (r) { s[r.channel] = 1; }); return Object.keys(s).sort(); }

  var api = { parse: parse, summary: summary, placements: placements, channels: channels, headers: H };
  root.ReportDesk = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
