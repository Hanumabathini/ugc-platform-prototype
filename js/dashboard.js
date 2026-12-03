/* Creator Hub — "At a glance" dashboard at the top of the Deal Room.

   One read-only summary of everything already on the Deal Room page, so a
   member understands where their work stands without scrolling:
   - masthead: today's date, one sentence on what needs them, four figures
   - where every deal stands: the same five stages and counts as the
     Applications pipeline further down the page (rows are passed in by the
     shell, so the two can never disagree)
   - timeline: dated milestones in the next four weeks (and anything overdue)
     taken from the deal records (agreed deadlines, ship-by dates, invoice due
     dates, licence end dates) and from the briefs this account is part of
   - needs you: the same list as "Approvals waiting on you"
   - money: contracted, invoiced, reported paid and confirmed received, kept
     separate (Creator Hub never moves money)
   - recent activity and one tile per workspace feature with its live count.

   Creator and business get separate layouts (copy, figures and tiles); the
   data model is shared. No data is written here and nothing is invented:
   every number is derived from CCStore, Market and the shell's own lists. */
(function (root) {
  'use strict';

  var DAY = 86400000;
  var WINDOW_DAYS = 28;
  var STAGES = ['Applied', 'Shortlisted', 'Offer sent', 'Handshake signed', 'Delivered'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function isoToday() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function daysUntil(iso) {
    if (!iso) return null;
    var S = root.CCStore;
    if (S && typeof S.daysUntil === 'function') return S.daysUntil(iso);
    return Math.round((new Date(iso + 'T12:00:00') - new Date(isoToday() + 'T12:00:00')) / DAY);
  }
  function dateParts(iso) {
    var d = new Date(iso + 'T12:00:00');
    return {
      wd: d.toLocaleDateString('en-US', { weekday: 'short' }),
      day: d.getDate(),
      mon: d.toLocaleDateString('en-US', { month: 'short' }),
      short: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    };
  }
  function fmt(cents) {
    var S = root.CCStore;
    if (S && typeof S.fmt === 'function') return S.fmt(cents);
    return '$' + Math.round((cents || 0) / 100).toLocaleString('en-US');
  }
  function relDays(n) {
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (n === -1) return 'Yesterday';
    return n < 0 ? Math.abs(n) + ' days overdue' : 'In ' + n + ' days';
  }

  /* ---------- data ---------- */

  function deals(side) {
    var S = root.CCStore;
    try { return S && S.state ? S.dealsFor(side) : []; } catch (e) { return []; }
  }

  function marketState() {
    try { return root.Market && typeof root.Market.state === 'function' ? root.Market.state() : null; } catch (e) { return null; }
  }

  /* Briefs this account is part of: the briefs a creator applied to, or the
     briefs a business posted (plus the labelled sample briefs on its desk). */
  function myBriefs(isBrand) {
    var st = marketState(); if (!st) return [];
    var byId = {};
    (st.briefs || []).forEach(function (b) { if (b && b.id) byId[b.id] = b; });
    if (!isBrand) {
      var apps = [];
      try { apps = root.Market.myApplications() || []; } catch (e) {}
      return apps.filter(function (a) { return a && a.status !== 'declined' && byId[a.briefId]; })
        .map(function (a) { return { brief: byId[a.briefId], app: a }; });
    }
    var uid = '';
    try { uid = (typeof root.Market.currentUserId === 'function' && root.Market.currentUserId()) || ''; } catch (e) {}
    return (st.briefs || []).filter(function (b) { return b && b.businessLocal && (b.sample || b.ownerUid === uid) && b.status === 'open'; })
      .map(function (b) { return { brief: b, app: null }; });
  }

  function dealHref(side, d) {
    try { return root.CCDeals.dealHref(side, d.id); } catch (e) { return '#/deal-room'; }
  }

  /* Dated milestones from the deal records and briefs, overdue first. */
  function milestones(side, isBrand, back, ahead) {
    back = back == null ? 30 : back; ahead = ahead == null ? WINDOW_DAYS : ahead;
    var S = root.CCStore, out = [], dealDeadlineByBrief = {};
    deals(side).forEach(function (d) {
      if (!S || d.closed) return;
      var st = S.status(d), a = S.agreed(d), href = dealHref(side, d), title = d.title;
      if (a && a.terms && a.terms.deadline && (st.key === 'production' || st.key === 'review' || st.key === 'revisions')) {
        out.push({ on: a.terms.deadline, kind: 'Content due', title: title, note: st.label, href: href });
        if (d.jobPostId || d.campaignId) dealDeadlineByBrief[d.jobPostId || d.campaignId] = true;
      }
      if (d.shipping && d.shipping.required && !d.shipping.shippedOn && d.shipping.shipBy) {
        out.push({ on: d.shipping.shipBy, kind: 'Product ships', title: title, note: isBrand ? 'Ship so production can start' : 'Waiting on the business', href: href });
      }
      (d.invoices || []).forEach(function (i) {
        if (i.confirmedOn || !i.dueOn) return;
        out.push({ on: i.dueOn, kind: 'Invoice due', title: title, note: fmt(i.amountCents) + (i.reportedOn ? ', reported paid' : ', unpaid'), href: href });
      });
      var r = null; try { r = S.rights(d); } catch (e) {}
      if (r && r.end && (r.label === 'Active' || r.label === 'Expiring')) {
        out.push({ on: r.end, kind: 'Licence ends', title: title, note: 'Usage rights window closes', href: href });
      }
    });
    myBriefs(isBrand).forEach(function (x) {
      var b = x.brief;
      if (!b.deadline || dealDeadlineByBrief[b.id] || dealDeadlineByBrief[b.ccId]) return;
      out.push({
        on: b.deadline, kind: isBrand ? 'Brief closes' : 'Brief deadline', title: b.title,
        note: isBrand ? plural((root.Market.applicantCount ? root.Market.applicantCount(b) : 0), 'applicant') : 'You applied',
        href: '#/campaigns/' + encodeURIComponent(b.id)
      });
    });
    out.forEach(function (m) { m.n = daysUntil(m.on); });
    return out.filter(function (m) { return m.n !== null && m.n >= -back && m.n <= ahead; })
      .sort(function (a, b) { return a.on < b.on ? -1 : a.on > b.on ? 1 : 0; });
  }

  /* When a creator has nothing dated yet: the open briefs closing soonest. */
  function closingSoon() {
    try {
      return root.Market.filter({ sort: 'deadline' }).filter(function (b) { var n = daysUntil(b.deadline); return n !== null && n >= 0; }).slice(0, 4);
    } catch (e) { return []; }
  }

  function moneyTotals(side) {
    var S = root.CCStore, t = { contracted: 0, invoiced: 0, reported: 0, confirmed: 0, open: 0, overdue: 0 };
    deals(side).forEach(function (d) {
      try {
        var m = S.money(d);
        t.contracted += m.contracted; t.invoiced += m.invoiced; t.reported += m.reported;
        t.confirmed += m.confirmed; t.open += m.open; t.overdue += m.overdue;
      } catch (e) {}
    });
    return t;
  }

  function activity(side, isBrand, limit) {
    limit = limit || 5;
    var out = [];
    deals(side).forEach(function (d) {
      (d.events || []).forEach(function (e) {
        if (!e || !e.at) return;
        var who = e.by === side ? 'You' : (d[e.by] && d[e.by].name) || (e.by === 'creator' ? 'The creator' : 'The business');
        out.push({ at: e.at, text: who + ': ' + String(e.text || '').replace(/\.$/, ''), title: d.title, href: dealHref(side, d) });
      });
    });
    out.sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
    out = out.slice(0, limit).map(function (x) { x.day = String(x.at).slice(0, 10); var n = daysUntil(x.day); x.when = n === 0 ? 'Today' : n === -1 ? 'Yesterday' : Math.abs(n) + ' days ago'; return x; });
    if (out.length) return out;
    /* No deal events yet: this account's own notifications, as listed on Notifications. */
    return (root.NOTIFICATIONS || []).slice(0, limit).map(function (n) { return { text: n.text, when: n.time, href: '#/notifications' }; });
  }

  /* ---------- render ---------- */

  function cardHead(id, title, sub, link) {
    return '<div class="dash-card-head"><h3 id="' + id + '">' + esc(title) + '</h3><p>' + sub +
      (link ? ' <a class="dash-more-link" href="' + link[0] + '">' + esc(link[1]) + '</a>' : '') + '</p></div>';
  }

  function figure(n, label, note) {
    return '<div class="dash-fig"><span class="dash-fig-n">' + esc(n) + '</span><span class="dash-fig-l">' + esc(label) + '</span>' +
      (note ? '<span class="dash-fig-s">' + esc(note) + '</span>' : '') + '</div>';
  }

  function masthead(o) {
    var t = o.isBrand ? 'Business' : 'Creator';
    var today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    var overdue = o.timeline.filter(function (m) { return m.n < 0; }).length;
    var dueSoon = o.timeline.filter(function (m) { return m.n >= 0 && m.n <= 14; }).length;
    var w = o.waiting.length, head;
    if (overdue) head = plural(overdue, 'date has', 'dates have') + ' passed. ' + (w ? plural(w, 'decision') + ' waiting on you.' : 'Start there.');
    else if (w) head = plural(w, 'decision is', 'decisions are') + ' waiting on you.';
    else if (dueSoon) head = 'Nothing waits on you. ' + plural(dueSoon, 'date') + ' in the next two weeks.';
    else head = 'All quiet. Nothing needs you today.';
    var active = o.rows.filter(function (r) { return r.stage !== 'Declined'; }).length;
    var figs = o.isBrand
      ? figure(active, 'Live applications', plural(o.ownBriefs, 'open brief') + ' on your desk') +
        figure(w, 'Waiting on you', w ? 'See Needs you' : 'Clear') +
        figure(dueSoon, 'Dates in 14 days', overdue ? overdue + ' overdue' : 'None overdue') +
        figure(fmt(o.money.contracted), 'Committed', fmt(o.money.reported + o.money.confirmed) + ' reported paid')
      : figure(active, 'Active applications', plural(o.openBriefs, 'open brief') + ' on Find Deals') +
        figure(w, 'Waiting on you', w ? 'See Needs you' : 'Clear') +
        figure(dueSoon, 'Dates in 14 days', overdue ? overdue + ' overdue' : 'None overdue') +
        figure(fmt(o.money.confirmed), 'Confirmed received', fmt(o.money.contracted) + ' agreed');
    return '<header class="dash-mast">' +
      '<div class="dash-mast-text"><p class="dash-eyebrow">' + esc(today) + ' &middot; ' + t + ' at a glance</p>' +
      '<h2 class="dash-head">' + esc(head) + '</h2>' +
      '<p class="dash-sub">' + (o.name ? esc(o.name) + ', here' : 'Here') + ' is where your work stands right now. Every figure comes from your deals and briefs below.</p></div>' +
      '<div class="dash-figs">' + figs + '</div></header>';
  }

  function stageTrack(o) {
    var counts = STAGES.map(function (s) { return o.rows.filter(function (r) { return r.stage === s; }).length; });
    var max = Math.max.apply(null, counts.concat([1]));
    var declined = o.rows.filter(function (r) { return r.stage === 'Declined'; }).length;
    var total = counts.reduce(function (a, b) { return a + b; }, 0);
    return '<section class="dash-card dash-stages" aria-labelledby="dashStagesH">' +
      '<div class="dash-card-head"><h3 id="dashStagesH">Where every deal stands</h3><p>' + plural(total, 'deal') + ' in motion' + (declined ? ', ' + declined + ' declined' : '') + '</p></div>' +
      '<ol class="dash-track">' + STAGES.map(function (s, i) {
        var c = counts[i], pct = Math.round((c / max) * 100);
        return '<li class="dash-step' + (c ? ' has' : '') + '"><span class="dash-step-i" aria-hidden="true">' + (i + 1) + '</span>' +
          '<span class="dash-step-n">' + c + '</span><span class="dash-step-l">' + esc(s) + '</span>' +
          '<span class="dash-step-bar" aria-hidden="true"><span style="width:' + pct + '%"></span></span></li>';
      }).join('') + '</ol></section>';
  }

  function timelineAxis(items) {
    var dots = items.map(function (m) {
      var pos = m.n < 0 ? 0 : (m.n / WINDOW_DAYS) * 100;
      return '<span class="dash-dot' + (m.n < 0 ? ' late' : '') + '" style="left:' + pos.toFixed(2) + '%" title="' + esc(dateParts(m.on).short + ', ' + m.kind + ': ' + m.title) + '"></span>';
    }).join('');
    var ticks = [0, 7, 14, 21, 28].map(function (n) {
      var d = new Date(Date.now() + n * DAY);
      var label = n === 0 ? 'Today' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      return '<span class="dash-tick" style="left:' + (n / WINDOW_DAYS * 100) + '%">' + esc(label) + '</span>';
    }).join('');
    return '<div class="dash-axis" aria-hidden="true"><div class="dash-axis-line">' + dots + '</div><div class="dash-ticks">' + ticks + '</div></div>';
  }

  function timeline(o, opt) {
    opt = opt || {};
    var items = opt.items || o.timeline, per = opt.per || 6;
    var groups = [
      ['Overdue', function (m) { return m.n < 0; }],
      ['This week', function (m) { return m.n >= 0 && m.n <= 6; }],
      ['Next week', function (m) { return m.n >= 7 && m.n <= 13; }],
      ['Later this month', function (m) { return m.n >= 14 && m.n <= 30; }],
      ['Next two months', function (m) { return m.n > 30 && m.n <= 60; }],
      ['Further out', function (m) { return m.n > 60; }]
    ];
    var body;
    if (items.length) {
      body = (opt.full ? '' : timelineAxis(items.filter(function (m) { return m.n <= WINDOW_DAYS; }))) + groups.map(function (g) {
        var list = items.filter(g[1]); if (!list.length) return '';
        return '<div class="dash-tl-group"><h4>' + esc(g[0]) + '</h4><ul class="dash-tl">' + list.slice(0, per).map(function (m) {
          var p = dateParts(m.on);
          return '<li data-kind="' + esc(m.kind) + '"><span class="dash-date' + (m.n < 0 ? ' late' : '') + '"><b>' + p.day + '</b>' + esc(p.mon) + '</span>' +
            '<span class="dash-tl-body"><span class="dash-kind">' + esc(m.kind) + ' &middot; ' + esc(relDays(m.n)) + '</span>' +
            '<a href="' + esc(m.href) + '">' + esc(m.title) + '</a><span class="dash-note">' + esc(m.note) + '</span></span></li>';
        }).join('') + (list.length > per ? '<li class="dash-more">and ' + (list.length - per) + ' more' + (opt.link ? ', <a href="' + opt.link[0] + '">see all</a>' : '') + '</li>' : '') + '</ul></div>';
      }).join('');
    } else if (!o.isBrand && o.soon.length) {
      body = '<p class="dash-empty-line">Nothing dated on your calendar yet. These open briefs close soonest:</p><ul class="dash-tl">' + o.soon.map(function (b) {
        var p = dateParts(b.deadline), n = daysUntil(b.deadline);
        var budget = ''; try { budget = root.Market.budgetLabel(b); } catch (e) {}
        return '<li><span class="dash-date"><b>' + p.day + '</b>' + esc(p.mon) + '</span><span class="dash-tl-body"><span class="dash-kind">Brief closes &middot; ' + esc(relDays(n)) + '</span>' +
          '<a href="#/campaigns/' + encodeURIComponent(b.id) + '">' + esc(b.title) + '</a><span class="dash-note">' + esc(budget) + '</span></span></li>';
      }).join('') + '</ul>';
    } else {
      body = '<p class="dash-empty-line">Nothing dated in the next four weeks. Deadlines, ship dates, invoice due dates and licence ends appear here once terms are agreed.</p>';
    }
    return '<section class="dash-card dash-timeline" aria-labelledby="dashTlH">' +
      cardHead('dashTlH', opt.title || 'Timeline', (opt.sub || 'Next four weeks') + (items.length ? ', ' + plural(items.length, 'date') : ''), opt.link) + (opt.after || '') + body + '</section>';
  }

  function needsYou(o) {
    var list = o.waiting.slice(0, 5);
    return '<section class="dash-card dash-needs" aria-labelledby="dashNeedsH">' +
      cardHead('dashNeedsH', 'Needs you', o.waiting.length ? o.waiting.length + ' waiting' : 'Nothing waiting', ['#/deal-room/deals', 'Open Deals']) +
      (list.length ? '<ol class="dash-needs-list">' + list.map(function (r) {
        var href = r.dealHref || r.briefHref || '';
        return '<li><span class="dash-needs-t">' + (href ? '<a href="' + esc(href) + '">' + esc(r.brief) + '</a>' : esc(r.brief)) + '</span>' +
          '<span class="dash-note">' + esc(r.creator) + ' &middot; ' + esc(r.needs) + '</span></li>';
      }).join('') + '</ol>' + (o.waiting.length > list.length ? '<p class="dash-note">and ' + (o.waiting.length - list.length) + ' more on the Deals page.</p>' : '')
        : '<p class="dash-empty-line">When an offer, a draft or a payment needs your sign-off, it appears here first.</p>') +
      '</section>';
  }

  function moneyCard(o, link) {
    var m = o.money, base = Math.max(m.contracted, m.invoiced, 1);
    function row(label, v, note) {
      return '<div class="dash-ledger-row"><span>' + esc(label) + (note ? '<small>' + esc(note) + '</small>' : '') + '</span><b>' + esc(fmt(v)) + '</b>' +
        '<span class="dash-ledger-bar" aria-hidden="true"><span style="width:' + Math.min(100, Math.round(v / base * 100)) + '%"></span></span></div>';
    }
    return '<section class="dash-card dash-money" aria-labelledby="dashMoneyH">' +
      cardHead('dashMoneyH', 'Money', o.isBrand ? 'What you have committed' : 'What you have earned', link) +
      '<div class="dash-ledger">' + row('Agreed', m.contracted, 'Both sides accepted') +
      row('Invoiced', m.invoiced, m.overdue ? fmt(m.overdue) + ' overdue' : '') +
      row('Reported paid', m.reported, 'Not yet confirmed') +
      row('Confirmed received', m.confirmed, 'Creator confirmed') + '</div>' +
      '<p class="dash-fine">Payments go directly between ' + (o.isBrand ? 'you and the creator' : 'you and the business') + '. Creator Hub records them; it does not hold or move money.</p></section>';
  }

  function activityCard(o, link) {
    var list = o.activity;
    return '<section class="dash-card dash-activity" aria-labelledby="dashActH">' +
      cardHead('dashActH', 'Recent activity', '', link) +
      (list.length ? '<ul class="dash-act">' + list.map(function (a) {
        return '<li><span class="dash-act-when">' + esc(a.when || '') + '</span><span>' + esc(a.text) +
          (a.title ? ' <a href="' + esc(a.href) + '">' + esc(a.title) + '</a>' : '') + '</span></li>';
      }).join('') + '</ul>' : '<p class="dash-empty-line">Nothing yet. Accepted terms, drafts and payments are logged here as they happen.</p>') + '</section>';
  }

  function tiles(o) {
    var msgs = (root.THREADS || []).reduce(function (n, t) { return n + (Number(t.unread) || 0); }, 0);
    var notes = (root.NOTIFICATIONS || []).filter(function (n) { return !n.read; }).length;
    var ds = deals(o.side), S = root.CCStore;
    var licences = ds.filter(function (d) { try { var r = S.rights(d); return r && (r.label === 'Active' || r.label === 'Expiring'); } catch (e) { return false; } }).length;
    var invoices = ds.reduce(function (n, d) { return n + (d.invoices || []).length; }, 0);
    var jobPosts = 0; try { jobPosts = (S.state.business.jobPosts || []).length; } catch (e) {}
    var list = o.isBrand ? [
      ['Post a brief', '#/brief', 'Budget, deliverables, deadline and usage up front.', ''],
      ['Job posts', '#/deal-room/job-posts', 'Your briefs and who applied.', plural(jobPosts, 'post')],
      ['Find creators', '#/creators', 'Browse and invite creators.', ''],
      ['Messages', '#/messaging', 'Deal threads and invitations.', msgs ? msgs + ' unread' : 'All read'],
      ['Notifications', '#/notifications', 'Applications, signatures, deadlines.', notes ? notes + ' new' : 'All read'],
      ['Usage rights', '#/deal-room/money', 'Licences you hold and when they end.', plural(licences, 'active licence')],
      ['Network', '#/network', 'Creators and brands you follow.', ''],
      ['Business plans', '#/plans', 'Your plan and what it includes.', '']
    ] : [
      ['Find deals', '#/campaigns', 'Paid briefs with budget and deadline up front.', plural(o.openBriefs, 'open brief')],
      ['Messages', '#/messaging', 'Deal threads with businesses.', msgs ? msgs + ' unread' : 'All read'],
      ['Notifications', '#/notifications', 'Offers, signatures, payments.', notes ? notes + ' new' : 'All read'],
      ['Invoices', '#/deal-room/money', 'Invoice approved work, track what is paid.', plural(invoices, 'invoice')],
      ['Usage rights', '#/deal-room/money', 'Where your content runs, and until when.', plural(licences, 'active licence')],
      ['Profile', '#/profile', 'The page businesses see before they hire.', ''],
      ['Network', '#/network', 'Creators and brands you know.', ''],
      ['Creator plans', '#/plans', 'Free community, Pro for brand work.', '']
    ];
    return '<section class="dash-card dash-tiles-wrap" aria-labelledby="dashTilesH">' +
      '<div class="dash-card-head"><h3 id="dashTilesH">Everything in your workspace</h3><p>One click to each part of Creator Hub</p></div>' +
      '<ul class="dash-tiles">' + list.map(function (t) {
        return '<li><a class="dash-tile" href="' + t[1] + '"><span class="dash-tile-t">' + esc(t[0]) + '</span>' +
          (t[3] ? '<span class="dash-tile-c">' + esc(t[3]) + '</span>' : '') + '<span class="dash-tile-d">' + esc(t[2]) + '</span></a></li>';
      }).join('') + '</ul>' +
      '<p class="dash-sample">Each deal opens as its own workspace: agreement, review desk, timeline, payments, Work History and results. <button class="btn small ghost" type="button" data-dr-sample>Open a sample deal</button></p></section>';
  }

  /* ---------- Timeline page: deal schedule (one bar per deal) ---------- */

  function schedule(o) {
    var S = root.CCStore, rows = [];
    deals(o.side).forEach(function (d) {
      if (!S || d.closed) return;
      var a = S.agreed(d), st = S.status(d);
      if (!a || !a.terms || !a.terms.deadline || !(st.key === 'production' || st.key === 'review' || st.key === 'revisions')) return;
      var start = a.accepted && (a.accepted.creator > a.accepted.business ? a.accepted.creator : a.accepted.business) || d.createdOn;
      rows.push({ d: d, start: start || d.createdOn, end: a.terms.deadline, st: st, href: dealHref(o.side, d) });
    });
    if (!rows.length) {
      return '<section class="dash-card dash-sched" aria-labelledby="dashSchedH">' + cardHead('dashSchedH', 'Deal schedule', 'Agreed work from start to deadline') +
        '<p class="dash-empty-line">No agreed work yet. Each deal appears here as a bar from the day both sides accepted to its deadline.</p></section>';
    }
    var t0 = isoToday(), lo = t0, hi = t0;
    rows.forEach(function (r) { if (r.start < lo) lo = r.start; if (r.end > hi) hi = r.end; });
    var loD = new Date(lo + 'T12:00:00').getTime() - 2 * DAY, hiD = new Date(hi + 'T12:00:00').getTime() + 4 * DAY, span = hiD - loD;
    function pct(iso) { return Math.max(0, Math.min(100, (new Date(iso + 'T12:00:00').getTime() - loD) / span * 100)); }
    var todayPct = pct(t0);
    var ticks = [], first = new Date(loD); first.setDate(first.getDate() + ((8 - first.getDay()) % 7));
    for (var t = first.getTime(); t < hiD; t += 7 * DAY) {
      var dt = new Date(t), iso = dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2) + '-' + ('0' + dt.getDate()).slice(-2);
      ticks.push('<span class="dash-g-tick" style="left:' + pct(iso).toFixed(2) + '%">' + esc(dateParts(iso).short) + '</span>');
    }
    return '<section class="dash-card dash-sched" aria-labelledby="dashSchedH">' + cardHead('dashSchedH', 'Deal schedule', plural(rows.length, 'deal') + ' in production, start to deadline') +
      '<div class="dash-gantt"><div class="dash-g-scale" aria-hidden="true"><span class="dash-g-label"></span><span class="dash-g-track">' + ticks.join('') + '</span></div>' +
      rows.map(function (r) {
        var a = pct(r.start), b = pct(r.end), n = daysUntil(r.end), late = n < 0;
        return '<div class="dash-g-row"><span class="dash-g-label"><a href="' + esc(r.href) + '">' + esc(r.d.title) + '</a><span class="dash-note">' + esc(r.st.label) + ' &middot; ' +
          (late ? Math.abs(n) + ' days past deadline' : 'due ' + esc(dateParts(r.end).short)) + '</span></span>' +
          '<span class="dash-g-track"><span class="dash-g-today" style="left:' + todayPct.toFixed(2) + '%"></span>' +
          '<span class="dash-g-bar' + (late ? ' late' : '') + '" style="left:' + a.toFixed(2) + '%;width:' + Math.max(2, b - a).toFixed(2) + '%" title="' + esc(dateParts(r.start).short + ' to ' + dateParts(r.end).short) + '"></span></span></div>';
      }).join('') + '<p class="dash-fine"><span class="dash-g-key"></span> Today. A darker bar means the deadline has passed.</p></div></section>';
  }

  function timelinePage(o) {
    var items = milestones(o.side, o.isBrand, 60, 120);
    var kinds = [];
    items.forEach(function (m) { if (kinds.indexOf(m.kind) < 0) kinds.push(m.kind); });
    var chips = items.length ? '<div class="dash-filter" role="group" aria-label="Show dates of one kind">' +
      ['All'].concat(kinds).map(function (k, i) {
        return '<button type="button" class="dash-chip" data-dash-kind="' + esc(k) + '" aria-pressed="' + (i === 0 ? 'true' : 'false') + '">' + esc(k) + '</button>';
      }).join('') + '</div>' : '';
    return '<div class="dash ' + o.side + ' dash-page" id="dashRoot">' +
      '<header class="dash-page-head"><h2>Timeline</h2><p>Every dated milestone across your deals and briefs, from two months back to four months ahead.</p></header>' +
      schedule(o) + timeline(o, { items: items, per: 50, full: true, title: 'All dates', sub: 'Overdue first, then by week', after: chips }) +
      '</div>';
  }

  /* ---------- Money page: one row per deal ---------- */

  function moneyPage(o) {
    var S = root.CCStore, list = deals(o.side).filter(function (d) { return S && S.agreed(d); });
    var other = o.isBrand ? 'creator' : 'business';
    var table = list.length ? '<div class="dash-table-wrap"><table class="dash-table"><caption class="sr-only">Money by deal</caption><thead><tr><th scope="col">Deal</th><th scope="col">' + (o.isBrand ? 'Creator' : 'Business') + '</th>' +
      '<th scope="col" class="num">Agreed</th><th scope="col" class="num">Invoiced</th><th scope="col" class="num">Reported paid</th><th scope="col" class="num">Confirmed</th><th scope="col">Next step</th></tr></thead><tbody>' +
      list.map(function (d) {
        var m = S.money(d), next = '';
        try { next = root.CCDeals.nextStep ? root.CCDeals.nextStep(d, o.side).text : S.status(d).label; } catch (e) { next = S.status(d).label; }
        return '<tr><th scope="row"><a href="' + esc(dealHref(o.side, d)) + '">' + esc(d.title) + '</a></th><td data-label="' + (o.isBrand ? 'Creator' : 'Business') + '">' + esc((d[other] && d[other].name) || '') + '</td>' +
          '<td class="num" data-label="Agreed">' + esc(fmt(m.contracted)) + '</td><td class="num" data-label="Invoiced">' + esc(fmt(m.invoiced)) + (m.overdue ? '<span class="dash-note">' + esc(fmt(m.overdue)) + ' overdue</span>' : '') + '</td>' +
          '<td class="num" data-label="Reported paid">' + esc(fmt(m.reported)) + '</td><td class="num" data-label="Confirmed">' + esc(fmt(m.confirmed)) + '</td><td data-label="Next step">' + esc(next) + '</td></tr>';
      }).join('') + '</tbody></table></div>'
      : '<p class="dash-empty-line">No agreed deals yet. Each deal gets a row here once both sides accept the same terms.</p>';
    return '<div class="dash ' + o.side + ' dash-page" id="dashRoot">' +
      '<header class="dash-page-head"><h2>Money</h2><p>' + (o.isBrand ? 'What you agreed to pay, what creators invoiced, and what you reported paid.' : 'What you agreed, what you invoiced, and what you confirmed received.') + '</p></header>' +
      '<div class="dash-grid dash-grid-money">' + moneyCard(o) +
      '<section class="dash-card" aria-labelledby="dashByDealH">' + cardHead('dashByDealH', 'By deal', plural(list.length, 'agreed deal')) + table + '</section></div></div>';
  }

  /* ---------- Activity page: grouped by day ---------- */

  function activityPage(o) {
    var list = activity(o.side, o.isBrand, 60), days = [], byDay = {};
    list.forEach(function (a) { var k = a.day || a.when || ''; if (!byDay[k]) { byDay[k] = []; days.push(k); } byDay[k].push(a); });
    var body = list.length ? days.map(function (k) {
      var label = /^\d{4}-/.test(k) ? (byDay[k][0].when + ', ' + new Date(k + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })) : k;
      return '<div class="dash-tl-group"><h4>' + esc(label) + '</h4><ul class="dash-act">' + byDay[k].map(function (a) {
        return '<li><span class="dash-act-when">' + esc(a.title ? 'Deal' : 'Update') + '</span><span>' + esc(a.text) + (a.title ? ' <a href="' + esc(a.href) + '">' + esc(a.title) + '</a>' : '') + '</span></li>';
      }).join('') + '</ul></div>';
    }).join('') : '<p class="dash-empty-line">Nothing yet. Accepted terms, drafts and payments are logged here as they happen.</p>';
    return '<div class="dash ' + o.side + ' dash-page" id="dashRoot">' +
      '<header class="dash-page-head"><h2>Activity</h2><p>Everything that happened on your deals, newest first. Both sides see the same record.</p></header>' +
      '<section class="dash-card dash-activity" aria-labelledby="dashActH">' + cardHead('dashActH', 'History', plural(list.length, 'entry', 'entries')) + body + '</section></div>';
  }

  /* ctx: { page, isBrand, name, rows, waiting, openBriefs } from the shell's renderDealRoom. */
  function render(ctx) {
    try {
      var isBrand = !!ctx.isBrand, side = isBrand ? 'business' : 'creator';
      var o = {
        isBrand: isBrand, side: side, name: ctx.name || '',
        rows: ctx.rows || [], waiting: ctx.waiting || [], openBriefs: ctx.openBriefs || 0,
        timeline: milestones(side, isBrand), money: moneyTotals(side), activity: activity(side, isBrand, 4)
      };
      o.soon = isBrand ? [] : closingSoon();
      o.ownBriefs = isBrand ? myBriefs(true).length : 0;
      if (ctx.page === 'timeline') return timelinePage(o);
      if (ctx.page === 'money') return moneyPage(o);
      if (ctx.page === 'activity') return activityPage(o);
      return '<div class="dash ' + side + '" id="dashRoot">' + masthead(o) + stageTrack(o) +
        '<div class="dash-grid"><div class="dash-col">' + needsYou(o) + timeline(o, { per: 3, link: ['#/deal-room/timeline', 'Full timeline'] }) + '</div>' +
        '<div class="dash-col">' + moneyCard(o, ['#/deal-room/money', 'Open Money']) + activityCard(o, ['#/deal-room/activity', 'All activity']) + '</div></div>' + tiles(o) + '</div>';
    } catch (e) {
      return '';
    }
  }

  /* Timeline page filter: show one kind of date at a time. Visual only. */
  function bind(root0) {
    var chips = root0.querySelectorAll('[data-dash-kind]');
    Array.prototype.forEach.call(chips, function (c) {
      c.addEventListener('click', function () {
        var k = c.getAttribute('data-dash-kind');
        Array.prototype.forEach.call(chips, function (x) { x.setAttribute('aria-pressed', x === c ? 'true' : 'false'); });
        Array.prototype.forEach.call(root0.querySelectorAll('.dash-tl li[data-kind]'), function (li) { li.hidden = k !== 'All' && li.getAttribute('data-kind') !== k; });
        Array.prototype.forEach.call(root0.querySelectorAll('.dash-tl-group'), function (g) {
          g.hidden = !g.querySelector('li[data-kind]:not([hidden])');
        });
      });
    });
  }

  root.CHDashboard = { render: render, bind: bind, _milestones: milestones };
})(typeof window !== 'undefined' ? window : globalThis);
