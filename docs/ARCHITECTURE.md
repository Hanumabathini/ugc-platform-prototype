# Architecture

This is the record for **HC-01.10**. It describes how the live CreatorsHire demo is put together. The canonical frontend is this repository, branch `main`, published to [GitHub Pages](https://hanumabathini.github.io/ugc-platform-prototype/). Schema, Row Level Security, RPCs and Edge Functions live in the private `ugc-platform` repository and are applied to the Supabase project `creator-hub-beta`. See [REPOSITORIES.md](REPOSITORIES.md) and [BACKEND-REVIEW.md](BACKEND-REVIEW.md).

creator-hub-beta is a beta project, not production (HC-19).

## Frontend

The product is a static single-page app. `index.html` is the shell: Home feed, Opportunity board, Find Creators, Deal Room, Admin, profiles and onboarding. Hash routes (`#/feed`, `#/deal-room`, `#/profile`, and so on) are handled in `js/app.js`. Supporting pages include `auth.html`, `help.html`, `about.html`, `admin.html`, `dashboard.html`, `privacy.html`, `status.html` and `concept.html`.

Signed-in work talks to `creator-hub-beta` through the self-hosted `@supabase/supabase-js` client (`js/auth-config.js`, `js/auth-client.js`). The browser anon key is meant to be public. Access control is on the server: RLS and `SECURITY DEFINER` RPCs. The browser is never trusted to decide who can read or write a row.

When the visitor is signed out, or the database is unreachable, the shell keeps a fictional demo going so the Pages site is still usable.

## What is live on the shared database

These surfaces already use `creator-hub-beta` when the visitor is signed in (the `*-live.js` modules). The list is indicative, not a substitute for the checklist:

- Connected deals and the hiring loop (`js/deal-live.js`, `js/deal-data.js`, `js/deal-real.js`)
- Working milestones on a signed deal (`js/milestones-live.js`)
- Community feed (`js/feed-live.js`)
- Signed-in creator profiles, onboarding and portfolio (`js/profile-live.js`); public `#/in/<uuid>` goes through `creator_profile()`
- Creator discovery and shortlists (`js/creators-live.js`)
- Reviews, studio rounds, analytics, notifications, admin, support, workspace and related modules

The Deal Room UI still uses the `command-center/` store and helpers (`cc-store.js`, `cc-ui.js`, `cc-deals.js`, `cc-bridge.js`, `cc.css`), loaded from `index.html`. The shell renders deal detail itself. `command-center/cc-app.js` is a former Deal Room UI and is **not** loaded; see [OBSOLETE.md](OBSOLETE.md).

## Backend

`ugc-platform` `main` is behind the work that is actually applied. Open pull request #13 (`db/deal-room-connect`) is the branch that records the migration files. That pull request, #14 (backup workflow) and superseded draft #10 must not be merged from this documentation work. A reviewed snapshot of counts and Edge Functions is in [BACKEND-REVIEW.md](BACKEND-REVIEW.md). The table, policy and function listing is in [SCHEMA.md](SCHEMA.md) (HC-02.01).

Edge Functions in use at the last review were `deal-media`, `feed-media` and `portfolio-media`.

There is no escrow and no payout processing. Businesses pay creators directly. The product records what was agreed and what was reported paid.

## Design

Tokens are defined once in `css/tokens.css` (Newsreader + Inter; Cloud White `#F5F8F7` page background; typography scale 17 / 23 / 30 / 40 / 54 / 72 px). The app is light by default. Semantic tokens remap under `prefers-color-scheme: dark`; there is no in-app theme toggle. Do not add a dark default page background, real brand logos, or identifiable people to images.

## Tests and operations

Playwright and node tests live in `tests/`. Markdown-only documentation pull requests do not run Responsive design QA (path filter). Operations notes are in `ops/RUNBOOK.md`, `STAGING.md` and `BACKUP-RESTORE.md`. Status of the 245-item checklist is generated into `CHECKLIST-STATUS.md`.
