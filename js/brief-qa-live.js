/* Brief Q&A and one screening question (research idea A2, switch "brief_qa"). Server: 20261203131000_brief_qa.sql.
 *   Creators, open briefs: "Questions" lists answered questions (public) and the creator's own waiting ones, with an
 *     Ask form. A brief with a screening question adds a required answer box to Apply; applying then goes through
 *     apply_with_answer (DealData.live.apply is wrapped). Contact details are refused by the server.
 *   Brand desk, open briefs: set or remove the screening question; answer each question once (public) or hide it;
 *     each applicant's screening answer shows under their name.
 * One brief_qa_summary call covers every brief on screen; question lists load when opened.
 */
(function (root) {
  "use strict";
  if (root.CH_FEATURES && root.CH_FEATURES.brief_qa === false) return;
  var sum = {}, lists = {}, answers = {}, pendingAnswer = null, wrapped = false, t = 0, loading = false;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function client() { var A = root.CH_AUTH; return A && A.user && !A.demo && A.client ? A.client : null; }
  function rpc(name, args) { var c = client(); if (!c) return Promise.reject(new Error("Sign in first.")); return c.rpc(name, args).then(function (r) { if (r.error) throw new Error(r.error.message || "Request failed."); return r.data; }); }
  function day(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
  function creatorRows() { return Array.prototype.slice.call(document.querySelectorAll("[data-live-open] > li")).map(function (li) { var x = li.querySelector("[data-track-b]"); return x ? [li, x.getAttribute("data-track-b")] : null; }).filter(Boolean); }
  function brandRows() { return Array.prototype.slice.call(document.querySelectorAll('[data-live-briefs] > li')).map(function (li) { var x = li.querySelector('form[data-live-form="cap"][data-brief]'); return x ? [li, x.getAttribute("data-brief"), x] : null; }).filter(Boolean); }

  /* ---------- Creator side ---------- */
  function qList(rows, brand) {
    if (!rows.length) return '<p class="ccx-muted small" data-qa-empty>' + (brand ? "No questions yet." : "No answered questions yet. Ask below; the answer is shown to everyone.") + "</p>";
    return '<ul class="qa-list">' + rows.map(function (q) {
      return '<li data-qa-q="' + esc(q.id) + '"><p class="qa-ask"><b>Q</b> ' + esc(q.body) + (brand && q.asker_name ? ' <span class="ccx-muted small">· ' + esc(q.asker_name) + "</span>" : "") + (q.mine ? ' <span class="ccx-muted small">· your question</span>' : "") + "</p>" +
        (q.answer ? '<p class="qa-ans"><b>A</b> ' + esc(q.answer) + ' <span class="ccx-muted small">' + esc(day(q.answered_at)) + "</span></p>"
          : brand ? '<form class="qa-form" data-qa-answer-form="' + esc(q.id) + '"><label>Answer (shown to everyone who can see the brief) <textarea name="answer" rows="2" maxlength="1000" required></textarea></label><div class="dr-row"><button class="ccx-btn small" type="submit">Answer</button> <button class="ccx-btn small ghost" type="button" data-qa-hide="' + esc(q.id) + '">Hide question</button></div></form>'
          : '<p class="ccx-muted small" data-qa-waiting>Waiting for the brand to answer.</p>') + "</li>";
    }).join("") + "</ul>";
  }
  function askForm(id) {
    return '<form class="qa-form" data-qa-ask="' + esc(id) + '"><label>Ask the brand <textarea name="q" rows="2" minlength="5" maxlength="500" required placeholder="Ask about the deliverables, timing or product. No contact details."></textarea></label><div class="dr-row"><button class="ccx-btn small" type="submit">Ask</button></div></form>';
  }
  function summaryText(s, brand) {
    if (!s) return "Questions";
    var bits = [s.answered + " answered"]; if (s.waiting) bits.push(s.waiting + (brand ? " to answer" : " waiting"));
    return "Questions (" + bits.join(", ") + ")";
  }
  function paintCreator() {
    creatorRows().forEach(function (r) {
      var li = r[0], id = r[1], s = sum[id];
      var d = li.querySelector('[data-qa-b="' + id + '"]');
      if (!d) {
        var anchor = li.querySelector("[data-review-list-b]") || li.querySelector("[data-track-b]");
        anchor.insertAdjacentHTML("afterend", '<details class="qa-box" data-qa-b="' + esc(id) + '"><summary data-qa-sum></summary><div data-qa-body><p class="ccx-muted small">Loading…</p></div><p class="qa-msg" data-qa-msg role="status"></p></details>');
        d = li.querySelector('[data-qa-b="' + id + '"]');
      }
      var st = summaryText(s, false), sm = d.querySelector("[data-qa-sum]");
      if (sm.textContent !== st) sm.textContent = st;
      var f = li.querySelector('form[data-live-form="apply"]');
      if (f && s && s.screening_question && !f.querySelector("[data-qa-screen]")) {
        var btn = f.querySelector('button[type="submit"]');
        btn.insertAdjacentHTML("beforebegin", '<label class="qa-screen" data-qa-screen>Question from the brand: <b>' + esc(s.screening_question) + '</b> <textarea name="screening" rows="2" maxlength="1000" required></textarea></label>');
      }
    });
  }
  function openBox(d) {
    var id = d.getAttribute("data-qa-b") || d.getAttribute("data-qa-brand-list"), brand = d.hasAttribute("data-qa-brand-list"), body = d.querySelector("[data-qa-body]");
    rpc("brief_questions", { target_brief: id }).then(function (rows) {
      lists[id] = rows || [];
      body.innerHTML = qList(lists[id], brand) + (brand ? "" : askForm(id));
    }, function (e) { body.innerHTML = '<p class="ccx-error">' + esc(e.message) + "</p>"; });
  }
  function say(box, text, bad) { var m = box.querySelector("[data-qa-msg]"); if (m) { m.textContent = text; m.className = bad ? "ccx-error" : "qa-msg"; m.setAttribute("role", bad ? "alert" : "status"); } }

  /* ---------- Brand side ---------- */
  function paintBrand() {
    brandRows().forEach(function (r) {
      var li = r[0], id = r[1], cap = r[2], s = sum[id];
      var box = li.querySelector('[data-qa-brand="' + id + '"]');
      if (!box) {
        cap.insertAdjacentHTML("afterend", '<div class="qa-brand" data-qa-brand="' + esc(id) + '">' +
          '<form class="dr-row qa-screen-form" data-qa-screen-form="' + esc(id) + '"><label>Screening question (optional, one) <input name="q" maxlength="300" placeholder="Do you have dry skin?"></label><button class="ccx-btn small ghost" type="submit">Save question</button></form>' +
          '<details class="qa-box" data-qa-brand-list="' + esc(id) + '"><summary data-qa-sum></summary><div data-qa-body><p class="ccx-muted small">Loading…</p></div></details><p class="qa-msg" data-qa-msg role="status"></p></div>');
        box = li.querySelector('[data-qa-brand="' + id + '"]');
      }
      var inp = box.querySelector('[data-qa-screen-form] input');
      if (s && !inp.hasAttribute("data-qa-filled")) { inp.setAttribute("data-qa-filled", ""); if (!inp.value && s.screening_question) inp.value = s.screening_question; }
      var st = summaryText(s, true), sm = box.querySelector("[data-qa-sum]");
      if (sm.textContent !== st) sm.textContent = st;
      var a = answers[id] || [];
      a.forEach(function (x) {
        var who = li.querySelector('[data-track-c="' + x.creator_id + '"]');
        if (who && !li.querySelector('[data-qa-answer-of="' + x.application_id + '"]')) who.insertAdjacentHTML("beforebegin", '<span class="qa-applicant" data-qa-answer-of="' + esc(x.application_id) + '"><b>' + esc(x.question) + "</b> " + esc(x.answer) + "</span><br>");
      });
    });
  }

  function load() {
    if (loading || !client()) return;
    var ids = creatorRows().map(function (r) { return r[1]; }).concat(brandRows().map(function (r) { return r[1]; }));
    var need = ids.filter(function (id, i) { return ids.indexOf(id) === i && !(id in sum); });
    paintCreator(); paintBrand();
    if (!need.length) return;
    loading = true;
    need.forEach(function (id) { sum[id] = null; });
    rpc("brief_qa_summary", { target_briefs: need.slice(0, 100) }).then(function (rows) {
      (Array.isArray(rows) ? rows : []).forEach(function (r) { sum[r.brief_id] = r; });
      var brandIds = brandRows().map(function (r) { return r[1]; });
      return Promise.all(brandIds.filter(function (id) { return sum[id] && sum[id].screening_question && !answers[id]; }).map(function (id) {
        return rpc("brief_screening_answers", { target_brief: id }).then(function (a) { answers[id] = a || []; }, function () { answers[id] = []; });
      }));
    }).then(function () { loading = false; paintCreator(); paintBrand(); }, function () { loading = false; });
  }
  function refresh(id) { delete sum[id]; delete answers[id]; load(); }

  function wrap() {
    var L = root.DealData && root.DealData.live; if (!L || wrapped || !L.apply) return;
    var orig = L.apply; wrapped = true;
    L.apply = function (briefId, version, note) {
      var a = pendingAnswer; pendingAnswer = null;
      if (a && a.brief === briefId) return rpc("apply_with_answer", { target_brief: briefId, read_version: version, application_note: note || "", screening_answer: a.text });
      return orig.apply(this, arguments);
    };
  }

  if (typeof document !== "undefined") {
    document.addEventListener("toggle", function (ev) { var d = ev.target; if (d.matches && d.matches("[data-qa-b], [data-qa-brand-list]") && d.open) openBox(d); }, true);
    document.addEventListener("submit", function (ev) {
      var f = ev.target; if (!f.matches) return;
      if (f.matches('form[data-live-form="apply"]')) {
        var sc = f.querySelector('[name="screening"]');
        pendingAnswer = sc ? { brief: f.getAttribute("data-brief"), text: String(sc.value || "").trim() } : null;
        if (sc && !pendingAnswer.text) { ev.preventDefault(); ev.stopPropagation(); pendingAnswer = null; sc.focus(); }
        return;
      }
      var ask = f.getAttribute("data-qa-ask"), ans = f.getAttribute("data-qa-answer-form"), scr = f.getAttribute("data-qa-screen-form");
      if (!ask && !ans && !scr) return;
      ev.preventDefault(); ev.stopPropagation();
      var box = f.closest("[data-qa-b], [data-qa-brand]"), btns = f.querySelectorAll("button");
      Array.prototype.forEach.call(btns, function (b) { b.disabled = true; });
      var done = function (msg, id) { say(box, msg, false); refresh(id); var d = box.matches("[data-qa-b]") ? box : box.querySelector("[data-qa-brand-list]"); if (d && d.open) openBox(d); };
      var fail = function (e) { Array.prototype.forEach.call(btns, function (b) { b.disabled = false; }); say(box, e.message, true); };
      if (ask) rpc("ask_brief_question", { target_brief: ask, question: String(f.elements.q.value || "").trim() }).then(function () { done("Sent. You will be notified when the brand answers; the answer is public.", ask); }, fail);
      else if (ans) { var bid = box.getAttribute("data-qa-brand"); rpc("answer_brief_question", { target_question: ans, answer_text: String(f.elements.answer.value || "").trim() }).then(function () { done("Answered. Everyone who can see the brief now sees it.", bid); }, fail); }
      else rpc("set_screening_question", { target_brief: scr, question: String(f.elements.q.value || "").trim() }).then(function (q) {
        Array.prototype.forEach.call(btns, function (b) { b.disabled = false; });
        say(box, q ? "Saved. Applicants now answer it to apply." : "Removed. Applying no longer asks a question."); refresh(scr);
      }, fail);
    }, true);
    document.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-qa-hide]"); if (!b) return;
      ev.preventDefault();
      var box = b.closest("[data-qa-brand]"), bid = box.getAttribute("data-qa-brand"); b.disabled = true;
      rpc("hide_brief_question", { target_question: b.getAttribute("data-qa-hide") }).then(function () { say(box, "Hidden."); refresh(bid); var d = box.querySelector("[data-qa-brand-list]"); if (d.open) openBox(d); }, function (e) { b.disabled = false; say(box, e.message, true); });
    });
  }
  function soon() { if (t) return; t = setTimeout(function () { t = 0; wrap(); load(); }, 60); }
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    var start = function () {
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) for (var j = 0; j < list[i].addedNodes.length; j++) {
          var n = list[i].addedNodes[j];
          if (n.nodeType !== 1 || (n.closest && n.closest("[data-qa-b], [data-qa-brand], [data-qa-screen], [data-qa-answer-of]"))) continue;
          soon(); return;
        }
      }).observe(document.body, { childList: true, subtree: true });
      soon();
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
    document.addEventListener("ch-auth-ready", soon);
  }
  root.CH_BRIEF_QA = { qList: qList };
})(typeof window !== "undefined" ? window : this);
