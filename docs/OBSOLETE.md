# Obsolete implementations — dependency check

This is the record for **HC-01.09**. After checking what the live site still uses, **nothing was removed** from the repository, no remote branches were deleted, and no untracked folders were touched.

## What must stay

- **`command-center/`** is live Deal Room code, not a leftover. `index.html` loads `command-center/cc.css`, `cc-store.js`, `cc-ui.js`, `cc-deals.js` and `cc-bridge.js`. `js/app.js` and the Deal Room CSS also depend on it. Do not delete this folder.
- The current single-page app (`index.html`, `js/`, `css/`), supporting pages (`auth.html`, `help.html`, `about.html`, `admin.html`, `dashboard.html`, `privacy.html`, `status.html`, `concept.html`), `tests/`, `ops/`, `img/`, and the docs added under HC-01 are all in use or are the current record of work.
- Most application scripts under `js/` and `command-center/` are loaded by the live shells or by other scripts.
- **`command-center/cc-app.js`** (about 1,100 lines) is a former Deal Room UI. Comments in `index.html` and `js/app.js` say it is **not** loaded or mounted in the current shell. It is a candidate the owner can delete later. It was left in place: the standing rule is not to remove `command-center/`, and this file is still the documented historical module next to the live store, UI, deals and bridge files.

## What looks old, but is not safe to delete here

- **Open early pull requests #3, #8, #9 and #11** and their branches are superseded (see [PR-RECONCILE.md](PR-RECONCILE.md)). Closing and deleting them is an owner decision under HC-01.08. This item does not close them or delete the branches.
- **Leftover squash-merged branches** are listed in [BRANCH-AUDIT.md](BRANCH-AUDIT.md). The owner may delete those later. This item does not delete remote branches.
- **README passages** that still describe a 7-migration backend and `localStorage`-only profiles are stale documentation, not dead code. They are updated under HC-01.10.
- **Untracked folders** on the work machines (and any other local checkouts) are out of scope and must not be deleted.

Prototype pull request #122 (milestones) was owned by another worker and was not changed in this check. It later landed on main as 66d6598.

This check does not change application code or the live database.
