/* CreatorsHire Deal Room charts: small, dependency-free SVG charts.

   Every mark is focusable (Tab), announces its value (aria-label), shows a
   tooltip on hover or focus, and opens the deals behind it on click or Enter.
   Each chart also offers its numbers as a plain table. Colours come from the
   design tokens via CSS classes; motion is transform/opacity only and is
   switched off under prefers-reduced-motion (see css/deal-room.css).
   Charts draw only what they are given: callers pass real records, and an
   empty series renders an honest empty state, never a placeholder shape. */
(function (root) {
  "use strict";

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  var uid = 0;
  function nextId(p) { uid += 1; return p + uid; }

  function niceMax(v) {
    if (v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
  }

  function mark(attrs, tip, href, label) {
    return '<g class="drc-mark" tabindex="0" role="' + (href ? "link" : "img") + '" aria-label="' + esc(label || tip) + '" data-tip="' + esc(tip) + '"' + (href ? ' data-href="' + esc(href) + '"' : "") + ">" + attrs + "</g>";
  }

  function table(caption, head, rows) {
    return '<details class="drc-table"><summary>Show as a table</summary><table><caption class="sr">' + esc(caption) + "</caption><thead><tr>" + head.map(function (h) { return '<th scope="col">' + esc(h) + "</th>"; }).join("") +
      "</tr></thead><tbody>" + rows.map(function (r) { return "<tr>" + r.map(function (c, i) { return i ? "<td>" + esc(c) + "</td>" : '<th scope="row">' + esc(c) + "</th>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></details>";
  }

  /* The chart is drawn 1:1 (its viewBox width is its minimum width), so axis text stays 12px on a phone and
     the chart scrolls sideways inside its own labelled region instead of shrinking to illegible text. */
  function scrollBox(title, svg) {
    svg = svg.replace(/<svg( style="[^"]*")? ?viewBox="0 0 (\d+) /, function (m, st, w) { return '<svg style="min-width:' + w + 'px" viewBox="0 0 ' + w + " "; });
    return '<div class="drc-scroll" role="region" aria-label="' + esc(title) + ', chart. Scrolls sideways on narrow screens">' + svg + "</div>";
  }

  function frame(title, desc, svg, extra, empty) {
    var id = nextId("drc");
    return '<figure class="drc" aria-labelledby="' + id + '"><figcaption id="' + id + '"><b>' + esc(title) + "</b>" + (desc ? "<span>" + esc(desc) + "</span>" : "") + "</figcaption>" +
      (empty ? '<p class="drc-empty">' + esc(empty) + "</p>" : scrollBox(title, svg) + (extra || "")) + "</figure>";
  }

  /* Grouped vertical bars. o = { title, desc, fmt, series:[{key,label,cls}], data:[{label, values:{key:n}, href}], empty } */
  function bars(o) {
    var data = o.data || [], series = o.series || [], fmt = o.fmt || String;
    var total = data.reduce(function (t, d) { return t + series.reduce(function (s, k) { return s + (d.values[k.key] || 0); }, 0); }, 0);
    if (!total) return frame(o.title, o.desc, "", "", o.empty || "Nothing recorded for this period yet.");
    var W = 640, H = 220, L = 56, B = 28, T = 10, max = niceMax(Math.max.apply(null, data.map(function (d) { return Math.max.apply(null, series.map(function (k) { return d.values[k.key] || 0; })); })));
    var gw = (W - L - 8) / data.length, bw = Math.min(28, (gw - 10) / series.length);
    var g = "";
    [0, 0.5, 1].forEach(function (f) { var y = T + (H - T - B) * (1 - f); g += '<line class="drc-grid" x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '"></line><text class="drc-axis" x="' + (L - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + esc(fmt(max * f)) + "</text>"; });
    data.forEach(function (d, i) {
      var x0 = L + i * gw + (gw - bw * series.length) / 2;
      series.forEach(function (k, j) {
        var v = d.values[k.key] || 0, h = (H - T - B) * v / max, x = x0 + j * bw, y = H - B - h;
        if (v > 0) g += mark('<rect class="drc-bar ' + esc(k.cls) + '" style="animation-delay:' + (i * 40) + 'ms" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw - 3).toFixed(1) + '" height="' + Math.max(1, h).toFixed(1) + '" rx="3"></rect>',
          d.label + ", " + k.label + ": " + fmt(v) + (d.href ? ". Open the deals" : ""), d.href);
      });
      g += '<text class="drc-axis" x="' + (L + i * gw + gw / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.label) + "</text>";
    });
    var legend = '<ul class="drc-legend">' + series.map(function (k) { return '<li><i class="' + esc(k.cls) + '" aria-hidden="true"></i>' + esc(k.label) + "</li>"; }).join("") + "</ul>";
    return frame(o.title, o.desc, '<svg viewBox="0 0 ' + W + " " + H + '" role="group" aria-label="' + esc(o.title) + '" preserveAspectRatio="xMidYMid meet">' + g + "</svg>", legend +
      table(o.title, ["Month"].concat(series.map(function (k) { return k.label; })), data.map(function (d) { return [d.label].concat(series.map(function (k) { return fmt(d.values[k.key] || 0); })); })));
  }

  /* Pipeline funnel: one row per stage, width by count. o = { title, desc, stages:[{label,count,href,you}] } */
  function funnel(o) {
    var st = o.stages || [], max = Math.max.apply(null, st.map(function (s) { return s.count; }).concat([0]));
    if (!max) return frame(o.title, o.desc, "", "", o.empty || "No deals yet.");
    var W = 640, row = 30, H = st.length * row + 4, L = 120, g = "";
    st.forEach(function (s, i) {
      var w = s.count ? Math.max(6, (W - L - 60) * s.count / max) : 0, y = i * row + 2;
      g += '<text class="drc-axis drc-lab" x="' + (L - 10) + '" y="' + (y + 19) + '" text-anchor="end">' + esc(s.label) + "</text>";
      if (s.count) g += mark('<rect class="drc-bar drc-h s' + i + '" style="animation-delay:' + (i * 50) + 'ms" x="' + L + '" y="' + (y + 4) + '" width="' + w.toFixed(1) + '" height="' + (row - 10) + '" rx="4"></rect>', s.label + ": " + s.count + " deal" + (s.count === 1 ? "" : "s") + (s.you ? ", " + s.you + " waiting on you" : "") + ". Open them", s.href);
      g += '<text class="drc-val" x="' + (L + w + 8).toFixed(1) + '" y="' + (y + 19) + '">' + s.count + (s.you ? " (" + s.you + " on you)" : "") + "</text>";
    });
    return frame(o.title, o.desc, '<svg viewBox="0 0 ' + W + " " + H + '" role="group" aria-label="' + esc(o.title) + '">' + g + "</svg>",
      table(o.title, ["Stage", "Deals", "Waiting on you"], st.map(function (s) { return [s.label, String(s.count), String(s.you || 0)]; })));
  }

  /* Stacked horizontal breakdown. o = { title, desc, fmt, parts:[{label,value,cls,href}] } */
  function breakdown(o) {
    var parts = (o.parts || []).filter(function (p) { return p.value > 0; }), fmt = o.fmt || String, total = parts.reduce(function (t, p) { return t + p.value; }, 0);
    if (!total) return frame(o.title, o.desc, "", "", o.empty || "No invoices yet.");
    var W = 640, H = 36, x = 0, g = "";
    parts.forEach(function (p, i) {
      var w = W * p.value / total;
      g += mark('<rect class="drc-seg ' + esc(p.cls) + '" style="animation-delay:' + (i * 60) + 'ms" x="' + x.toFixed(1) + '" y="4" width="' + Math.max(2, w - 2).toFixed(1) + '" height="28" rx="4"></rect>', p.label + ": " + fmt(p.value) + " (" + Math.round(p.value / total * 100) + "%). Open the deals", p.href);
      x += w;
    });
    var legend = '<ul class="drc-legend">' + parts.map(function (p) { return '<li><i class="' + esc(p.cls) + '" aria-hidden="true"></i>' + esc(p.label) + " <b>" + esc(fmt(p.value)) + "</b></li>"; }).join("") + "</ul>";
    return frame(o.title, o.desc, '<svg viewBox="0 0 ' + W + " " + H + '" role="group" aria-label="' + esc(o.title) + '">' + g + "</svg>", legend +
      table(o.title, ["Status", "Amount"], parts.map(function (p) { return [p.label, fmt(p.value)]; })));
  }

  /* Gantt of deadlines. o = { title, desc, from, to, today, rows:[{label, sub, href, items:[{date,label,overdue,done,kind}]}] } */
  function gantt(o) {
    var rows = o.rows || [];
    if (!rows.length) return frame(o.title, o.desc, "", "", o.empty || "No dated milestones in this range.");
    var from = new Date(o.from + "T12:00:00"), to = new Date(o.to + "T12:00:00"), span = Math.max(1, (to - from) / 864e5);
    var W = 720, L = 170, row = 34, H = rows.length * row + 30, g = "";
    function X(iso) { return L + (W - L - 12) * Math.max(0, Math.min(1, ((new Date(iso + "T12:00:00") - from) / 864e5) / span)); }
    for (var i = 0; i <= 4; i++) {
      var d = new Date(from.getTime() + span * i / 4 * 864e5), iso = d.toISOString().slice(0, 10), x = X(iso);
      g += '<line class="drc-grid" x1="' + x + '" x2="' + x + '" y1="0" y2="' + (H - 22) + '"></line><text class="drc-axis" x="' + x + '" y="' + (H - 6) + '" text-anchor="' + (i === 4 ? "end" : "middle") + '">' + esc(d.toLocaleDateString("en-US", { month: "short", day: "numeric" })) + "</text>";
    }
    if (o.today >= o.from && o.today <= o.to) g += '<line class="drc-today" x1="' + X(o.today) + '" x2="' + X(o.today) + '" y1="0" y2="' + (H - 22) + '"></line>';
    rows.forEach(function (r, i) {
      var y = i * row + 6, its = r.items.filter(function (m) { return m.date >= o.from && m.date <= o.to; });
      g += '<text class="drc-axis drc-lab" x="0" y="' + (y + 16) + '">' + esc(r.label.length > 24 ? r.label.slice(0, 23) + "…" : r.label) + "</text>";
      if (its.length > 1) g += '<line class="drc-span" x1="' + X(its[0].date) + '" x2="' + X(its[its.length - 1].date) + '" y1="' + (y + 12) + '" y2="' + (y + 12) + '"></line>';
      its.forEach(function (m) {
        var cls = m.done ? "done" : m.overdue ? "late" : "open";
        g += mark('<circle class="drc-dot ' + cls + '" cx="' + X(m.date).toFixed(1) + '" cy="' + (y + 12) + '" r="7"></circle>', r.label + ": " + m.label + ", " + m.when + (m.overdue ? ", overdue" : m.done ? ", done" : ""), m.href || r.href);
      });
    });
    var legend = '<ul class="drc-legend"><li><i class="open" aria-hidden="true"></i>Upcoming</li><li><i class="late" aria-hidden="true"></i>Overdue</li><li><i class="done" aria-hidden="true"></i>Done</li><li><i class="today" aria-hidden="true"></i>Today</li></ul>';
    var flat = []; rows.forEach(function (r) { r.items.forEach(function (m) { flat.push([r.label, m.label, m.when, m.overdue ? "Overdue" : m.done ? "Done" : "Upcoming"]); }); });
    return frame(o.title, o.desc, '<svg viewBox="0 0 ' + W + " " + H + '" role="group" aria-label="' + esc(o.title) + '">' + g + "</svg>", legend + table(o.title, ["Deal", "Milestone", "Date", "State"], flat));
  }

  /* Usage-rights expiry: days left per licence, with the reminder windows marked. o = { title, desc, windows:[30,60,90], items:[{title, who, end, daysLeft, href}] } */
  function expiry(o) {
    var its = o.items || [];
    if (!its.length) return frame(o.title, o.desc, "", "", o.empty || "No dated licences yet. A licence clock starts when content is approved.");
    var wins = o.windows || [30, 60, 90], maxD = Math.max(120, niceMax(Math.max.apply(null, its.map(function (i) { return Math.max(0, i.daysLeft); }))));
    var W = 640, L = 170, row = 28, H = its.length * row + 28, g = "";
    function X(n) { return L + (W - L - 50) * Math.max(0, Math.min(1, n / maxD)); }
    wins.forEach(function (w) { g += '<line class="drc-win" x1="' + X(w) + '" x2="' + X(w) + '" y1="0" y2="' + (H - 20) + '"></line><text class="drc-axis" x="' + X(w) + '" y="' + (H - 6) + '" text-anchor="middle">' + w + "d</text>"; });
    its.forEach(function (it, i) {
      var y = i * row + 4, w = Math.max(3, X(Math.max(0, it.daysLeft)) - L), cls = it.daysLeft < 0 ? "late" : it.daysLeft <= wins[0] ? "soon" : "ok";
      g += '<text class="drc-axis drc-lab" x="0" y="' + (y + 15) + '">' + esc(it.title.length > 24 ? it.title.slice(0, 23) + "…" : it.title) + "</text>";
      g += mark('<rect class="drc-bar drc-h ' + cls + '" style="animation-delay:' + (i * 40) + 'ms" x="' + L + '" y="' + (y + 3) + '" width="' + w.toFixed(1) + '" height="16" rx="3"></rect>', it.title + " with " + it.who + ": " + (it.daysLeft < 0 ? "ended " + (-it.daysLeft) + " days ago" : it.daysLeft + " days left") + ", ends " + it.endLabel, it.href);
      g += '<text class="drc-val" x="' + (L + w + 6).toFixed(1) + '" y="' + (y + 15) + '">' + (it.daysLeft < 0 ? "ended" : it.daysLeft + "d") + "</text>";
    });
    return frame(o.title, o.desc, '<svg viewBox="0 0 ' + W + " " + H + '" role="group" aria-label="' + esc(o.title) + '">' + g + "</svg>",
      table(o.title, ["Licence", "With", "Ends", "Days left"], its.map(function (i) { return [i.title, i.who, i.endLabel, String(i.daysLeft)]; })));
  }

  /* One tooltip for the page; marks navigate on click or Enter. */
  var tip = null, tipFor = null;
  function showTip(el) {
    tipFor = el;
    if (!tip) { tip = document.createElement("div"); tip.className = "drc-tip"; tip.setAttribute("role", "tooltip"); tip.id = "drcTip"; document.body.appendChild(tip); }
    tip.textContent = el.getAttribute("data-tip");
    var r = el.getBoundingClientRect();
    /* Fixed to the viewport, so a hidden tooltip never widens the page. */
    tip.style.left = Math.max(8, Math.min(document.documentElement.clientWidth - 248, r.left + r.width / 2 - 120)) + "px";
    tip.style.top = Math.max(8, r.top - 8) + "px";
    tip.classList.add("on");
    el.setAttribute("aria-describedby", "drcTip");
  }
  function hideTip() { tipFor = null; if (tip) { tip.classList.remove("on"); tip.style.left = "0px"; } }
  if (typeof window !== "undefined") {
    window.addEventListener("hashchange", hideTip);
    window.addEventListener("scroll", function () { if (tipFor) { if (document.body.contains(tipFor)) showTip(tipFor); else hideTip(); } }, { passive: true });
  }

  function bind(rootEl) {
    Array.prototype.forEach.call(rootEl.querySelectorAll(".drc-mark"), function (m) {
      m.addEventListener("mouseenter", function () { showTip(m); });
      m.addEventListener("mouseleave", hideTip);
      m.addEventListener("focus", function () { showTip(m); });
      m.addEventListener("blur", hideTip);
      function go() { var h = m.getAttribute("data-href"); if (h) { hideTip(); location.hash = h.replace(/^#/, ""); } }
      m.addEventListener("click", go);
      m.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
  }

  root.DRCharts = { bars: bars, funnel: funnel, breakdown: breakdown, gantt: gantt, expiry: expiry, bind: bind, hideTip: hideTip };
})(window);
