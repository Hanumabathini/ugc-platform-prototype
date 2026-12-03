/* A small PDF writer for invoices: real .pdf files with no outside library.
   Uses the built-in Helvetica fonts (WinAnsi), one or more A4 pages, text and hairlines only.
   PDFInvoice.download(filename, doc) where doc = { title, number, meta:[[label,value]], from, billTo,
   lines:[{label, amount}], totals:[[label, amount, bold]], notes:[string] }. */
(function (root) {
  "use strict";
  var W = 595.28, H = 841.89, M = 56;

  /* Map text to WinAnsi bytes and escape PDF string syntax. */
  var WIN = { "€": 128, "‚": 130, "„": 132, "…": 133, "–": 150, "—": 151, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "™": 153, "−": 45, "×": 215, "·": 183, "²": 178 };
  function enc(s) {
    var out = "";
    String(s == null ? "" : s).split("").forEach(function (ch) {
      var c = ch.charCodeAt(0);
      if (WIN[ch] !== undefined) c = WIN[ch];
      else if (c > 255) c = 63; /* ? */
      var t = String.fromCharCode(c);
      if (t === "(" || t === ")" || t === "\\") t = "\\" + t;
      out += c < 32 || c > 126 ? "\\" + ("00" + c.toString(8)).slice(-3) : t;
    });
    return out;
  }
  /* Helvetica widths (per 1000 em) for ASCII, enough to wrap and right-align. */
  var HW = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  function width(s, size, bold) {
    var w = 0; String(s).split("").forEach(function (ch) { var c = ch.charCodeAt(0); w += (c >= 32 && c <= 126 ? HW[c - 32] : 556) * (bold ? 1.06 : 1); });
    return w * size / 1000;
  }
  function wrap(s, size, max, bold) {
    var words = String(s || "").split(/\s+/), lines = [], cur = "";
    words.forEach(function (w) { var t = cur ? cur + " " + w : w; if (width(t, size, bold) > max && cur) { lines.push(cur); cur = w; } else cur = t; });
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  }

  function build(doc) {
    var pages = [], ops = [], y = H - M;
    function page() { if (ops.length) pages.push(ops.join("\n")); ops = []; y = H - M; }
    function need(h) { if (y - h < M) page(); }
    function text(x, s, size, bold, color) {
      ops.push("BT " + (color || "0.125 0.157 0.173") + " rg /" + (bold ? "F2" : "F1") + " " + size + " Tf " + x.toFixed(2) + " " + y.toFixed(2) + " Td (" + enc(s) + ") Tj ET");
    }
    function right(xr, s, size, bold) { text(xr - width(s, size, bold), s, size, bold); }
    function rule(w) { ops.push("0.80 0.84 0.84 RG " + (w || 0.6) + " w " + M + " " + (y).toFixed(2) + " m " + (W - M) + " " + (y).toFixed(2) + " l S"); }
    var inner = W - 2 * M;

    /* heading */
    text(M, doc.title || "Invoice", 26, true, "0.071 0.231 0.251"); y -= 22;
    text(M, doc.number || "", 12, true); y -= 26;
    (doc.meta || []).forEach(function (r) { need(16); text(M, r[0], 9, false, "0.35 0.40 0.42"); text(M + 120, r[1], 10); y -= 15; });
    y -= 10;
    /* parties */
    var colW = inner / 2 - 10, top = y;
    function block(x, label, body) {
      var yy = top; ops.push("BT 0.35 0.40 0.42 rg /F2 9 Tf " + x + " " + yy.toFixed(2) + " Td (" + enc(label.toUpperCase()) + ") Tj ET"); yy -= 15;
      String(body || "").split(/\n/).forEach(function (ln) { wrap(ln, 10, colW).forEach(function (w) { ops.push("BT 0.125 0.157 0.173 rg /F1 10 Tf " + x + " " + yy.toFixed(2) + " Td (" + enc(w) + ") Tj ET"); yy -= 13; }); });
      return yy;
    }
    var y1 = block(M, "From", doc.from), y2 = block(M + inner / 2 + 10, "Bill to", doc.billTo);
    y = Math.min(y1, y2) - 18;
    /* lines */
    need(40); text(M, "DESCRIPTION", 9, true, "0.35 0.40 0.42"); right(W - M, "AMOUNT", 9, true); y -= 8; rule(0.8); y -= 16;
    (doc.lines || []).forEach(function (l) {
      var wl = wrap(l.label, 10, inner - 120);
      need(wl.length * 13 + 10);
      right(W - M, l.amount, 10, false);
      wl.forEach(function (w) { text(M, w, 10); y -= 13; });
      y -= 4; rule(0.4); y -= 14;
    });
    (doc.totals || []).forEach(function (t) { need(18); text(W - M - 220, t[0], t[2] ? 11 : 10, !!t[2]); right(W - M, t[1], t[2] ? 11 : 10, !!t[2]); y -= t[2] ? 20 : 15; });
    y -= 12;
    (doc.notes || []).forEach(function (n) { wrap(n, 9, inner).forEach(function (w) { need(13); text(M, w, 9, false, "0.35 0.40 0.42"); y -= 12; }); y -= 4; });
    page();

    /* assemble objects */
    var objs = [];
    function add(s) { objs.push(s); return objs.length; }
    var catalog = add(""), pagesId = add(""), f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"), f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    var kids = pages.map(function (c) {
      var content = add("<< /Length " + c.length + " >>\nstream\n" + c + "\nendstream");
      return add("<< /Type /Page /Parent " + pagesId + " 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /Font << /F1 " + f1 + " 0 R /F2 " + f2 + " 0 R >> >> /Contents " + content + " 0 R >>");
    });
    objs[catalog - 1] = "<< /Type /Catalog /Pages " + pagesId + " 0 R >>";
    objs[pagesId - 1] = "<< /Type /Pages /Kids [" + kids.map(function (k) { return k + " 0 R"; }).join(" ") + "] /Count " + kids.length + " >>";
    var info = add("<< /Title (" + enc((doc.title || "Invoice") + " " + (doc.number || "")) + ") /Producer (Creator Hub prototype) >>");
    var out = "%PDF-1.4\n", offs = [];
    objs.forEach(function (o, i) { offs.push(out.length); out += (i + 1) + " 0 obj\n" + o + "\nendobj\n"; });
    var xref = out.length;
    out += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n" + offs.map(function (o) { return ("0000000000" + o).slice(-10) + " 00000 n \n"; }).join("");
    out += "trailer\n<< /Size " + (objs.length + 1) + " /Root " + catalog + " 0 R /Info " + info + " 0 R >>\nstartxref\n" + xref + "\n%%EOF";
    return out;
  }
  function bytes(str) { var u = new Uint8Array(str.length); for (var i = 0; i < str.length; i++) u[i] = str.charCodeAt(i) & 255; return u; }
  function download(filename, doc) {
    var blob = new Blob([bytes(build(doc))], { type: "application/pdf" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  root.PDFInvoice = { build: build, download: download };
})(typeof window !== "undefined" ? window : globalThis);
