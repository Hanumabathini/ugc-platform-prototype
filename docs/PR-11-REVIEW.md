# Review of pull request #11 — authenticated agreements

This is the record for **HC-01.06**. The pull request itself was **not merged and not closed**.

| | |
| --- | --- |
| Pull request | [#11 Stage authenticated brand-to-creator agreement handoff](https://github.com/Hanumabathini/ugc-platform-prototype/pull/11) |
| Head | `feature/connected-agreement-handoff` at `aa07705` (two unique commits; 23 ahead of `main`, 145 behind at this review) |
| Base | **`feature/paired-workroom-timeline` (PR #9)** at `e4d6764`, not `main`. This pull request cannot land on `main` without #9. |
| Opened | 3 December 2026, 12:54 PM CST. **Still a draft.** Last updated the same afternoon. |
| Unique files | `command-center/cc-connected.js` (+58 / −5) and `tests/cc-agreement-handoff.test.cjs` (105 insertions, 5 deletions over #9) |

## What the pull request tried to do

It added a staging-only agreement handoff on top of #9's connected workroom adapter:

- An authorized agreement inbox (latest versions, both parties must accept the same `terms_hash`).
- A brand proposal from an accepted invitation, via `propose_agreement`.
- Explicit acceptance of exactly the displayed terms, via `accept_agreement` and a quoted hash.
- A second flag, `CH_AUTH_CONFIG.connectedAgreementsEnabled === true`, on top of `workroomEnabled`. Neither flag is enabled in the PR.
- A local Node test of proposal and exact acceptance from two simulated sessions.

The PR body itself said it did not include a real counteroffer command, expiry alerts, delivery wiring, schema changes, or a hosted-account test.

## What `main` does now

Bilateral, exact-terms Handshake is already live on `main` (HC-07.01–07.12, especially 07.07–07.12): invitations, offer creation, persisted deliverables, compensation, deadlines, usage rights, versioned counteroffers, explicit bilateral agreement, offer expiry and withdrawal, unauthorized-change protection, shared private deal records and a tamper-resistant history. Prototype PRs #29 / #30 and later #68 (expiry and withdrawal) plus live-deal / live-offer e2e against Pages cover this. The current workroom is `js/deal-live.js` and related files, not `cc-connected.js`.

## Recommendation

**Do not merge #11.** It is based on PR #9, which should also not be merged (see [docs/PR-9-REVIEW.md](PR-9-REVIEW.md)). Applying it would extend a superseded opt-in adapter and would not replace the Handshake already on `main`.

**Close it without merging** when the owner is ready (tracked with the other old pull requests under HC-01.08). Until then, leave the pull request and its branch `feature/connected-agreement-handoff` open.

This review does not change application code or the live database, and it does not close or merge the pull request.
