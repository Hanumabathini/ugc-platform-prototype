# Review of pull request #8 — community feed

This is the record for **HC-01.04**. The pull request itself was **not merged and not closed**.

| | |
| --- | --- |
| Pull request | [#8 Rebuild Home as a community feed](https://github.com/Hanumabathini/ugc-platform-prototype/pull/8) |
| Head | `claude/project-thread-8l41sa` at `f54eae7` (6 commits ahead of `main`, 157 behind at this review) |
| Base | `main` at `fb45195` (2 December 2026), before the Deal Room rebuild and the live community feed now on `main` |
| Opened | 3 December 2026. Draft: no. Last updated the same day. |
| Files | `index.html` and `js/profiles.js` (224 insertions, 74 deletions in the unique commits) |

## What the pull request tried to do

It rebuilt Home as a single-column editorial community feed: post-type kickers, a serif hook paragraph, full-bleed photos, post-type filters, role-specific composer shortcuts, and hashtags as text instead of dead links. It reframed the copy around belonging rather than hiring, and it reworded the Home profile prompt from “Build the profile brands hire from” to “Show people who you are and what you make”.

A later commit on the same branch, “Close the empty band beside the Home feed”, put a **right rail** back from 1180px wide (post-type explanations and “Worth following”).

The work was a browser-only demo rewrite of `index.html`. It did not connect posts to the database.

## What `main` does now

The community Home feed on `main` is a later, complete implementation (HC-06.01–06.11, prototype PR #35 → `0a36f47`, live-feed e2e against Pages):

- Signed-in accounts use `js/feed-live.js` against the shared `creator-hub-beta` database (migration `20261203067000_community_feed.sql`). Posts, comments, reactions, follows, reports and blocks are real rows. Images go through the `feed-media` Edge Function. Sample posts are not shown to real accounts.
- The layout is the approved **single column with no right rail on any route** (HC-06.01, HC-06.11, HC-17.01, HC-17.06). `css/app.css`, `js/app.js` and `tests/layout.e2e.js` all enforce that.

The identity-framed profile prompt from #8 did **not** land on `main`. The unsigned-in Home card still uses the hiring-framed lines (“Build the profile brands hire from” / “Set up the page creators say yes to”). That is a small copy difference, not a reason to merge this pull request. If the owner wants that wording, it should be a new, tiny change on current `main`.

## Recommendation

**Do not merge #8.** Applying it to current `main` would overwrite a rewritten `index.html` with an early demo feed and would bring back a right rail that later work deliberately removed.

**Close it without merging** when the owner is ready (tracked with the other old pull requests under HC-01.08). Until then, leave the pull request and its branch `claude/project-thread-8l41sa` open.

This review does not change application code or the live database, and it does not close or merge the pull request.
