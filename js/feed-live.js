/* Community feed on the shared database (HC-06), for signed-in accounts.
 *
 * Same single-column layout and card markup as the sample feed (HC-17.01), but every post,
 * comment, reaction, follow and report is a row in creator-hub-beta
 * (20261203067000_community_feed.sql). Images go to the private post-media bucket and are
 * checked by the feed-media Edge Function before they can be attached; they are shown
 * through short-lived signed URLs. No sample posts are shown to real accounts.
 *
 * window.FeedLive.mount(root, opts) renders into [data-feed-live] inside root.
 * opts: { mode, search, tag, onTag(tag) } */
(function (root) {
  "use strict";
  var IMG_TYPES = { "image/jpeg": 1, "image/png": 1, "image/webp": 1 };
  var IMG_LIMIT = 5242880, PAGE = 20;
  var KINDS = [["applause", "👏", "Applause"], ["insight", "💡", "Insight"]];

  function client() { var A = root.CH_AUTH; return A && A.configured && A.client && A.user && !A.demo ? A.client : null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function initials(n) { return String(n || "?").trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join("") || "?"; }
  function when(t) {
    var d = new Date(t), s = (Date.now() - d.getTime()) / 1000;
    if (s < 60) return "Just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
  }
  function fail(e) { throw new Error((e && (e.message || e.error_description)) || "That did not work."); }
  function one(p) { return p.then(function (r) { if (r.error) fail(r.error); return r.data; }); }
  function rpc(name, args) { var c = client(); if (!c) return Promise.reject(new Error("Sign in to use the community feed.")); return one(c.rpc(name, args || {})); }
  function tagsOf(text) { var m = String(text || "").match(/#[a-z0-9][a-z0-9-]{0,29}/gi) || []; return m.map(function (t) { return t.slice(1).toLowerCase(); }).filter(function (t, i, a) { return a.indexOf(t) === i; }).slice(0, 5); }

  function imageProblem(file) {
    if (!file) return "";
    if (!IMG_TYPES[file.type]) return "“" + file.name + "” is not a JPEG, PNG or WebP image.";
    if (file.size > IMG_LIMIT) return "“" + file.name + "” is larger than 5 MB.";
    if (!file.size) return "“" + file.name + "” is empty.";
    return "";
  }
  function fnError(error) {
    var ctx = error && error.context;
    if (ctx && typeof ctx.json === "function") return ctx.json().then(function (b) { fail({ message: b && b.error }); }, function () { fail(error); });
    fail(error);
  }
  function uploadImage(file) {
    var why = imageProblem(file); if (why) return Promise.reject(new Error(why));
    return rpc("reserve_post_image", { file_name: file.name, file_type: file.type, file_bytes: file.size }).then(function (r) {
      var slot = Array.isArray(r) ? r[0] : r, c = client();
      return c.storage.from("post-media").upload(slot.object_path, file, { upsert: false, contentType: file.type, cacheControl: "0" }).then(function (u) {
        if (u.error) fail(u.error);
        return c.functions.invoke("feed-media", { body: { action: "verify", image: slot.image_id } });
      }).then(function (res) {
        if (res.error) return fnError(res.error);
        if (!res.data || res.data.state !== "verified") throw new Error("“" + file.name + "” was rejected: " + ((res.data && res.data.reason) || "the bytes are not an image."));
        return slot.image_id;
      });
    });
  }
  var api = {
    feed: function (mode, offset, only) { return rpc("community_feed", { feed_mode: mode, page_offset: offset || 0, page_size: PAGE, only_post: only || null }); },
    repost: function (id, note) { return rpc("create_repost", { target_post: id, repost_note: note || "" }); },
    block: function (who, on) { return rpc("set_block", { target_profile: who, blocked: !!on }); },
    blocks: function () { return rpc("my_blocks", {}); },
    create: function (body, file) {
      return (file ? uploadImage(file) : Promise.resolve(null)).then(function (img) { return rpc("create_post", { post_body: body, post_image: img, post_tags: tagsOf(body) }); });
    },
    edit: function (id, body) { return rpc("edit_post", { target_post: id, post_body: body }); },
    remove: function (id) {
      return rpc("delete_post", { target_post: id }).then(function () {
        var c = client(); if (c) c.functions.invoke("feed-media", { body: { action: "purge" } }).catch(function () {});
      });
    },
    comments: function (id) { return rpc("post_comments_list", { target_post: id }); },
    comment: function (id, body, parent) { return rpc("add_comment", { target_post: id, comment_body: body, parent_comment: parent || null }); },
    editComment: function (id, body) { return rpc("edit_comment", { target_comment: id, comment_body: body }); },
    removeComment: function (id) { return rpc("delete_comment", { target_comment: id }); },
    react: function (id, kind, on) { return rpc("set_reaction", { target_post: id, reaction_kind: kind, reacted: !!on }); },
    follow: function (who, on) { return rpc("set_follow", { target_profile: who, following: !!on }); },
    report: function (id, reason, comment, category) { return rpc("report_post", { target_post: id, report_reason: reason, target_comment: comment || null, report_category: category || "other" }); },
    imageUrls: function (paths) {
      var c = client(); if (!c || !paths.length) return Promise.resolve({});
      return c.storage.from("post-media").createSignedUrls(paths, 600).then(function (r) {
        var out = {}; (r.data || []).forEach(function (x) { if (x.signedUrl && !x.error) out[x.path] = x.signedUrl; }); return out;
      });
    },
    imageProblem: imageProblem, tagsOf: tagsOf
  };

  function postHtml(p, open) {
    var reacted = p.my_reactions || [];
    var menu = p.mine
      ? '<button type="button" data-feed="edit" data-post="' + esc(p.id) + '">Edit post</button><button type="button" data-feed="delete" data-post="' + esc(p.id) + '" class="danger">Delete post</button>'
      : '<button type="button" data-feed="follow" data-author="' + esc(p.author_id) + '" data-on="' + (p.following ? "0" : "1") + '">' + (p.following ? "Unfollow " : "Follow ") + esc(p.author_name) + '</button>' +
        '<button type="button" data-feed="report" data-post="' + esc(p.id) + '" class="danger">Report post</button>' +
        '<button type="button" data-feed="block" data-author="' + esc(p.author_id) + '" data-name="' + esc(p.author_name) + '" class="danger">Block ' + esc(p.author_name) + "</button>";
    var original = p.repost_of || p.id, canRepost = !(p.mine && !p.repost_of) && !(p.repost_of && !p.original_available);
    return '<article class="card post" data-post-id="' + esc(p.id) + '" data-live-post' + (p.mine ? " data-mine" : "") + '>' +
      '<div class="post-head"><span class="avatar" aria-hidden="true">' + esc(initials(p.author_name)) + '</span>' +
      '<span class="who"><b>' + esc(p.author_name) + '</b><span>' + esc(p.author_type === "business" ? "Business" : "Creator") + (p.author_headline ? " · " + esc(p.author_headline) : "") + ", " + esc(when(p.created_at)) + (p.edited_at ? " · edited" : "") + '</span></span>' +
      (!p.mine ? '<button type="button" class="btn small ghost feed-follow" data-feed="follow" data-author="' + esc(p.author_id) + '" data-on="' + (p.following ? "0" : "1") + '" aria-pressed="' + !!p.following + '">' + (p.following ? "Following" : "Follow") + "</button>" : "") +
      '<span class="menu-wrap"><button type="button" class="menu-btn" data-feed-menu="' + esc(p.id) + '" aria-haspopup="true" aria-expanded="false" aria-label="More actions for this post">···</button>' +
      '<span class="menu" data-feed-menu-for="' + esc(p.id) + '" hidden>' + menu + "</span></span></div>" +
      (p.reason && p.reason !== "Recent" && !(p.mine && p.repost_of) ? '<p class="small muted feed-reason" data-reason>' + esc(p.reason) + "</p>" : "") +
      (p.hidden ? '<p class="small muted" data-hidden-note>Hidden from the community after several reports, pending review. Only you can see it.</p>' : "") +
      (p.repost_of ? '<p class="small muted" data-repost-label>↻ ' + esc(p.mine ? "You" : p.author_name) + " reposted</p>" : "") +
      (p.body || !p.repost_of ? '<p data-post-body>' + esc(p.body) + "</p>" : "") +
      (p.image_path ? '<figure class="feed-img" data-img-path="' + esc(p.image_path) + '"><img alt="Image shared with this post" loading="lazy"></figure>' : "") +
      (p.repost_of ? (p.original_available
        ? '<blockquote class="feed-repost" data-original="' + esc(p.repost_of) + '"><p class="small"><b>' + esc(p.original_author_name) + '</b> <span class="muted">' + esc(when(p.original_created_at)) + (p.original_edited_at ? " · edited" : "") + "</span></p><p>" + esc(p.original_body) + "</p>" +
          (p.original_image_path ? '<figure class="feed-img" data-img-path="' + esc(p.original_image_path) + '"><img alt="Image shared with the original post" loading="lazy"></figure>' : "") + "</blockquote>"
        : '<blockquote class="feed-repost" data-original-removed><p class="small muted">The original post is no longer available.</p></blockquote>') : "") +
      '<div class="post-tags">' + (p.tags || []).map(function (t) { return '<button type="button" class="chip" data-feed-tag="' + esc(t) + '">#' + esc(t) + "</button>"; }).join("") + "</div>" +
      '<div class="reactions">' + KINDS.map(function (k) {
        var on = reacted.indexOf(k[0]) !== -1;
        return '<button type="button" class="reaction" data-feed="react" data-post="' + esc(p.id) + '" data-kind="' + k[0] + '" aria-pressed="' + on + '" aria-label="' + k[2] + '">' + k[1] + " <span>" + esc(p[k[0]]) + "</span></button>";
      }).join("") +
      '<button type="button" class="reaction" data-feed="comments" data-post="' + esc(p.id) + '" aria-expanded="' + !!open + '">Comments <span>' + esc(p.comment_count) + "</span></button>" +
      (canRepost ? '<button type="button" class="reaction" data-feed="repost" data-post="' + esc(original) + '" aria-pressed="' + !!p.i_reposted + '"' + (p.i_reposted ? " disabled" : "") + ">↻ " + (p.i_reposted ? "Reposted" : "Repost") + (p.repost_of ? "" : " <span>" + esc(p.repost_count || 0) + "</span>") + "</button>" : "") +
      '<button type="button" class="reaction" data-feed="share" data-post="' + esc(p.id) + '">Share</button><span class="small muted" role="status" data-share-status></span></div>' +
      '<div class="feed-comments" data-comments-for="' + esc(p.id) + '"' + (open ? "" : " hidden") + "></div></article>";
  }
  function commentsHtml(postId, list) {
    var tops = list.filter(function (c) { return !c.parent_id; });
    function item(c, reply) {
      return '<li data-comment="' + esc(c.id) + '"' + (reply ? " data-reply" : "") + '><b>' + esc(c.author_name) + '</b> <span class="small muted">' + esc(when(c.created_at)) + (c.edited_at ? " · edited" : "") + "</span>" +
        '<p data-comment-body>' + esc(c.body) + "</p>" +
        '<span class="feed-comment-acts">' + (c.mine ? '<button type="button" class="linkish" data-feed="edit-comment" data-comment="' + esc(c.id) + '" data-post="' + esc(postId) + '">Edit</button>' : "") +
        (c.can_delete ? '<button type="button" class="linkish" data-feed="delete-comment" data-comment="' + esc(c.id) + '" data-post="' + esc(postId) + '">Delete</button>' : "") +
        (!c.mine ? '<button type="button" class="linkish" data-feed="report-comment" data-comment="' + esc(c.id) + '" data-post="' + esc(postId) + '">Report</button>' : "") +
        (!reply ? '<button type="button" class="linkish" data-feed="reply" data-comment="' + esc(c.id) + '">Reply</button>' : "") + "</span>" +
        (!reply ? '<ul class="feed-replies">' + list.filter(function (r) { return r.parent_id === c.id; }).map(function (r) { return item(r, true); }).join("") + "</ul>" +
          '<form data-feed-form="reply" data-post="' + esc(postId) + '" data-parent="' + esc(c.id) + '" hidden><label class="sr-only" for="r-' + esc(c.id) + '">Reply to ' + esc(c.author_name) + '</label><textarea id="r-' + esc(c.id) + '" name="body" rows="2" maxlength="2000" placeholder="Reply to ' + esc(c.author_name) + '…" required></textarea><button class="btn small" type="submit">Reply</button></form>' : "") + "</li>";
    }
    return '<ul class="feed-comment-list">' + tops.map(function (c) { return item(c, false); }).join("") + "</ul>" + (list.length ? "" : '<p class="small muted">No comments yet.</p>') +
      '<form data-feed-form="comment" data-post="' + esc(postId) + '"><label class="sr-only" for="c-' + esc(postId) + '">Write a comment</label><textarea id="c-' + esc(postId) + '" name="body" rows="2" maxlength="2000" placeholder="Add a thoughtful comment…" required></textarea><button class="btn small" type="submit">Comment</button></form>';
  }

  function mount(rootEl, opts) {
    var el = rootEl.querySelector("[data-feed-live]"); if (!el) return;
    opts = opts || {};
    var st = { mode: opts.mode || "for_you", posts: [], offset: 0, more: false, open: {}, only: opts.only || null };
    var errEl = rootEl.querySelector("[data-feed-err]");
    function err(m) { if (errEl) { errEl.textContent = m || ""; if (m) errEl.scrollIntoView({ block: "center" }); } }
    function visible() {
      var q = String(opts.search || "").toLowerCase(), tag = opts.tag;
      return st.posts.filter(function (p) {
        if (tag && (p.tags || []).indexOf(tag) === -1) return false;
        if (q && (p.body + " " + p.author_name + " " + (p.tags || []).join(" ")).toLowerCase().indexOf(q) === -1) return false;
        return true;
      });
    }
    function paint() {
      var list = visible(), count = rootEl.querySelector("[data-feed-count]");
      if (count) count.textContent = list.length + " post" + (list.length === 1 ? "" : "s");
      el.innerHTML = (list.length ? list.map(function (p) { return postHtml(p, st.open[p.id]); }).join("") :
        '<div class="empty" data-feed-empty><b>' + (opts.search || opts.tag ? "Nothing matches here." : st.mode === "following" ? "No posts from people you follow yet." : "No posts yet.") + "</b>" +
        (st.only ? 'It may have been deleted, hidden, or posted by an account you blocked. <a href="#/feed">Back to the feed</a>' : opts.search || opts.tag ? "Try a different search, or clear the filter." : st.mode === "following" ? "Follow creators and businesses from their posts to see them here." : "Be the first to share something useful.") + "</div>") +
        (st.more ? '<p style="text-align:center"><button type="button" class="btn ghost" data-feed="more">Load more</button></p>' : "");
      if (st.only && list.length) el.insertAdjacentHTML("afterbegin", '<p class="active-filter" data-feed-single>Showing one shared post. <a href="#/feed">Back to the feed</a></p>');
      el.setAttribute("data-feed-ready", st.mode);
      Object.keys(st.open).forEach(function (id) { if (st.open[id]) loadComments(id); });
      var figs = [].slice.call(el.querySelectorAll("[data-img-path]"));
      api.imageUrls(figs.map(function (f) { return f.getAttribute("data-img-path"); })).then(function (urls) {
        figs.forEach(function (f) { var u = urls[f.getAttribute("data-img-path")]; if (u) { f.querySelector("img").src = u; f.setAttribute("data-img-ready", ""); } else f.setAttribute("data-img-denied", ""); });
      });
    }
    function load(append) {
      el.setAttribute("aria-busy", "true");
      loadBlocks();
      // Muse fixes: a slow read says so (with a retry) instead of an endless "Loading".
      var stopSlow = !append && root.CH_slowNote ? root.CH_slowNote(el, function () { load(append); }) : function () {};
      var seq = st.seq = (st.seq || 0) + 1;
      return api.feed(st.mode, append ? st.offset : 0, st.only).then(function (rows) {
        stopSlow();
        if (seq !== st.seq) return;
        rows = Array.isArray(rows) ? rows : [];
        st.posts = append ? st.posts.concat(rows) : rows;
        st.offset = st.posts.length; st.more = rows.length === PAGE;
        el.removeAttribute("aria-busy"); paint();
      }, function (e) {
        stopSlow();
        if (seq !== st.seq) return;
        el.removeAttribute("aria-busy");
        el.innerHTML = '<div class="empty" data-feed-unavailable role="alert"><b>The community feed didn\u2019t load.</b> ' + esc(root.CH_errText ? root.CH_errText(e, "read") : (e && e.message) || "") +
          ' Your posts are safe. <button type="button" class="btn small" data-feed-retry>Try again</button></div>';
        el.setAttribute("data-feed-ready", "unavailable");
        var rb = el.querySelector("[data-feed-retry]");
        if (rb) rb.addEventListener("click", function () { rb.disabled = true; rb.textContent = "Trying again\u2026"; load(append); });
      });
    }
    function loadBlocks() {
      var box = rootEl.querySelector("[data-feed-blocks]"); if (!box) return;
      api.blocks().then(function (list) {
        list = Array.isArray(list) ? list : [];
        box.hidden = !list.length;
        box.innerHTML = list.length ? '<details><summary>Blocked accounts (' + list.length + ")</summary><ul>" + list.map(function (b) {
          return '<li data-blocked="' + esc(b.profile_id) + '">' + esc(b.display_name) + ' <button type="button" class="linkish" data-feed-unblock="' + esc(b.profile_id) + '">Unblock</button></li>';
        }).join("") + "</ul></details>" : "";
      }, function () { box.hidden = true; });
    }
    function loadComments(id) {
      var box = el.querySelector('[data-comments-for="' + id + '"]'); if (!box) return;
      return api.comments(id).then(function (list) { box.innerHTML = commentsHtml(id, Array.isArray(list) ? list : []); box.setAttribute("data-comments-ready", ""); }, function (e) { box.textContent = (e && e.message) || "Comments could not be loaded."; });
    }
    function run(p, after) {
      err("");
      return Promise.resolve().then(p).then(after || function () { return load(false); }, function (e) { err((e && e.message) || "That did not work."); });
    }

    var sort = rootEl.querySelector("#sortBy");
    if (sort) sort.addEventListener("change", function () { st.mode = sort.value; load(false); });
    var postBtn = rootEl.querySelector("#composerPost"), ta = rootEl.querySelector("#composerText"), file = rootEl.querySelector("#composerImage");
    if (file) file.addEventListener("change", function () { var f = file.files && file.files[0], why = imageProblem(f); err(why); var n = rootEl.querySelector("[data-composer-file]"); if (n) n.textContent = f && !why ? f.name : ""; if (why) file.value = ""; });
    if (postBtn) postBtn.addEventListener("click", function () {
      var text = ta ? ta.value.trim() : "", f = file && file.files && file.files[0];
      if (!text) { if (ta) ta.focus(); err("Write something before posting."); return; }
      postBtn.disabled = true;
      run(function () { return api.create(text, f); }, function () { if (ta) ta.value = ""; if (file) file.value = ""; var n = rootEl.querySelector("[data-composer-file]"); if (n) n.textContent = ""; return load(false); })
        .then(function () { postBtn.disabled = false; });
    });

    var blocksBox = rootEl.querySelector("[data-feed-blocks]");
    if (blocksBox) blocksBox.addEventListener("click", function (ev) {
      var u = ev.target.closest("[data-feed-unblock]"); if (!u) return;
      run(function () { return api.block(u.getAttribute("data-feed-unblock"), false); });
    });
    // HC-15.09: reports carry a category; severe ones are hidden at once and go to the admins.
    var REPORT_CATS = [["spam", "Spam"], ["scam", "Scam or fraud"], ["harassment", "Harassment or bullying"], ["hate", "Hate speech"],
      ["sexual", "Sexual content"], ["violence", "Violence or threats"], ["self_harm", "Self-harm"], ["child_safety", "Child safety"], ["other", "Something else"]];
    function reportForm(host, post, comment) {
      if (!host) return;
      var old = host.querySelector(':scope > [data-feed-form="report"]'); if (old) { old.remove(); return; }
      var id = "rp-" + (comment || post);
      host.insertAdjacentHTML("beforeend", '<form class="feed-report-form" data-feed-form="report" data-post="' + esc(post) + '" data-comment="' + esc(comment || "") + '">' +
        '<p class="fineprint">Report this ' + (comment ? "comment" : "post") + ' to the CreatorsHire team. Serious reports hide it right away until a moderator reviews it.</p>' +
        '<label for="' + id + '-c">What kind of problem?</label> <select id="' + id + '-c" name="category" required>' +
        REPORT_CATS.map(function (c) { return '<option value="' + c[0] + '"' + (c[0] === "other" ? " selected" : "") + '>' + c[1] + '</option>'; }).join("") + '</select>' +
        '<label for="' + id + '-b">What is wrong?</label><textarea id="' + id + '-b" name="body" rows="2" maxlength="500" required></textarea>' +
        '<div><button class="btn small" type="submit">Send report</button> <button class="btn small ghost" type="button" data-feed="cancel">Cancel</button></div></form>');
      host.querySelector(':scope > [data-feed-form="report"] select').focus();
    }
    el.addEventListener("click", function (ev) {
      var m = ev.target.closest("[data-feed-menu]");
      if (m) {
        ev.stopPropagation();
        var menu = el.querySelector('[data-feed-menu-for="' + m.getAttribute("data-feed-menu") + '"]'), wasOpen = menu && !menu.hidden;
        [].forEach.call(el.querySelectorAll(".menu"), function (x) { x.hidden = true; });
        [].forEach.call(el.querySelectorAll("[data-feed-menu]"), function (x) { x.setAttribute("aria-expanded", "false"); });
        if (menu && !wasOpen) { menu.hidden = false; m.setAttribute("aria-expanded", "true"); }
        return;
      }
      var tg = ev.target.closest("[data-feed-tag]");
      if (tg) { if (opts.onTag) opts.onTag(tg.getAttribute("data-feed-tag")); return; }
      var b = ev.target.closest("[data-feed]"); if (!b) return;
      var k = b.getAttribute("data-feed"), ds = b.dataset;
      if (k === "more") return load(true);
      if (k === "comments") { st.open[ds.post] = !st.open[ds.post]; var box = el.querySelector('[data-comments-for="' + ds.post + '"]'); box.hidden = !st.open[ds.post]; b.setAttribute("aria-expanded", String(!!st.open[ds.post])); if (st.open[ds.post]) loadComments(ds.post); return; }
      if (k === "react") return run(function () { return api.react(ds.post, ds.kind, b.getAttribute("aria-pressed") !== "true"); });
      if (k === "follow") return run(function () { return api.follow(ds.author, ds.on === "1"); });
      if (k === "block") { if (!root.confirm("Block " + ds.name + "? You will not see each other’s posts or comments, and follows between you are removed. They are not told.")) return; return run(function () { return api.block(ds.author, true); }); }
      if (k === "repost") { var note = root.prompt("Add a note to your repost (optional):", ""); if (note === null) return; return run(function () { return api.repost(ds.post, note); }); }
      if (k === "share") {
        var link = location.href.split("#")[0] + "#/feed?post=" + ds.post, status = b.parentNode.querySelector("[data-share-status]");
        var done = function (msg) { if (status) status.textContent = msg; };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(function () { done("Link copied. Only signed-in members can open it."); }, function () { root.prompt("Copy this link:", link); });
        else root.prompt("Copy this link:", link);
        b.setAttribute("data-share-link", link);
        return;
      }
      if (k === "reply") { var rf = el.querySelector('[data-feed-form="reply"][data-parent="' + ds.comment + '"]'); if (rf) { rf.hidden = !rf.hidden; if (!rf.hidden) rf.querySelector("textarea").focus(); } return; }
      if (k === "delete") { if (!root.confirm("Delete this post? It is removed for everyone.")) return; return run(function () { return api.remove(ds.post); }); }
      if (k === "report") return reportForm(el.querySelector('[data-post-id="' + ds.post + '"]'), ds.post, "");
      if (k === "edit") {
        var art = el.querySelector('[data-post-id="' + ds.post + '"]'), body = art.querySelector("[data-post-body]");
        body.outerHTML = '<form data-feed-form="edit" data-post="' + esc(ds.post) + '"><label class="sr-only" for="e-' + esc(ds.post) + '">Edit your post</label><textarea id="e-' + esc(ds.post) + '" name="body" rows="3" maxlength="3000" required>' + esc(body.textContent) + '</textarea><div><button class="btn small" type="submit">Save</button> <button class="btn small ghost" type="button" data-feed="cancel">Cancel</button></div></form>';
        art.querySelector("textarea").focus(); return;
      }
      if (k === "cancel") return paint();
      if (k === "delete-comment") { if (!root.confirm("Delete this comment?")) return; return run(function () { return api.removeComment(ds.comment); }); }
      if (k === "report-comment") return reportForm(el.querySelector('[data-comment="' + ds.comment + '"]'), ds.post, ds.comment);
      if (k === "edit-comment") {
        var li = el.querySelector('[data-comment="' + ds.comment + '"]'), cb = li.querySelector("[data-comment-body]");
        cb.outerHTML = '<form data-feed-form="edit-comment" data-comment="' + esc(ds.comment) + '"><label class="sr-only" for="ec-' + esc(ds.comment) + '">Edit your comment</label><textarea id="ec-' + esc(ds.comment) + '" name="body" rows="2" maxlength="2000" required>' + esc(cb.textContent) + '</textarea><button class="btn small" type="submit">Save</button></form>';
        return;
      }
    });
    el.addEventListener("submit", function (ev) {
      var f = ev.target.closest("[data-feed-form]"); if (!f) return;
      ev.preventDefault();
      var k = f.getAttribute("data-feed-form"), ds = f.dataset, v = String(f.elements.body.value || "").trim();
      if (!v) return;
      if (k === "comment") return run(function () { return api.comment(ds.post, v); });
      if (k === "reply") return run(function () { return api.comment(ds.post, v, ds.parent); });
      if (k === "edit") return run(function () { return api.edit(ds.post, v); });
      if (k === "edit-comment") return run(function () { return api.editComment(ds.comment, v); });
      if (k === "report") return run(function () { return api.report(ds.post, v, ds.comment || null, f.elements.category.value); });
    });
    document.addEventListener("click", function () { [].forEach.call(el.querySelectorAll(".menu"), function (x) { x.hidden = true; }); });
    return load(false);
  }

  root.FeedLive = { mount: mount, api: api, available: function () { return !!client(); } };
})(window);
