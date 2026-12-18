/* Creator profile on the shared database (HC-04.02-04.05), for signed-in creators.
 *
 * profiles.js keeps rendering the profile and the #/join editor. For a signed-in creator this file
 * makes the server the source of truth (20261203073000_creator_profiles.sql):
 *   - on sign-in my_creator_profile() is loaded and written into the per-account profile cache;
 *   - "Publish profile" / "Save changes" also calls save_creator_profile(); the server cleans and
 *     validates everything and returns the saved profile, which replaces the cache;
 *   - portfolio files go to the private portfolio-media bucket and are checked by the
 *     portfolio-media Edge Function before they can be attached; they are shown through
 *     short-lived signed URLs;
 *   - onboarding (HC-04.01): my_creator_profile() also returns the four onboarding steps checked on the
 *     server (20261203075000_onboarding_concept_link.sql); onboardingHtml() shows the missing ones with a
 *     link to that editor step, and the list is re-read after every save;
 *   - paid work (HC-04.06, 20261203076000_portfolio_consent.sql): a paid piece is linked to one of the
 *     creator's signed deals (the brand is asked and decides on that deal page, js/consent-live.js) or,
 *     when it was made off CreatorsHire, the creator confirms the brand agreed. Until then the server
 *     hides it from everyone else; the creator sees it labelled;
 *   - #/in/<uuid> renders a real creator's profile through creator_profile(), which the server only
 *     returns to the creator, to signed-in accounts when the creator is listed, and to businesses
 *     in a deal with the creator.
 * Signed out (the demo) nothing here runs and profiles.js behaves exactly as before. */
(function (root) {
  "use strict";
  var TYPES = { "image/jpeg": 5242880, "image/png": 5242880, "image/webp": 5242880, "video/mp4": 52428800, "video/quicktime": 52428800 };
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var S = { creator: false, loaded: false, server: null, onboarding: null, deals: [], state: "", msg: "", at: null, urls: {}, uid: null };

  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fail(e) { throw new Error((e && (e.message || e.error_description)) || "That did not work."); }
  function rpc(name, args) {
    var c = client(); if (!c) return Promise.reject(new Error("Sign in to save your profile."));
    return c.rpc(name, args || {}).then(function (r) { if (r.error) fail(r.error); return r.data; });
  }
  function fnError(error) {
    var ctx = error && error.context;
    if (ctx && typeof ctx.json === "function") return ctx.json().then(function (b) { fail({ message: b && b.error }); }, function () { fail(error); });
    fail(error);
  }
  function hash() { return String(location.hash || ""); }
  function time(d) { return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); }

  /* server JSON <-> the editor's stored shape */
  function fromServer(j) {
    var a = j.availability || {};
    return {
      name: j.name || "", pron: j.pron || "", headline: j.headline || "", loc: j.loc || "", about: j.about || "", listed: !!j.listed, avatar_url: j.avatar_url || "",
      niches: j.niches || [], skills: j.skills || [], formats: j.formats || [], offers: j.services || [], langs: j.langs || [],
      rate: j.rate == null ? "" : j.rate, turn: j.turn == null ? "" : j.turn, usage: j.usage || [], openTo: j.openTo !== false,
      availability: { status: a.status || "available", from: a.from || "", capacity: a.capacity == null ? "" : a.capacity, note: a.note || "" },
      portfolio: (j.portfolio || []).map(function (x) {
        var m = x.media || null;
        return { title: x.title, type: x.type || "", brand: x.brand || "", format: x.format || "", link: x.link || "", result: x.result || "",
          media: m ? m.id : "", mediaPath: m ? m.path : "", mediaMime: m ? m.mime : "", mediaName: m ? m.name : "", image_url: x.image_url || "",
          deal: x.deal || "", dealTitle: x.dealTitle || "", attested: !!x.attested, consent: x.consent || "", shown: x.shown !== false };
      }),
      exp: j.exp || [], partners: j.partners || [], server: { saved: !!j.saved, updated_at: j.updated_at }
    };
  }
  function toServer(d) {
    var a = d.availability || {};
    return {
      name: d.name, pron: d.pron, headline: d.headline, loc: d.loc, about: d.about, listed: !!d.listed,
      niches: d.niches || [], skills: d.skills || [], formats: d.formats || [], services: d.offers || [], langs: d.langs || [],
      rate: d.rate === "" || d.rate == null ? null : String(d.rate), turn: d.turn === "" || d.turn == null ? null : String(d.turn),
      usage: d.usage || [], openTo: d.openTo !== false,
      availability: { status: a.status || "available", from: a.from || "", capacity: a.capacity === "" || a.capacity == null ? "" : String(a.capacity), note: a.note || "" },
      portfolio: (d.portfolio || []).filter(function (x) { return x && String(x.title || "").trim(); }).map(function (x) {
        return { title: x.title, type: x.type, brand: x.brand, format: x.format, link: x.link, result: x.result, media: x.media || "",
          deal: x.type === "paid" ? (x.deal || "") : "", attested: x.type === "paid" && !x.deal && !!x.attested };
      }),
      exp: d.exp || [], partners: d.partners || []
    };
  }
  /* the profile object profiles.js renders, for a creator who is not the viewer */
  function toProfile(j) {
    var d = fromServer(j);
    var p = Object.assign({}, d, {
      kind: "creator", own: !!j.own, real: true, id: j.id, initials: root.pfInitials ? root.pfInitials(d.name) : "", bg: "var(--muted-teal)",
      completed: [], exp: d.exp
    });
    p.services = d.rate !== "" ? [{ name: "UGC video", detail: "Vertical 15–45s, one hook, captions, 1 revision", price: +d.rate, unit: "per video" },
      { name: "Paid usage window", detail: "Licensed per window — " + ((d.usage || []).join(", ") || "ask me"), price: null, unit: "per window" }] : [];
    return p;
  }

  function signUrls(list) {
    var c = client(), paths = (list || []).map(function (x) { return x.mediaPath; }).filter(function (p) { return p && !S.urls[p]; });
    if (!c || !paths.length) return Promise.resolve();
    return c.storage.from("portfolio-media").createSignedUrls(paths, 3600).then(function (r) {
      (r.data || []).forEach(function (x) { if (x.signedUrl && !x.error) S.urls[x.path] = x.signedUrl; });
    }).catch(function () {});
  }
  function cache(j) {
    if (typeof root.pfStore !== "function" || typeof root.pfSave !== "function") return;
    var all = root.pfStore(); all.creator = fromServer(j); root.pfSave(all);
  }
  function rerender() {
    var h = hash();
    try {
      if (/^#\/profile/.test(h) && typeof root.renderCurrentProfile === "function") root.renderCurrentProfile();
      else if (/^#\/join/.test(h) && typeof root.renderJoin === "function" && !root.obActive()) root.renderJoin();
      else if (/^#\/(feed)?$/.test(h) && typeof root.renderHomeProfile === "function") root.renderHomeProfile();
    } catch (e) {}
  }
  function setStatus(state, msg) { S.state = state; S.msg = msg || ""; S.at = new Date(); paintStatus(); }
  function statusHtml() {
    if (!S.creator || !S.state) return "";
    var t = S.state === "saving" ? "Saving to your account…" : S.state === "loading" ? "Loading your profile from your account…"
      : S.state === "saved" ? "Saved to your account · " + time(S.at)
      : S.state === "synced" ? "This profile is saved to your account. Changes you publish are saved there."
      : S.state === "local" ? "This profile is saved only in this browser."
      : S.state === "error" ? "Not saved to your account: " + S.msg + " Your changes are kept in this browser." : "";
    var btn = S.state === "local" ? ' <button type="button" class="pf-btn sm" data-pl-push>Save it to your account</button>'
      : S.state === "error" ? ' <button type="button" class="pf-btn sm" data-pl-push>Try again</button>' : "";
    return '<p class="pl-sync' + (S.state === "error" ? " bad" : "") + '" role="status" data-pl-sync="' + esc(S.state) + '">' + esc(t) + btn + "</p>";
  }
  function onboardingHtml(where) {
    var o = S.creator && S.onboarding;
    if (!o || !o.steps) return "";
    if (o.complete) return "";
    return '<section class="pf-card pf-sec pl-onb" data-pl-onboarding="' + esc(o.done) + "/" + esc(o.total) + '" aria-labelledby="plOnb' + esc(where) + '">' +
      '<img class="pl-onb-art" src="img/illus/onboard-profile.svg" width="240" height="160" alt="">' +
      '<h2 id="plOnb' + esc(where) + '">Finish your creator profile</h2>' +
      '<p class="muted">' + esc(o.done) + " of " + esc(o.total) + " steps done. Brands see a complete profile when you apply or are invited; finish these to be ready to hire.</p>" +
      '<ul class="pl-onb-steps">' + o.steps.map(function (x) {
        return '<li data-step="' + esc(x.key) + '" data-done="' + (x.done ? "1" : "0") + '">' + (x.done ? '<span aria-hidden="true">✓</span> ' : '<span aria-hidden="true">○</span> ') +
          '<span class="sr-only">' + (x.done ? "Done: " : "To do: ") + "</span>" + esc(x.label) +
          (x.done ? "" : ' <button type="button" class="pf-btn sm" data-pl-step="' + esc(x.step) + '">Add</button>') + "</li>";
      }).join("") + "</ul></section>";
  }
  function refreshOnboarding() {
    return rpc("my_creator_profile").then(function (j) { if (j && j.onboarding) S.onboarding = j.onboarding; }, function () {});
  }
  function paintStatus() {
    var el = document.querySelector("[data-pl-sync]");
    if (el) { var tmp = document.createElement("div"); tmp.innerHTML = statusHtml(); if (tmp.firstChild) el.replaceWith(tmp.firstChild); else el.remove(); }
  }

  function load() {
    var c = client(); if (!c) { S.creator = false; S.loaded = false; return Promise.resolve(); }
    var uid = root.CH_AUTH.user.id;
    if (S.loaded && S.uid === uid) return Promise.resolve();
    S.uid = uid; S.urls = {};
    return rpc("my_creator_profile").then(function (j) {
      S.loaded = true;
      if (!j || !UUID.test(String(j.id || ""))) { S.creator = false; return; }
      S.creator = true; S.server = j; S.onboarding = j.onboarding || null;
      rpc("my_deals").then(function (rows) {
        S.deals = (rows || []).filter(function (d) { return d.my_side === "creator" && d.executed_agreement_id; })
          .map(function (d) { return { id: d.brief_id, title: d.title || "Untitled deal", org: d.org_name || "" }; });
      }, function () { S.deals = []; });
      if (j.saved) { cache(j); S.state = "synced"; }
      else S.state = (root.pfStore && root.pfStore().creator) ? "local" : "";
      return signUrls(fromServer(j).portfolio).then(rerender);
    }).catch(function () { S.loaded = false; });
  }
  function push() {
    var s = root.pfStore && root.pfStore().creator;
    if (!s) return Promise.resolve();
    setStatus("saving");
    return rpc("save_creator_profile", { profile: toServer(s) }).then(function (j) {
      if (!j || !UUID.test(String(j.id || ""))) throw new Error("The server did not return your profile.");
      S.server = j; cache(j); setStatus("saved");
      refreshOnboarding().then(rerender);
      var c = client(); if (c) c.functions.invoke("portfolio-media", { body: { action: "purge" } }).catch(function () {});
      return signUrls(fromServer(j).portfolio).then(rerender);
    }, function (e) { setStatus("error", e.message); });
  }
  function upload(file) {
    if (!file) return Promise.reject(new Error("Choose a file."));
    var limit = TYPES[file.type];
    if (!limit) return Promise.reject(new Error("“" + file.name + "” is not a JPEG, PNG or WebP image, or an MP4 or MOV video."));
    if (!file.size) return Promise.reject(new Error("“" + file.name + "” is empty."));
    if (file.size > limit) return Promise.reject(new Error("“" + file.name + "” is larger than " + (limit > 6e6 ? "50" : "5") + " MB."));
    return rpc("reserve_portfolio_media", { file_name: file.name, file_type: file.type, file_bytes: file.size }).then(function (r) {
      var slot = Array.isArray(r) ? r[0] : r, c = client();
      return c.storage.from("portfolio-media").upload(slot.object_path, file, { upsert: false, contentType: file.type, cacheControl: "0" }).then(function (u) {
        if (u.error) fail(u.error);
        return c.functions.invoke("portfolio-media", { body: { action: "verify", media: slot.media_id } });
      }).then(function (res) {
        if (res.error) return fnError(res.error);
        if (!res.data || res.data.state !== "verified") throw new Error("“" + file.name + "” was rejected: " + ((res.data && res.data.reason) || "the bytes are not an image or video."));
        return signUrls([{ mediaPath: slot.object_path }]).then(function () {
          return { id: slot.media_id, path: slot.object_path, mime: file.type, name: file.name };
        });
      });
    });
  }
  function renderPublic(el, id) {
    el.innerHTML = '<div class="pf-card pf-sec" data-pl-public="loading"><p class="muted">Loading profile…</p></div>';
    return rpc("creator_profile", { target: id }).then(function (j) {
      if (!j || !UUID.test(String(j.id || ""))) throw new Error("Profile not found.");
      var p = toProfile(j);
      return signUrls(p.portfolio).then(function () {
        el.innerHTML = root.profileHTML(p);
        var first = el.firstElementChild; if (first) first.setAttribute("data-pl-public", "ready");
        /* Competitor-study item 4: on-time delivery record, computed on the server. */
        if (first) first.insertAdjacentHTML("afterend", '<div class="pf-card pf-sec tr-sec" data-track-profile><h2>Track record</h2><p data-track-c="' + esc(p.id || j.id) + '" data-track-full></p>' +
          '<p class="small muted">On time means the first submission arrived by the agreed date, including deadline extensions both sides approved. Deals cancelled before the date are left out.</p></div>' +
          '<div class="pf-card pf-sec rv-sec" data-review-profile><h2>Reviews</h2><p data-review-c="' + esc(p.id || j.id) + '"></p><div data-review-list-c="' + esc(p.id || j.id) + '"></div>' +
          '<p class="small muted">Left by brands after a closed or completed deal. A review is published once both sides have reviewed, or 14 days after it was left.</p></div>');
        document.title = (p.name ? p.name + ", " : "") + "CreatorsHire";
      });
    }).catch(function (e) {
      el.innerHTML = '<div class="pf-card pf-sec" data-pl-public="error"><h2>Profile not found</h2><p>' + esc(e.message) +
        ' Creators choose who can open their profile: listed profiles are open to signed-in accounts, others only to businesses in a deal with them.</p></div>';
    });
  }

  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest("[data-pl-push]");
    if (b) { e.preventDefault(); push(); return; }
    var st = e.target && e.target.closest && e.target.closest("[data-pl-step]");
    if (st && typeof root.editProfile === "function") { e.preventDefault(); root.editProfile(+st.getAttribute("data-pl-step") || 1); }
  });
  document.addEventListener("ch-auth-ready", function () { load(); });
  if (client()) load();

  /* Publishing in the editor also saves to the account. */
  if (typeof root.obPublish === "function") {
    var orig = root.obPublish;
    root.obPublish = function () {
      var live = S.creator && client() && root.obKind && root.obKind() === "creator";
      var r = orig.apply(this, arguments);
      if (live) push();
      return r;
    };
  }

  root.ProfileLive = {
    enabled: function () { return !!(S.creator && client()); },
    isRealId: function (id) { return UUID.test(String(id || "")); },
    url: function (path) { return (path && S.urls[path]) || ""; },
    statusHtml: statusHtml, onboardingHtml: onboardingHtml, deals: function () { return S.deals.slice(); }, upload: upload, push: push, load: load, renderPublic: renderPublic,
    toServer: toServer, fromServer: fromServer, toProfile: toProfile,
    _state: S
  };
})(typeof window !== "undefined" ? window : this);
