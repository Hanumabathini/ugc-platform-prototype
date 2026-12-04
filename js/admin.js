/* Platform admin console — js/admin.js
 *
 * Vanilla JS, same patterns as the repo (js/auth-client.js, js/auth-guard.js):
 * one IIFE, window.CH_AUTH for identity, localStorage for prototype data,
 * fail-closed when there is no session. No framework, no backend calls
 * except the signed-in account's own Supabase user_metadata update (see
 * saveRole below). No payments, no escrow, no payout processing.
 *
 * PRODUCTION GATING — READ THIS: admin access here is gated by a
 * localStorage flag (hub-admin-enabled) that defaults ON for the signed-in
 * owner account in this prototype. That flag is a prototype switch only.
 * Production gating MUST be a Supabase app_metadata admin claim checked
 * server-side (and by Row Level Security). A browser-local flag must never
 * gate admin access in production. No backend is invented here.
 *
 * ROLE ENFORCEMENT CONTRACT (see also the Roles section in admin.html):
 *  - The role comes from the session's user_metadata.role, read through
 *    CH_AUTH.appRole(): 'creator' stays 'creator', 'business' is shown in
 *    the app as 'brand', anything else is null (no role set).
 *  - The Creator / Business toggle in the app is a TESTING SWITCH only.
 *    It changes which layout is previewed. It must never grant a role,
 *    unlock a surface, or be read as the account's role.
 *  - Changing a role here updates the prototype record and the audit log.
 *    For the signed-in account it also attempts a user_metadata update
 *    through Supabase Auth and reports whether that succeeded. For sample
 *    accounts there is no real account to update. In production, role
 *    changes go through a server-side admin function.
 *  - Real enforcement is server-side: Row Level Security on the Supabase
 *    tables checks the signed-in user on every request. Hiding a screen
 *    is not protection.
 *
 * AUDIT LOG INTEGRATION: other app pages record key events by calling
 * window.CH_ADMIN_LOG(type, detail) when this script is loaded, e.g.
 *   window.CH_ADMIN_LOG('brief.publish', 'Brief published: …');
 *   window.CH_ADMIN_LOG('handshake.signoff', 'Handshake signed off: …');
 *   window.CH_ADMIN_LOG('auth.signup', 'Account created: …');
 * The call is a safe no-op when this script is not loaded. In production
 * this log moves server-side; the browser copy is prototype-only.
 */

(function () {
  'use strict';

  /* ---------- Storage (hub-admin- prefix, prototype only) ---------- */

  var USERS_KEY = 'hub-admin-users';
  var INVITES_KEY = 'hub-admin-invites';
  var SETTINGS_KEY = 'hub-admin-settings';
  var FLAGS_KEY = 'hub-admin-flags';
  var AUDIT_KEY = 'hub-admin-audit';
  var ADMIN_FLAG_KEY = 'hub-admin-enabled';

  var AUDIT_CAP = 500;
  var INVITE_TTL_DAYS = 7;

  var memoryFallback = {};
  var storageOK = true;

  function storeRead(key) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw === null ? null : JSON.parse(raw);
    } catch (e) {
      storageOK = false;
      return key in memoryFallback ? memoryFallback[key] : null;
    }
  }

  function storeWrite(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      storageOK = false;
      memoryFallback[key] = value;
    }
  }

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function fmtTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- Seed data (fictional demo data, labelled Sample in the UI) ---------- */

  function seedUsers() {
    var existing = storeRead(USERS_KEY);
    if (Array.isArray(existing)) return existing;
    var users = [
      { id: 'sample-maya', name: 'Maya Ruiz', email: 'maya.ruiz@example.test', role: 'creator', signupDate: '2026-11-02', status: 'active', sample: true },
      { id: 'sample-jules', name: 'Jules Okafor', email: 'jules@example.test', role: 'creator', signupDate: '2026-11-14', status: 'active', sample: true },
      { id: 'sample-glowlab', name: 'Glowlab (Priya Nair)', email: 'hello@glowlab.example.test', role: 'business', signupDate: '2026-11-18', status: 'active', sample: true },
      { id: 'sample-sam', name: 'Sam Carter', email: 'sam.carter@example.test', role: 'creator', signupDate: '2026-11-21', status: 'invited', sample: true },
      { id: 'sample-northwind', name: 'Northwind Studio', email: 'team@northwind.example.test', role: 'business', signupDate: '2026-11-28', status: 'suspended', sample: true },
      { id: 'sample-leo', name: 'Leo Martins', email: 'leo.m@example.test', role: 'creator', signupDate: '2026-12-01', status: 'active', sample: true }
    ];
    storeWrite(USERS_KEY, users);
    return users;
  }

  function seedInvites() {
    var existing = storeRead(INVITES_KEY);
    if (Array.isArray(existing)) return existing;
    storeWrite(INVITES_KEY, []);
    return [];
  }

  function seedSettings() {
    var existing = storeRead(SETTINGS_KEY);
    if (existing && typeof existing === 'object') return existing;
    var settings = {
      platformName: 'Creator Hub',
      supportEmail: 'support@creatorhub.example',
      defaultCurrency: 'USD',
      defaultRegion: 'US',
      freeFirstBrief: true
    };
    storeWrite(SETTINGS_KEY, settings);
    return settings;
  }

  function seedFlags() {
    var existing = storeRead(FLAGS_KEY);
    if (Array.isArray(existing)) return existing;
    var flags = [
      { id: 'flag-1', item: 'Brief: “30-second UGC ad for Glowlab”', type: 'Brief', reason: 'Rate shown does not match the brief terms', reporter: 'Sample creator report', reportedDate: '2026-12-01', status: 'pending', sample: true },
      { id: 'flag-2', item: 'Post by sample creator (product demo clip)', type: 'Post', reason: 'Copied content from another creator', reporter: 'Sample creator report', reportedDate: '2026-12-02', status: 'pending', sample: true },
      { id: 'flag-3', item: 'Profile: Northwind Studio', type: 'Profile', reason: 'Rates listed look misleading', reporter: 'Sample business report', reportedDate: '2026-11-30', status: 'hidden', sample: true }
    ];
    storeWrite(FLAGS_KEY, flags);
    return flags;
  }

  function seedAudit() {
    var existing = storeRead(AUDIT_KEY);
    if (Array.isArray(existing)) return existing;
    var entries = [
      { id: 'audit-seed-1', ts: '2026-12-01T10:14:00.000Z', type: 'auth.signup', actor: 'system', target: 'maya.ruiz@example.test', detail: 'Sample creator account created (Maya Ruiz).', sample: true },
      { id: 'audit-seed-2', ts: '2026-12-02T09:02:00.000Z', type: 'handshake.signoff', actor: 'hello@glowlab.example.test', target: 'maya.ruiz@example.test', detail: 'Sample Digital Handshake signed off: Glowlab × Maya Ruiz.', sample: true },
      { id: 'audit-seed-3', ts: '2026-12-02T09:20:00.000Z', type: 'brief.publish', actor: 'hello@glowlab.example.test', target: '', detail: 'Sample brief published: 30-second UGC ad for Glowlab.', sample: true }
    ];
    storeWrite(AUDIT_KEY, entries);
    return entries;
  }

  /* ---------- Audit log (append-only; no edit or delete UI) ---------- */

  var AUDIT_TYPES = [
    'auth.signup', 'brief.publish', 'handshake.signoff', 'role.change',
    'invite.create', 'invite.revoke', 'user.suspend', 'user.activate',
    'moderation.hide', 'moderation.remove', 'moderation.restore',
    'settings.update', 'admin.access'
  ];

  function readAudit() {
    var entries = storeRead(AUDIT_KEY);
    return Array.isArray(entries) ? entries : [];
  }

  function audit(type, detail, actor, target) {
    var entries = readAudit();
    entries.unshift({
      id: uid('audit'),
      ts: new Date().toISOString(),
      type: type,
      actor: actor || currentActor(),
      target: target || '',
      detail: detail || '',
      sample: false
    });
    if (entries.length > AUDIT_CAP) entries.length = AUDIT_CAP; // storage bound, not a delete UI
    storeWrite(AUDIT_KEY, entries);
    if (auditRendered) renderAudit();
    return entries[0];
  }

  function currentActor() {
    var A = window.CH_AUTH;
    if (A && A.user && A.user.email) return A.user.email;
    if (A && A.demo) return 'demo';
    return 'admin';
  }

  /* ---------- Admin gate (prototype localStorage flag; see header) ---------- */

  function isAdminEnabled() {
    var raw;
    try {
      raw = window.localStorage.getItem(ADMIN_FLAG_KEY);
    } catch (e) {
      return true; // flag unreadable: default ON per the prototype brief
    }
    if (raw === null || raw === '') return true; // absent: defaults ON for the signed-in owner
    return raw === '1' || raw === 'true';
  }

  function setAdminEnabled(on) {
    try {
      window.localStorage.setItem(ADMIN_FLAG_KEY, on ? '1' : '0');
    } catch (e) {
      memoryFallback[ADMIN_FLAG_KEY] = on ? '1' : '0';
    }
  }

  /* ---------- Users (signed-in account + seeded samples) ---------- */

  function signedInUserRecord() {
    var A = window.CH_AUTH;
    if (!A || !A.user) return null;
    var user = A.user;
    var meta = user.user_metadata || {};
    var appRole = null;
    try { appRole = A.appRole ? A.appRole(user) : null; } catch (e) { appRole = null; }
    // appRole maps business -> 'brand' for the app layout; the stored role stays 'business'.
    var role = appRole === 'brand' ? 'business' : appRole === 'creator' ? 'creator' : null;
    return {
      id: 'account:' + user.id,
      name: (meta.full_name || '').trim() || user.email || 'Signed-in account',
      email: user.email || '',
      role: role,
      signupDate: (user.created_at || '').slice(0, 10) || '',
      status: 'active',
      sample: false,
      isAccount: true
    };
  }

  function allUsers() {
    var users = seedUsers().slice();
    var account = signedInUserRecord();
    if (account) users.unshift(account);
    return users;
  }

  function roleLabel(role) {
    if (role === 'creator') return 'Creator';
    if (role === 'business') return 'Business';
    return 'No role set';
  }

  function statusPill(status) {
    var cls = status === 'active' ? 'admin-pill admin-pill-on'
      : status === 'suspended' ? 'admin-pill admin-pill-off' : 'admin-pill';
    var label = status === 'active' ? 'Active' : status === 'suspended' ? 'Suspended' : status === 'invited' ? 'Invited' : esc(status);
    return '<span class="' + cls + '">' + label + '</span>';
  }

  var selectedUserId = null;
  var usersRendered = false;
  var auditRendered = false;

  function filteredUsers() {
    var q = ($('user-search').value || '').trim().toLowerCase();
    var role = $('user-role-filter').value;
    var status = $('user-status-filter').value;
    return allUsers().filter(function (u) {
      if (q && (u.name || '').toLowerCase().indexOf(q) === -1 && (u.email || '').toLowerCase().indexOf(q) === -1) return false;
      if (role === 'none' ? u.role : (role && u.role !== role)) return false;
      if (status && u.status !== status) return false;
      return true;
    });
  }

  function renderUsers() {
    var tbody = $('users-tbody');
    if (!tbody) return;
    var list = filteredUsers();
    $('users-count').textContent = list.length + (list.length === 1 ? ' user' : ' users') + ', ' +
      allUsers().length + ' total in this prototype';
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="5">No users match these filters.</td></tr>';
    } else {
      tbody.innerHTML = list.map(function (u) {
        var tag = u.sample ? '<span class="admin-tag">Sample</span>' : (u.isAccount ? '<span class="admin-tag">You</span>' : '');
        return '<tr data-user-id="' + esc(u.id) + '" tabindex="0" aria-selected="' + (u.id === selectedUserId) + '">' +
          '<td><strong>' + esc(u.name) + '</strong>' + tag + '</td>' +
          '<td>' + esc(u.email) + '</td>' +
          '<td>' + esc(roleLabel(u.role)) + '</td>' +
          '<td>' + esc(fmtDate(u.signupDate)) + '</td>' +
          '<td>' + statusPill(u.status) + '</td></tr>';
      }).join('');
    }
    usersRendered = true;
    if (selectedUserId) renderUserDetail();
  }

  function findUser(id) {
    var found = null;
    allUsers().forEach(function (u) { if (u.id === id) found = u; });
    return found;
  }

  function renderUserDetail() {
    var panel = $('user-detail');
    var u = selectedUserId ? findUser(selectedUserId) : null;
    if (!u) { panel.hidden = true; return; }
    panel.hidden = false;
    $('user-detail-body').innerHTML =
      '<dt>Name</dt><dd>' + esc(u.name) + (u.sample ? ' <span class="admin-tag">Sample</span>' : '') + (u.isAccount ? ' <span class="admin-tag">You</span>' : '') + '</dd>' +
      '<dt>Email</dt><dd>' + esc(u.email) + '</dd>' +
      '<dt>Role</dt><dd>' + esc(roleLabel(u.role)) + '</dd>' +
      '<dt>Signed up</dt><dd>' + esc(fmtDate(u.signupDate)) + '</dd>' +
      '<dt>Status</dt><dd>' + esc(u.status) + '</dd>' +
      '<dt>Record</dt><dd>' + (u.sample ? 'Seeded sample account — fictional demo data, stored in this browser only.' : 'Signed-in Supabase account.') + '</dd>';
    var roleSelect = $('user-detail-role');
    roleSelect.value = u.role === 'business' ? 'business' : 'creator';
    var toggle = $('user-detail-toggle-status');
    if (u.isAccount) {
      toggle.disabled = true;
      toggle.textContent = 'Suspend account';
      $('user-detail-note').textContent = 'You cannot suspend your own signed-in account from here.';
    } else {
      toggle.disabled = false;
      toggle.textContent = u.status === 'suspended' ? 'Activate account' : 'Suspend account';
      $('user-detail-note').textContent = u.sample
        ? 'Role and status changes apply to the sample record in this browser only — there is no real account behind a sample row.'
        : 'Role and status changes are recorded in the audit log.';
    }
    var log = readAudit().filter(function (e) {
      return (e.target && u.email && e.target === u.email) || (e.actor && u.email && e.actor === u.email);
    }).slice(0, 5);
    $('user-detail-log').innerHTML = log.length
      ? log.map(function (e) { return '<li><strong>' + esc(e.type) + '</strong>, ' + esc(fmtTime(e.ts)) + '<br>' + esc(e.detail) + '</li>'; }).join('')
      : '<li>No audit entries for this account yet.</li>';
  }

  function saveRoleForSelected() {
    var u = selectedUserId ? findUser(selectedUserId) : null;
    if (!u) return;
    var newRole = $('user-detail-role').value; // 'creator' | 'business'
    if (u.role === newRole) {
      $('user-detail-note').textContent = 'Role is already ' + roleLabel(newRole) + ' — nothing changed.';
      return;
    }
    if (u.isAccount && !window.confirm('Change your own account role to ' + roleLabel(newRole) + '? This updates your Supabase user_metadata and changes which layout you land in.')) return;

    // 1. Prototype record (sample users only live here).
    if (u.sample) {
      var users = seedUsers();
      users.forEach(function (x) { if (x.id === u.id) x.role = newRole; });
      storeWrite(USERS_KEY, users);
    }

    // 2. Signed-in account: attempt the real user_metadata update, and say plainly whether it worked.
    var A = window.CH_AUTH;
    var metaPromise = null;
    if (u.isAccount && A && A.configured && A.client && A.client.auth && A.client.auth.updateUser) {
      metaPromise = A.client.auth.updateUser({ data: { role: newRole } });
    }
    var note = $('user-detail-note');
    function finish(metaOutcome) {
      audit('role.change', 'Role changed to ' + roleLabel(newRole) + ' for ' + u.email + '.' + (metaOutcome ? ' ' + metaOutcome : ''), currentActor(), u.email);
      note.textContent = 'Role saved as ' + roleLabel(newRole) + '.' + (metaOutcome ? ' ' + metaOutcome : '');
      renderUsers();
    }
    if (metaPromise) {
      note.textContent = 'Saving role…';
      metaPromise.then(function (res) {
        if (res && res.error) finish('Supabase user_metadata update failed (' + res.error.message + ') — prototype record and audit log updated only.');
        else finish('Supabase user_metadata updated.');
      }, function (err) {
        finish('Supabase user_metadata update failed (' + (err && err.message ? err.message : 'unknown error') + ') — prototype record and audit log updated only.');
      });
    } else {
      finish(u.isAccount ? 'No Supabase session to update — prototype record and audit log updated only.' : '');
    }
  }

  function toggleStatusForSelected() {
    var u = selectedUserId ? findUser(selectedUserId) : null;
    if (!u || u.isAccount) return;
    var next = u.status === 'suspended' ? 'active' : 'suspended';
    var users = seedUsers();
    users.forEach(function (x) { if (x.id === u.id) x.status = next; });
    storeWrite(USERS_KEY, users);
    audit(next === 'suspended' ? 'user.suspend' : 'user.activate',
      'Account ' + (next === 'suspended' ? 'suspended' : 'activated') + ': ' + u.email + ' (' + u.name + ').',
      currentActor(), u.email);
    renderUsers();
  }

  /* ---------- Invites ---------- */

  function readInvites() {
    var list = storeRead(INVITES_KEY);
    return Array.isArray(list) ? list : [];
  }

  function inviteCode() {
    var chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    var part = function () {
      var s = '';
      for (var i = 0; i < 4; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
      return s;
    };
    return 'CH-' + part() + '-' + part();
  }

  function inviteDisplayStatus(inv) {
    if (inv.status === 'revoked') return 'Revoked';
    if (inv.status === 'used') return 'Used';
    if (inv.expiresAt && new Date(inv.expiresAt).getTime() < Date.now()) return 'Expired';
    return 'Pending';
  }

  function renderInvites() {
    var tbody = $('invites-tbody');
    if (!tbody) return;
    var list = readInvites();
    var pending = list.filter(function (i) { return inviteDisplayStatus(i) === 'Pending'; }).length;
    $('invites-count').textContent = list.length + (list.length === 1 ? ' invite' : ' invites') + ', ' + pending + ' pending';
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7">No invites yet. Generate one above — it is valid for seven days.</td></tr>';
      return;
    }
    tbody.innerHTML = list.map(function (inv) {
      var status = inviteDisplayStatus(inv);
      var action = status === 'Pending'
        ? '<button type="button" class="admin-btn" data-invite-copy="' + esc(inv.code) + '">Copy code</button>' +
          '<button type="button" class="admin-btn" data-invite-revoke="' + esc(inv.id) + '">Revoke</button>'
        : '';
      return '<tr><td><strong>' + esc(inv.code) + '</strong></td>' +
        '<td>' + esc(roleLabel(inv.role)) + '</td>' +
        '<td>' + esc(inv.note || '—') + '</td>' +
        '<td>' + esc(fmtDate(inv.createdAt)) + '</td>' +
        '<td>' + esc(fmtDate(inv.expiresAt)) + '</td>' +
        '<td>' + statusPill(status === 'Pending' ? 'invited' : status === 'Revoked' || status === 'Expired' ? 'suspended' : 'active') + ' ' + esc(status) + '</td>' +
        '<td class="admin-row-actions">' + action + '</td></tr>';
    }).join('');
  }

  function generateInvite(role, note) {
    var now = new Date();
    var expires = new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);
    var inv = {
      id: uid('invite'), code: inviteCode(), role: role, note: note || '',
      createdAt: now.toISOString(), expiresAt: expires.toISOString(), status: 'pending'
    };
    var list = readInvites();
    list.unshift(inv);
    storeWrite(INVITES_KEY, list);
    audit('invite.create', 'Invite code ' + inv.code + ' generated for role ' + roleLabel(role) + ', valid until ' + fmtDate(inv.expiresAt) + '.' + (note ? ' Note: ' + note : ''), currentActor(), '');
    renderInvites();
    return inv;
  }

  function revokeInvite(id) {
    var list = readInvites();
    var found = null;
    list.forEach(function (inv) { if (inv.id === id) { inv.status = 'revoked'; found = inv; } });
    if (!found) return;
    storeWrite(INVITES_KEY, list);
    audit('invite.revoke', 'Invite code ' + found.code + ' revoked.', currentActor(), '');
    renderInvites();
  }

  function copyText(text, button) {
    function done() { if (button) { button.textContent = 'Copied'; setTimeout(function () { button.textContent = 'Copy code'; }, 2000); } }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'absolute';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* clipboard unavailable; code stays visible in the table */ }
    document.body.removeChild(ta);
  }

  /* ---------- Settings ---------- */

  function renderSettings() {
    var s = seedSettings();
    $('set-platform-name').value = s.platformName || '';
    $('set-support-email').value = s.supportEmail || '';
    $('set-currency').value = s.defaultCurrency || 'USD';
    $('set-region').value = s.defaultRegion || 'US';
    $('set-free-first').checked = s.freeFirstBrief !== false;
    $('admin-flag-toggle').checked = isAdminEnabled();
  }

  function saveSettings() {
    var s = {
      platformName: $('set-platform-name').value.trim(),
      supportEmail: $('set-support-email').value.trim(),
      defaultCurrency: $('set-currency').value,
      defaultRegion: $('set-region').value,
      freeFirstBrief: $('set-free-first').checked
    };
    if (!s.platformName || !s.supportEmail) {
      $('settings-saved').textContent = 'Platform name and support email are both required.';
      return;
    }
    storeWrite(SETTINGS_KEY, s);
    audit('settings.update', 'Workspace settings saved: platform “' + s.platformName + '”, support ' + s.supportEmail + ', ' + s.defaultCurrency + ' / ' + s.defaultRegion + ', founding cohort ' + (s.freeFirstBrief ? 'on' : 'off') + '.', currentActor(), '');
    $('settings-saved').textContent = 'Saved, ' + fmtTime(new Date().toISOString());
  }

  /* ---------- Moderation ---------- */

  function readFlags() {
    var list = storeRead(FLAGS_KEY);
    return Array.isArray(list) ? list : [];
  }

  function renderFlags() {
    var tbody = $('flags-tbody');
    if (!tbody) return;
    var list = readFlags();
    var pending = list.filter(function (f) { return f.status === 'pending'; }).length;
    $('flags-count').textContent = list.length + (list.length === 1 ? ' flagged item' : ' flagged items') + ', ' + pending + ' awaiting review';
    tbody.innerHTML = list.map(function (f) {
      var actions = '';
      if (f.status === 'pending') {
        actions = '<button type="button" class="admin-btn" data-flag-action="hide" data-flag-id="' + esc(f.id) + '">Hide</button>' +
          '<button type="button" class="admin-btn" data-flag-action="remove" data-flag-id="' + esc(f.id) + '">Remove</button>';
      } else if (f.status === 'hidden') {
        actions = '<button type="button" class="admin-btn" data-flag-action="remove" data-flag-id="' + esc(f.id) + '">Remove</button>' +
          '<button type="button" class="admin-btn" data-flag-action="restore" data-flag-id="' + esc(f.id) + '">Restore</button>';
      } else if (f.status === 'removed') {
        actions = '<button type="button" class="admin-btn" data-flag-action="restore" data-flag-id="' + esc(f.id) + '">Restore</button>';
      }
      var statusLabel = f.status === 'pending' ? 'Pending' : f.status === 'hidden' ? 'Hidden' : 'Removed';
      return '<tr><td><strong>' + esc(f.item) + '</strong>' + (f.sample ? '<span class="admin-tag">Sample</span>' : '') + '</td>' +
        '<td>' + esc(f.type) + '</td>' +
        '<td>' + esc(f.reason) + '</td>' +
        '<td>' + esc(f.reporter) + ', ' + esc(fmtDate(f.reportedDate)) + '</td>' +
        '<td>' + statusPill(f.status === 'pending' ? 'invited' : f.status === 'hidden' ? 'suspended' : 'active') + ' ' + esc(statusLabel) + '</td>' +
        '<td class="admin-row-actions">' + actions + '</td></tr>';
    }).join('');
  }

  function moderateFlag(id, action) {
    var list = readFlags();
    var found = null;
    list.forEach(function (f) { if (f.id === id) found = f; });
    if (!found) return;
    var next = action === 'hide' ? 'hidden' : action === 'remove' ? 'removed' : 'pending';
    found.status = next;
    storeWrite(FLAGS_KEY, list);
    var verb = action === 'hide' ? 'hidden' : action === 'remove' ? 'removed' : 'restored';
    audit('moderation.' + action, 'Flagged ' + found.type.toLowerCase() + ' ' + verb + ': ' + found.item + ' (reason: ' + found.reason + ').', currentActor(), '');
    renderFlags();
  }

  /* ---------- Audit log UI ---------- */

  function renderAudit() {
    var tbody = $('audit-tbody');
    if (!tbody) return;
    var type = $('audit-type-filter').value;
    var q = ($('audit-search').value || '').trim().toLowerCase();
    var entries = readAudit();
    $('audit-count').textContent = entries.length + (entries.length === 1 ? ' entry' : ' entries') + ', newest first, append-only';
    var shown = entries.filter(function (e) {
      if (type && e.type !== type) return false;
      if (q && (e.type + ' ' + e.actor + ' ' + (e.detail || '')).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    if (!shown.length) {
      tbody.innerHTML = '<tr><td colspan="4">No audit entries match these filters.</td></tr>';
    } else {
      tbody.innerHTML = shown.map(function (e) {
        return '<tr><td>' + esc(fmtTime(e.ts)) + '</td>' +
          '<td><strong>' + esc(e.type) + '</strong>' + (e.sample ? '<span class="admin-tag">Sample</span>' : '') + '</td>' +
          '<td>' + esc(e.actor || '—') + '</td>' +
          '<td>' + esc(e.detail || '') + '</td></tr>';
      }).join('');
    }
    auditRendered = true;
  }

  function fillAuditFilter() {
    var select = $('audit-type-filter');
    AUDIT_TYPES.forEach(function (t) {
      var opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      select.appendChild(opt);
    });
  }

  function exportAudit() {
    var blob = new Blob([JSON.stringify(readAudit(), null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'creator-hub-audit-log.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ---------- Init ---------- */

  var started = false;

  function init(mode) {
    if (started) return;
    started = true;

    // Seed prototype collections (first run only; existing data is kept).
    seedUsers();
    seedInvites();
    seedSettings();
    seedFlags();
    seedAudit();

    var A = window.CH_AUTH;
    if (mode === 'demo') {
      $('admin-demo-notice').hidden = false;
      $('admin-signed-in').textContent = 'Demo access, Not signed in';
    } else if (A && A.user) {
      var role = null;
      try { role = A.appRole ? A.appRole(A.user) : null; } catch (e) { role = null; }
      $('admin-signed-in').textContent = 'Signed in as ' + (A.user.email || 'account') +
        (role ? ', ' + (role === 'brand' ? 'Business' : 'Creator') : ', No role set');
    }

    if (!storageOK) {
      $('admin-auth-note').hidden = false;
      $('admin-auth-note-text').textContent = 'Browser storage is unavailable in this browser, so prototype data cannot be saved between visits. The console still works for this visit.';
    }

    // Prototype gate: flag off -> denied panel, sections hidden.
    if (!isAdminEnabled()) {
      $('admin-sections-wrap').hidden = true;
      $('admin-access-denied').hidden = false;
      $('admin-reenable').addEventListener('click', function () {
        setAdminEnabled(true);
        window.location.reload();
      });
      return;
    }

    fillAuditFilter();
    renderUsers();
    renderInvites();
    renderSettings();
    renderFlags();
    renderAudit();

    // Users: filters + row select (click or Enter/Space on a row).
    ['user-search', 'user-role-filter', 'user-status-filter'].forEach(function (id) {
      $(id).addEventListener('input', renderUsers);
      $(id).addEventListener('change', renderUsers);
    });
    $('users-tbody').addEventListener('click', function (ev) {
      var row = ev.target.closest ? ev.target.closest('tr[data-user-id]') : null;
      if (row) { selectedUserId = row.getAttribute('data-user-id'); renderUsers(); }
    });
    $('users-tbody').addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var row = ev.target.closest ? ev.target.closest('tr[data-user-id]') : null;
      if (row) { ev.preventDefault(); selectedUserId = row.getAttribute('data-user-id'); renderUsers(); }
    });
    $('user-detail-close').addEventListener('click', function () {
      selectedUserId = null;
      $('user-detail').hidden = true;
      renderUsers();
    });
    $('user-detail-save-role').addEventListener('click', saveRoleForSelected);
    $('user-detail-toggle-status').addEventListener('click', toggleStatusForSelected);

    // Invites: generate + table actions (copy / revoke) via delegation.
    $('invite-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var inv = generateInvite($('invite-role').value, $('invite-note').value.trim());
      $('invite-note').value = '';
      $('invites-count').textContent = 'Invite code ' + inv.code + ' generated — valid until ' + fmtDate(inv.expiresAt) + '.';
      setTimeout(renderInvites, 4000);
    });
    $('invites-tbody').addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('button') : null;
      if (!btn) return;
      if (btn.hasAttribute('data-invite-revoke')) revokeInvite(btn.getAttribute('data-invite-revoke'));
      if (btn.hasAttribute('data-invite-copy')) copyText(btn.getAttribute('data-invite-copy'), btn);
    });

    // Settings: save + prototype admin flag toggle.
    $('settings-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      saveSettings();
    });
    $('admin-flag-toggle').addEventListener('change', function () {
      var on = $('admin-flag-toggle').checked;
      setAdminEnabled(on);
      audit('admin.access', 'Prototype admin flag turned ' + (on ? 'on' : 'off') + ' by ' + currentActor() + '.', currentActor(), '');
      if (!on) window.location.reload();
    });

    // Moderation: hide / remove / restore via delegation.
    $('flags-tbody').addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('button[data-flag-action]') : null;
      if (btn) moderateFlag(btn.getAttribute('data-flag-id'), btn.getAttribute('data-flag-action'));
    });

    // Audit: filters + export.
    $('audit-type-filter').addEventListener('change', renderAudit);
    $('audit-search').addEventListener('input', renderAudit);
    $('audit-export').addEventListener('click', exportAudit);
  }

  function boot() {
    if (!document.getElementById('admin-root')) return; // only run on admin.html
    var A = window.CH_AUTH;
    // Real accounts never see the browser-local sample console: the database decides
    // their platform role and js/admin-live.js renders only what it allows (HC-15).
    function real() {
      if (window.CH_ADMIN_LIVE && !(window.CH_AUTH && window.CH_AUTH.demo)) { started = true; window.CH_ADMIN_LIVE.start(); return; }
      init('account');
    }
    if (A && A.user && !A.demo) { real(); return; }
    if (A && A.demo) { init('demo'); return; }
    // Auth guard dispatches ch-auth-ready once the session is confirmed.
    document.addEventListener('ch-auth-ready', function () {
      if (window.CH_AUTH && window.CH_AUTH.demo) init('demo'); else real();
    }, { once: true });
    // If nothing arrives (e.g. auth scripts failed to load), say so instead
    // of leaving a blank locked page. The guard itself redirects to login
    // when it can, so this is only a fallback.
    setTimeout(function () {
      if (started) return;
      var note = $('admin-auth-note');
      if (note) {
        note.hidden = false;
        $('admin-auth-note-text').textContent = 'Could not confirm a signed-in session. Check that the Supabase vendor bundle, js/auth-config.js, js/auth-client.js and js/auth-guard.js all loaded, then sign in and return.';
        document.documentElement.classList.remove('ch-locked');
      }
    }, 6000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // Global hook for key app events (see header). Safe no-op elsewhere.
  window.CH_ADMIN_LOG = audit;
  window.CH_ADMIN = {
    audit: audit,
    log: audit,
    isAdminEnabled: isAdminEnabled,
    types: AUDIT_TYPES
  };

})();
