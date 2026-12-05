# Branch and commit audit

This is the record for **HC-01.02**: an audit of existing branches and commits on [Hanumabathini/ugc-platform-prototype](https://github.com/Hanumabathini/ugc-platform-prototype).

Audit date: 5 December 2026 (America/Chicago). Canonical branch at the time of the audit: `main` at `1e238de` (`Checklist: HC-01.01 Deployed (canonical repositories documented) (#115)`).

No branches were deleted or force-pushed as part of this audit. Open pull requests #3, #8, #9 and #11 were not closed or merged.

## Canonical history

- `183` commits on `main`, starting with `41f13f2 2026-12-02 Live prototype: full working demo with fictional .test contacts + prototype label`.
- Recent checklist work is almost always **squash-merged**. That means the original feature-branch commits are not ancestors of `main`, even when the pull request is merged. `git branch --merged main` therefore under-counts how many branches are finished.
- The live site is GitHub Pages publishing `main`. See [REPOSITORIES.md](REPOSITORIES.md).

Commits on `main` by author (git shortlog):

```
154	Hanuma Chowdary
    22	Claude
     7	Hanumabathini
```

## Remote branches

There are **109** remote branches, including `main`.

| Kind | Count | What to do |
| --- | ---: | --- |
| canonical (main) | 1 | Keep |
| open pull request (keep) | 4 | Keep |
| leftover checklist branch (safe to delete) | 32 | The owner may delete these |
| leftover feature/audit branch (safe to delete) | 70 | The owner may delete these |
| claude working thread with no open PR (likely safe to delete) | 1 | The owner may delete these |
| other leftover (review before deleting) | 1 | Review the list below before deleting |

## Open pull request heads (do not delete)

These four branches still have open pull requests. They predate the Deal Room work now on `main` and are far behind. Reviews are HC-01.03–01.06; a recommendation on whether to close them is HC-01.08. **They must not be merged or closed without the owner's decision.**

| PR | Branch | Tip | Ahead of main | Behind main | Last commit |
| --- | --- | --- | ---: | ---: | --- |
| #3 | `claude/project-thread-fvhmcy` | `95293c7` | 2 | 153 | 2026-12-03 |
| #8 | `claude/project-thread-8l41sa` | `f54eae7` | 6 | 153 | 2026-12-03 |
| #9 | `feature/paired-workroom-timeline` | `e4d6764` | 21 | 141 | 2026-12-03 |
| #11 | `feature/connected-agreement-handoff` | `aa07705` | 23 | 141 | 2026-12-03 |

## Closed pull requests that were not merged

These are already closed. They are listed so they are not mistaken for unfinished open work:

- #7 — Map features to Creator and Business plans. Its branch is no longer on the remote.
- #17 — Deal Room: multi-page dashboard. Its branch is no longer on the remote.
- #27 — Theme: fix dark-mode islands and low-contrast text found by the live scan. Its branch `fix/live-theme-contrast` is still on the remote (1 commit ahead, 89 behind). Later light-only work landed on `main` through other pull requests (including #33). The owner can delete this branch after a glance; this audit does not delete it.

## Recommendation

1. Keep `main` as the only long-lived branch on this repository.
2. Keep the four open-PR branches until HC-01.08 is decided by the owner.
3. The leftover checklist, feature, audit and (with a quick check) `claude/project-thread-*` branches that have no open pull request can be deleted by the owner when convenient. They clutter `git branch -a` and the GitHub branch list. Deleting them does not remove the squash commits already on `main`.
4. Do not batch-delete from a script without a second look at `fix/live-theme-contrast` (closed unmerged #27) and at any branch that still has an open pull request.
5. This audit does not change application code or the live database.

## Branch list

Ahead/behind counts are commit counts versus `origin/main` at this audit. Because of squash merges, a finished branch often still shows as "ahead".

| Branch | Tip | Date | Ahead | Behind | Kind | Merged PR |
| --- | --- | --- | ---: | ---: | --- | --- |
| `main` | `1e238de` | 2026-12-05 | 0 | 0 | canonical (main) | — |
| `claude/project-thread-8l41sa` | `f54eae7` | 2026-12-03 | 6 | 153 | open pull request (keep) | — |
| `claude/project-thread-fvhmcy` | `95293c7` | 2026-12-03 | 2 | 153 | open pull request (keep) | #1 earlier; open #3 |
| `feature/connected-agreement-handoff` | `aa07705` | 2026-12-03 | 23 | 141 | open pull request (keep) | — |
| `feature/paired-workroom-timeline` | `e4d6764` | 2026-12-03 | 21 | 141 | open pull request (keep) | — |
| `fix/live-theme-contrast` | `41ed758` | 2026-12-03 | 1 | 89 | other leftover (review before deleting) | — |
| `claude/project-thread-wd2x5x` | `62302e6` | 2026-12-03 | 4 | 144 | claude working thread with no open PR (likely safe to delete) | — |
| `audit/charts-17-09` | `aa5fe18` | 2026-12-05 | 3 | 5 | leftover feature/audit branch (safe to delete) | #111 |
| `audit/links-17-13` | `f02bb09` | 2026-12-05 | 2 | 10 | leftover feature/audit branch (safe to delete) | #106 |
| `audit/nav-17-03` | `dcbadfb` | 2026-12-05 | 2 | 7 | leftover feature/audit branch (safe to delete) | #109 |
| `audit/type-17-02` | `088cacf` | 2026-12-05 | 3 | 8 | leftover feature/audit branch (safe to delete) | #108 |
| `b17-escalation-support-access` | `e9b0c36` | 2026-12-04 | 3 | 62 | leftover feature/audit branch (safe to delete) | #54 |
| `b18-admin-monitoring` | `f8096db` | 2026-12-04 | 3 | 60 | leftover feature/audit branch (safe to delete) | #56 |
| `b18b-deadline-reminders` | `9ecfb83` | 2026-12-04 | 1 | 59 | leftover feature/audit branch (safe to delete) | #57 |
| `b19a-opportunity-filters` | `ee6169d` | 2026-12-04 | 1 | 57 | leftover feature/audit branch (safe to delete) | #59 |
| `b20a-deadline-extensions` | `7246351` | 2026-12-04 | 2 | 55 | leftover feature/audit branch (safe to delete) | #61 |
| `b21a-auto-approval` | `f0d5f40` | 2026-12-04 | 1 | 53 | leftover feature/audit branch (safe to delete) | #63 |
| `b22a-deal-closure` | `cad7407` | 2026-12-04 | 5 | 51 | leftover feature/audit branch (safe to delete) | #65 |
| `b23-batch-summaries` | `286e3b7` | 2026-12-04 | 1 | 49 | leftover feature/audit branch (safe to delete) | #67 |
| `b24-offer-expiry` | `6209b6a` | 2026-12-04 | 1 | 48 | leftover feature/audit branch (safe to delete) | #68 |
| `b25-card-withdraw` | `8fbf664` | 2026-12-04 | 1 | 46 | leftover feature/audit branch (safe to delete) | #70 |
| `claude/project-thread-3ednj5` | `18f0a7e` | 2026-12-03 | 1 | 93 | leftover feature/audit branch (safe to delete) | #22 |
| `claude/project-thread-9qzhuh` | `24ccbc6` | 2026-12-03 | 0 | 160 | leftover feature/audit branch (safe to delete) | #2 |
| `claude/project-thread-cabhjj` | `d628388` | 2026-12-03 | 1 | 107 | leftover feature/audit branch (safe to delete) | #6, #14, #16 |
| `claude/project-thread-dfkvmx` | `0c64f93` | 2026-12-03 | 0 | 111 | leftover feature/audit branch (safe to delete) | #12 |
| `claude/project-thread-j0mbba` | `9b8199e` | 2026-12-04 | 5 | 89 | leftover feature/audit branch (safe to delete) | #20, #21, #26 |
| `claude/project-thread-retnqn` | `d63079a` | 2026-12-03 | 0 | 152 | leftover feature/audit branch (safe to delete) | #5 |
| `claude/project-thread-un0d0s` | `4132b54` | 2026-12-03 | 3 | 102 | leftover feature/audit branch (safe to delete) | #15 |
| `claude/project-thread-uv4x0q` | `e012feb` | 2026-12-03 | 0 | 144 | leftover feature/audit branch (safe to delete) | #4 |
| `claude/project-thread-wd2x5x-v2` | `2a30fe3` | 2026-12-03 | 0 | 111 | leftover feature/audit branch (safe to delete) | #13 |
| `design/responsive-shell-refinement` | `0edc508` | 2026-12-03 | 0 | 113 | leftover feature/audit branch (safe to delete) | #10 |
| `feat/account-data` | `024ce2e` | 2026-12-04 | 3 | 37 | leftover feature/audit branch (safe to delete) | #79 |
| `feat/applicant-cap` | `39ec027` | 2026-12-04 | 1 | 27 | leftover feature/audit branch (safe to delete) | #89 |
| `feat/b15-onboarding-concept` | `8654d3c` | 2026-12-04 | 2 | 66 | leftover feature/audit branch (safe to delete) | #50 |
| `feat/b15-portfolio-consent` | `c67b463` | 2026-12-04 | 3 | 65 | leftover feature/audit branch (safe to delete) | #51 |
| `feat/brief-hints` | `c208554` | 2026-12-04 | 4 | 29 | leftover feature/audit branch (safe to delete) | #87 |
| `feat/community-feed-db` | `481b65e` | 2026-12-03 | 3 | 81 | leftover feature/audit branch (safe to delete) | #35 |
| `feat/creator-discovery-shortlists` | `0d98702` | 2026-12-04 | 2 | 44 | leftover feature/audit branch (safe to delete) | #72 |
| `feat/deal-room-real-desk` | `b893af9` | 2026-12-03 | 2 | 87 | leftover feature/audit branch (safe to delete) | #29 |
| `feat/desk-invoices-team-chat` | `0b62233` | 2026-12-03 | 2 | 85 | leftover feature/audit branch (safe to delete) | #31 |
| `feat/exclusivity-conflicts` | `5e3ebdb` | 2026-12-04 | 2 | 39 | leftover feature/audit branch (safe to delete) | #77 |
| `feat/free-applying` | `45cdf52` | 2026-12-05 | 2 | 21 | leftover feature/audit branch (safe to delete) | #96 |
| `feat/hc04-creator-profile` | `e6cee0a` | 2026-12-04 | 2 | 72 | leftover feature/audit branch (safe to delete) | #44 |
| `feat/hc09-creator-studio` | `1d23b57` | 2026-12-03 | 3 | 74 | leftover feature/audit branch (safe to delete) | #42 |
| `feat/hc13-notifications` | `6c073cd` | 2026-12-03 | 2 | 75 | leftover feature/audit branch (safe to delete) | #41 |
| `feat/hc14-analytics` | `cdc554b` | 2026-12-04 | 2 | 71 | leftover feature/audit branch (safe to delete) | #45 |
| `feat/hc15-admin-moderation` | `1683a25` | 2026-12-03 | 2 | 79 | leftover feature/audit branch (safe to delete) | #37 |
| `feat/hc16-founding-hires` | `e752d0b` | 2026-12-03 | 2 | 77 | leftover feature/audit branch (safe to delete) | #39 |
| `feat/positioning-copy` | `6089091` | 2026-12-04 | 2 | 31 | leftover feature/audit branch (safe to delete) | #85 |
| `feat/premium-copy` | `86a7785` | 2026-12-04 | 1 | 25 | leftover feature/audit branch (safe to delete) | #92 |
| `feat/private-deal-media` | `4fcae62` | 2026-12-03 | 2 | 82 | leftover feature/audit branch (safe to delete) | #34 |
| `feat/real-account-chrome` | `99a744b` | 2026-12-03 | 3 | 86 | leftover feature/audit branch (safe to delete) | #30 |
| `feat/realtime-updates` | `338dbf3` | 2026-12-05 | 2 | 18 | leftover feature/audit branch (safe to delete) | #98 |
| `feat/resumable-uploads` | `a2cf41e` | 2026-12-04 | 2 | 33 | leftover feature/audit branch (safe to delete) | #83 |
| `feat/track-record` | `ef85b4d` | 2026-12-04 | 3 | 26 | leftover feature/audit branch (safe to delete) | #90 |
| `feat/two-sided-reviews` | `2d38116` | 2026-12-04 | 3 | 22 | leftover feature/audit branch (safe to delete) | #94 |
| `feat/usage-renewals` | `f657791` | 2026-12-04 | 2 | 41 | leftover feature/audit branch (safe to delete) | #75 |
| `feat/visual-pass` | `d444f5d` | 2026-12-04 | 16 | 42 | leftover feature/audit branch (safe to delete) | #74 |
| `feat/workspaces` | `60a8147` | 2026-12-04 | 3 | 35 | leftover feature/audit branch (safe to delete) | #81 |
| `fix/admin-nav-contrast` | `00a97ad` | 2026-12-03 | 1 | 88 | leftover feature/audit branch (safe to delete) | #28 |
| `fix/desk-batched-detail` | `602ef31` | 2026-12-03 | 1 | 80 | leftover feature/audit branch (safe to delete) | #36 |
| `fix/duplicates-18-15` | `ea95604` | 2026-12-05 | 1 | 14 | leftover feature/audit branch (safe to delete) | #102 |
| `fix/feed-hide-right-rail` | `f799576` | 2026-12-03 | 3 | 94 | leftover feature/audit branch (safe to delete) | #23 |
| `fix/hc17-accessibility` | `b7cf572` | 2026-12-04 | 5 | 69 | leftover feature/audit branch (safe to delete) | #47 |
| `fix/hc17-states` | `aef27f1` | 2026-12-04 | 3 | 67 | leftover feature/audit branch (safe to delete) | #49 |
| `fix/light-dashboard-real-badge` | `c493565` | 2026-12-03 | 2 | 83 | leftover feature/audit branch (safe to delete) | #33 |
| `fix/live-studio-rerun` | `d27fe02` | 2026-12-03 | 1 | 73 | leftover feature/audit branch (safe to delete) | #43 |
| `fix/remove-network-message-rail-cards` | `c0a3373` | 2026-12-03 | 2 | 99 | leftover feature/audit branch (safe to delete) | #18 |
| `fix/remove-network-messages-desktop-menu` | `6d2d2da` | 2026-12-03 | 1 | 98 | leftover feature/audit branch (safe to delete) | #19 |
| `fix/remove-right-rail` | `7d95542` | 2026-12-03 | 2 | 90 | leftover feature/audit branch (safe to delete) | #25 |
| `fix/sitewide-dark-theme` | `5a8f2d0` | 2026-12-03 | 3 | 93 | leftover feature/audit branch (safe to delete) | #24 |
| `ops/hc19-production-readiness` | `4567ee7` | 2026-12-03 | 4 | 76 | leftover feature/audit branch (safe to delete) | #40 |
| `perf/brand-desk-pagination` | `48b9be3` | 2026-12-04 | 1 | 68 | leftover feature/audit branch (safe to delete) | #48 |
| `sec/scans-18-17` | `5da5f5e` | 2026-12-05 | 2 | 12 | leftover feature/audit branch (safe to delete) | #104 |
| `test/b16-limit-overrides` | `54e8d75` | 2026-12-04 | 1 | 63 | leftover feature/audit branch (safe to delete) | #53 |
| `test/desk-actions-cleanup` | `bd7fc10` | 2026-12-03 | 1 | 84 | leftover feature/audit branch (safe to delete) | #32 |
| `test/failures-18-14` | `44448fe` | 2026-12-05 | 1 | 16 | leftover feature/audit branch (safe to delete) | #100 |
| `b17-checklist` | `9866956` | 2026-12-04 | 1 | 61 | leftover checklist branch (safe to delete) | #55 |
| `b18c-checklist` | `7c375d2` | 2026-12-04 | 1 | 58 | leftover checklist branch (safe to delete) | #58 |
| `b19b-checklist` | `be5e2a5` | 2026-12-04 | 1 | 56 | leftover checklist branch (safe to delete) | #60 |
| `b20b-checklist` | `668e1d8` | 2026-12-04 | 1 | 54 | leftover checklist branch (safe to delete) | #62 |
| `b21b-checklist` | `405c6e3` | 2026-12-04 | 1 | 52 | leftover checklist branch (safe to delete) | #64 |
| `b22b-checklist-08-14` | `86c73c1` | 2026-12-04 | 1 | 50 | leftover checklist branch (safe to delete) | #66 |
| `b24b-checklist-07-09` | `0fdebaf` | 2026-12-04 | 1 | 47 | leftover checklist branch (safe to delete) | #69 |
| `b25b-checklist-12-09` | `c3924e9` | 2026-12-04 | 1 | 45 | leftover checklist branch (safe to delete) | #71 |
| `checklist/applicant-cap` | `285233f` | 2026-12-04 | 1 | 26 | leftover checklist branch (safe to delete) | #91 |
| `checklist/free-applying` | `37f40f7` | 2026-12-05 | 1 | 19 | leftover checklist branch (safe to delete) | #97 |
| `checklist/hc-02-14` | `08aa76a` | 2026-12-05 | 1 | 3 | leftover checklist branch (safe to delete) | #113 |
| `checklist/hc-03-06` | `6a35947` | 2026-12-04 | 1 | 34 | leftover checklist branch (safe to delete) | #82 |
| `checklist/hc-03-12` | `e87de77` | 2026-12-04 | 1 | 36 | leftover checklist branch (safe to delete) | #80 |
| `checklist/hc-05-discovery` | `f9bf281` | 2026-12-04 | 1 | 43 | leftover checklist branch (safe to delete) | #73 |
| `checklist/hc-10-04` | `56052de` | 2026-12-04 | 1 | 32 | leftover checklist branch (safe to delete) | #84 |
| `checklist/hc-12-06` | `6c3302f` | 2026-12-04 | 1 | 40 | leftover checklist branch (safe to delete) | #76 |
| `checklist/hc-12-07` | `22114c7` | 2026-12-04 | 1 | 38 | leftover checklist branch (safe to delete) | #78 |
| `checklist/hc-17-02` | `fe6238f` | 2026-12-05 | 1 | 7 | leftover checklist branch (safe to delete) | #110 |
| `checklist/hc-17-03-09` | `d473bbb` | 2026-12-05 | 1 | 4 | leftover checklist branch (safe to delete) | #112 |
| `checklist/hc-17-13` | `283c2fa` | 2026-12-05 | 1 | 9 | leftover checklist branch (safe to delete) | #107 |
| `checklist/realtime` | `2b4a1f1` | 2026-12-05 | 1 | 17 | leftover checklist branch (safe to delete) | #99 |
| `checklist/track-record-premium` | `08593a4` | 2026-12-04 | 1 | 23 | leftover checklist branch (safe to delete) | #93 |
| `checklist/two-sided-reviews` | `f587ecd` | 2026-12-05 | 1 | 21 | leftover checklist branch (safe to delete) | #95 |
| `docs/b15-checklist` | `f246107` | 2026-12-04 | 1 | 64 | leftover checklist branch (safe to delete) | #52 |
| `docs/checklist-18-14` | `52f63a7` | 2026-12-05 | 1 | 15 | leftover checklist branch (safe to delete) | #101 |
| `docs/checklist-18-15` | `e2a88fe` | 2026-12-05 | 1 | 13 | leftover checklist branch (safe to delete) | #103 |
| `docs/checklist-18-17` | `7eb5b98` | 2026-12-05 | 1 | 11 | leftover checklist branch (safe to delete) | #105 |
| `docs/checklist-b33` | `4941ab6` | 2026-12-04 | 1 | 30 | leftover checklist branch (safe to delete) | #86 |
| `docs/checklist-b34` | `d09fb0d` | 2026-12-04 | 1 | 28 | leftover checklist branch (safe to delete) | #88 |
| `docs/hc-01-01` | `9416835` | 2026-12-05 | 1 | 2 | leftover checklist branch (safe to delete) | — |
| `docs/hc14-deployed` | `33baed6` | 2026-12-04 | 1 | 70 | leftover checklist branch (safe to delete) | #46 |
| `docs/hc15-deployed` | `363ac4b` | 2026-12-03 | 1 | 78 | leftover checklist branch (safe to delete) | #38 |

