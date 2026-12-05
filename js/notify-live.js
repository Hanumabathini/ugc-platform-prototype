/* In-app notifications and usage-rights reminders on the shared database — js/notify-live.js (HC-13, HC-12)
 *
 * Signed-in (non-demo) accounts only. Notifications are created by database triggers on real
 * deal, feed and moderation events (migration 20261203071000_notifications), so this file only
 * reads them, marks them read and saves preferences through RPCs:
 *   my_notifications, unread_notification_count, mark_notifications_read,
 *   my_notification_settings, set_notification_category, set_email_notifications,
 *   set_deal_mute, my_usage_rights.
 * HC-13.06: the account's own notification rows stream over Supabase Realtime (RLS limits them to
 * the owner; the channel also filters on user_id). Each one refreshes the badge at once and fires a
 * "ch-live-change" event; the open deal page or desk then shows "Show the latest" (js/deal-live.js).
 * HC-13.07: the badge is still polled every 60 s and when the tab regains focus, so nothing is lost
 * while the socket is down. The signed-out demo keeps the sample notifications in js/app.js.
 */
(function () {
  'use strict';

  var POLL_MS = 60000;
  var CATS = [
    ['applications', 'Applications to your briefs'],
    ['invitations', 'Deal invitations and replies'],
    ['messages', 'Deal messages'],
    ['agreements', 'Terms, signatures and declines'],
    ['deliveries', 'Deliveries, approvals and change requests'],
    ['payments', 'Payments reported, confirmed or disputed'],
    ['usage_rights', 'Usage-rights reminders (90, 60, 30 days and expiry) and portfolio permission requests']
  ];
  var CAT_LABEL = { applications: 'Application', invitations: 'Invitation', messages: 'Message', agreements: 'Agreement',
    deliveries: 'Delivery', payments: 'Payment', moderation: 'Moderation', usage_rights: 'Usage rights' };
  var state = { filter: 'all', timer: null, unread: null, el: null, busy: false, all: false };
  var FIRST = 15;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function when(iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  function day(s) {
    if (!s) return '';
    var d = new Date(String(s).slice(0, 10) + 'T12:00:00Z');
    return isNaN(d) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  function signedIn() { var A = window.CH_AUTH; return !!(A && A.user && !A.demo && A.client); }
  function rpc(name, args) {
    if (!signedIn()) return Promise.reject(new Error('Sign in to see notifications.'));
    return window.CH_AUTH.client.rpc(name, args || {}).then(function (r) {
      if (r.error) throw new Error(r.error.message || 'Request failed.');
      return r.data;
    });
  }
  function hrefOf(n) {
    if (n.kind === 'moderation.escalated') return 'admin.html';
    if (n.kind === 'support.access_opened') return '#/settings'; // escalated content is hidden in the feed; review it in the admin queue
    if (n.post_id) return '#/feed?post=' + encodeURIComponent(n.post_id);
    if (n.category === 'applications') return '#/deal-room/live';
    if (n.brief_id && n.creator_id) return '#/deal-room/live/' + encodeURIComponent(n.brief_id) + '/' + encodeURIComponent(n.creator_id);
    return '';
  }

  /* ---------------- unread badge (polling fallback) ---------------- */
  function paintBadge(n) {
    ['notifCount', 'tabNotifCount'].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) { b.textContent = n; b.hidden = !n; }
    });
  }
  function refreshUnread() {
    if (!signedIn()) return Promise.resolve(0);
    return rpc('unread_notification_count').then(function (n) {
      n = typeof n === 'number' ? n : Number(n) || 0;
      var changed = state.unread !== null && n !== state.unread;
      state.unread = n;
      window.CH_NOTIF_UNREAD = n;
      paintBadge(n);
      if (changed && state.el && document.body.contains(state.el) && !state.busy) mount(state.el);
      return n;
    }, function () { return state.unread || 0; });
  }
  /* HC-13.06: realtime stream of the account's own notifications. */
  function startRealtime() {
    var A = window.CH_AUTH, c = A && A.client, me = A && A.user && A.user.id;
    if (state.channel || !signedIn() || !c || typeof c.channel !== 'function' || !me) return;
    var root = document.documentElement;
    root.setAttribute('data-realtime', 'connecting');
    try {
      state.channel = c.channel('notif-' + me)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + me }, onRow)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + me }, onRow)
        .subscribe(function (status) {
          // SUBSCRIBED, CHANNEL_ERROR, TIMED_OUT or CLOSED; polling keeps working whatever the state.
          root.setAttribute('data-realtime', String(status || '').toLowerCase());
          if (status === 'SUBSCRIBED') refreshUnread();
        });
    } catch (e) { root.setAttribute('data-realtime', 'unavailable'); state.channel = null; }
  }
  function onRow(payload) {
    var n = (payload && payload.new) || {};
    if (!n.id) return;
    window.CH_REALTIME_LAST = { id: n.id, kind: n.kind, at: Date.now() };
    refreshUnread();
    try {
      document.dispatchEvent(new CustomEvent('ch-live-change', { detail: { id: n.id, kind: n.kind, category: n.category, brief_id: n.brief_id || null, creator_id: n.creator_id || null, post_id: n.post_id || null } }));
    } catch (e) { /* very old browsers: the poll still refreshes */ }
  }
  function startPolling() {
    startRealtime();
    if (state.timer || !signedIn()) return;
    refreshUnread();
    state.timer = setInterval(function () { if (!document.hidden) refreshUnread(); }, POLL_MS);
  }
  document.addEventListener('ch-auth-ready', startPolling);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshUnread(); });
  window.addEventListener('focus', function () { refreshUnread(); });

  /* ---------------- page ---------------- */
  function usageSection(rights) {
    rights = Array.isArray(rights) ? rights : [];
    var paid = rights.filter(function (r) { return r.state !== 'perpetual'; });
    var label = { active: ['Active', ''], expiring: ['Ends soon', 'warn'], expired: ['Ended', 'bad'], not_started: ['Starts at approval', ''], perpetual: ['No expiry', ''] };
    var rows = rights.map(function (r) {
      var l = label[r.state] || [r.state, ''];
      var scope = r.usage === 'organic' ? 'Organic only' : (r.usage === 'paid' ? 'Paid ads' : 'Organic and paid ads') + (r.paid_usage_days ? ', ' + r.paid_usage_days + ' days' : '');
      // HC-12.06: ends_on includes accepted renewals
      var renewed = r.ends_on && r.starts_on ? Math.round((Date.parse(r.ends_on) - Date.parse(r.starts_on)) / 864e5) - Number(r.paid_usage_days || 0) : 0;
      if (renewed > 0) scope += ' + ' + renewed + ' renewed';
      var ends = r.ends_on ? day(r.ends_on) + (r.days_left >= 0 ? ' (' + r.days_left + ' day' + (r.days_left === 1 ? '' : 's') + ' left)' : ' (ended)') :
        (r.state === 'perpetual' ? 'Never' : 'Clock starts when the delivery is approved');
      return '<tr data-nl-right="' + esc(r.state) + '"><td><a href="#/deal-room/live/' + encodeURIComponent(r.brief_id) + '/' + encodeURIComponent(r.creator_id) + '">' + esc(r.title) + '</a><br><span class="small muted">' +
        (r.my_side === 'business' ? 'Creator: ' : 'Business: ') + esc(r.counterparty) + '</span></td><td>' + esc(scope) + '</td><td>' + esc(r.starts_on ? day(r.starts_on) : '—') +
        '</td><td>' + esc(ends) + '</td><td><span class="nl-pill ' + l[1] + '">' + esc(l[0]) + '</span>' +
        (r.state === 'expiring' || r.state === 'expired' ? ' <a class="small" data-nl-renew href="#/deal-room/live/' + encodeURIComponent(r.brief_id) + '/' + encodeURIComponent(r.creator_id) + '">Renew</a>' : '') + '</td></tr>';
    }).join('');
    return '<section class="section" data-nl-usage><div class="section-head"><h2><span class="ch-ico i-calendar" aria-hidden="true"></span>Usage rights</h2><p>From your signed agreements. Paid usage starts when the business approves the delivery. ' +
      'Reminders arrive at 90, 60, 30 and 7 days and when it ends. Either side can propose a renewal on the deal page.</p></div><div class="card">' +
      (rights.length ? '<div class="nl-table-wrap"><table class="nl-table"><thead><tr><th>Deal</th><th>Scope</th><th>Starts</th><th>Ends</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<p class="small muted" style="margin:10px 0 0">' + paid.length + ' with paid usage, ' + (rights.length - paid.length) + ' organic only.</p>'
        : '<p class="small muted" data-nl-usage-empty>No signed agreements yet. Usage rights appear here once both sides sign.</p>') +
      '</div></section>';
  }
  function prefsSection(s) {
    s = s && typeof s === 'object' ? s : {};
    var off = Array.isArray(s.disabled_categories) ? s.disabled_categories : [];
    var mutes = Array.isArray(s.mutes) ? s.mutes : [];
    return '<section class="section" data-nl-prefs><div class="section-head"><h2>Manage notifications</h2><p>Saved to your account. Changes apply to new notifications.</p></div><div class="card">' +
      CATS.map(function (c) {
        return '<label class="notif-pref"><span>' + esc(c[1]) + '</span><input type="checkbox" data-nl-cat="' + c[0] + '"' + (off.indexOf(c[0]) === -1 ? ' checked' : '') + '></label>';
      }).join('') +
      '<label class="notif-pref"><span>Moderation decisions about your posts, reports and account <span class="small muted">(always on)</span></span><input type="checkbox" checked disabled></label>' +
      '<label class="notif-pref"><span>Also email me</span><input type="checkbox" data-nl-email' + (s.email_opt_in ? ' checked' : '') + '></label>' +
      '<p class="small muted" data-nl-email-note style="margin:6px 0 0">Email notifications are not switched on yet. They need a custom email (SMTP) provider that this beta does not have. ' +
      'Your choice is saved and will apply once email is enabled; until then everything arrives here.</p>' +
      '<h3 class="nl-sub">Muted deals</h3>' +
      (mutes.length ? '<ul class="nl-mutes">' + mutes.map(function (m) {
        return '<li><span>' + esc(m.title) + '</span><button class="linkbtn" type="button" data-nl-unmute="' + esc(m.brief_id) + '" data-nl-creator="' + esc(m.creator_id) + '">Unmute</button></li>';
      }).join('') + '</ul>' : '<p class="small muted" data-nl-no-mutes>No muted deals. Use "Mute this deal" on a notification to stop alerts from one deal.</p>') +
      '</div></section>';
  }
  function listHtml(list, mutes) {
    var muted = {};
    (mutes || []).forEach(function (m) { muted[m.brief_id + '/' + m.creator_id] = true; });
    var shown = list.filter(function (n) { return state.filter === 'all' || !n.read_at; });
    if (!shown.length) {
      return '<div class="empty" data-nl-empty><b>' + (list.length ? 'No unread notifications.' : 'No notifications yet.') + '</b>' +
        'Applications, invitations, messages, signatures, deliveries, payments, delivery-deadline and payment-due reminders, usage-rights reminders and moderation decisions appear here.</div>';
    }
    var more = !state.all && shown.length > FIRST ? shown.length - FIRST : 0;
    if (more) shown = shown.slice(0, FIRST);
    return '<ul class="list nl-list">' + shown.map(function (n) {
      var href = hrefOf(n), dealKey = n.brief_id && n.creator_id ? n.brief_id + '/' + n.creator_id : '';
      return '<li class="nl-item' + (n.read_at ? '' : ' nl-unread') + '" data-nl-id="' + esc(n.id) + '" data-nl-kind="' + esc(n.kind) + '"' + (n.read_at ? '' : ' data-nl-unread') + '>' +
        '<span class="nl-main"><span class="nl-cat">' + esc(CAT_LABEL[n.category] || n.category) + '</span> ' +
        (n.read_at ? '' : '<span class="nl-dot" role="img" aria-label="Unread"></span>') +
        '<b>' + esc(n.title) + (n.repeat_count > 1 ? ' <span class="small muted">(' + n.repeat_count + ')</span>' : '') + '</b>' +
        (n.body ? '<br><span>' + esc(n.body) + '</span>' : '') +
        '<br><span class="small muted">' + esc(when(n.created_at)) + '</span></span>' +
        '<span class="nl-actions">' +
        (href ? '<a class="btn small ghost" href="' + esc(href) + '" data-nl-open="' + esc(n.id) + '">Open</a>' : '') +
        (n.read_at ? '' : '<button class="linkbtn" type="button" data-nl-read="' + esc(n.id) + '">Mark read</button>') +
        (dealKey && !muted[dealKey] && n.category !== 'moderation' ? '<button class="linkbtn" type="button" data-nl-mute="' + esc(n.brief_id) + '" data-nl-creator="' + esc(n.creator_id) + '">Mute this deal</button>' : '') +
        '</span></li>';
    }).join('') + '</ul>' + (more ? '<p style="margin:10px 0 0"><button class="btn small ghost" type="button" data-nl-more>Show ' + more + ' older</button></p>' : '');
  }

  /* Only the newest load renders: an action (toggle, mark read) bumps the sequence first, so a
     slower load that started before the click can never overwrite what the user just changed. */
  function mount(el) {
    if (!el) return Promise.resolve();
    state.el = el;
    var seq = state.seq = (state.seq || 0) + 1;
    // Muse fixes: a slow first load says so and offers a retry (a retry bumps seq, so the slow answer is ignored).
    var stopSlow = !el.querySelector('[data-nl-list]') && window.CH_slowNote ? window.CH_slowNote(el, function () { mount(el); }) : function () {};
    return Promise.all([
      rpc('my_notifications', { page_size: 50 }),
      rpc('my_notification_settings').catch(function () { return {}; }),
      rpc('my_usage_rights').catch(function () { return []; })
    ]).then(function (res) {
      stopSlow();
      if (seq !== state.seq) return;
      var list = Array.isArray(res[0]) ? res[0] : [], settings = res[1] || {}, rights = res[2];
      var unread = list.filter(function (n) { return !n.read_at; }).length;
      state.unread = unread; window.CH_NOTIF_UNREAD = unread; paintBadge(unread);
      el.innerHTML =
        '<div class="toolbar nl-toolbar" role="group" aria-label="Filter notifications">' +
        '<button class="btn small' + (state.filter === 'all' ? '' : ' ghost') + '" type="button" data-nl-filter="all" aria-pressed="' + (state.filter === 'all') + '">All (' + list.length + ')</button>' +
        '<button class="btn small' + (state.filter === 'unread' ? '' : ' ghost') + '" type="button" data-nl-filter="unread" aria-pressed="' + (state.filter === 'unread') + '">Unread (<span data-nl-unread-count>' + unread + '</span>)</button>' +
        '<span class="spacer"></span><button class="btn small ghost" type="button" data-nl-readall' + (unread ? '' : ' disabled') + '>Mark all as read</button></div>' +
        '<p class="small muted nl-status" data-nl-status role="status"></p>' +
        '<div class="notif-layout"><div class="nl-col"><div class="card" data-nl-list>' + listHtml(list, settings.mutes) + '</div>' +
        '</div><div class="nl-col">' + prefsSection(settings) +
        '<p class="small muted" data-nl-source>Source: your notifications on the shared database (only you can read them) · read ' + esc(when(new Date().toISOString())) +
        '. The unread count refreshes every minute.</p></div></div>' + usageSection(rights);
      bind(el);
    }, function (e) {
      stopSlow();
      if (seq !== state.seq) return;
      el.innerHTML = '<div class="empty" data-nl-error role="alert"><b>Notifications didn\u2019t load.</b> ' + esc(window.CH_errText ? window.CH_errText(e, 'read') : e && e.message) +
        ' <button type="button" class="btn small" data-nl-retry>Try again</button></div>';
      var rb = el.querySelector('[data-nl-retry]');
      if (rb) rb.addEventListener('click', function () { rb.disabled = true; rb.textContent = 'Trying again\u2026'; mount(el); });
    });
  }
  function act(el, p, msg) {
    state.busy = true;
    state.seq = (state.seq || 0) + 1;
    var s = el.querySelector('[data-nl-status]');
    return p.then(function () { state.busy = false; return mount(el).then(function () { var t = el.querySelector('[data-nl-status]'); if (t && msg) t.textContent = msg; }); },
      function (e) { state.busy = false; if (s) s.textContent = e.message; });
  }
  function bind(el) {
    el.querySelectorAll('[data-nl-filter]').forEach(function (b) {
      b.addEventListener('click', function () { state.filter = b.getAttribute('data-nl-filter'); mount(el); });
    });
    var moreBtn = el.querySelector('[data-nl-more]');
    if (moreBtn) moreBtn.addEventListener('click', function () { state.all = true; mount(el); });
    var all = el.querySelector('[data-nl-readall]');
    if (all) all.addEventListener('click', function () { act(el, rpc('mark_notifications_read', { ids: null }), 'All notifications marked as read.'); });
    el.querySelectorAll('[data-nl-read]').forEach(function (b) {
      b.addEventListener('click', function () { act(el, rpc('mark_notifications_read', { ids: [b.getAttribute('data-nl-read')] }), 'Marked as read.'); });
    });
    el.querySelectorAll('[data-nl-open]').forEach(function (a) {
      a.addEventListener('click', function () { rpc('mark_notifications_read', { ids: [a.getAttribute('data-nl-open')] }).then(refreshUnread, function () {}); });
    });
    el.querySelectorAll('[data-nl-mute]').forEach(function (b) {
      b.addEventListener('click', function () {
        act(el, rpc('set_deal_mute', { target_brief: b.getAttribute('data-nl-mute'), target_creator: b.getAttribute('data-nl-creator'), muted: true }),
          'Deal muted. Its new activity will not notify you.');
      });
    });
    el.querySelectorAll('[data-nl-unmute]').forEach(function (b) {
      b.addEventListener('click', function () {
        act(el, rpc('set_deal_mute', { target_brief: b.getAttribute('data-nl-unmute'), target_creator: b.getAttribute('data-nl-creator'), muted: false }), 'Deal unmuted.');
      });
    });
    el.querySelectorAll('[data-nl-cat]').forEach(function (c) {
      c.addEventListener('change', function () {
        act(el, rpc('set_notification_category', { target_category: c.getAttribute('data-nl-cat'), enabled: c.checked }), 'Preference saved.');
      });
    });
    var em = el.querySelector('[data-nl-email]');
    if (em) em.addEventListener('change', function () { act(el, rpc('set_email_notifications', { opt_in: em.checked }), 'Email preference saved (email delivery is not switched on yet).'); });
  }

  window.NotifyLive = { mount: mount, refreshUnread: refreshUnread, start: startPolling, unread: function () { return state.unread || 0; } };
  if (signedIn()) startPolling();
})();
