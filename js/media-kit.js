/* Public media kit page (kit.html?c=<link>, platform upgrade 2). No sign-in: one anonymous call to
 * media_kit(kit_slug) (20261203118000_rate_cards_media_kit.sql), which answers null unless the creator published
 * the kit. The server only returns public fields; this page never asks for anything else. Never cached. */
(function (root) {
  "use strict";
  var cfg = root.CH_AUTH_CONFIG || {};
  var el = document.getElementById("kit");
  var KINDS = { ugc_video: "UGC video", short_video: "Short video (under 30s)", long_video: "Long video (60s+)", photo_set: "Photo set",
    hook_variations: "Extra hooks", voiceover: "Voiceover", unboxing: "Unboxing", tutorial: "Tutorial / how-to", testimonial: "Testimonial",
    raw_footage: "Raw footage", usage_window: "Paid usage window", other: "Other" };
  var UNITS = { per_item: "each", per_set: "per set", per_window: "per usage window", per_hour: "per hour" };
  var AVAIL = { available: "Available for new deals", limited: "Limited availability", unavailable: "Not taking new deals right now" };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function money(minor, cur) {
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur || "USD", maximumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100); }
    catch (e) { return (minor / 100).toFixed(2) + " " + cur; }
  }
  function chips(list) { return (list || []).length ? '<ul class="mk-chips">' + list.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : ""; }
  function slug() { try { return (new URLSearchParams(location.search).get("c") || "").trim().toLowerCase(); } catch (e) { return ""; } }
  function state(s, html) { el.setAttribute("data-kit-state", s); el.innerHTML = html; }
  function missing(msg) {
    state("missing", '<section class="card mk-card"><h1>Media kit not available</h1><p>' + esc(msg) + '</p><p><a class="btn" href="index.html#/feed">Open Creator Hub</a></p></section>');
  }
  function render(k) {
    var avatar = root.CH_IMG ? root.CH_IMG.avatar(k.name, "", { lg: true }) : "";
    var facts = [k.turn ? "Delivers in about " + k.turn + " day" + (k.turn === 1 ? "" : "s") : "", AVAIL[k.availability] || "", (k.langs || []).length ? "Speaks " + k.langs.join(", ") : ""].filter(Boolean);
    var h = '<section class="card mk-card mk-hero">' + avatar + '<div><p class="mk-kicker">Media kit</p><h1 data-kit-name>' + esc(k.name) + "</h1>" +
      (k.headline ? '<p class="mk-headline">' + esc(k.headline) + "</p>" : "") + (facts.length ? '<p class="small muted">' + facts.map(esc).join(" · ") + "</p>" : "") + "</div></section>";
    if (k.about) h += '<section class="card mk-card"><h2>About</h2><p class="mk-about">' + esc(k.about) + "</p></section>";
    if ((k.niches || []).length || (k.formats || []).length || (k.skills || []).length)
      h += '<section class="card mk-card"><h2>What I make</h2>' + chips((k.niches || []).concat(k.formats || [])) + ((k.skills || []).length ? '<p class="small muted">Skills: ' + esc(k.skills.join(", ")) + "</p>" : "") + "</section>";
    if (k.rates) h += '<section class="card mk-card" data-kit-rates><h2>Rates</h2>' + (k.rates.length ? '<ul class="rk-list">' + k.rates.map(function (x) {
      return "<li><span><b>" + esc(x.label || KINDS[x.deliverable] || x.deliverable) + "</b>" + (x.note ? '<br><span class="small muted">' + esc(x.note) + "</span>" : "") +
        '</span><span class="rk-price">' + esc(money(Number(x.price_minor), x.currency)) + ' <span class="small muted">' + esc(UNITS[x.unit] || "") + "</span></span></li>";
    }).join("") + "</ul>" : '<p class="muted">No prices listed yet.</p>') + ((k.usage || []).length ? '<p class="small muted">Paid usage windows offered: ' + esc(k.usage.join(", ")) + "</p>" : "") +
      '<p class="small muted">Starting prices. The fee for a deal is agreed in the deal terms.</p></section>';
    var rec = [];
    if (k.record) rec.push('<li data-kit-record><b>' + esc(k.record.on_time_pct) + "% on time</b> over " + esc(k.record.counted) + " Creator Hub deals</li>");
    if (k.reviews) rec.push('<li data-kit-reviews><b>' + esc(k.reviews.average) + " of 5</b> from " + esc(k.reviews.count) + " brand reviews</li>");
    h += '<section class="card mk-card"><h2>Track record</h2>' + (rec.length ? '<ul class="mk-rec">' + rec.join("") + "</ul>" : '<p class="muted" data-kit-new>New on Creator Hub: not enough deals or reviews yet to show a record.</p>') +
      '<p class="small muted">Counted on Creator Hub only: on-time delivery once 3 deals count, reviews once 2 are published.</p></section>';
    if ((k.portfolio || []).length) h += '<section class="card mk-card" data-kit-portfolio><h2>Selected work</h2><ul class="mk-work">' + k.portfolio.map(function (p) {
      var tag = p.type === "paid" ? "Paid work" : p.type === "spec" ? "Spec piece" : p.type === "organic" ? "Organic" : "";
      return "<li><b>" + (p.link ? '<a href="' + esc(p.link) + '" target="_blank" rel="noopener nofollow ugc">' + esc(p.title) + "</a>" : esc(p.title)) + "</b>" +
        '<span class="small muted">' + esc([tag, p.format, p.brand].filter(Boolean).join(" · ")) + "</span>" + (p.result ? '<span class="small">' + esc(p.result) + "</span>" : "") + "</li>";
    }).join("") + "</ul></section>";
    h += '<section class="card mk-card mk-cta"><h2>Work with ' + esc(k.name) + '</h2><p>Brands hire creators on Creator Hub with agreed terms and a shared deal room, and no commission.</p><p><a class="btn primary" href="auth.html">Sign in or join to invite them</a></p></section>';
    document.title = k.name + " · Media kit · Creator Hub";
    state("ready", h);
  }
  function load() {
    if (cfg && root.CH_FEATURES && root.CH_FEATURES.rate_card === false) return missing("Media kits are switched off on Creator Hub right now.");
    var s = slug();
    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(s)) return missing("This link is incomplete. Ask the creator for their media kit link.");
    if (!cfg.url || !cfg.publishableKey) return missing("Creator Hub is not connected on this copy of the site.");
    state("loading", '<p class="muted">Loading the media kit&hellip;</p>');
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null, timer = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
    fetch(cfg.url + "/rest/v1/rpc/media_kit", { method: "POST", cache: "no-store", signal: ctl ? ctl.signal : undefined,
      headers: { apikey: cfg.publishableKey, "content-type": "application/json" }, body: JSON.stringify({ kit_slug: s }) })
      .then(function (r) { clearTimeout(timer); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (k) { if (!k || !k.name) return missing("This media kit is not published, or the link has changed."); render(k); })
      .catch(function () {
        state("error", '<section class="card mk-card" role="alert"><h1>The media kit did not load</h1><p>Check your connection and try again.</p><p><button type="button" class="btn" data-kit-retry>Try again</button></p></section>');
      });
  }
  document.addEventListener("click", function (e) { if (e.target && e.target.closest && e.target.closest("[data-kit-retry]")) load(); });
  load();
})(typeof window !== "undefined" ? window : this);
