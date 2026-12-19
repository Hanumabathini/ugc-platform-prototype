# Feature switches

Every optional feature added since December 2026 has a switch in **one list**: `window.CH_FEATURES` at the bottom of
`js/auth-config.js` (that file is loaded first on every page, including `kit.html`).

| To | Do |
| --- | --- |
| Turn a feature off | set its key to `false` in `js/auth-config.js` and publish (GitHub Pages deploys from `main`) |
| Turn it back on | set it to `true` |
| Remove a feature for good | revert its pull request (each feature is its own PR), then delete its key |

What "off" means:
- its screens, cards, tags and buttons are not rendered and its server functions are not called;
- the database functions and tables stay in place (nothing is dropped), so turning it back on loses no data;
- a key missing from the list counts as **on**, so a feature PR works before this list is merged.

Keys and their pull requests are listed in the file itself. `tests/feature-switches.test.js` fails when the code reads a
key that is not in the list, or the list names a key twice.

Tests: each feature's stub e2e has a "feature switch off" case that serves `CH_FEATURES={<key>:false}` and checks the
feature is absent and nothing is fetched.
