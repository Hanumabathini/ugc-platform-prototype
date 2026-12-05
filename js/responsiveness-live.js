/* Responsiveness on both sides (research idea A5, switch "responsiveness"). Read-only figures from the server:
 *   creator_responsiveness(ids): over 90 days, how often the creator replied to a brand message within a day,
 *     and the typical reply time.
 *   brief_responsiveness(ids) / org_responsiveness(ids): over 90 days, how often the business answered an
 *     applicant (invitation, close-out or message) within 3 days, and the typical time to the first answer.
 * A slot is added next to every track-record slot (data-track-c / data-track-b / data-track-o), so the figures
 * show on applicant rows, creator cards and profiles, open briefs and the brand's own desk. Fewer than 3 counted
 * replies reads as "not enough yet", never 0%.
 * Find Creators gets a "Replies within a day" filter and Open briefs a "Fastest-answering brands first" order;
 * both act on the results on screen.
 */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.responsiveness === false) return;
  var TTL = 60000, MIN = 3, FAST = 80, cache = { c: {}, b: {}, o: {} }, pending = false, fastOnly = false, order = "";
  var FN = { c: ["creator_responsiveness", "target_creators", "creator_id"], b: ["brief_responsiveness", "target_briefs", "brief_id"], o: ["org_responsiveness", "target_orgs", "org_id"] };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.user && !A.demo && A.client ? A.client : null; }
  function hours(h) {
    h = Number(h); if (!isFinite(h)) return "";
    if (h < 1) return "under an hour";
    if (h < 48) { var r = Math.round(h); return r + " hour" + (r === 1 ? "" : "s"); }
    var d = Math.round(h / 24); return d + " days";
  }
  function creatorText(r) {
    if (!r || Number(r.counted) < MIN) return { empty: true, text: "Reply time: not enough messages yet" };
    var t = "Replies within a day: " + r.within_day + " of " + r.counted + " messages (" + r.within_day_pct + "%)";
    if (r.median_hours != null) t += " · typically " + hours(r.median_hours);
    return { text: t, fast: Number(r.within_day_pct) >= FAST };
  }
  function brandText(r) {
    if (!r || Number(r.counted) < MIN) return { empty: true, text: "Answer time: not enough applicants yet" };
    var t = "Answers applicants within 3 days: " + r.within_3d + " of " + r.counted + " (" + r.within_3d_pct + "%)";
    if (r.median_hours != null) t += " · typically " + hours(r.median_hours);
    var silent = Number(r.counted) - Number(r.answered);
    if (silent > 0) t += " · " + silent + " not answered";
    return { text: t, fast: Number(r.within_3d_pct) >= FAST };
  }
  function html(k, r) {
    var x = k === "c" ? creatorText(r) : brandText(r);
    return '<span class="tr-rec rs-rec' + (x.empty ? " tr-new" : "") + '" data-resp-state="' + (x.empty ? "new" : x.fast ? "fast" : "ready") + '"><span class="ch-ico i-messages" aria-hidden="true"></span>' + esc(x.text) + "</span>";
  }
  function fresh(k, id) { var e = cache[k][id]; return e && Date.now() - e.at < TTL ? e : null; }
  function rpc(name, args) {
    return client().rpc(name, args).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; });
  }
  function load(k, ids) {
    var need = ids.filter(function (id, i) { return id && ids.indexOf(id) === i && !fresh(k, id); });
    if (!need.length) return Promise.resolve();
    var chunks = []; for (var i = 0; i < need.length; i += 100) chunks.push(need.slice(i, i + 100));
    return Promise.all(chunks.map(function (part) {
      var a = {}; a[FN[k][1]] = part;
      return rpc(FN[k][0], a).then(function (rows) {
        var now = Date.now();
        part.forEach(function (id) { cache[k][id] = { at: now, rec: null, hidden: true }; });
        (Array.isArray(rows) ? rows : []).forEach(function (r) { cache[k][r[FN[k][2]]] = { at: now, rec: r }; });
      });
    }));
  }
  /* One responsiveness slot right after each track-record slot. */
  function addSlots(scope) {
    ["c", "b", "o"].forEach(function (k) {
      Array.prototype.forEach.call(scope.querySelectorAll("[data-track-" + k + "]"), function (n) {
        var nx = n.nextElementSibling;
        if (nx && nx.hasAttribute("data-resp-" + k)) return;
        var tag = n.tagName === "P" ? "p" : "span";
        n.insertAdjacentHTML("afterend", " <" + tag + ' class="tr-slot' + (tag === "p" ? " small" : "") + '" data-resp-' + k + '="' + esc(n.getAttribute("data-track-" + k)) + '"></' + tag + ">");
      });
    });
  }
  function fill(scope) {
    if (!client()) return Promise.resolve();
    scope = scope || document;
    addSlots(scope);
    var nodes = { c: [], b: [], o: [] };
    Array.prototype.forEach.call(scope.querySelectorAll("[data-resp-c]:not([data-resp-done]), [data-resp-b]:not([data-resp-done]), [data-resp-o]:not([data-resp-done])"), function (n) {
      var k = n.hasAttribute("data-resp-c") ? "c" : n.hasAttribute("data-resp-b") ? "b" : "o";
      n.setAttribute("data-resp-done", "loading"); nodes[k].push(n);
    });
    return Promise.all(["c", "b", "o"].map(function (k) {
      if (!nodes[k].length) return null;
      return load(k, nodes[k].map(function (n) { return n.getAttribute("data-resp-" + k); })).then(function () {
        nodes[k].forEach(function (n) {
          var e = cache[k][n.getAttribute("data-resp-" + k)];
          if (!e || !e.rec) { n.innerHTML = ""; n.setAttribute("data-resp-done", "hidden"); return; }
          n.innerHTML = html(k, e.rec); n.setAttribute("data-resp-done", "1");
        });
      }, function () { nodes[k].forEach(function (n) { n.innerHTML = ""; n.setAttribute("data-resp-done", "error"); }); });
    })).then(controls);
  }
  function fastCreator(id) { var e = cache.c[id]; return !!(e && e.rec && creatorText(e.rec).fast); }
  function brandPct(id) { var e = cache.b[id]; return e && e.rec && Number(e.rec.counted) >= MIN ? Number(e.rec.within_3d_pct) : -1; }
  /* Find Creators: filter the cards on screen. */
  function creatorFilter() {
    var wrap = document.querySelector("[data-cl-form] .cl-wrap");
    if (wrap && !wrap.querySelector("#clFast")) {
      wrap.insertAdjacentHTML("beforeend", '<label class="cl-check" data-resp-filter><input id="clFast" type="checkbox"' + (fastOnly ? " checked" : "") + "> Replies within a day</label>");
      wrap.querySelector("#clFast").addEventListener("change", function (e) { e.stopPropagation(); fastOnly = e.target.checked; applyFilter(); });
    }
    applyFilter();
  }
  function applyFilter() {
    var cards = document.querySelectorAll("[data-cl-card]"), shown = 0;
    Array.prototype.forEach.call(cards, function (c) {
      var hide = fastOnly && !fastCreator(c.getAttribute("data-cl-card"));
      if (hide !== c.hasAttribute("data-resp-hidden")) { if (hide) { c.setAttribute("data-resp-hidden", ""); c.hidden = true; } else { c.removeAttribute("data-resp-hidden"); c.hidden = false; } }
      if (!hide) shown++;
    });
    var note = document.querySelector("[data-resp-filter-note]"), wrap = document.querySelector("[data-cl-form]");
    var want = fastOnly && cards.length ? (shown ? "Showing " + shown + " of " + cards.length + " creators on this page who reply to most messages within a day." : "No creators on this page reply to most messages within a day yet.") : "";
    if (!want) { if (note) note.remove(); return; }
    if (!note && wrap) { wrap.insertAdjacentHTML("afterend", '<p class="small muted" data-resp-filter-note role="status"></p>'); note = document.querySelector("[data-resp-filter-note]"); }
    if (note && note.textContent !== want) note.textContent = want;
  }
  /* Open briefs: optional order by how fast the brand answers applicants. */
  function briefOrder() {
    var list = document.querySelector("[data-live-open]");
    if (!list) return;
    if (!list.previousElementSibling || !list.previousElementSibling.hasAttribute("data-resp-order")) {
      list.insertAdjacentHTML("beforebegin", '<p class="dr-row" data-resp-order><label>Order <select data-resp-sort><option value="">As listed</option><option value="fast"' + (order === "fast" ? " selected" : "") + ">Fastest-answering brands first</option></select></label></p>");
      list.previousElementSibling.querySelector("select").addEventListener("change", function (e) { e.stopPropagation(); order = e.target.value; sortBriefs(true); });
    }
    if (order) sortBriefs(false);
  }
  function briefId(li) { var s = li.querySelector("[data-resp-b]") || li.querySelector("[data-track-b]"); return s ? s.getAttribute("data-resp-b") || s.getAttribute("data-track-b") : ""; }
  function sortBriefs(force) {
    var list = document.querySelector("[data-live-open]"); if (!list) return;
    var items = Array.prototype.slice.call(list.children);
    items.forEach(function (li, i) { if (!li.hasAttribute("data-resp-pos")) li.setAttribute("data-resp-pos", String(i)); });
    var visible = items.filter(function (li) { return !li.hidden; }).length;
    var sorted = items.slice().sort(function (a, b) {
      if (order === "fast") { var d = brandPct(briefId(b)) - brandPct(briefId(a)); if (d) return d; }
      return Number(a.getAttribute("data-resp-pos")) - Number(b.getAttribute("data-resp-pos"));
    });
    var same = sorted.every(function (li, i) { return li === items[i]; });
    if (same && !force) return;
    sorted.forEach(function (li, i) { li.hidden = i >= visible; list.appendChild(li); });
  }
  function controls() { creatorFilter(); briefOrder(); }
  function schedule() { if (pending) return; pending = true; setTimeout(function () { pending = false; fill(document); }, 60); }
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    var start = function () {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          var a = list[i].addedNodes;
          for (var j = 0; a && j < a.length; j++) {
            var n = a[j];
            if (n.nodeType !== 1) continue;
            if (n.hasAttribute("data-resp-c") || n.hasAttribute("data-resp-b") || n.hasAttribute("data-resp-o") || n.classList.contains("rs-rec") || n.hasAttribute("data-resp-order") || n.hasAttribute("data-resp-filter") || n.hasAttribute("data-resp-filter-note")) continue;
            if (n.parentNode && n.parentNode.hasAttribute && n.parentNode.hasAttribute("data-live-open") && n.hasAttribute("data-resp-pos")) continue;
            schedule(); return;
          }
        }
      }).observe(document.body, { childList: true, subtree: true });
      schedule();
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    document.addEventListener("ch-auth-ready", schedule);
  }
  root.CH_RESP = { fill: fill, creatorText: creatorText, brandText: brandText, hours: hours, clear: function () { cache = { c: {}, b: {}, o: {} }; } };
})(typeof window !== "undefined" ? window : this);
