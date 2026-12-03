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
  function milestones(side, isBrand) {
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
    return out.filter(function (m) { return m.n !== null && m.n >= -30 && m.n <= WINDOW_DAYS; })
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

  function activity(side, isBrand) {
    var out = [];
    deals(side).forEach(function (d) {
      (d.events || []).forEach(function (e) {
        if (!e || !e.at) return;
        var who = e.by === side ? 'You' : (d[e.by] && d[e.by].name) || (e.by === 'creator' ? 'The creator' : 'The business');
        out.push({ at: e.at, text: who + ': ' + String(e.text || '').replace(/\.$/, ''), title: d.title, href: dealHref(side, d) });
      });
    });
    out.sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
    out = out.slice(0, 5).map(function (x) { var n = daysUntil(String(x.at).slice(0, 10)); x.when = n === 0 ? 'Today' : n === -1 ? 'Yesterday' : Math.abs(n) + ' days ago'; return x; });
    if (out.length) return out;
    /* No deal events yet: this account's own notifications, as listed on Notifications. */
    return (root.NOTIFICATIONS || []).slice(0, 4).map(function (n) { return { text: n.text, when: n.time, href: '#/notifications' }; });
  }

  /* ---------- render ---------- */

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

  function timeline(o) {
    var items = o.timeline;
    var groups = [
      ['Overdue', function (m) { return m.n < 0; }],
      ['This week', function (m) { return m.n >= 0 && m.n <= 6; }],
      ['Next week', function (m) { return m.n >= 7 && m.n <= 13; }],
      ['Later this month', function (m) { return m.n >= 14; }]
    ];
    var body;
    if (items.length) {
      body = timelineAxis(items) + groups.map(function (g) {
        var list = items.filter(g[1]); if (!list.length) return '';
        return '<div class="dash-tl-group"><h4>' + esc(g[0]) + '</h4><ul class="dash-tl">' + list.slice(0, 6).map(function (m) {
          var p = dateParts(m.on);
          return '<li><span class="dash-date' + (m.n < 0 ? ' late' : '') + '"><b>' + p.day + '</b>' + esc(p.mon) + '</span>' +
            '<span class="dash-tl-body"><span class="dash-kind">' + esc(m.kind) + ' &middot; ' + esc(relDays(m.n)) + '</span>' +
            '<a href="' + esc(m.href) + '">' + esc(m.title) + '</a><span class="dash-note">' + esc(m.note) + '</span></span></li>';
        }).join('') + (list.length > 6 ? '<li class="dash-more">and ' + (list.length - 6) + ' more</li>' : '') + '</ul></div>';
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
      '<div class="dash-card-head"><h3 id="dashTlH">Timeline</h3><p>Next four weeks' + (items.length ? ', ' + plural(items.length, 'date') : '') + '</p></div>' + body + '</section>';
  }

  function needsYou(o) {
    var list = o.waiting.slice(0, 5);
    return '<section class="dash-card dash-needs" aria-labelledby="dashNeedsH">' +
      '<div class="dash-card-head"><h3 id="dashNeedsH">Needs you</h3><p>' + (o.waiting.length ? o.waiting.length + ' waiting' : 'Nothing waiting') + '</p></div>' +
      (list.length ? '<ol class="dash-needs-list">' + list.map(function (r) {
        var href = r.dealHref || r.briefHref || '';
        return '<li><span class="dash-needs-t">' + (href ? '<a href="' + esc(href) + '">' + esc(r.brief) + '</a>' : esc(r.brief)) + '</span>' +
          '<span class="dash-note">' + esc(r.creator) + ' &middot; ' + esc(r.needs) + '</span></li>';
      }).join('') + '</ol>' + (o.waiting.length > list.length ? '<p class="dash-note">and ' + (o.waiting.length - list.length) + ' more under Approvals waiting on you.</p>' : '')
        : '<p class="dash-empty-line">When an offer, a draft or a payment needs your sign-off, it appears here first.</p>') +
      '</section>';
  }

  function moneyCard(o) {
    var m = o.money, base = Math.max(m.contracted, m.invoiced, 1);
    function row(label, v, note) {
      return '<div class="dash-ledger-row"><span>' + esc(label) + (note ? '<small>' + esc(note) + '</small>' : '') + '</span><b>' + esc(fmt(v)) + '</b>' +
        '<span class="dash-ledger-bar" aria-hidden="true"><span style="width:' + Math.min(100, Math.round(v / base * 100)) + '%"></span></span></div>';
    }
    return '<section class="dash-card dash-money" aria-labelledby="dashMoneyH">' +
      '<div class="dash-card-head"><h3 id="dashMoneyH">Money</h3><p>' + (o.isBrand ? 'What you have committed' : 'What you have earned') + '</p></div>' +
      row('Agreed', m.contracted, 'Both sides accepted') +
      row('Invoiced', m.invoiced, m.overdue ? fmt(m.overdue) + ' overdue' : '') +
      row('Reported paid', m.reported, 'Not yet confirmed') +
      row('Confirmed received', m.confirmed, 'Creator confirmed') +
      '<p class="dash-fine">Payments go directly between ' + (o.isBrand ? 'you and the creator' : 'you and the business') + '. Creator Hub records them; it does not hold or move money.</p></section>';
  }

  function activityCard(o) {
    var list = o.activity;
    return '<section class="dash-card dash-activity" aria-labelledby="dashActH">' +
      '<div class="dash-card-head"><h3 id="dashActH">Recent activity</h3></div>' +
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
      ['Usage rights', '#/deal-room', 'Licences you hold and when they end.', plural(licences, 'active licence')],
      ['Network', '#/network', 'Creators and brands you follow.', ''],
      ['Business plans', '#/plans', 'Your plan and what it includes.', '']
    ] : [
      ['Find deals', '#/campaigns', 'Paid briefs with budget and deadline up front.', plural(o.openBriefs, 'open brief')],
      ['Messages', '#/messaging', 'Deal threads with businesses.', msgs ? msgs + ' unread' : 'All read'],
      ['Notifications', '#/notifications', 'Offers, signatures, payments.', notes ? notes + ' new' : 'All read'],
      ['Invoices', '#/deal-room', 'Invoice approved work, track what is paid.', plural(invoices, 'invoice')],
      ['Usage rights', '#/deal-room', 'Where your content runs, and until when.', plural(licences, 'active licence')],
      ['Profile', '#/profile', 'The page businesses see before they hire.', ''],
      ['Network', '#/network', 'Creators and brands you know.', ''],
      ['Creator plans', '#/plans', 'Free community, Pro for brand work.', '']
    ];
    return '<section class="dash-card dash-tiles-wrap" aria-labelledby="dashTilesH">' +
      '<div class="dash-card-head"><h3 id="dashTilesH">Everything in your workspace</h3><p>One click to each part of Creator Hub</p></div>' +
      '<ul class="dash-tiles">' + list.map(function (t) {
        return '<li><a class="dash-tile" href="' + t[1] + '"><span class="dash-tile-t">' + esc(t[0]) + '</span>' +
          (t[3] ? '<span class="dash-tile-c">' + esc(t[3]) + '</span>' : '') + '<span class="dash-tile-d">' + esc(t[2]) + '</span></a></li>';
      }).join('') + '</ul></section>';
  }

  /* ctx: { isBrand, name, rows, waiting, openBriefs } from the shell's renderDealRoom. */
  function render(ctx) {
    try {
      var isBrand = !!ctx.isBrand, side = isBrand ? 'business' : 'creator';
      var o = {
        isBrand: isBrand, side: side, name: ctx.name || '',
        rows: ctx.rows || [], waiting: ctx.waiting || [], openBriefs: ctx.openBriefs || 0,
        timeline: milestones(side, isBrand), money: moneyTotals(side), activity: activity(side, isBrand)
      };
      o.soon = isBrand ? [] : closingSoon();
      o.ownBriefs = isBrand ? myBriefs(true).length : 0;
      return '<div class="dash ' + side + '" id="dashRoot">' + masthead(o) + stageTrack(o) +
        '<div class="dash-grid"><div class="dash-col">' + timeline(o) + activityCard(o) + '</div>' +
        '<div class="dash-col">' + needsYou(o) + moneyCard(o) + '</div></div>' + tiles(o) + '</div>';
    } catch (e) {
      return '';
    }
  }

  root.CHDashboard = { render: render, _milestones: milestones };
})(typeof window !== 'undefined' ? window : globalThis);
