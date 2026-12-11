# CreatorsHire prototype (premium rebuild)

Live demo: https://hanumabathini.github.io/ugc-platform-prototype/

Brand domain: https://creatorshire.com (not live yet; see [docs/DOMAIN.md](docs/DOMAIN.md) for the addresses and the go-live checklist).

## Repositories

The canonical frontend is this repository, branch `main`, published to GitHub Pages at the
link above. Schema, Edge Functions and database operations live in the private
`ugc-platform` repository; migrations are applied to the Supabase project `creator-hub-beta`
and recorded on ugc-platform pull request #13 (open, not merged). Details:
[docs/REPOSITORIES.md](docs/REPOSITORIES.md). How the demo is put together:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Working notes for agents and contributors:
[AGENTS.md](AGENTS.md).


CreatorsHire is a **gated hiring marketplace for UGC creators and brands**. Businesses post a
paid brief, creators apply, both sides accept the same terms, and the business pays the creator
directly. All people, brands, rates, and contacts in the demo are fictional.

The core loop: **brief → apply → review → invite → accept exact terms → confirmed shortlist**.
Nothing is agreed until both sides accept the same terms, and contact details stay masked until
the **Digital Handshake** — the core trust mechanic — is signed by both sides.

## What it is not

- **No separate campaign console.** Hiring lives in the Deal Room, which opens on one of two
  desks (a business Campaign desk, a creator Production desk); platform operation lives in a
  separate Admin console.
- **No escrow, no payout processing, no transaction commission.** Businesses pay creators
  directly, on the terms accepted in the Digital Handshake. CreatorsHire records what was agreed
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

No payments are wired up in the prototype. Businesses pay creators directly; CreatorsHire takes no commission.

## Surfaces

- **Home feed** (`#/feed`) — the community surface: work, ideas, updates, and conversations.
  Staying connected, not hiring.
- **Opportunity board** — paid briefs from brands, with budget, deliverables, deadline, and paid
  usage up front. Creators apply in a minute. A separate surface from the feed: browsing work and
  following people are different jobs.
- **Deal Room** (`#/deal-room`) — where a hire runs, from brief to paid. See *Deal Room* below.
  The Deal Room is private per account: every
  record is namespaced by the signed-in user's Supabase id, so two accounts on the same device
  never see each other's work, applications, messages, or decisions. The public opportunity
  board stays public.
- **Admin console** — the platform operator's surface, separate from the Deal Room: users,
  briefs, reports, and platform settings. Not a campaign dashboard, not a hiring surface.
- **Find Creators** (`#/creators`) — rates, turnaround, and past work; message or make an offer
  from the card. Cards link to public profiles.
- **Profiles and onboarding** — see below.

## Deal Room

Two desks lead into the same private deal records. The business sees the **Campaign desk**, the
creator the **Production desk**; both open on what is waiting on them, the next 14 days, latest
updates and a shared pipeline (offered, in progress, submitted, in revision, approved, invoiced,
paid) that both sides see identically.

| Route | What it is |
| --- | --- |
| `#/deal-room` | The desk for your role |
| `#/deal-room/briefs`, `/briefs/new` | Business: briefs and the structured brief form. Creator: your applications. `#/brief` redirects here |
| `#/deal-room/applicants`, `/shortlist` | Business: score applicants against your criteria, shortlist, export CSV, print |
| `#/deal-room/deals` | Every deal, filterable by stage, counterpart and who it is waiting on |
| `#/deal-room/deals/<id>/<tab>` | One deal. Tabs: overview, chat, agreement, timeline, delivery, studio, payments, history, results |
| `#/deal-room/calendar` | Month grid and Gantt of every dated milestone, time-zone stamped, `.ics` export |
| `#/deal-room/payments` | Invoices and receipts across deals. Mark paid (business), confirm received (creator) |
| `#/deal-room/usage-rights` | Licence expiry, 30/60/90-day renewal reminders, exclusivity conflicts |
| `#/deal-room/analytics` | Interactive charts over your own records only, with filters and a table fallback |
| `#/deal-room/team` | Business seats: Hiring Owner, Final Approver, Reviewer, and the access rules |
| `#/deal-room/library` | Creator hook and template library |
| `#/deal-room/settings` | Currency, time zone, review and reminder windows, notifications, reports, records export |
| `#/deal-room/notifications` | Derived notifications, with per-deal mute |
| `#/deal-room/share/<token>` | Expiring read-only or comment-only link to one shared Studio concept |
| `#/deal-room/invoice/<id>` | Printable invoice and PDF |

Rules the code enforces:

- **Chat is scoped to the deal and gated.** Emails, phone numbers, handles and links are blocked
  before the Digital Handshake. After it, each side chooses to share its own contact details.
- **Offers are versioned.** Each new version shows what changed. Price, scope and rights change
  only through a new version both sides accept.
- **Deadline extensions are mutual.** Either side asks with a reason; nothing moves until the
  other side approves, and an unanswered request expires after 7 days.
- **Formal review.** A submitted draft opens a review window (3 days by default). The business can
  extend it once by 7 days. Requesting revisions needs written feedback. If the window lapses,
  the content is approved automatically; payment is never approved automatically.
- **Roles.** Reviewers comment and request revisions; only a Final Approver or Hiring Owner
  approves. Every action is checked against the acting seat.
- **Work History is private** to both parties. A public card appears only after both approve the
  same text.
- **Money.** The brand pays the creator directly. CreatorsHire records invoices, the payment rail
  and confirmations; it never holds or moves money.
- **Creator Studio** (per deal): hooks, beats, shot list, CTA, captions, on-screen text and
  notes, saved as private versions until the creator shares one for comments and concept
  approval. No AI generation and no example content.
- **Sample walkthrough** is off by default, labelled everywhere it appears, and never counted in
  any figure.

All Deal Room reads and writes go through `js/deal-data.js`, which also documents the Supabase
schema (tables, keys and row-level security) the local records map to.

### Connected deals (real, shared record)

`#/deal-room/live` and `#/deal-room/live/<briefId>/<creatorId>` run the narrow hiring flow on the
shared Supabase database (project `creator-hub-beta`), not on this browser: the brand posts a brief
(budget and currency, deliverables, deadline with time zone, usage), the creator applies, the brand
invites, both sides accept the **same** agreement version (counteroffers and declines included,
with whose turn it is), contacts unlock only after both accept and both choose to share, V1/V2
deliveries are kept, approval writes private Work History, payment *reported* stays separate from
*receipt confirmed*, a public card needs both approvals of the exact text, and rehire opens a new
brief and invitation with fresh terms. Reads and writes go through `DealData.live` in
`js/deal-data.js`; the UI is `js/deal-live.js`. Row-level security and server functions enforce
access, roles and state, so an unrelated account gets no rows and cannot write.

The schema that is actually in use is recorded in the private `ugc-platform` repository,
on open pull request #13 — not on backend `main` (that branch is still the older 7-migration
tree at `4d149aa`). A reviewed snapshot of migration counts and Edge Functions is in
[docs/BACKEND-REVIEW.md](docs/BACKEND-REVIEW.md). The table, policy and function listing is in [docs/SCHEMA.md](docs/SCHEMA.md) (HC-02.01).
When the visitor is signed out or the database is unreachable, the page says so and the
fictional demo keeps working.

## Profiles and onboarding

- `#/profile` — your own profile (creator or business, follows the workspace switch)
- `#/in/<creator-id>` — a creator's public profile, e.g. `#/in/jules`
- `#/company/<brand-slug>` — a company page, e.g. `#/company/glowlab`
- `#/join` — create or edit your profile (4 steps, live preview)

Code lives in `js/profiles.js`, `js/profile-live.js` and `css/profiles.css`. For a signed-in
creator the shared database is the source of truth (`my_creator_profile` / `save_creator_profile`
on `creator-hub-beta`). Signed-out demo profiles stay in this browser (`localStorage`). No profile shows a verified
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
- **Colour scheme:** the app is light by default (Cloud White pages, Graphite text). When the
  device is in dark mode (`prefers-color-scheme: dark`), semantic surface tokens remap once
  in `css/tokens.css` — Deep Ocean / Graphite grounds, Cloud White text, Aqua Splash as the
  one accent. The seven palette tokens themselves do not change. There is no in-app toggle.
- **Motion:** heading entrances at 560 ms, plus short micro-interactions in the Deal Room
  (title-card counters, pipeline card moves, the Handshake and approval seal, tab and toast
  transitions, chart tooltips). All use `cubic-bezier(0.22, 1, 0.36, 1)`, animate only
  `transform` and `opacity`, and switch off under `prefers-reduced-motion`.
- **Anti-slop gate:** no purple/blue gradients, no glassmorphism, no 3 equal icon cards, no
  centered hero + badge + 2 buttons, no fake stats / testimonials / avatars, no vague copy,
  no lorem ipsum.

## Prototype vs production

| Area | Prototype (this repo) | Production (not here) |
| --- | --- | --- |
| Data | Signed-in: shared database (`creator-hub-beta`) for connected deals, feed, creator profiles, discovery and other live modules; signed-out: fictional per-browser demo data | Same backend, taken to production (see HC-19) |
| Auth | Real Supabase Auth (PKCE) | Same — already real |
| Payments | None — direct pay only, nothing wired up | Direct pay only; no escrow, no payout processing, no commission |
| Pricing enforcement | Founding Cohort hire cap (first 5 hires free); creators uncapped and free | Phase 2 subscriptions, not for sale yet |
| Admin console | UI surface | Real roles, permissions, moderation, audit log |

## Tests

```sh
python3 -m http.server 8765 &
node tests/deal-room.e2e.js     # Deal Room full loop, both desks   (needs the `playwright` package)
node tests/dashboard.e2e.js     # the two desks at 390/768/1280
node tests/deal-studio.e2e.js   # deal tabs, review, Work History, results, payments
node tests/responsive-design.e2e.js
node tests/theme.e2e.js           # light + OS dark, shared tokens
node tests/layout.e2e.js          # no right rail on any route, every breakpoint
node tests/plans.e2e.js
node tests/profiles.e2e.js
node tests/cc-store.test.js && node tests/report-desk.test.js
# Real backend, three real test accounts (credentials file kept outside the repo):
LIVE_CREDS=/path/to/test-login.txt node tests/live-deal.e2e.js
```

Set `BASE_URL` to test another host. Exits non-zero on the first failed check. Page errors fail
the suite loudly — there is no error suppression in the test harness; if a renderer throws, the
run fails.
