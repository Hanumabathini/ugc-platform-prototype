# Review of pull request #3 — responsive navigation

This is the record for **HC-01.03**. The pull request itself was **not merged and not closed**.

| | |
| --- | --- |
| Pull request | [#3 Fix menu buttons on mobile, tablet and short desktop screens](https://github.com/Hanumabathini/ugc-platform-prototype/pull/3) |
| Head | `claude/project-thread-fvhmcy` at `95293c7` (2 commits ahead of `main`, 153 behind when audited; 154 behind after later checklist merges) |
| Base | `main` at `fb45195` (2 December 2026), before the Deal Room rebuild now on `main` |
| Opened | 3 December 2026. Draft: no. Last updated the same day. |
| Files | `index.html` only (+51 lines in the unique commit `af36299`) |

## What the pull request tried to do

On the early Command Center shell, the sidebar stayed fully expanded above the page at 1020px and below, pushing content hundreds of pixels down so a tap on a menu item looked like nothing happened. On short desktop windows the Profile/account control fell below the fold.

The patch added a `#menuToggle` button and `.menu-open` styles: at 1020px and below the rail collapsed to a sticky top bar with a 44px Menu button, and it closed after a choice, on route change, on Escape, or when widening. On desktop the nav list scrolled inside the rail with Profile pinned, and the Pro card hid below about 940px of height.

## What `main` does now

That shell has been replaced. On today's `main`:

- At 1024px and below, sidebar navigation moves to a fixed **bottom tab bar** (`nav.tabbar` in `index.html`, styles in `css/app.css`). The sidebar collapses to a single-row top strip (brand and search). A `.mobile-menu` holds the remaining destinations. Content is padded so it does not sit under the bar, including the iOS safe area.
- On desktop, the sidebar nav already scrolls and the footer stays pinned (`css/app.css`). Promo cards hide on short or narrow desktop layouts.
- Creator and business navigation were audited and are live (HC-17.03, prototype PR #109 → `fbf1f61`). The `nav-audit` suite is part of CI (`links-audit`, 347/0). `tests/responsive-design.e2e.js` and `tests/layout.e2e.js` also cover the shell.

There is no `#menuToggle` or `.menu-toggle` on `main`. The problem #3 described is solved by a different, later design.

## Recommendation

**Do not merge #3.** Applying it to current `main` would add a second, obsolete menu into a rewritten `index.html` and would fight the tab bar and the later navigation audit.

**Close it without merging** when the owner is ready (tracked with the other old pull requests under HC-01.08). Until then, leave the pull request and its branch `claude/project-thread-fvhmcy` open. This branch also once carried merged pull request #1, so it must not be deleted while #3 is open.

This review does not change application code or the live database, and it does not close or merge the pull request.
