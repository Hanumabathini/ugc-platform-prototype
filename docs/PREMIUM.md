# Premium plans (HUB-14)

Creator Hub takes **0% commission**. It is meant to earn from optional plans only. Posting briefs, applying,
chat, hiring, agreements and payments between brand and creator stay **free on every plan**. No plan check
sits on any of those paths, and `premium-plans.dbtest.cjs` checks this.

| Plan | Who | Example price | What it adds |
|---|---|---|---|
| Free | everyone | $0 | the whole hiring loop |
| Brand Pro | a business workspace | **$49**/month (placeholder) | Advanced search on Find Creators (reach, niche, verified socials, past results), editing the brand kit, performance reports (per creator and per deal) |
| Brand Team | a business workspace | **$149**/month (placeholder) | everything in Brand Pro; extra team features are still being decided |
| Creator Pro | a creator | **$9**/month (placeholder) | own portfolio link (`#/p/<link>`), profile stats (profile views and brand saves), a "Pro · paid plan" label |

## Switch: off by default
- `js/premium-live.js` does nothing unless `window.CH_FEATURES.premium === true`. The deployed
  `js/auth-config.js` does not set it, so production is unchanged. `tests/premium.e2e.js` checks this.
- To try it locally, add `premium: true` to the `CH_FEATURES` object in `js/auth-config.js`. Don't commit that change.
- When the switch is turned on for real:
  - `tests/plans.e2e.js` must stop asserting that no `$149` shows on `#/plans`, because the Brand Team placeholder is $149.
  - Add a `premium` row to the switch list in `tests/feature-switches.test.js` (#163).

## Prices are placeholders
- All prices live in `js/plans.js` → `PREMIUM_PRICE_PLACEHOLDERS`. Change them there and nowhere else.
- Every paid price on the pricing page is labelled "Example price".
- The database stores no prices.

## No payments
- There is no Stripe key, no card field and no payment host.
- Paid sign-up is a disabled "<Plan> — coming soon" button that says "No card is taken and nothing is charged."
- `tests/payment-paths.test.js` still guards this.
- Prompts link to the plans page and say "See Brand Pro" / "See Creator Pro". They never say "Upgrade".
- Plans are granted only by an admin with `admin_set_plan(plan, org | user, until, why)` and ended with `admin_end_plan`.
  Both are written to the audit log. `source` is `admin_grant` or `pilot`.

## Database (migration `20261203143000_premium_plans.sql`, backend PR #13)
- `plan_catalog` holds the plan keys and their feature lists.
- `plan_memberships` holds one live plan per workspace or per creator. RLS is on and there is no direct table access.
- `my_plan()` returns the entitlements: account type, the creator plan, each workspace's plan and features, and
  `paid_sign_up: 'coming_soon'`.
- Naming: the tables are not called `subscriptions` or `entitlements` because `free-forever.dbtest.cjs` forbids
  subscription, billing, checkout and charge names in the schema. That guard stays in place.
- `free_applying_audit()` (the staff check that applying stays free) now allows exactly `plan_catalog` and
  `plan_memberships`. Any other plan, tier or boost table still fails it. Its other checks are unchanged: no plan
  column on applications, no function touching applications that mentions plans, fixed applied time, first come first seen.
- Brand Pro:
  - `creator_advanced_search(...)` covers reach, niche, platform, verified-only, completed deals and on-time %.
  - `org_performance_report(org, months)` returns per-creator and per-deal results built from deliveries, rounds,
    approvals and ratings that already exist.
  - Editing the brand kit (`save_brand_kit`, R3 #191) now needs Brand Pro. Reading a kit stays free.
  - R4's `creator_reach_search` (#192) now needs Brand Pro.
- Creator Pro:
  - `my_profile_stats(days)` returns counts only: views, viewers, business viewers and brand saves. Viewers are never named.
  - `set_portfolio_link`, `my_portfolio_link` and `resolve_portfolio_link` handle the portfolio link. A link works
    only while the plan is live and the profile is visible.
  - `plan_badges(ids)` labels Pro creators.
- `record_profile_view(id)` counts one view per viewer per creator per day. Own views are not counted, and rows
  older than 365 days are pruned.

## The Pro label
- It reads "Pro · paid plan".
- Its hover text and screen-reader text say it is a paid plan and not a quality or verification mark.
- It is not the verified-socials tick, and it is never used in ranking.

## Dependencies
- Backend:
  - Migration 143000 must run after 141000 (brand kits) and 142000 (social stats) in #13, because it wraps their functions.
- Frontend:
  - It works on main alone.
  - The brand kit gate applies when R3 (#191) is merged: it hides `[data-bk-edit]` on free workspaces.
  - The reach panel gate applies when R4 (#192) is merged: it hides `[data-ss-form]` on free workspaces.
  - E3 match reasons are not gated.

## Tests
- `tests/premium.e2e.js` (offline, in Responsive design QA) uses fixture answers. It covers:
  - pricing, the "Your plan" marker and the disabled coming-soon buttons;
  - free and Pro gating;
  - advanced search filters, paging and errors;
  - the report tables;
  - stats and the portfolio link;
  - the label wording and link redirects;
  - no sideways scroll at 390px, axe on the pricing section, and the switch off or absent.
- `tests/live-premium.e2e.js` is a read-only check for the free plan against the real project. Run it by hand
  after the migration is live.
- `premium-plans.dbtest.cjs` (backend) is a scratch database test.
