# Founding Cohort: who is in it, what it gives, what is enforced (HC-16.06)

Status: describes what the product does today, and lists the decisions the owner still has to make. Nothing here is a
commercial promise until the owner approves HC-16.07 (commercial terms). Code references are to the backend repo
(`ugc-platform`, migrations in PR #13) and this prototype.

## What the Founding Cohort is

Creator Hub charges 0% commission. During Phase 1 the platform sells nothing: there is no checkout, plan billing or
subscription path anywhere (HC-16.05, HC-16.08). The Founding Cohort is the Phase 1 promise to businesses:

> Your first 5 hires are free. No payment is taken.

Creators are not part of any paid tier: registration, applying and Digital Handshakes are free for creators for good
(HC-16.01, HC-16.02). There is nothing a creator has to qualify for.

## Eligibility today (what the system actually does)

| Question | Answer today |
| --- | --- |
| Who is in the cohort? | Every business workspace. There is no application, invitation code or approval gate: creating a workspace puts it in the cohort. |
| What does a business get? | Five free hires per workspace. The number is the default of `org_free_hires()` when the workspace has no row in `org_hire_allowances`. |
| What counts as a hire? | The first time an agreement for one deal (one brief and one creator) is executed, meaning both sides accepted the same version. Amendments, counters and repeat acceptances of a deal that is already a hire never count again. A deal that never gets signed does not count. |
| Who counts the hires? | The database. `org_hires` is an append-only ledger written only by a trigger; browsers have no write grant and rows cannot be updated. |
| What happens at the limit? | The acceptance that would execute a sixth new hire is refused, whichever side accepts last: "This business has used all N free Founding Cohort hires, so this agreement cannot be completed. Paid plans are not available yet." (error hint `founding_hire_cap`). Existing signed deals and their amendments keep working. The organization row is locked so two simultaneous acceptances cannot both take the last free hire. |
| Can the number change for one workspace? | Yes, only a platform admin, through `admin_set_hire_allowance(org, free_hires, note)`: 0 to 100000, a note of 3 to 300 characters is required, and the change is written to the audit log as `admin.hire_allowance_set`. Platform admins list all overrides with `admin_hire_allowances()`. |
| Where does a business see its count? | The Plans page (`js/plans.js`, and the next-brief line that reads it) reads `my_hire_allowances()` (hires used, free hires, remaining) from the server. |
| Do paid plans exist? | No. The Phase 2 tiers are shown as unavailable, with no enabled button (HC-16.05). |

Each counted hire is also written to the audit log as `org.hire_counted`.

## Operating the cohort (for the owner or a platform admin)

1. **Give a partner extra free hires** (for example a pilot agency): an admin calls `admin_set_hire_allowance` with the
   new number and a note naming the reason. The note and the admin id are stored.
2. **Cut a test organization off**: set `free_hires` to 0 with a note.
3. **Check usage**: `admin_hire_allowances()` lists overrides; `my_hire_allowances()` shows one member's workspaces;
   `org_hires` (service role only) is the ledger.
4. **Never edit `org_hires` by hand.** It is immutable on purpose; fix a wrong count by changing the allowance, not the ledger.

## What is not defined yet (owner decisions)

These are the open items behind HC-16.06. The recommendation is mine; none of it is built or promised.

1. **Admission.** Today everyone is in. Options: (a) keep it open until a date or a number of workspaces, then close the
   offer (recommended: simplest, no new code beyond a switch); (b) invitation only, with an invite code per workspace
   (needs a table and a sign-up check); (c) manual approval by a platform admin.
2. **Cap on the cohort itself.** `docs/DISTRIBUTION-PLAN.md` suggests 15 hiring teams and 50 creators so the invitation
   "has a clear edge". Nothing in the database enforces a cohort-wide cap; it would need a counter and a rule at
   workspace creation. Confirm the numbers or drop the idea.
3. **Closing date.** Is the offer "first 5 hires free" forever for those who joined during the cohort, or until a
   date? If it ends, say what happens to workspaces that joined inside the window (recommended: they keep the five).
4. **Free hires per workspace.** Five is the default in code and in all copy (auth page, Plans page, outreach
   templates). Changing it means changing the default in `org_free_hires()` and the copy together.
5. **Agencies.** An agency workspace is one workspace with one allowance of five, however many client brands it
   works for. Decide whether each client brand should get its own five (it would need a client-brand concept the product does not have).
6. **After the five.** The product says "Paid plans are not available yet", so a business at its limit cannot complete a
   sixth deal. Decide the Phase 2 plan, the waitlist wording, and whether to grant extra hires by hand meanwhile (item 1 under Operating).
7. **Creator side of the cohort.** "50 creators" in the plan is an outreach target, not a status in the product. Creators
   have no cohort badge or perk today. Decide whether any is wanted; free creator access does not depend on it.

## Where this is tested

- Server rules: `founding-hires.dbtest.cjs` (five free hires, the sixth refused whoever accepts last, amendments and repeats never count twice, per-organization counts, no allowance visible to creators or outsiders, anonymous refused)
  and `free-forever.dbtest.cjs` (nothing server-side can gate creators).
- Copy and payment paths: `tests/plans.e2e.js` and `tests/payment-paths.test.js` (no control sells or subscribes).
- Live: HC-16.03 and HC-16.04 rows in `CHECKLIST-STATUS.md` list the live runs and migration `070000_founding_hires`.
