# Agent and contributor notes

This file is for anyone — human or agent — working on CreatorsHire. The live demo is this repository, branch `main`, at https://hanumabathini.github.io/ugc-platform-prototype/. Schema and Edge Functions live in the private `ugc-platform` repository and are applied to Supabase project `creator-hub-beta`. More context: [docs/REPOSITORIES.md](docs/REPOSITORIES.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Do

- Treat `main` as the canonical frontend. Open one branch and one pull request per checklist item. Rebase onto the latest `main` before opening a pull request and again before merging.
- After a documentation change lands, confirm the published GitHub Pages copy matches the file on `main` (byte compare once the Pages build has finished; first requests are often 404 or stale for 20–40 seconds).
- Mark a checklist item **Deployed** only with real evidence (merge SHA plus the verification named in `CHECKLIST-STATUS.md`). Do not invent completion.
- Keep the product light-only by default (white or ivory / Cloud White backgrounds). Use the existing image system. Do not add real brand logos or identifiable people.
- Leave `command-center/` in place: it is live Deal Room code, not a leftover (`index.html` loads `cc.css`, `cc-store.js`, `cc-ui.js`, `cc-deals.js` and `cc-bridge.js`). See [docs/OBSOLETE.md](docs/OBSOLETE.md).

## Don't

- Do not merge or close early prototype pull requests #3, #8, #9 or #11. They are superseded; the owner may close them later. See [docs/PR-RECONCILE.md](docs/PR-RECONCILE.md).
- Do not merge `ugc-platform` pull requests #13, #14 or #10 from documentation or hygiene work. #13 is the place that records applied migrations; #14 waits on a secret; #10 is a superseded draft. See [docs/BACKEND-REVIEW.md](docs/BACKEND-REVIEW.md).
- Do not change the live `creator-hub-beta` database from a docs or hygiene task. Load tests and schema inventories must use repo migrations or a scratch local Postgres, never the live project.
- Do not delete untracked folders on the work machines, and do not delete leftover remote branches without an owner decision.
- Do not print credentials, the contents of the test-login file, or the database password.
- Do not use Cursor cloud agents or Cursor Origin for website work on this project. Do the work in the local checkout.

## Checklist status

`CHECKLIST-STATUS.md` is generated from a shared `checklist_status.py` plus environment evidence. Regenerating without that environment drops many rows off **Deployed**. After rebase, regenerate and confirm the file still matches `main` (apart from the "Generated" timestamp) before adding a new `put()` line. Only edit the lines for the items you own.

## Auth and security

The public anon key in `js/auth-config.js` is meant to be public. Authorization lives in RLS and `SECURITY DEFINER` RPCs. Never trust the browser to enforce access.
