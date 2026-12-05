# Reconcile the open early Creator Hub pull requests

This is the record for **HC-01.08**. It is a recommendation only. **None of these pull requests were merged or closed.**

The checklist title still says “the three open Creator Hub PRs”. There are **four** early prototype pull requests, all still open:

| Pull request | Review | Recommendation |
| --- | --- | --- |
| [#3 Rebuild navigation as a responsive app shell](https://github.com/Hanumabathini/ugc-platform-prototype/pull/3) | [PR-3-REVIEW.md](PR-3-REVIEW.md) (HC-01.03) | **Do not merge.** The menu problem is already solved on `main` (tab bar, mobile menu, HC-17.03 / PR #109). |
| [#8 Rebuild Home as a community feed](https://github.com/Hanumabathini/ugc-platform-prototype/pull/8) | [PR-8-REVIEW.md](PR-8-REVIEW.md) (HC-01.04) | **Do not merge.** The live community feed is already on `main` (HC-06, PR #35, `js/feed-live.js`). Merging #8 would overwrite a rewritten `index.html` and bring back a right rail later work removed. |
| [#9 Connect creator and business workrooms](https://github.com/Hanumabathini/ugc-platform-prototype/pull/9) (still a draft) | [PR-9-REVIEW.md](PR-9-REVIEW.md) (HC-01.05) | **Do not merge.** The live Deal Room is already on `main`. #9 is a superseded opt-in adapter (`cc-connected.js`). #11 is based on this branch. |
| [#11 Stage authenticated brand-to-creator agreement handoff](https://github.com/Hanumabathini/ugc-platform-prototype/pull/11) (still a draft) | [PR-11-REVIEW.md](PR-11-REVIEW.md) (HC-01.06) | **Do not merge.** It is based on #9, not `main`, and bilateral Handshake is already live. |

Related backend draft, also left open and not merged: [ugc-platform #10](https://github.com/Hanumabathini/ugc-platform/pull/10) (companion to prototype #9). See [BACKEND-REVIEW.md](BACKEND-REVIEW.md).

## What the owner can do

When ready, **close all four prototype pull requests without merging**, and close backend #10 without merging. After that, the leftover branches may be deleted (they are listed with other leftovers in [BRANCH-AUDIT.md](BRANCH-AUDIT.md)):

- `claude/project-thread-fvhmcy` (#3)
- `claude/project-thread-8l41sa` (#8)
- `feature/paired-workroom-timeline` (#9)
- `feature/connected-agreement-handoff` (#11)
- `feature/workroom-milestone-backend` and `feature/payments-consent-messages` (backend #10)

This review does not close or merge those pull requests, does not delete branches, and does not change application code or the live database.

Prototype pull request **#122** (HC-08.07 / HC-02.08 milestones) is current work owned by another worker and is **not** part of this reconciliation.
