/* Shared imagery helpers (B27 visual pass). Sources and licences: IMAGE-CREDITS.md.
 *   CH_IMG.cover(niche, opts)   <img> for a brief or deal category: generated still-life photos in
 *                               img/photo/cat-*.svg (WebP data, 320w and 640w), lazy unless opts.eager.
 *   CH_IMG.coverKey(niche)      which category image a niche maps to.
 *   CH_IMG.avatar(name, url, o) a creator or brand avatar: the uploaded photo when there is one,
 *                               otherwise a monogram on a soft palette pattern (inline SVG). Avatars sit
 *                               next to the name, so they are decorative (alt="" / aria-hidden).
 * Category covers are decorative too (the niche is written next to them), so alt is empty unless the
 * caller passes one. */
(function (root) {
  "use strict";
  var KEYS = [
    ["beauty", /skin|beauty|makeup|cosmetic/], ["home", /home|lifestyle|interior|decor/], ["tech", /tech|gadget|electronic|app/],
    ["food", /food|drink|coffee|recipe|cook|restaurant/], ["fitness", /fitness|wellness|health|sport|yoga/],
    ["fashion", /fashion|style|apparel|clothing|jewel/], ["finance", /financ|money|budget|bank/], ["travel", /travel|trip|hotel|outdoor/],
    ["parenting", /parent|family|baby|kid/], ["gaming", /gam(e|ing)|esport/]
  ];
  function coverKey(niche) {
    var n = String(niche || "").toLowerCase();
    for (var i = 0; i < KEYS.length; i++) if (KEYS[i][1].test(n)) return KEYS[i][0];
    return "";
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function cover(niche, opts) {
    opts = opts || {};
    var k = coverKey(niche);
    var cls = esc(opts.cls || "ch-cover");
    var lazy = opts.eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"';
    if (!k) return '<img class="' + cls + '" src="img/photo/hero-studio-640.svg" width="640" height="360"' + lazy + ' alt="' + esc(opts.alt || "") + '">';
    return '<img class="' + cls + '" src="img/photo/cat-' + k + '-320.svg" srcset="img/photo/cat-' + k + '-320.svg 320w, img/photo/cat-' + k + '-640.svg 640w" sizes="' + esc(opts.sizes || "(min-width: 760px) 320px, 100vw") + '" width="640" height="480"' + lazy + ' alt="' + esc(opts.alt || "") + '">';
  }
  var BG = [["#85CED1", "#123B40"], ["#123B40", "#F5F8F7"], ["#397D80", "#F5F8F7"], ["#DCEFF0", "#123B40"], ["#20282C", "#85CED1"]];
  function hash(s) { var h = 0; s = String(s || ""); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function initials(name) {
    var p = String(name || "").trim().split(/\s+/).filter(Boolean);
    return ((p[0] || "?").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toUpperCase();
  }
  function avatar(name, url, o) {
    o = o || {};
    var cls = "ch-avatar" + (o.lg ? " lg" : "");
    if (url && /^(https:|img\/|assets\/|blob:|data:image\/)/.test(String(url))) return '<span class="' + cls + '"><img src="' + esc(url) + '" width="72" height="72" loading="lazy" alt=""></span>';
    var h = hash(name), c = BG[h % BG.length], rot = (h >> 3) % 360;
    return '<span class="' + cls + '" aria-hidden="true"><svg viewBox="0 0 48 48" width="48" height="48" focusable="false">' +
      '<rect width="48" height="48" fill="' + c[0] + '"/>' +
      '<g transform="rotate(' + rot + ' 24 24)" fill="none" stroke="' + c[1] + '" stroke-opacity=".18" stroke-width="6"><circle cx="8" cy="8" r="18"/><circle cx="44" cy="46" r="14"/></g>' +
      '<text x="24" y="24" dy=".35em" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="17" font-weight="600" fill="' + c[1] + '">' + esc(initials(name)) + "</text></svg></span>";
  }
  root.CH_IMG = { cover: cover, coverKey: coverKey, avatar: avatar, initials: initials };
})(window);
