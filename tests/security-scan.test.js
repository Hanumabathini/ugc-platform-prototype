/* HC-18.17 security and dependency scan (no network, no browser). Fails when:
 * - any page loads a script from another site (supabase-js is self-hosted, pinned by hash below);
 * - the vendored supabase-js differs from the audited copy (npm @supabase/supabase-js 2.119.0,
 *   dist/umd/supabase.js; checked against OSV on Dec 5, 2026: no advisories);
 * - js/auth-config.js holds anything but the public anon/publishable key;
 * - a tracked file contains a secret-looking value (service_role JWT, sb_secret_, private key,
 *   GitHub/AWS token).
 * node tests/security-scan.test.js */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, name, info) => { if (c) { pass++; console.log('ok   ' + name); } else { fail++; console.log('FAIL ' + name + (info ? ' :: ' + info : '')); } };

const VENDOR = 'js/vendor/supabase-js-2.119.0.min.js';
const VENDOR_SHA256 = 'a867edbcfb029370aeec7223dd6180b560b621fbe3bc64c6584fb0369d1b7bce';
const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, VENDOR))).digest('hex');
ok(sha === VENDOR_SHA256, 'vendored supabase-js matches the audited copy', sha);

const files = execSync('git ls-files', { cwd: ROOT }).toString().split('\n').filter(Boolean);
const pages = files.filter(f => /\.html$/.test(f) && !/^(node_modules|qa-)/.test(f));
const offsite = [];
for (const f of pages) {
  const h = fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const m of h.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) if (/^(https?:)?\/\//i.test(m[1])) offsite.push(f + ': ' + m[1]);
}
ok(pages.length > 5, 'pages found', pages.length);
ok(offsite.length === 0, 'no page loads a script from another site', offsite.join(' | '));
const usesSb = pages.filter(f => /supabase-js/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
ok(usesSb.length >= 4 && usesSb.every(f => fs.readFileSync(path.join(ROOT, f), 'utf8').includes(VENDOR)), 'pages using supabase-js load the vendored copy', usesSb.join(','));

const cfg = fs.readFileSync(path.join(ROOT, 'js/auth-config.js'), 'utf8');
const key = (cfg.match(/publishableKey:\s*'([^']+)'/) || [])[1] || '';
let role = '';
if (/^sb_publishable_/.test(key)) role = 'publishable';
else { try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role; } catch (e) { role = 'unreadable'; } }
ok(role === 'anon' || role === 'publishable', 'auth-config holds only the public anon/publishable key', role);

const SECRET = /sb_secret_[A-Za-z0-9_-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|xox[bpa]-[A-Za-z0-9-]{20,}/;
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g;
const hits = [];
for (const f of files) {
  if (/\.(png|jpe?g|gif|webp|ico|woff2?|pdf)$/i.test(f) || f === VENDOR) continue;
  let t; try { t = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { continue; }
  if (SECRET.test(t)) hits.push(f + ' (secret pattern)');
  for (const m of t.matchAll(JWT)) {
    let r = ''; try { r = JSON.parse(Buffer.from(m[1], 'base64url').toString()).role; } catch (e) {}
    if (r !== 'anon') hits.push(f + ' (JWT role ' + (r || '?') + ')');
  }
}
ok(hits.length === 0, 'no secret-looking values in ' + files.length + ' tracked files', hits.join(' | '));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
