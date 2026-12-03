# Creator Hub prototype (demo)

Live demo prototype of the gated UGC marketplace. All people, brands, rates, and contacts are fictional demo data.

## Profiles and onboarding

- `#/profile` — your own profile (creator or business, follows the workspace switch)
- `#/in/<creator-id>` — a creator's public profile, e.g. `#/in/jules`
- `#/company/<brand-slug>` — a company page, e.g. `#/company/glowlab`
- `#/join` — create or edit your profile (4 steps, live preview)

Code lives in `js/profiles.js` and `css/profiles.css`. Profiles you create are saved in this browser only
(`localStorage`), until the Supabase backend lands. No profile shows a verified badge or a reliability score:
"completed collaborations" count only finished Digital Handshakes, and creator view counts are labelled self-reported.

Tests: `python3 -m http.server 8765 &` then `node tests/profiles.e2e.js` (needs `playwright`).
