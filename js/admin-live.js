/* Platform admin console on the shared database — js/admin-live.js (HC-15, HC-03.09)
 *
 * Loaded by admin.html before js/admin.js. For a signed-in (non-demo) account the
 * browser-local prototype console is never shown: this script asks the database for the
 * caller's platform role (public.platform_role()) and renders only what that role may
 * use. Every admin_* function re-checks the role on the server and writes an audit
 * event, so hiding or showing a section here is presentation only. Demo access (no
 * sign-in) keeps the clearly labelled sample console in js/admin.js.
 */
(function () {
  'use strict';

  var state = { role: null, accounts: [], orgs: [], queue: [], queueStatus: 'open', audit: [], auditPrefix: '', auditDone: false };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function when(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  function day(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }
  function client() { return window.CH_AUTH && window.CH_AUTH.client; }
  function rpc(name, args) {
    var c = client();
    if (!c) return Promise.reject(new Error('Not connected.'));
    return c.rpc(name, args || {}).then(function (r) {
      if (r.error) throw new Error(r.error.message || 'Request failed.');
      return r.data;
    });
  }
  function say(id, text, bad) {
    var el = $(id);
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('admin-live-error', !!bad);
  }

  function shell() {
    var main = $('admin-root');
    ['admin-sections-wrap', 'admin-access-denied', 'admin-demo-notice'].forEach(function (id) { if ($(id)) $(id).hidden = true; });
    var nav = main.querySelector('.admin-sections');
    if (nav) nav.hidden = true;
    var lede = main.querySelector('.admin-lede');
    if (lede) lede.textContent = 'This console runs the platform for real accounts on the shared database: accounts, organizations, suspensions, the moderation queue for feed reports, restricted support access, monitoring, and the audit log. Access is decided by the server for every action, and every admin action is recorded. CreatorsHire never holds or moves money; businesses pay creators directly.';
    var wrap = document.createElement('div');
    wrap.id = 'admin-live';
    wrap.setAttribute('aria-live', 'polite');
    wrap.innerHTML = '<p class="admin-count" id="admin-live-status" role="status">Checking your platform role&hellip;</p>';
    main.appendChild(wrap);
    return wrap;
  }

  function denied(wrap, message) {
    wrap.innerHTML =
      '<section class="admin-denied" id="admin-live-denied" aria-labelledby="admin-live-denied-title">' +
      '<h2 id="admin-live-denied-title">This account is not a platform administrator</h2>' +
      '<p>' + esc(message || 'Platform roles are granted on the server. Nothing in this console is available to this account, and no sample data is shown to real accounts.') + '</p>' +
      '<p><a class="admin-btn" href="index.html#/feed">Back to CreatorsHire</a></p></section>';
  }

  function sections(role) {
    var admin = role === 'admin';
    var nav = '<nav class="admin-sections" aria-label="Admin sections"><a href="#live-overview">Overview</a>' +
      (admin ? '<a href="#live-accounts">Accounts</a><a href="#live-orgs">Organizations</a>' : '') +
      '<a href="#live-moderation">Moderation</a><a href="#live-support">Support access</a>' + (admin ? '<a href="#live-audit">Audit log</a>' : '') + '</nav>';
    var overview = '<section class="admin-section" id="live-overview" aria-labelledby="live-overview-title">' +
      '<h2 id="live-overview-title">Overview</h2><p class="admin-section-intro">Live counts from the shared database. Your platform role: <strong data-live-role>' + esc(role) + '</strong>.</p>' +
      '<div class="admin-live-stats" id="live-stats"></div></section>';
    var accounts = !admin ? '' :
      '<section class="admin-section" id="live-accounts" aria-labelledby="live-accounts-title">' +
      '<h2 id="live-accounts-title">Accounts</h2>' +
      '<p class="admin-section-intro">Every real account. Suspending an account signs it out of the API at once and blocks new sign-ins until it is reinstated. A reason is required and recorded in the audit log. Platform administrators cannot be suspended; remove their role first.</p>' +
      '<form class="admin-filters" id="live-accounts-form" role="search"><label class="admin-field admin-field-grow">Search accounts' +
      '<input type="search" name="q" id="live-accounts-q" placeholder="Name, email or account ID" autocomplete="off"></label>' +
      '<button type="submit" class="admin-btn">Search</button></form>' +
      '<p class="admin-count" id="live-accounts-msg" role="status"></p>' +
      '<div class="admin-table-wrap"><table class="admin-table" id="live-accounts-table"><thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Type</th><th scope="col">Signed up</th><th scope="col">Orgs</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody id="live-accounts-tbody"></tbody></table></div>' +
      '</section>';
    var orgs = !admin ? '' :
      '<section class="admin-section" id="live-orgs" aria-labelledby="live-orgs-title">' +
      '<h2 id="live-orgs-title">Organizations</h2>' +
      '<p class="admin-section-intro">Brand and agency workspaces with their owners, members and deals. Team changes stay with each organization&rsquo;s owners and admins.</p>' +
      '<form class="admin-filters" id="live-orgs-form" role="search"><label class="admin-field admin-field-grow">Search organizations' +
      '<input type="search" name="q" id="live-orgs-q" placeholder="Name or organization ID" autocomplete="off"></label>' +
      '<button type="submit" class="admin-btn">Search</button></form>' +
      '<p class="admin-count" id="live-orgs-msg" role="status"></p>' +
      '<div class="admin-table-wrap"><table class="admin-table" id="live-orgs-table"><thead><tr><th scope="col">Organization</th><th scope="col">Kind</th><th scope="col">Owners</th><th scope="col">Members</th><th scope="col">Deals</th><th scope="col">Created</th><th scope="col">Members</th></tr></thead><tbody id="live-orgs-tbody"></tbody></table></div>' +
      '<div id="live-org-members"></div></section>';
    var moderation = '<section class="admin-section" id="live-moderation" aria-labelledby="live-moderation-title">' +
      '<h2 id="live-moderation-title">Moderation queue</h2>' +
      '<p class="admin-section-intro">Feed posts and comments reported by members. Escalated items come first: a report in a severe category (violence, self-harm, child safety, hate) or three different reporters hide an item for everyone until it is reviewed, and every admin and moderator is notified. <strong>Remove</strong> keeps it hidden for everyone but its author; <strong>Keep</strong> restores it. Both close the reports and are recorded.</p>' +
      '<div class="admin-filters"><label class="admin-field">Show<select id="live-queue-status"><option value="open">Open reports</option><option value="resolved">Resolved</option></select></label></div>' +
      '<p class="admin-count" id="live-queue-msg" role="status"></p><ul class="admin-live-queue" id="live-queue"></ul></section>';
    var audit = !admin ? '' :
      '<section class="admin-section" id="live-audit" aria-labelledby="live-audit-title">' +
      '<h2 id="live-audit-title">Audit log</h2>' +
      '<p class="admin-section-intro">Append-only record written by the database for every privileged change, including every action taken in this console. Entries cannot be edited or deleted.</p>' +
      '<div class="admin-filters"><label class="admin-field">Event type<select id="live-audit-prefix">' +
      '<option value="">All events</option><option value="admin.">Admin actions</option><option value="org">Organizations and teams</option>' +
      '<option value="brief.">Deals</option><option value="agreement.">Agreements</option><option value="payment">Payments</option>' +
      '<option value="post.">Feed posts</option><option value="comment.">Feed comments</option><option value="media.">Media</option><option value="support.">Support access</option><option value="moderation.">Escalations</option></select></label></div>' +
      '<p class="admin-count" id="live-audit-msg" role="status"></p>' +
      '<div class="admin-table-wrap"><table class="admin-table" id="live-audit-table"><thead><tr><th scope="col">When</th><th scope="col">Event</th><th scope="col">Actor</th><th scope="col">Organization</th><th scope="col">Detail</th></tr></thead><tbody id="live-audit-tbody"></tbody></table></div>' +
      '<p><button type="button" class="admin-btn" id="live-audit-more" hidden>Load more</button></p></section>';
    var support = '<section class="admin-section" id="live-support" aria-labelledby="live-support-title">' +
      '<h2 id="live-support-title">Support access</h2>' +
      '<p class="admin-section-intro">You cannot look at an account unless its holder grants support access from Settings (up to 72 hours), or an admin opens it with a written justification (up to 24 hours; the account holder is notified and sees the reason). The view is a read-only summary: no messages, files or payment details, and no way to act as the user. Every grant, view and early end is in the audit log.</p>' +
      (admin ? '<form class="admin-filters" id="live-support-form"><label class="admin-field">Account ID<input name="target" id="live-support-target" required autocomplete="off" placeholder="Account ID from Accounts"></label>' +
        '<label class="admin-field admin-field-grow">Justification (the account holder sees it)<input name="why" id="live-support-why" required maxlength="500" autocomplete="off"></label>' +
        '<label class="admin-field">Hours<select name="hours" id="live-support-hours"><option>1</option><option selected>4</option><option>8</option><option>24</option></select></label>' +
        '<button type="submit" class="admin-btn">Open read-only access</button></form>' : '') +
      '<p class="admin-count" id="live-support-msg" role="status"></p><ul class="admin-live-queue" id="live-support-list"></ul><div id="live-support-view"></div></section>';
    return nav + overview + accounts + orgs + moderation + support + audit;
  }

  /* ---------- Overview ---------- */
  function loadOverview() {
    return rpc('admin_overview').then(function (o) {
      var items = [['Creators', o.creators], ['Businesses', o.businesses], ['Organizations', o.organizations], ['Deals', o.deals],
        ['Suspended accounts', o.suspended], ['Open reports', o.open_reports], ['Hidden posts', o.hidden_posts], ['Audit events, last 24 hours', o.audit_24h]];
      $('live-stats').innerHTML = items.map(function (i) {
        return '<div class="admin-live-stat"><span class="admin-live-stat-n">' + esc(i[1]) + '</span><span class="admin-live-stat-l">' + esc(i[0]) + '</span></div>';
      }).join('');
    }).catch(function (e) { $('live-stats').innerHTML = '<p class="admin-live-error">' + esc(e.message) + '</p>'; });
  }

  /* ---------- Accounts ---------- */
  function accountRow(a) {
    var me = window.CH_AUTH && window.CH_AUTH.user && window.CH_AUTH.user.id === a.id;
    var status = a.suspended
      ? '<span class="admin-status admin-live-suspended">Suspended</span><br><span class="admin-fineprint">' + esc(a.suspension_reason) + ' (' + esc(day(a.suspended_at)) + ')</span>'
      : '<span class="admin-status">Active</span>';
    var role = a.platform_role ? '<br><span class="admin-tag">Platform ' + esc(a.platform_role) + '</span>' : '';
    var actions = me ? '<span class="admin-fineprint">This is you</span>' :
      (a.suspended
        ? '<button type="button" class="admin-btn" data-live-reinstate="' + esc(a.id) + '">Reinstate</button>'
        : (a.platform_role ? '' :
          '<form class="admin-live-inline" data-live-suspend="' + esc(a.id) + '"><label class="admin-field">Reason<input name="reason" required minlength="3" maxlength="500" placeholder="Why (recorded)"></label><button type="submit" class="admin-btn">Suspend</button></form>')) +
      (a.suspended ? '' : '<label class="admin-field">Platform role<select data-live-role-for="' + esc(a.id) + '">' +
        ['', 'moderator', 'admin'].map(function (r) { return '<option value="' + r + '"' + ((a.platform_role || '') === r ? ' selected' : '') + '>' + (r || 'None') + '</option>'; }).join('') +
        '</select></label>');
    return '<tr data-live-account="' + esc(a.id) + '"><th scope="row">' + esc(a.display_name) + role + '</th><td>' + esc(a.email) + '</td><td>' + esc(a.account_type === 'business' ? 'Business' : 'Creator') +
      '</td><td>' + esc(day(a.created_at)) + '</td><td>' + esc(a.organizations) + '</td><td>' + status + '</td><td class="admin-live-actions">' + actions + '</td></tr>';
  }
  function loadAccounts() {
    var q = ($('live-accounts-q') || {}).value || '';
    say('live-accounts-msg', 'Loading accounts…');
    var ticket = state.accountsTicket = (state.accountsTicket || 0) + 1;
    return rpc('admin_accounts', { search: q || null, page_offset: 0, page_size: 100 }).then(function (list) {
      if (ticket !== state.accountsTicket) return;
      state.accounts = list || [];
      $('live-accounts-tbody').innerHTML = state.accounts.map(accountRow).join('') || '<tr><td colspan="7">No accounts match.</td></tr>';
      say('live-accounts-msg', state.accounts.length + (state.accounts.length === 1 ? ' account' : ' accounts') + (q ? ' matching “' + q + '”' : '') + '.');
    }).catch(function (e) { say('live-accounts-msg', e.message, true); });
  }

  /* ---------- Organizations ---------- */
  function loadOrgs() {
    var q = ($('live-orgs-q') || {}).value || '';
    say('live-orgs-msg', 'Loading organizations…');
    return rpc('admin_organizations', { search: q || null, page_offset: 0, page_size: 100 }).then(function (list) {
      state.orgs = list || [];
      $('live-orgs-tbody').innerHTML = state.orgs.map(function (o) {
        return '<tr><th scope="row">' + esc(o.name) + (o.suspended_members ? '<br><span class="admin-tag">' + esc(o.suspended_members) + ' suspended</span>' : '') + '</th><td>' + esc(o.kind) + '</td><td>' + esc(o.owners || '') +
          '</td><td>' + esc(o.members) + '</td><td>' + esc(o.deals) + '</td><td>' + esc(day(o.created_at)) + '</td><td><button type="button" class="admin-btn" data-live-org="' + esc(o.id) + '" data-live-org-name="' + esc(o.name) + '">View members</button></td></tr>';
      }).join('') || '<tr><td colspan="7">No organizations match.</td></tr>';
      say('live-orgs-msg', state.orgs.length + (state.orgs.length === 1 ? ' organization' : ' organizations') + '.');
    }).catch(function (e) { say('live-orgs-msg', e.message, true); });
  }
  function showMembers(id, name) {
    var box = $('live-org-members');
    box.innerHTML = '<p class="admin-count" role="status">Loading members…</p>';
    rpc('admin_org_members', { target_org: id }).then(function (list) {
      box.innerHTML = '<aside class="admin-detail" aria-labelledby="live-org-members-title"><div class="admin-detail-head"><h3 id="live-org-members-title">Members of ' + esc(name) + '</h3>' +
        '<button type="button" class="admin-btn admin-btn-quiet" data-live-org-close>Close</button></div><ul class="admin-mini-log">' +
        (list || []).map(function (m) {
          return '<li><strong>' + esc(m.display_name) + '</strong>, ' + esc(m.role) + (m.suspended ? ', <span class="admin-live-suspended">suspended</span>' : '') + '<br>' + esc(m.email) + ', joined ' + esc(day(m.joined_at)) + '</li>';
        }).join('') + '</ul></aside>';
      var h = $('live-org-members-title'); if (h) { h.tabIndex = -1; h.focus(); }
    }).catch(function (e) { box.innerHTML = '<p class="admin-live-error">' + esc(e.message) + '</p>'; });
  }

  /* ---------- Moderation ---------- */
  function queueItem(i) {
    var open = state.queueStatus === 'open';
    var key = i.post_id + ':' + (i.comment_id || '');
    return '<li class="admin-live-item" data-live-item="' + esc(key) + '">' +
      '<p class="admin-live-item-head"><strong>' + esc(i.kind === 'comment' ? 'Comment' : 'Post') + ' by ' + esc(i.author_name) + '</strong>' +
      (i.author_suspended ? ' <span class="admin-tag">Author suspended</span>' : '') +
      (i.escalation ? ' <span class="admin-tag admin-tag-alert" data-live-escalation="' + esc(i.escalation) + '">' + esc(i.escalation === 'severe' ? 'Escalated: severe' : 'Escalated: repeated reports') + '</span>' : '') +
      (i.hidden ? ' <span class="admin-tag">' + (i.escalation && open ? 'Hidden pending review' : 'Hidden') + '</span>' : '') + (i.deleted ? ' <span class="admin-tag">Deleted by author</span>' : '') +
      ' &middot; ' + esc(i.reporters) + (i.reporters === 1 ? ' reporter' : ' reporters') + ' &middot; last ' + esc(when(i.last_reported)) + '</p>' +
      '<blockquote class="admin-live-body">' + esc(i.body) + '</blockquote>' +
      ((i.categories || []).length ? '<p class="admin-fineprint">Categories: ' + i.categories.map(function (c) { return esc(String(c).replace(/_/g, ' ')); }).join(', ') + '</p>' : '') +
      '<p class="admin-fineprint">Reasons: ' + (i.reasons || []).map(esc).join('; ') + '</p>' +
      (open
        ? '<p class="admin-live-actions"><button type="button" class="admin-btn" data-live-moderate="remove" data-post="' + esc(i.post_id) + '" data-comment="' + esc(i.comment_id || '') + '">Remove</button> ' +
          '<button type="button" class="admin-btn" data-live-moderate="keep" data-post="' + esc(i.post_id) + '" data-comment="' + esc(i.comment_id || '') + '">Keep</button> ' +
          '<a class="admin-btn admin-btn-quiet" href="index.html#/feed?post=' + encodeURIComponent(i.post_id) + '">Open in feed</a></p>'
        : '<p class="admin-fineprint">Resolved: ' + esc(i.resolution === 'removed' ? 'Removed' : 'Kept') + ', ' + esc(when(i.resolved_at)) + '</p>') +
      '</li>';
  }
  function loadQueue() {
    say('live-queue-msg', 'Loading reports…');
    var ticket = state.queueTicket = (state.queueTicket || 0) + 1; // drop answers that a newer load has replaced
    return rpc('admin_moderation_queue', { queue_status: state.queueStatus }).then(function (list) {
      if (ticket !== state.queueTicket) return;
      state.queue = list || [];
      $('live-queue').innerHTML = state.queue.map(queueItem).join('');
      say('live-queue-msg', state.queue.length ? state.queue.length + (state.queue.length === 1 ? ' item.' : ' items.') : (state.queueStatus === 'open' ? 'No open reports.' : 'Nothing resolved yet.'));
    }).catch(function (e) { say('live-queue-msg', e.message, true); });
  }

  /* ---------- Audit ---------- */
  function detailText(d) {
    if (!d || typeof d !== 'object') return '';
    return Object.keys(d).filter(function (k) { return d[k] !== null && d[k] !== ''; }).map(function (k) {
      var v = d[k]; return k + ': ' + (typeof v === 'object' ? JSON.stringify(v) : String(v));
    }).join(', ').slice(0, 300);
  }
  function loadAudit(more) {
    if (!more) { state.audit = []; state.auditDone = false; }
    say('live-audit-msg', 'Loading the audit log…');
    var ticket = state.auditTicket = (state.auditTicket || 0) + 1;
    return rpc('admin_audit_log', { page_offset: state.audit.length, page_size: 50, action_prefix: state.auditPrefix || null }).then(function (list) {
      if (ticket !== state.auditTicket) return;
      list = list || [];
      state.audit = state.audit.concat(list);
      state.auditDone = list.length < 50;
      $('live-audit-tbody').innerHTML = state.audit.map(function (e) {
        return '<tr><td>' + esc(when(e.occurred_at)) + '</td><td><code>' + esc(e.action) + '</code></td><td>' + esc(e.actor_name || (e.actor_id ? e.actor_id.slice(0, 8) : 'System')) +
          '</td><td>' + esc(e.org_name || '') + '</td><td>' + esc(detailText(e.details)) + '</td></tr>';
      }).join('') || '<tr><td colspan="5">No events.</td></tr>';
      $('live-audit-more').hidden = state.auditDone;
      say('live-audit-msg', 'Showing ' + state.audit.length + (state.audit.length === 1 ? ' event' : ' events') + ', newest first.');
    }).catch(function (e) { say('live-audit-msg', e.message, true); });
  }

  /* ---------- Support access (HC-15.07) ---------- */
  function loadSupport() {
    return rpc('admin_support_grants').then(function (list) {
      state.support = list || [];
      $('live-support-list').innerHTML = state.support.map(function (g) {
        return '<li class="admin-live-item" data-live-grant="' + esc(g.id) + '"><p class="admin-live-item-head"><strong>' + esc(g.account_name || g.account_id) + '</strong> ' +
          '<span class="admin-tag' + (g.active ? '' : ' admin-tag-muted') + '">' + (g.active ? 'Active until ' + esc(when(g.expires_at)) : (g.revoked_at ? 'Ended ' + esc(when(g.revoked_at)) : 'Expired')) + '</span> &middot; ' +
          esc(g.source === 'user' ? 'Granted by the account holder' : 'Opened by ' + (g.opened_by_name || 'an admin')) + ' &middot; ' + esc(g.views) + (g.views === 1 ? ' view' : ' views') + '</p>' +
          '<p class="admin-fineprint">Reason: ' + esc(g.reason) + '</p>' +
          (g.active ? '<p class="admin-live-actions"><button type="button" class="admin-btn" data-live-support-view="' + esc(g.account_id) + '">View read-only summary</button>' +
            (state.role === 'admin' ? ' <button type="button" class="admin-btn admin-btn-quiet" data-live-support-end="' + esc(g.id) + '">End access</button>' : '') + '</p>' : '') + '</li>';
      }).join('');
      say('live-support-msg', state.support.length ? state.support.filter(function (g) { return g.active; }).length + ' active.' : 'No support access has been granted.');
    }).catch(function (e) { say('live-support-msg', e.message, true); });
  }
  function showSupport(target) {
    say('live-support-msg', 'Loading the read-only summary…');
    return rpc('support_account_view', { target_user: target }).then(function (v) {
      var a = v.account || {}, st = v.status || {}, act = v.activity || {};
      $('live-support-view').innerHTML = '<section class="admin-live-support" data-live-support-snapshot="' + esc(a.id) + '" aria-labelledby="live-support-view-title">' +
        '<h3 id="live-support-view-title">Read-only: ' + esc(a.display_name) + '</h3>' +
        '<p class="admin-fineprint">Access ' + esc(v.grant.source === 'user' ? 'granted by the account holder' : 'opened by you') + ', ends ' + esc(when(v.grant.expires_at)) + '. This view was recorded in the audit log.</p>' +
        '<dl class="admin-live-kv"><dt>Email</dt><dd>' + esc(a.email) + '</dd><dt>Account type</dt><dd>' + esc(a.account_type) + '</dd><dt>Signed up</dt><dd>' + esc(when(a.created_at)) + '</dd>' +
        '<dt>Status</dt><dd>' + (st.suspended ? 'Suspended: ' + esc(st.suspension_reason) : 'Active') + (st.platform_role ? ', platform ' + esc(st.platform_role) : '') + '</dd>' +
        '<dt>Organizations</dt><dd>' + ((v.organizations || []).map(function (o) { return esc(o.name) + ' (' + esc(o.role) + ')'; }).join(', ') || 'None') + '</dd>' +
        '<dt>Activity</dt><dd>' + esc(act.posts) + ' posts, ' + esc(act.briefs) + ' briefs, ' + esc(act.applications) + ' applications, ' + esc(act.reports_against_open) + ' open reports against them</dd></dl>' +
        '<h4>Recent account events</h4><ul class="admin-fineprint">' + ((v.recent_events || []).map(function (e) { return '<li><code>' + esc(e.action) + '</code> ' + esc(when(e.occurred_at)) + '</li>'; }).join('') || '<li>None</li>') + '</ul>' +
        '<p><button type="button" class="admin-btn admin-btn-quiet" data-live-support-close>Close</button></p></section>';
      say('live-support-msg', 'Showing a read-only summary. The view is recorded.');
      return loadSupport();
    }).catch(function (e) { say('live-support-msg', e.message, true); });
  }

  /* ---------- Wiring ---------- */
  function bind(wrap) {
    wrap.addEventListener('submit', function (ev) {
      var f = ev.target;
      if (f.id === 'live-accounts-form') { ev.preventDefault(); loadAccounts(); }
      else if (f.id === 'live-orgs-form') { ev.preventDefault(); loadOrgs(); }
      else if (f.id === 'live-support-form') {
        ev.preventDefault();
        var why = f.why.value.trim(), target = f.target.value.trim();
        if (why.length < 20) { say('live-support-msg', 'Write a justification of at least 20 characters. The account holder will see it.', true); f.why.focus(); return; }
        f.querySelector('button').disabled = true;
        rpc('admin_open_support_access', { target_user: target, justification: why, access_hours: Number(f.hours.value) })
          .then(function () { f.reset(); f.querySelector('button').disabled = false; return loadSupport(); })
          .then(function () { say('live-support-msg', 'Read-only access opened. The account holder was notified with your justification.'); })
          .catch(function (e) { f.querySelector('button').disabled = false; say('live-support-msg', e.message, true); });
      }
      else if (f.hasAttribute('data-live-suspend')) {
        ev.preventDefault();
        var id = f.getAttribute('data-live-suspend');
        var reason = f.reason.value.trim();
        if (reason.length < 3) { say('live-accounts-msg', 'Give a reason of at least 3 characters.', true); f.reason.focus(); return; }
        f.querySelector('button').disabled = true;
        rpc('admin_suspend_account', { target: id, suspend_reason: reason })
          .then(function () { return loadAccounts(); })
          .then(function () { say('live-accounts-msg', 'Account suspended. The reason is recorded in the audit log.'); loadOverview(); })
          .catch(function (e) { f.querySelector('button').disabled = false; say('live-accounts-msg', e.message, true); });
      }
    });
    wrap.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button') : null;
      if (!b) return;
      if (b.hasAttribute('data-live-reinstate')) {
        b.disabled = true;
        rpc('admin_reinstate_account', { target: b.getAttribute('data-live-reinstate'), reinstate_note: null })
          .then(function () { return loadAccounts(); })
          .then(function () { say('live-accounts-msg', 'Account reinstated.'); loadOverview(); })
          .catch(function (e) { b.disabled = false; say('live-accounts-msg', e.message, true); });
      } else if (b.hasAttribute('data-live-org')) {
        showMembers(b.getAttribute('data-live-org'), b.getAttribute('data-live-org-name'));
      } else if (b.hasAttribute('data-live-org-close')) {
        $('live-org-members').innerHTML = '';
      } else if (b.hasAttribute('data-live-moderate')) {
        var decision = b.getAttribute('data-live-moderate');
        b.parentNode.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
        rpc('admin_moderate', { target_post: b.getAttribute('data-post'), target_comment: b.getAttribute('data-comment') || null, decision: decision, moderation_note: null })
          .then(function () { return loadQueue(); })
          .then(function () { say('live-queue-msg', (decision === 'remove' ? 'Removed. ' : 'Kept. ') + ($('live-queue-msg').textContent || '')); loadOverview(); })
          .catch(function (e) { b.parentNode.querySelectorAll('button').forEach(function (x) { x.disabled = false; }); say('live-queue-msg', e.message, true); });
      } else if (b.hasAttribute('data-live-support-view')) {
        showSupport(b.getAttribute('data-live-support-view'));
      } else if (b.hasAttribute('data-live-support-close')) {
        $('live-support-view').innerHTML = '';
      } else if (b.hasAttribute('data-live-support-end')) {
        b.disabled = true;
        rpc('revoke_support_access', { grant_id: b.getAttribute('data-live-support-end') })
          .then(function () { $('live-support-view').innerHTML = ''; return loadSupport(); })
          .then(function () { say('live-support-msg', 'Support access ended.'); })
          .catch(function (e) { b.disabled = false; say('live-support-msg', e.message, true); });
      } else if (b.id === 'live-audit-more') {
        loadAudit(true);
      }
    });
    wrap.addEventListener('change', function (ev) {
      var t = ev.target;
      if (t.id === 'live-queue-status') { state.queueStatus = t.value; loadQueue(); }
      else if (t.id === 'live-audit-prefix') { state.auditPrefix = t.value; loadAudit(false); }
      else if (t.hasAttribute('data-live-role-for')) {
        t.disabled = true;
        rpc('admin_set_platform_role', { target: t.getAttribute('data-live-role-for'), new_role: t.value || null })
          .then(function () { return loadAccounts(); })
          .then(function () { say('live-accounts-msg', 'Platform role updated.'); })
          .catch(function (e) { t.disabled = false; say('live-accounts-msg', e.message, true); loadAccounts(); });
      }
    });
  }

  function start() {
    var wrap = shell();
    var A = window.CH_AUTH;
    var who = $('admin-signed-in');
    if (who && A && A.user) who.textContent = 'Signed in as ' + (A.user.email || 'account');
    rpc('platform_role').then(function (role) {
      state.role = role || null;
      if (!state.role) { denied(wrap); return; }
      if (who && A && A.user) who.textContent = 'Signed in as ' + (A.user.email || 'account') + ', platform ' + state.role;
      wrap.innerHTML = sections(state.role);
      bind(wrap);
      var jobs = [loadOverview(), loadQueue(), loadSupport()];
      if (state.role === 'admin') jobs.push(loadAccounts(), loadOrgs(), loadAudit(false));
      if (state.role === 'admin' && window.CH_MONITOR) jobs.push(window.CH_MONITOR.mount(wrap, client())); // HC-15.10
      if (window.CH_FREE_APPLY) jobs.push(window.CH_FREE_APPLY.mount(wrap, client(), state.role)); // HC-16.01
      if (window.CH_REVIEWS) jobs.push(window.CH_REVIEWS.mountAdmin(wrap, client(), state.role)); // two-sided reviews: reported queue
      if (window.DisputesLive) jobs.push(window.DisputesLive.mountAdmin(wrap, client(), state.role)); // HC-08.15: escalated disputes
      if (window.CH_BRIEF_MOD) jobs.push(window.CH_BRIEF_MOD.mount(wrap, client(), state.role)); // competitor-study item 2
      if (window.CH_SOCIAL_REVIEW) jobs.push(window.CH_SOCIAL_REVIEW.mount(wrap, client(), state.role)); // platform upgrade 6: verified socials
      return Promise.all(jobs).then(function () { wrap.setAttribute('data-live-ready', state.role); });
    }).catch(function (e) {
      denied(wrap, 'Could not confirm your platform role: ' + (e.message || 'request failed') + '. Nothing is shown until the server confirms it.');
    });
  }

  window.CH_ADMIN_LIVE = { start: start };
})();
