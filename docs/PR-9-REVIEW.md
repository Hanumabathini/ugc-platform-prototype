# Review of pull request #9 — connected workroom

This is the record for **HC-01.05**. The pull request itself was **not merged and not closed**.

| | |
| --- | --- |
| Pull request | [#9 Connect creator and business workrooms with milestones and review feedback](https://github.com/Hanumabathini/ugc-platform-prototype/pull/9) |
| Head | `feature/paired-workroom-timeline` at `e4d6764` (21 commits ahead of `main`, 145 behind at this review) |
| Base | `main` at `56f38ac` (3 December 2026), just after sign-in was connected to creator-hub-beta and before the live Deal Room on `main` |
| Opened | 3 December 2026, 2:20 AM CST. **Still a draft.** Last updated the same morning. |
| Files | `command-center/cc-app.js`, `cc-connected.js` (new), `cc-deals.js`, `cc-store.js`, `index.html`, `.github/workflows/workroom-checks.yml`, and four test files (785 insertions, 4 deletions) |

## What the pull request tried to do

It extended the Command Center with a browser-local paired workroom (shared milestones, timestamped review comments, approval safeguards, two-sided completion reviews) and an **opt-in** authenticated adapter (`command-center/cc-connected.js`).

The connected path was staging-only. It required `CH_AUTH_CONFIG.workroomEnabled === true`, talked to `workroom_*` RPCs and tables (`workroom_milestones`, `workroom_milestone_events`, `workroom_media_assets`, `workroom_list_agreements`, and so on), subscribed to Realtime with a polling fallback, and reserved or downloaded private media. It never fell back to demo records on connected routes and put no service key in the browser. The PR body itself said the staging flags stayed disabled, and that hosted sessions, media bytes, the scan worker and Realtime delivery were not verified. It depended on a private backend PR #10 that is not the current backend line (ugc-platform PR #13).

## What `main` does now

The live Deal Room on `main` is a later, complete implementation (HC-07 and most of HC-08, prototype PRs #29 / #30 / #31 and the follow-on work for media, expiry, extensions and automatic approval):

- Signed-in accounts use `js/deal-live.js`, `js/deal-real.js`, `js/deal-data.js` and `js/deal-room.js` against creator-hub-beta. Offers, Handshake, desks, deal-scoped chat, deliverable files, reviews and payments are real rows, covered by live-deal, live-desk, live-media and related e2e suites against Pages.
- `command-center/` is still the Deal Room UI (`cc-app.js`, `cc-deals.js`, `cc-store.js`, `cc-ui.js`, `cc-bridge.js`). There is **no** `cc-connected.js` and **no** `workroomEnabled` flag. The adapter in #9 was not carried forward; the workroom was rebuilt on the current schema instead.

HC-08.07 (milestone *management* UI) is still In progress on a later line of work. That is not a reason to merge this early adapter.

## Recommendation

**Do not merge #9.** Applying it to current `main` would patch an old Command Center with a superseded opt-in adapter, fight the live Deal Room files, and depend on backend RPCs that are not the current Deal Room contract.

**Close it without merging** when the owner is ready (tracked with the other old pull requests under HC-01.08). Until then, leave the pull request and its branch `feature/paired-workroom-timeline` open. Pull request #11 is based on this branch; its review is HC-01.06.

This review does not change application code or the live database, and it does not close or merge the pull request.
