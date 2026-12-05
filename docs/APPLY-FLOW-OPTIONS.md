# Apply flow: why a new application shows as "Offered"

Found in the Muse walkthrough (December 5, 2026). Nothing here changes how deals work; it describes
the current behaviour and the options for the owner to choose from.

## What happens today

On the opportunity board (`js/find-deals.js` → `Market.apply()` in `js/market.js`), applying does
three things at once:

1. It records the application (rate per video, turnaround, note).
2. It creates the deal record both sides work from (`CCStore.newDeal`, origin `application`).
3. It proposes **version 1 of the Digital Handshake as the creator**: the brief's terms
   (`termsFromBrief`) with the creator's rate (`S.propose(d, terms, "creator")`). The creator's side
   counts as accepted, because proposing a version accepts it.

The deal's status is "Application" (`CCStore.status`, key `proposal`), but the shared pipeline in
`js/deal-data.js` (`stage()`) puts every `draft` or `proposal` deal in its first column, labelled
**Offered**. So a creator who has only applied sees the deal under "Offered", with terms already
written out, and can read that as "the brand offered me this" or "I agreed to all of this".

On the shared database (connected deals, `js/deal-live.js`) the flow is different and already
separate: `apply_to_brief` records an application, and terms appear only when the business sends
an invitation (`agreement_versions`). This note is about the browser-only board.

## What changed in fix/muse-copy-polish (copy only)

- The apply form's fine print says the rate and the brief's terms become version 1 of the
  Handshake, proposed by the creator, which the business can accept, change or decline.
- The message after applying says version 1 exists and that nothing is agreed until the business
  accepts it or sends changes.
- On the deal's Handshake tab, an application's version 1 carries a line: "Version 1 was made from
  the application: the brief's terms with the creator's rate. It is a proposal, not an agreement."

The deal state logic, the pipeline and the stored records are unchanged.

## Options for the owner

| Option | What changes | Effort | Risk |
| --- | --- | --- | --- |
| A. Keep the flow, keep the new copy (done) | Wording only | None | Low. The column is still called "Offered". |
| B. Rename the first pipeline column | "Offered" becomes "Proposed" or "Terms on the table" in `deal-data.js` `STAGES` (the shared desk in `deal-real.js` already says "Terms on the table") | Small: one label plus the tests that read it | Low. Text only, but every desk and chart that shows the column changes. |
| C. Add an "Applied" column before "Offered" | `stage()` returns a new first stage for a single creator-proposed version with origin `application`; charts and counts gain a column | Medium | Medium. Changes pipeline counts, analytics and many tests. |
| D. Applying no longer proposes terms | `Market.apply()` stops calling `S.propose`; the business sends version 1 when it shortlists or invites, as on the shared database | Medium to large | Higher. Changes the deal state logic, the hiring desk's "accept the application's terms" path, and the deal-room tests. Matches the live flow. |

Recommendation: B now (cheap, removes the misleading word), D later if the browser-only board is
kept once the shared database is the only data source.
