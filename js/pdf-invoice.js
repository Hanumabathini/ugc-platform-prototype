/* A small PDF writer for invoices: real .pdf files with no outside library.

   Uses the built-in Helvetica fonts (WinAnsi), one or more A4 pages, text and hairlines only.

   PDFInvoice.download(filename, doc) where doc = { title, number, meta:[[label,value]], from, billTo,
   lines:[{label, amount}], totals:[[label, amount, bold]], notes:[string], sample:boolean }.

   Names: WinAnsi cannot hold every script, so text is transliterated before it
   reaches the PDF (NFKD + strip diacritics, plus a small map for Latin ligatures,
   Greek and Cyrillic). Nothing becomes "?": unmapped characters are dropped from
   the PDF bytes only. Callers MUST keep the original name in the on-screen HTML
   view and use PDFInvoice.sanitize() only for the PDF bytes.

   Invoice numbers: normalised to INV-#### (any DEM marker is stripped).
   Sample invoices are labelled "Sample" in the document body, never in the number.
   Producer string is "CreatorsHire". */
(function (root) {

  "use strict";

  var W = 595.28, H = 841.89, M = 56;

  /* Small transliteration map for characters NFKD cannot reduce to ASCII.
     Latin ligatures / special letters, Greek, Cyrillic. Anything still outside
     WinAnsi after this map is dropped (never rendered as "?"). */
  var TRANSLIT = {
    "ß": "ss", "ẞ": "SS", "æ": "ae", "Æ": "AE", "œ": "oe", "Œ": "OE",
    "ø": "o", "Ø": "O", "đ": "d", "Đ": "D", "ł": "l", "Ł": "L",
    "þ": "th", "Þ": "Th", "ð": "d", "Ð": "D", "ħ": "h", "Ħ": "H",
    "ŋ": "n", "Ŋ": "N", "ı": "i", "ŧ": "t", "Ŧ": "T",
    "α": "a", "β": "b", "γ": "g", "δ": "d", "ε": "e", "ζ": "z", "η": "e",
    "θ": "th", "ι": "i", "κ": "k", "λ": "l", "μ": "m", "ν": "n", "ξ": "x",
    "ο": "o", "π": "p", "ρ": "r", "σ": "s", "ς": "s", "τ": "t", "υ": "y",
    "φ": "ph", "χ": "ch", "ψ": "ps", "ω": "o",
    "Α": "A", "Β": "B", "Γ": "G", "Δ": "D", "Ε": "E", "Ζ": "Z", "Η": "E",
    "Θ": "Th", "Ι": "I", "Κ": "K", "Λ": "L", "Μ": "M", "Ν": "N", "Ξ": "X",
    "Ο": "O", "Π": "P", "Ρ": "R", "Σ": "S", "Τ": "T", "Υ": "Y",
    "Φ": "Ph", "Χ": "Ch", "Ψ": "Ps", "Ω": "O",
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e",
    "ж": "zh", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m",
    "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u",
    "ф": "f", "х": "kh", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sch",
    "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
    "А": "A", "Б": "B", "В": "V", "Г": "G", "Д": "D", "Е": "E", "Ё": "E",
    "Ж": "Zh", "З": "Z", "И": "I", "Й": "Y", "К": "K", "Л": "L", "М": "M",
    "Н": "N", "О": "O", "П": "P", "Р": "R", "С": "S", "Т": "T", "У": "U",
    "Ф": "F", "Х": "Kh", "Ц": "Ts", "Ч": "Ch", "Ш": "Sh", "Щ": "Sch",
    "Ъ": "", "Ы": "Y", "Ь": "", "Э": "E", "Ю": "Yu", "Я": "Ya"
  };

  /* Transliterate + NFKD-normalize + strip diacritics. Returns text safe for
     WinAnsi. NFKD runs FIRST so accented Greek/Cyrillic (έ, ό, й) reduce to
     their base letters before the map runs; ligatures the map then handles.
     Anything still outside WinAnsi is dropped here, never rendered as "?".
     The original string is untouched; callers show the original on screen
     and pass the result only to the PDF. */
  function sanitize(s) {
    var str = String(s == null ? "" : s);
    var decomposed = str.normalize ? str.normalize("NFKD") : str;
    decomposed = decomposed.replace(/[\u0300-\u036f]/g, "");
    var out = "";
    for (var i = 0; i < decomposed.length; i++) {
      var ch = decomposed.charAt(i);
      if (TRANSLIT[ch] !== undefined) { out += TRANSLIT[ch]; continue; }
      var c = ch.charCodeAt(0);
      if (c <= 255 || WIN[ch] !== undefined) out += ch; /* else drop: no "?" */
    }
    return out;
  }

  /* Demo invoice numbers are INV-####. Any DEM marker (sample/demo) is
     stripped here, so it can never reach the document. */
  function normalizeNumber(n) {
    /* Numbers issued by the shared record (INV-<year>-<sequence>) are kept exactly. */
    if (/^INV-\d{4}-\d{4,}$/.test(String(n == null ? "" : n))) return String(n);
    var digits = String(n == null ? "" : n).replace(/DEM/gi, "").match(/\d+/);
    if (!digits) return "INV-0000";
    return "INV-" + ("0000" + digits[0]).slice(-4);
  }

  /* Map text to WinAnsi bytes and escape PDF string syntax. Input is sanitized
     first; any character still outside WinAnsi is dropped, never "?" (63). */
  var WIN = { "€": 128, "‚": 130, "„": 132, "…": 133, "–": 150, "—": 151, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "™": 153, "−": 45, "×": 215, "·": 183, "²": 178 };

  function enc(s) {
    var out = "";
    sanitize(s).split("").forEach(function (ch) {
      var c = ch.charCodeAt(0);

      if (WIN[ch] !== undefined) c = WIN[ch];
      else if (c > 255) return; /* drop: no "?" placeholders in invoices */

      var t = String.fromCharCode(c);

      if (t === "(" || t === ")" || t === "\\") t = "\\" + t;

      out += c < 32 || c > 126 ? "\\" + ("00" + c.toString(8)).slice(-3) : t;
    });

    return out;
  }

  /* Helvetica widths (per 1000 em) for ASCII, enough to wrap and right-align. */
  var HW =
[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];

  function width(s, size, bold) {
    var w = 0; sanitize(s).split("").forEach(function (ch) { var c = ch.charCodeAt(0); w += (c >= 32 && c <= 126 ? HW[c - 32] : 556) * (bold ? 1.06 : 1); });
    return w * size / 1000;
  }

  function wrap(s, size, max, bold) {
    var words = sanitize(s).split(/\s+/), lines = [], cur = "";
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
    var number = normalizeNumber(doc.number);

    /* heading */
    text(M, doc.title || "Invoice", 26, true, "0.071 0.231 0.251"); y -= 22;

    text(M, number, 12, true); y -= 20;

    /* Sample invoices are labelled in the document body, never in the number. */
    if (doc.sample || doc.isSample) { text(M, "Sample - not a payable invoice", 10, false, "0.35 0.40 0.42"); y -= 20; }

    y -= 6;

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

    var info = add("<< /Title (" + enc((doc.title || "Invoice") + " " + number) + ") /Producer (CreatorsHire) >>");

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

  root.PDFInvoice = { build: build, download: download, sanitize: sanitize, normalizeNumber: normalizeNumber };

})(typeof window !== "undefined" ? window : globalThis);
