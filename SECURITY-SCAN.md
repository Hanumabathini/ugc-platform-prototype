# Security and dependency scan (HC-18.17)

Run: Dec 5, 2026, about 2:15 AM CST. Re-run: `node tests/security-scan.test.js` (runs in CI too), the Supabase security advisors, and the commands below.

## Dependencies

| Package | Version | Where | Result |
| --- | --- | --- | --- |
| @supabase/supabase-js (bundles auth-js, postgrest-js, realtime-js, storage-js, functions-js) | 2.119.0 | site, self-hosted `js/vendor/supabase-js-2.119.0.min.js` | OSV: no advisories. The file is byte-identical to `dist/umd/supabase.js` in the npm tarball, and its SHA-256 is pinned in `tests/security-scan.test.js`. |
| playwright | 1.56.1 | tests/CI only | OSV: no advisories |
| axe-core | 4.14.1 | tests/CI only | OSV: no advisories |
| pg | 8.23.1 | private backend tests | `npm audit`: 0; OSV: none |
| openid-client | 6.9.1 | private backend | `npm audit`: 0; OSV: none |

**Fixed:** index.html, auth.html and admin.html loaded supabase-js from jsDelivr with no integrity check. jsDelivr generates that file, so SRI is not supported for it. These pages now load the self-hosted copy that dashboard.html already used, so no page loads a script from another site. Google Fonts stylesheets are still loaded from Google; they are styles only, not scripts.

## Secrets

Scanned the tracked files in both repositories and the prototype's git history. The patterns were service_role JWTs, `sb_secret_`, private keys, GitHub, AWS and Slack tokens. The only key found is the public anon key in `js/auth-config.js` (JWT role `anon`), which is meant to be public. Row Level Security and the RPC checks protect the data.

## Supabase security advisors (creator-hub-beta)

| Finding | Count | Outcome |
| --- | --- | --- |
| Function search_path mutable | 2 | **Fixed**: migration `20261203099000_scan_hardening` (live as 20261205081526). Live check: 0 functions without a fixed search_path. |
| SECURITY DEFINER executable by anon | 4 | Intentional: `check_request` (suspension pre-request hook), `concept_by_link` and `comment_by_link` (guest share links), `health_check` (public smoke check). A DB test pins this list. |
| SECURITY DEFINER executable by authenticated | 198 | Intentional: this is the RPC API, and each function checks `auth.uid()` and the caller's role. Live check: 0 trigger functions or internal writers (notify_*, write_audit_event, insert_*_version) are callable by clients. |
| RLS enabled, no policy | 29 | Intentional: these tables deny all direct access and are reached only through the RPC functions. |
| Leaked password protection disabled | 1 | **Open (owner action):** this is a Supabase Auth setting (Authentication > Providers > Email > "Prevent use of leaked passwords"). It needs the Pro plan; creator-hub-beta is on Free. |
