# Creator Hub prototype (premium rebuild)

Live demo: https://hanumabathini.github.io/ugc-platform-prototype/

Creator Hub is a **gated hiring marketplace for UGC creators and brands**. Businesses post a
paid brief, creators apply, both sides accept the same terms, and the business pays the creator
directly. All people, brands, rates, and contacts in the demo are fictional.

The core loop: **brief → apply → review → invite → accept exact terms → confirmed shortlist**.
Nothing is agreed until both sides accept the same terms, and contact details stay masked until
the **Digital Handshake** — the core trust mechanic — is signed by both sides.

## What it is not

- **No campaign console.** Hiring lives in the Deal Room; platform operation lives
  in a separate Admin console. There is no campaign dashboard.
- **No escrow, no payout processing, no transaction commission.** Businesses pay creators
  directly, on the terms accepted in the Digital Handshake. Creator Hub records what was agreed
  and what was reported paid — it never holds money.
- **Creators free in Phase 1.** Creators join, build a profile, apply to briefs, and complete
  Digital Handshakes 100% free. There is no daily apply cap and no paywall on applying or handshakes.
  Creator Premium is coming later (month 4+) and is not for sale yet.

## Pricing

Phase 1 follows the strategy case study. Nothing is for sale in this prototype.

| Plan | Price |
| --- | --- |
| Creator | Free — profile, apply, Digital Handshake |
| Founding Cohort (businesses) | Free — first 5 hires (configurable in `js/plans.js` as `FOUNDING_COHORT_HIRE_CAP`) |
| Creator Premium | Coming later (month 4+) — not for sale |
| Business & Agency workspace | Coming later (month 4+) — not for sale |

No payments are wired up in the prototype. Businesses pay creators directly; Creator Hub takes no commission.

## Surfaces

- **Home feed** (`#/feed`) — the community surface: work, ideas, updates, and conversations.
  Staying connected, not hiring.
- **Opportunity board** — paid briefs from brands, with budget, deliverables, deadline, and paid
  usage up front. Creators apply in a minute. A separate surface from the feed: browsing work and
  following people are different jobs.
- **Deal Room** — where a business runs a hire: post a brief, review applicants, compare
  creators side by side, send an offer, and track applications, pipeline, roster, and usage
  rights. The business ledger export lives here. The Deal Room is private per account: every
  record is namespaced by the signed-in user's Supabase id, so two accounts on the same device
  never see each other's work, applications, messages, or decisions. The public opportunity
  board stays public.
- **Admin console** — the platform operator's surface, separate from the Deal Room: users,
  briefs, reports, and platform settings. Not a campaign dashboard, not a hiring surface.
- **Find Creators** (`#/creators`) — rates, turnaround, and past work; message or make an offer
  from the card. Cards link to public profiles.
- **Profiles and onboarding** — see below.

## Profiles and onboarding

- `#/profile` — your own profile (creator or business, follows the workspace switch)
- `#/in/<creator-id>` — a creator's public profile, e.g. `#/in/jules`
- `#/company/<brand-slug>` — a company page, e.g. `#/company/glowlab`
- `#/join` — create or edit your profile (4 steps, live preview)

Code lives in `js/profiles.js` and `css/profiles.css`. Profiles you create are saved in this
browser only (`localStorage`), until the Supabase backend lands. No profile shows a verified
badge or a reliability score: "completed collaborations" count only finished Digital Handshakes,
and creator view counts are labelled self-reported.

## File structure

```
index.html            App shell — Home feed, Opportunity board, Find Creators,
                      Deal Room, Admin console, profiles, onboarding
dashboard.html        Thin shell/demo page — the four surfaces, the Digital
                      Handshake, and pricing, in the locked design system
auth.html             Sign-in page (Supabase Auth)
css/
  tokens.css          Design tokens — defined ONCE here, referenced everywhere
  ...                 Page and feature stylesheets
js/
  auth-config.js      Supabase Auth configuration (project URL + anon key)
  profiles.js         Profiles, company pages, onboarding
  ...                 App logic
tests/
  profiles.e2e.js     Playwright end-to-end checks for profiles, company pages,
                      and onboarding
```

## How to run it

Static hosting only — no build step, no server code.

```sh
python3 -m http.server 8765
# open http://localhost:8765/index.html
```

Or open the live demo at https://hanumabathini.github.io/ugc-platform-prototype/.

### Auth

Sign-in is real **Supabase Auth** (PKCE flow, `auth.html`). Configure it in
`js/auth-config.js` with the project's Supabase URL and anon key. The app is locked until
sign-in; the in-app role switch is a demo view switch, not an authentication or permission
boundary.

## Locked design system

Tokens are defined **once** in `css/tokens.css` and referenced everywhere — never redefined in a
page or component.

| Token | Value | Role |
| --- | --- | --- |
| `--deep-ocean` | `#123B40` | Primary surface / ink |
| `--aqua-splash` | `#85CED1` | The one accent (Aqua Splash, Pantone 2027 Color of the Year, PANTONE 14-4812) |
| `--cloud-white` | `#F5F8F7` | Page background |
| `--graphite` | `#20282C` | Body text |
| `--muted-teal` | `#397D80` | Links / secondary UI |
| `--aqua-600` | `#518C90` | Mid aqua |
| `--aqua-800` | `#35676C` | Deep aqua border / hover |

- **Palette:** only the tokens above. One accent only (Aqua Splash). **No gradients anywhere.**
- **Type:** Newsreader display serif + Inter body. Scale: 17 / 23 / 30 / 40 / 54 / 72 px.
  Headlines are ≥64 px where they lead. Body copy measure: 66ch.
- **Spacing:** 8 px unit. Section padding only from {32, 48, 64, 96, 128} px.
- **Contrast:** Aqua on white is 1.67:1 — never body text. Aqua on Deep Ocean is 6.81:1.
  Muted Teal on white is 4.45:1 — large text / UI only.
- **Motion:** headings-only entrances, 560 ms `cubic-bezier(0.22, 1, 0.36, 1)`, honor
  `prefers-reduced-motion`. No other animation.
- **Anti-slop gate:** no purple/blue gradients, no glassmorphism, no 3 equal icon cards, no
  centered hero + badge + 2 buttons, no fake stats / testimonials / avatars, no vague copy,
  no lorem ipsum.

## Prototype vs production

| Area | Prototype (this repo) | Production (not here) |
| --- | --- | --- |
| Data | `localStorage` demo data, per browser | Supabase backend |
| Auth | Real Supabase Auth (PKCE) | Same — already real |
| Payments | None — direct pay only, nothing wired up | Direct pay only; no escrow, no payout processing, no commission |
| Pricing enforcement | Founding Cohort hire cap (first 5 hires free); creators uncapped and free | Phase 2 subscriptions, not for sale yet |
| Admin console | UI surface | Real roles, permissions, moderation, audit log |

## Tests

```sh
python3 -m http.server 8765 &
node tests/profiles.e2e.js   # needs the `playwright` package
```

Set `BASE_URL` to test another host. Exits non-zero on the first failed check. Page errors fail
the suite loudly — there is no error suppression in the test harness; if a renderer throws, the
run fails.
