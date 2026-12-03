/* Creator Hub Deal Room: shared UI pieces (escaping, formatting, dialog forms, tables).
  

   Depends on cc-store.js. */

(function (root) {
  "use strict";

  var S = root.CCStore;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'":
"&#39;" }[c]; }); }

  function date(iso) { if (!iso) return "—"; var d = new Date(iso.length > 10 ? iso : iso + "T12:00:00"); return d.toLocaleDateString("en-US", { month: "short",
day: "numeric", year: "numeric" }); }

  function rel(iso) {
    var n = S.daysUntil(iso); if (n === null) return "";

    if (n === 0) return "today"; if (n === 1) return "tomorrow"; if (n === -1) return "yesterday";

    return n > 0 ? "in " + n + " days" : Math.abs(n) + " days ago";
  }

  function pill(text, tone) { return '<span class="ccx-pill' + (tone ? " " + tone : "") + '">' + esc(text) + "</span>"; }

  /* Money strip: each figure is a separate state and is never summed with its neighbours. */
  function strip(items) {
    return '<div class="ccx-strip">' + items.map(function (i) {
      return '<div class="ccx-fig"><div class="ccx-fig-label">' + esc(i.label) + '</div><div class="ccx-fig-value">' + esc(i.value) + "</div>" + (i.note ? '<div class="ccx-fig-note">' + esc(i.note) + "</div>" : "") + "</div>";
    }).join("") + "</div>";
  }

  /* An action queue: one research question, the records that answer it, each linking to the record. */
  function queue(q) {
    var body = q.items.length ? '<ul class="ccx-queue">' + q.items.map(function (i) {
      return '<li><a href="' + esc(i.href) + '"><span class="ccx-q-text">' + esc(i.text) + '</span><span class="ccx-q-meta">' + esc(i.meta || "") +
"</span></a></li>";
    }).join("") + "</ul>" : '<p class="ccx-empty">' + esc(q.empty) + "</p>";

    return '<section class="ccx-card ccx-q"><header><h3>' + esc(q.title) + (q.items.length ? ' <span class="ccx-count">' + q.items.length + "</span>" : "") +
'</h3><p class="ccx-question">' + esc(q.question) + "</p></header>" + body + "</section>";
  }

  function table(cols, rows, empty) {
    if (!rows.length) return '<p class="ccx-empty">' + esc(empty || "Nothing here yet.") + "</p>";

    return '<div class="ccx-table-wrap"><table class="ccx-table"><thead><tr>' + cols.map(function (c) { return "<th" + (c.num ? ' class="num"' : "") + ">" +
esc(c.label) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr>" + cols.map(function (c, i) { return "<td" + (c.num ? ' class="num"' : "") + ' data-label="' + esc(c.label) + '">' +
r[i] + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
  }

  function btn(label, act, data, kind) {
    var attrs = Object.keys(data || {}).map(function (k) { return " data-" + k + '="' + esc(data[k]) + '"'; }).join("");

    return '<button type="button" class="ccx-btn' + (kind ? " " + kind : "") + '" data-act="' + esc(act) + '"' + attrs + ">" + esc(label) + "</button>";
  }

  function filterBar(name, options, value) {
    return '<div class="ccx-filters" role="group" aria-label="Filter">' + options.map(function (o) {
      return '<button type="button" class="ccx-chip" data-act="filter" data-filter="' + esc(name) + '" data-value="' + esc(o[0]) + '" aria-pressed="' + (o[0]
=== value) + '">' + esc(o[1]) + "</button>";
    }).join("") + "</div>";
  }

  /* Bars for one series over time. Value labels are always visible, and a table view is offered. */
  function bars(rows, fmtFn) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; }).concat([1]));

    return '<div class="ccx-bars" role="img" aria-label="Bar chart">' + rows.map(function (r) {
      var h = r.value ? Math.max(4, Math.round(r.value / max * 120)) : 0;

      return '<div class="ccx-bar" title="' + esc(r.label + ": " + fmtFn(r.value)) + '"><span class="ccx-bar-val">' + esc(r.value ? fmtFn(r.value) : "—") +
"</span><span class=\"ccx-bar-fill\" style=\"height:" + h + "px\"></span><span class=\"ccx-bar-label\">" + esc(r.short || r.label) + "</span></div>";
    }).join("") + "</div>";
  }

  /* ---------- dialog form ---------- */

  var modal = null;

  function closeModal() { if (modal) { modal.remove(); modal = null; document.removeEventListener("keydown", onKey); if (lastFocus && lastFocus.focus)
lastFocus.focus(); } }

  var lastFocus = null;

  function onKey(e) { if (e.key === "Escape") closeModal(); }

  function fieldHTML(f, i) {
    if (f.type === "heading") return '<h4 class="ccx-form-h">' + esc(f.label) + "</h4>";

    if (f.type === "note") return '<p class="ccx-form-note">' + esc(f.label) + "</p>";

    var id = "ccxf-" + i, v = f.value == null ? "" : f.value, ctl;

    if (f.type === "textarea") ctl = '<textarea id="' + id + '" name="' + f.key + '" rows="3">' + esc(v) + "</textarea>";

    else if (f.type === "select") ctl = '<select id="' + id + '" name="' + f.key + '">' + f.options.map(function (o) { var val = Array.isArray(o) ? o[0] : o,
lab = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(val) + '"' + (String(val) === String(v) ? " selected" : "") + ">" + esc(lab) + "</option>";
}).join("") + "</select>";

    /* Checkbox: one aligned row — box and label text share a flex row, left-aligned, so the
       box never sits centred far from its label on a wide row. The label text is a span so
       long labels wrap under the text, not under the box. */
    else if (f.type === "checkbox") return '<label class="ccx-check"><input type="checkbox" name="' + f.key + '"' + (v ? " checked" : "") + "><span>" +
esc(f.label) + "</span></label>" + (f.help ? '<p class="ccx-help">' + esc(f.help) + "</p>" : "");

    else {
      var t = f.type === "money" ? "text" : f.type === "int" ? "number" : f.type;

      var val = f.type === "money" ? S.centsToInput(v) : v;

      ctl = '<input id="' + id + '" name="' + f.key + '" type="' + t + '"' + (f.type === "money" ? ' inputmode="decimal" placeholder="0.00"' : "") + (f.type ===
"int" ? ' min="0" step="1"' : "") + ' value="' + esc(val) + '">';
    }

    return '<div class="ccx-field' + (f.half ? " half" : "") + '"><label for="' + id + '">' + esc(f.label) + (f.required ? ' <span aria-hidden="true">*</span>'
: "") + "</label>" + ctl + (f.help ? '<p class="ccx-help">' + esc(f.help) + "</p>" : "") + "</div>";
  }

  /* onSave(values) returns an error string to keep the dialog open, or nothing to close it. */
  function form(title, intro, fields, saveLabel, onSave) {
    closeModal();

    lastFocus = document.activeElement;

    modal = document.createElement("div");

    modal.className = "ccx-modal";

    modal.innerHTML = '<div class="ccx-dialog" role="dialog" aria-modal="true" aria-labelledby="ccx-dlg-title"><form novalidate><h2 id="ccx-dlg-title">' +
esc(title) + "</h2>" + (intro ? '<p class="ccx-dlg-intro">' + esc(intro) + "</p>" : "") +
      '<div class="ccx-form-grid">' + fields.map(fieldHTML).join("") + '</div><p class="ccx-form-err" role="alert"></p><div class="ccx-dlg-actions"><button type="button" class="ccx-btn ghost" data-close>Cancel</button><button type="submit" class="ccx-btn">' + esc(saveLabel || "Save") +
"</button></div></form></div>";

    document.body.appendChild(modal);

    document.addEventListener("keydown", onKey);

    modal.addEventListener("click", function (e) { if (e.target === modal || e.target.hasAttribute("data-close")) closeModal(); });

    var fm = modal.querySelector("form"), err = modal.querySelector(".ccx-form-err");

    fm.addEventListener("submit", function (e) {
      e.preventDefault();

      var out = {}, problem = "";

      fields.forEach(function (f) {
        if (!f.key || problem) return;

        var el = fm.elements[f.key];

        if (f.type === "checkbox") { out[f.key] = el.checked; return; }

        var raw = String(el.value).trim();

        if (f.required && !raw) { problem = "Enter " + f.label.toLowerCase() + "."; return; }

        if (f.type === "money") { var c = S.toCents(raw); if (c === null) problem = f.label + ": enter an amount like 250 or 250.50."; else out[f.key] = c; }

        else if (f.type === "int") { if (raw === "") out[f.key] = 0; else if (!/^\d+$/.test(raw)) problem = f.label + ": enter a whole number of 0 or more.";
else out[f.key] = parseInt(raw, 10); }

        else out[f.key] = raw;
      });

      if (!problem) problem = onSave(out) || "";

      if (problem) { err.textContent = problem; return; }

      closeModal();
    });

    var first = fm.querySelector("input,select,textarea"); if (first) first.focus();
  }

  function confirmBox(title, text, yes, onYes) {
    form(title, text, [], yes, function () { onYes(); });
  }

  function toast(msg) {
    var t = document.getElementById("ccx-toast");

    if (!t) { t = document.createElement("div"); t.id = "ccx-toast"; t.className = "ccx-toast"; t.setAttribute("role", "status"); document.body.appendChild(t);
}

    t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(function () { t.hidden = true; }, 3200);
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type || "text/csv" }), a = document.createElement("a");

    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();

    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  function csv(rows) { return rows.map(function (r) { return r.map(function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' +
v.replace(/"/g, '""') + '"' : v; }).join(","); }).join("\n"); }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return
false; });

    return Promise.resolve(false);
  }

  root.CCUI = { esc: esc, date: date, rel: rel, pill: pill, strip: strip, queue: queue, table: table, btn: btn, filterBar: filterBar, bars: bars, form: form,
confirmBox: confirmBox, closeModal: closeModal, toast: toast, download: download, csv: csv, copy: copy };

})(window);
