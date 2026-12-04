# Creator Hub checklist status

Generated Dec 4, 2026 12:06 PM CST from the HC master checklist (245 items).

Statuses: **Pending** (not started), **In progress** (partly built), **In review** (built and tested, waiting for review or merge), **Deployed** (merged, live on GitHub Pages / creator-hub-beta, verified by the tests named). Nothing is marked Closed: closing an item needs an independent review.

**Totals:** Deployed 134, In review 13, In progress 40, Pending 58 (of 245).

creator-hub-beta is a beta Supabase project, not production (see HC-19).

## 1. Repository consolidation (P0)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-01.01 | Identify the canonical production repository and branch | In progress | Canonical: ugc-platform-prototype main (GitHub Pages) + private ugc-platform (migrations via PR #13); documented here |
| HC-01.02 | Audit all existing branches and commits | Pending |  |
| HC-01.03 | Review PR #3 — responsive navigation | Pending |  |
| HC-01.04 | Review PR #8 — community feed | Pending |  |
| HC-01.05 | Review PR #9 — connected workroom | Pending |  |
| HC-01.06 | Review PR #11 — authenticated agreements | Pending |  |
| HC-01.07 | Review private backend dependencies and migrations | In progress | All live migrations mirrored on ugc-platform PR #13 branch db/deal-room-connect (not merged) |
| HC-01.08 | Reconcile the three open Creator Hub PRs | Pending |  |
| HC-01.09 | Remove obsolete implementations after dependency checks | Pending |  |
| HC-01.10 | Update README, AGENTS.md and architecture documentation | Pending |  |

## 2. Database infrastructure (P0)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-02.01 | Finalize Supabase database architecture | In progress | Schema in 16 migrations, all applied to creator-hub-beta (list_migrations) |
| HC-02.02 | Create user profiles and account tables | Deployed | RLS on every table; DB suite 64/64 (PG17); third-account probes in live-deal/live-media/live-feed; PR #31 (0212293); migrations 063000/065000 live; org-team + team-management dbtests; live-desk-actions 52/0 |
| HC-02.03 | Create company and organization tables | Deployed | RLS on every table; DB suite 64/64 (PG17); third-account probes in live-deal/live-media/live-feed; PR #31 (0212293); migrations 063000/065000 live; org-team + team-management dbtests; live-desk-actions 52/0 |
| HC-02.04 | Create organization membership and permission tables | Deployed | RLS on every table; DB suite 64/64 (PG17); third-account probes in live-deal/live-media/live-feed; PR #31 (0212293); migrations 063000/065000 live; org-team + team-management dbtests; live-desk-actions 52/0 |
| HC-02.05 | Create feed, comments, reactions and following tables | Deployed | Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages |
| HC-02.06 | Create briefs, applications and shortlist tables | In progress | briefs/applications deployed (live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged)); shortlist not built |
| HC-02.07 | Create agreements and agreement-version tables | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-02.08 | Create deals, milestones and deliverable tables | In progress | delivery_submissions/reviews + deal_media deployed; milestones derived from signed terms, no milestone table |
| HC-02.09 | Create messaging and notification tables | In progress | messages table deployed (desk Chat tab, PR #31); no notifications table yet |
| HC-02.10 | Create invoices and payment confirmation tables | Deployed | PR #31 (0212293); migration 064000_invoices live; invoices dbtest; live-desk-actions 52/0 |
| HC-02.11 | Create portfolio and work-history tables | Deployed | work_history_entries + work_cards; portfolio_items + portfolio_media with the private portfolio-media bucket and portfolio-media Edge Function byte check (migration 073000 live as 20261204054956); Prototype PR #44 → ab6af33 (Pages run 47279240216); live-profile e2e 44/0 against Pages; after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-02.12 | Create usage-rights and licensing tables | In progress | usage terms (organic/paid, paid_usage_days) in agreement_versions; no separate licence table |
| HC-02.13 | Create audit logs and moderation tables | In progress | audit_events deployed and written by every RPC; post_reports (HC-06); no moderation queue yet |
| HC-02.14 | Configure indexes, constraints and relationships | In progress | Constraints/indexes per migration; DB suite 64/64 |
| HC-02.15 | Implement migrations, backup and recovery procedures | Deployed | ops/backup.sh + ops/restore.sh + ops/BACKUP-RESTORE.md; backup→restore round trip verified on local Postgres (manifest match, refuses non-empty target and tampered backup); hosted backup needs the DB password (owner); Prototype PR #40 → db54413 (Pages run 47269741573); scheduled health-check run 47269744564 succeeded, 7/7 against live; status e2e 11/0 against Pages; health_check migration live (20261204044359) |

## 3. Authentication and authorization (P0)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-03.01 | Verify email registration and login | Deployed | Live sign-in used by every live e2e (three real accounts); auth.e2e (stubbed) passes |
| HC-03.02 | Verify email confirmation | In progress | auth.e2e covers confirmation, recovery, session and logout against a stub; not yet verified against the live project by test |
| HC-03.03 | Implement and test password recovery | In progress | auth.e2e covers confirmation, recovery, session and logout against a stub; not yet verified against the live project by test |
| HC-03.04 | Implement secure session persistence and logout | In progress | auth.e2e covers confirmation, recovery, session and logout against a stub; not yet verified against the live project by test |
| HC-03.05 | Separate creator and business permissions | Deployed | RLS on every table; DB suite 64/64 (PG17); third-account probes in live-deal/live-media/live-feed |
| HC-03.06 | Implement authorized workspace switching | Pending |  |
| HC-03.07 | Implement organization invitations | Deployed | PR #31 (0212293); migrations 063000/065000 live; org-team + team-management dbtests; live-desk-actions 52/0 |
| HC-03.08 | Implement owner, reviewer and approver permissions | In progress | owner/admin/member/viewer org roles enforced server-side (PR #31 (0212293); migrations 063000/065000 live; org-team + team-management dbtests; live-desk-actions 52/0); reviewer/approver split not built |
| HC-03.09 | Implement server-side admin authorization | Deployed | platform_admins (no browser grants) + require_platform_role() in every admin_* function; ordinary accounts and anon refused; Prototype PR #37 → a34bc2c (Pages run 47265562949); migrations 069000/069100/069200 live (20261204040526, 20261204040819, 20261204042405); admin-moderation dbtest 6/6 (DB 70/70); live-admin e2e 38/0 against Pages |
| HC-03.10 | Enable and test Row Level Security | Deployed | RLS on every table; DB suite 64/64 (PG17); third-account probes in live-deal/live-media/live-feed |
| HC-03.11 | Test unauthorized account access | Deployed | RLS on every table; DB suite 64/64 (PG17); third-account probes in live-deal/live-media/live-feed |
| HC-03.12 | Implement account deletion and personal-data export | Pending |  |

## 4. Creator workspace (P0)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-04.01 | Complete creator onboarding | Deployed | Creator onboarding: the server checks four steps (name and headline, niche and about, rate and turnaround, one portfolio piece) in creator_onboarding(); my_creator_profile() returns them; onboarded_at stamped once (audit creator.onboarded); #/profile and the home card show Finish your creator profile with Add links to each editor step; Prototype PR #50 → d8590e2 (CI 47297957176, Pages run 47298464658); migration 075000 live as 20261204080440 (MD5 matches the repo file); onboarding-concept dbtest 2/2 (DB 86/86); live-profile 49/0 against Pages incl. the onboarding card and completion; after the migration live-feed 50/0 (1 SKIP: daily report limit), live-media 67/0, live-deal 67/0 against Pages |
| HC-04.02 | Persist professional profiles | Deployed | Name, headline, about, location and pronouns saved to the account (profiles + creator_profiles) by save_creator_profile from the #/join editor; reloads from the server with the browser cache cleared; experience and earlier partnerships saved; migration 073000_creator_profiles live (20261204054956) + portfolio-media Edge Function; creator-profiles dbtest 3/3 (DB 83/83); live-profile e2e 44/0 (creator, brand in a deal, unrelated account, anonymous, signed-out demo); Prototype PR #44 → ab6af33 (Pages run 47279240216); live-profile e2e 44/0 against Pages; after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-04.03 | Configure niches, skills and services | Deployed | Niches (4), skills (8), formats, languages and services offered stored as cleaned, de-duplicated lists on the server; shown on the profile; migration 073000_creator_profiles live (20261204054956) + portfolio-media Edge Function; creator-profiles dbtest 3/3 (DB 83/83); live-profile e2e 44/0 (creator, brand in a deal, unrelated account, anonymous, signed-out demo); Prototype PR #44 → ab6af33 (Pages run 47279240216); live-profile e2e 44/0 against Pages; after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-04.04 | Persist rates and availability | Deployed | Starting rate (whole USD), turnaround (1-90 days), paid-usage windows, open to deals, availability (available / limited / not taking work), from date, weekly capacity (1-50) and note; validated server-side; shown to brands; migration 073000_creator_profiles live (20261204054956) + portfolio-media Edge Function; creator-profiles dbtest 3/3 (DB 83/83); live-profile e2e 44/0 (creator, brand in a deal, unrelated account, anonymous, signed-out demo); Prototype PR #44 → ab6af33 (Pages run 47279240216); live-profile e2e 44/0 against Pages; after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-04.05 | Implement portfolio uploads | Deployed | Up to 6 pieces per creator; image (JPEG/PNG/WebP, 5 MB) or clip (MP4/MOV, 50 MB) per piece: reserve -> owner-only upload -> portfolio-media Edge Function checks magic bytes, size and SHA-256 (fake image refused in e2e) -> attachable only if verified and owned; removed files purged; links normalised to https and non-web schemes refused; migration 073000_creator_profiles live (20261204054956) + portfolio-media Edge Function; creator-profiles dbtest 3/3 (DB 83/83); live-profile e2e 44/0 (creator, brand in a deal, unrelated account, anonymous, signed-out demo); Prototype PR #44 → ab6af33 (Pages run 47279240216); live-profile e2e 44/0 against Pages; after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-04.06 | Implement portfolio visibility and consent | Deployed | Paid portfolio pieces are hidden from everyone but the creator unless linked to a signed deal whose brand (owner/admin/member) granted consent, or made off Creator Hub with the creator confirming the brand agreed (portfolio_consents, portfolio_item_shown, cp_json, portfolio_media_can_read_object); the brand grants, declines or withdraws on the deal page, the creator can ask again (3 per deal), both notified; Prototype PR #51 → 3d6d443 (CI 47301327834, Pages run 47301952055); migration 076000 live as 20261204083907 (MD5 matches the repo file); portfolio-consent dbtest 3/3 (DB 89/89); live-profile 55/0 and all 12 HC-04.06 checks in live-deal pass against Pages; after the migration live-feed 50/0 (1 SKIP: daily report limit), live-media 67/0, live-deal 67/0 against Pages |
| HC-04.07 | Connect opportunity discovery | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-04.08 | Connect opportunity filters and saved deals | Deployed | Live creator desk: server-side filters in search_open_briefs (text over title/description/brand/platforms with literal % and _, minimum budget, organic vs paid usage, platform, due within N days, saved only, hide applied; sort newest/budget/deadline; paged with total count; refuses bad input); private saved briefs via set_brief_saved (creators only, open briefs only, max 500; saved_briefs table RLS on, no grants); filters kept for the tab and never store an email; saved searches/alerts remain Phase 2; migration 082000 live as 20261204104049 (MD5 f834edf0 matches); saved-briefs dbtest 2/2 (DB 103/103); live-opportunities e2e 23/0 (brand, creator, third account, phone width), live-desk-paging 17/0 against Pages; responsive-design 171/171; Prototype PR #59 → 3450d2a (CI 47319921229, Pages run 47320352398); live files match HEAD; after the migration live-feed 51/0, live-media 67/0, live-deal 78/0 against Pages (live-deal hit one 20 s page-load timeout on the first run; the rerun passed 78/0) |
| HC-04.09 | Connect application submissions | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-04.10 | Connect application history and status | In progress | Creator desk shows real deals/history (Prototype PR #29 (8ee8294) and #31 (0212293); live-desk 91/0, live-desk-actions 52/0 against Pages) |
| HC-04.11 | Connect invitations and offer responses | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-04.12 | Connect creator analytics and work history | In progress | Creator desk shows real deals/history (Prototype PR #29 (8ee8294) and #31 (0212293); live-desk 91/0, live-desk-actions 52/0 against Pages) |

## 5. Business workspace (P0)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-05.01 | Complete business onboarding | Pending |  |
| HC-05.02 | Persist company profiles | Pending |  |
| HC-05.03 | Implement team membership management | Deployed | PR #31 (0212293); migrations 063000/065000 live; org-team + team-management dbtests; live-desk-actions 52/0 |
| HC-05.04 | Connect campaign brief creation | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-05.05 | Implement brief editing, publishing and closing | In progress | publish/close via set_brief_status deployed; editing a published brief not built |
| HC-05.06 | Connect creator discovery | Pending |  |
| HC-05.07 | Implement creator filtering | Pending |  |
| HC-05.08 | Connect applicant management | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-05.09 | Connect creator comparison | Pending |  |
| HC-05.10 | Implement shortlist management | Pending |  |
| HC-05.11 | Connect creator invitations | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-05.12 | Implement private creator roster and rehiring | In progress | Rehire deployed (live-deal); private roster not built |

## 6. Community Home feed (P1)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-06.01 | Preserve the approved single-column feed | Deployed | Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages |
| HC-06.02 | Connect real user posts to the database | Deployed | Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages |
| HC-06.03 | Enable text and image publishing | Deployed | Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages |
| HC-06.04 | Implement post editing and deletion | Deployed | Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages |
| HC-06.05 | Implement comments and replies | Deployed | Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages |
| HC-06.06 | Implement reactions | Deployed | Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages |
| HC-06.07 | Implement reposts and sharing | Deployed | Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages |
| HC-06.08 | Implement following and unfollowing | Deployed | Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages |
| HC-06.09 | Connect personalized feed retrieval | Deployed | Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages |
| HC-06.10 | Implement content reporting and blocking | Deployed | Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages |
| HC-06.11 | Verify removed Network and Messages side panels | Deployed | Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages |

## 7. Digital Handshake and hiring (P0)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-07.01 | Connect invitations to real creator accounts | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-07.02 | Implement offer creation | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-07.03 | Persist exact deliverable requirements | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-07.04 | Persist compensation and currency | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-07.05 | Persist deadlines and revision limits | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-07.06 | Persist paid and organic usage rights | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-07.07 | Implement versioned counteroffers | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-07.08 | Require explicit bilateral agreement | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-07.09 | Implement offer expiration and withdrawal | Deployed | Every terms version is an offer open for 1 to 60 days (default 14), set in the terms form and kept outside the signed terms hash. After the last day it shows Expired and cannot be accepted; the creator can counter and the brand can send revised terms. The side that made an open offer can withdraw it with an optional reason; the other side is notified and can no longer accept or counter it. Offers made before the change never expire. Prototype PR #68 → 2a9ab28 (CI responsive success, Pages run 47393243770); live files match HEAD; migration 086000 offer_expiry_withdrawal live as 20261204174727 (MD5 5c104296 matches; live function hashes checked before applying; anon cannot execute withdraw_offer); offer-expiry dbtest 3/3 (DB 115/115); live-offer e2e against Pages, setup 22/0 (offer open 5 days from the terms form, withdrawn by the brand with a reason, creator cannot accept, counter or withdraw it, notified, third account sees nothing) and, after one test offer window was moved into the past by SQL, check 11/0 (Expired shown, accept refused, creator counters, new offer open 14 days, phone width); live-deal 78/0 against Pages; after the migration live-feed 51/0, live-media 67/0, live-deal 78/0 against Pages |
| HC-07.10 | Prevent unauthorized agreement changes | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-07.11 | Generate shared private deal records | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-07.12 | Record tamper-resistant agreement history | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |

## 8. Deal Room (P0)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-08.01 | Connect business Campaign Desk | Deployed | Prototype PR #29 (8ee8294) and #31 (0212293); live-desk 91/0, live-desk-actions 52/0 against Pages |
| HC-08.02 | Connect creator Production Desk | Deployed | Prototype PR #29 (8ee8294) and #31 (0212293); live-desk 91/0, live-desk-actions 52/0 against Pages |
| HC-08.03 | Synchronize shared deals across accounts | Deployed | Prototype PR #29 (8ee8294) and #31 (0212293); live-desk 91/0, live-desk-actions 52/0 against Pages |
| HC-08.04 | Implement private deal-scoped chat | Deployed | Deal-scoped messages + desk Chat tab (Prototype PR #29 (8ee8294) and #31 (0212293); live-desk 91/0, live-desk-actions 52/0 against Pages) |
| HC-08.05 | Enforce pre-Handshake contact restrictions | Deployed | Contacts locked until Handshake and mutual consent (live-deal 63/0) |
| HC-08.06 | Connect campaign timelines | Deployed | Prototype PR #29 (8ee8294) and #31 (0212293); live-desk 91/0, live-desk-actions 52/0 against Pages |
| HC-08.07 | Connect milestone management | In progress | Milestones derived from signed terms and obligations; no editing UI |
| HC-08.08 | Implement mutual deadline extensions | Deployed | Either side asks for a later delivery date with a written reason; the other side approves or declines (optional note); one request at a time, unanswered requests expire after 7 days and the date stands, the requester can withdraw; at most a year later and 10 requests per deal; the signed date stays on the agreement and the effective deadline drives reminders, the analytics calendar, the slow-review payment rule and the provisional fee due date (moved only while delivery is not approved and nothing is reported paid); both sides notified; parties-only RLS; Prototype PR #61 → 6690c0e (CI 47324600075, Pages run 47325068572); live files match HEAD; migration 083000 live as 20261204111128 (MD5 1767a963 matches; all 171 stored agreement hashes still match); deal-extensions dbtest 3/3 (DB 106/106); live-extensions e2e 22/0 (creator, brand, unrelated third account, phone width) and live-notify 38/0 against Pages; after the migration live-feed 51/0, live-media 67/0, live-deal 78/0 against Pages |
| HC-08.09 | Implement deliverable submission | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged); files attached per round: Prototype PR #34 → 8ebc3eb (Pages run 47251151259); migration 066000_deal_media + deal-media Edge Function live; deal-media dbtest 6/6; live-media e2e 67/0 against Pages |
| HC-08.10 | Connect written review and revision feedback | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-08.11 | Implement review-window extensions | Deployed | Optional signed term review_days (1-30, in the Handshake form and terms table; joins the terms hash only when set); the deal page shows the review due date for the waiting round; the brand can extend an open window once per deal by 7 days (closed windows, second tries and creators are refused); the creator is notified; Prototype PR #61 → 6690c0e (CI 47324600075, Pages run 47325068572); live files match HEAD; migration 083000 live as 20261204111128 (MD5 1767a963 matches; all 171 stored agreement hashes still match); deal-extensions dbtest 3/3 (DB 106/106); live-extensions e2e 22/0 (creator, brand, unrelated third account, phone width) and live-notify 38/0 against Pages; after the migration live-feed 51/0, live-media 67/0, live-deal 78/0 against Pages |
| HC-08.12 | Enforce authorized content approvals | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-08.13 | Implement server-side automatic content approval rules | Deployed | When the signed terms set a review window and the business makes no decision by the end of the due day, the delivery is approved automatically (no reviewer, auto_approved, audited). It is applied when either side opens the deal, on review attempts and in the reminder refresh, not by a timer. Payment is not moved: the business pays the creator directly and the fee is due from the day after the window closed. Both sides are notified; a late change request is refused; Prototype PR #63 → 16f3737 (Pages run 47327769616; no CI workflow covers these paths, so local suites ran first: live-deal 78/0, live-extensions 22/0, live-notify 38/0, live-feed 51/0, live-media 67/0, responsive 171/171); live files match HEAD; migration 084000 live as 20261204113528 (MD5 c8f8a68c matches; advisors show nothing new); auto-approval dbtest 2/2 (DB 108/108); live-autoapprove e2e (setup 8/0, one test submission backdated 4 days by SQL, check 18/0: both sides see Approved automatically, changes refused, fee due date set, both notified, third account sees nothing, phone width) against Pages; after the migration live-feed 51/0, live-media 67/0, live-deal 78/0 against Pages |
| HC-08.14 | Implement deal closure and cancellation | Deployed | A deal is closed only by mutual agreement: either side asks to mark it Completed (after approval) or Cancelled (before approval, with a reason and the amount still owed), and the other side accepts or declines; the requester can withdraw and requests expire after 7 days or when the agreement, money or approval changes. Accepting a cancellation waives the rest of the fee (recorded as waivers, obligations stay unchanged); a closed deal refuses new submissions, reviews, versions, extensions, shipments and signatures while messages and payment reporting keep working. Payment is not moved: the business pays the creator directly. Prototype PR #65 → 6541011 (Pages run 47385701516; no CI workflow covers the deal paths, so local suites ran first, one at a time with tests/run-live-serial.sh: live-deal 78/0, live-feed 51/0, live-media 67/0, live-closure 35/0, live-analytics 53/0, live-desk 92/0, live-desk-actions 52/0, live-states 26/0, live-desk-paging 17/0, live-opportunities 23/0; deal-room 108/0, dashboard 134/0, responsive 171/171); live files match HEAD; migrations 085000 deal_closure live as 20261204115620 (MD5 70098aad matches) and 085100 analytics_waivers as 20261204121520 (MD5 d9658d4a matches); deal-closure dbtest 3/3 (DB 115/115); live-closure e2e 35/0 against Pages (deal A completed by agreement, deal B cancelled with 25.00 still owed and the rest waived, third account sees neither, phone width); after the migrations live-feed 51/0, live-media 67/0, live-deal 78/0 against Pages |
| HC-08.15 | Implement disputes and escalation records | In progress | Payment disputes recorded (answer_payment_report); no general dispute record |
| HC-08.16 | Connect deal activity history | Deployed | Prototype PR #29 (8ee8294) and #31 (0212293); live-desk 91/0, live-desk-actions 52/0 against Pages |
| HC-08.17 | Verify deep links and cross-device persistence | Deployed | Prototype PR #29 (8ee8294) and #31 (0212293); live-desk 91/0, live-desk-actions 52/0 against Pages |

## 9. Creator Studio (P1)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-09.01 | Connect private concept drafts | Deployed | concept_drafts per (brief, creator), readable only by the creator (RLS on, no table grants; my_concept_studio returns the draft to the creator only); third account refused; migration 072000_concept_studio live (20261204052422); concept-studio dbtest 3/3 (DB 80/80); live-studio e2e 27/0 (brand, creator, third account, anonymous link); Prototype PR #42 → 6aecf86 (Pages run 47275225727); live-studio e2e 27/0 against Pages (incl. round cap refusal); after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-09.02 | Persist hooks, scripts and shot lists | Deployed | Hooks (A/B up to 6, character and seconds hint), beats and shot list saved by save_concept_draft and copied into versions; migration 072000_concept_studio live (20261204052422); concept-studio dbtest 3/3 (DB 80/80); live-studio e2e 27/0 (brand, creator, third account, anonymous link); Prototype PR #42 → 6aecf86 (Pages run 47275225727); live-studio e2e 27/0 against Pages (incl. round cap refusal); after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-09.03 | Persist captions and calls to action | Deployed | Captions, on-screen text and call to action persisted in drafts and versions; migration 072000_concept_studio live (20261204052422); concept-studio dbtest 3/3 (DB 80/80); live-studio e2e 27/0 (brand, creator, third account, anonymous link); Prototype PR #42 → 6aecf86 (Pages run 47275225727); live-studio e2e 27/0 against Pages (incl. round cap refusal); after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-09.04 | Implement version history | Deployed | concept_versions: numbered, labelled, body immutable (guard trigger); copy any version back into the draft; migration 072000_concept_studio live (20261204052422); concept-studio dbtest 3/3 (DB 80/80); live-studio e2e 27/0 (brand, creator, third account, anonymous link); Prototype PR #42 → 6aecf86 (Pages run 47275225727); live-studio e2e 27/0 against Pages (incl. round cap refusal); after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-09.05 | Connect concept-sharing permissions | Deployed | Versions private until the creator shares one (one in review at a time); business sees shared versions only, needs can_manage_brief to comment or decide; viewers read only; migration 072000_concept_studio live (20261204052422); concept-studio dbtest 3/3 (DB 80/80); live-studio e2e 27/0 (brand, creator, third account, anonymous link); Prototype PR #42 → 6aecf86 (Pages run 47275225727); live-studio e2e 27/0 against Pages (incl. round cap refusal); after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-09.06 | Implement business feedback | Deployed | Field-level comments from both sides and from link guests; changes requested needs feedback (10+ chars); notifications in the new Concepts category; migration 072000_concept_studio live (20261204052422); concept-studio dbtest 3/3 (DB 80/80); live-studio e2e 27/0 (brand, creator, third account, anonymous link); Prototype PR #42 → 6aecf86 (Pages run 47275225727); live-studio e2e 27/0 against Pages (incl. round cap refusal); after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-09.07 | Connect concept approval | Deployed | decide_concept approve / request changes, capped at 1 + agreed revision allowance; audit events concept.approved / concept.changes_requested; migration 072000_concept_studio live (20261204052422); concept-studio dbtest 3/3 (DB 80/80); live-studio e2e 27/0 (brand, creator, third account, anonymous link); Prototype PR #42 → 6aecf86 (Pages run 47275225727); live-studio e2e 27/0 against Pages (incl. round cap refusal); after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-09.08 | Enforce expiring share links server-side | Deployed | Outside links: random 64-hex token shown once, only its SHA-256 stored; read or comment mode; 1-30 day expiry and revoke checked in concept_by_link / comment_by_link; public concept.html (noindex, no-referrer); migration 072000_concept_studio live (20261204052422); concept-studio dbtest 3/3 (DB 80/80); live-studio e2e 27/0 (brand, creator, third account, anonymous link); Prototype PR #42 → 6aecf86 (Pages run 47275225727); live-studio e2e 27/0 against Pages (incl. round cap refusal); after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-09.09 | Connect hook and template library | Deployed | creator_library (hooks and beat/shot/CTA templates) private to the creator, reusable across deals; insert, save, remove; migration 072000_concept_studio live (20261204052422); concept-studio dbtest 3/3 (DB 80/80); live-studio e2e 27/0 (brand, creator, third account, anonymous link); Prototype PR #42 → 6aecf86 (Pages run 47275225727); live-studio e2e 27/0 against Pages (incl. round cap refusal); after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-09.10 | Connect approved concepts to deliverables | Deployed | Each delivery round records the concept version the brand had approved when it was submitted (delivery_submissions.concept_version_id / concept_version, set by trigger; client values overridden); rounds show Built on approved concept vN in the deal room and Work Hub History; existing rounds linked only where an approved concept predates them (none of 98 live); Prototype PR #50 → d8590e2 (CI 47297957176, Pages run 47298464658); migration 075000 live as 20261204080440 (MD5 matches the repo file); onboarding-concept dbtest 2/2 (DB 86/86); live-deal 67/0 against Pages incl. V2 linked and V1 not; after the migration live-feed 50/0 (1 SKIP: daily report limit), live-media 67/0, live-deal 67/0 against Pages |

## 10. Media and file management (P0)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-10.01 | Configure private media storage | Deployed | Prototype PR #34 → 8ebc3eb (Pages run 47251151259); migration 066000_deal_media + deal-media Edge Function live; deal-media dbtest 6/6; live-media e2e 67/0 against Pages |
| HC-10.02 | Implement secure upload authorization | Deployed | Prototype PR #34 → 8ebc3eb (Pages run 47251151259); migration 066000_deal_media + deal-media Edge Function live; deal-media dbtest 6/6; live-media e2e 67/0 against Pages |
| HC-10.03 | Validate file types and upload limits | Deployed | Prototype PR #34 → 8ebc3eb (Pages run 47251151259); migration 066000_deal_media + deal-media Edge Function live; deal-media dbtest 6/6; live-media e2e 67/0 against Pages |
| HC-10.04 | Implement resumable uploads where needed | Pending | Single upload up to 50 MB; resumable (TUS) uploads not implemented |
| HC-10.05 | Implement file scanning and quarantine | In progress | Uploads quarantined as pending until the deal-media function checks bytes (magic bytes, size, SHA-256); rejected bytes removed. No antivirus scanning |
| HC-10.06 | Implement signed download URLs | Deployed | Prototype PR #34 → 8ebc3eb (Pages run 47251151259); migration 066000_deal_media + deal-media Edge Function live; deal-media dbtest 6/6; live-media e2e 67/0 against Pages |
| HC-10.07 | Connect image previews | Deployed | Prototype PR #34 → 8ebc3eb (Pages run 47251151259); migration 066000_deal_media + deal-media Edge Function live; deal-media dbtest 6/6; live-media e2e 67/0 against Pages |
| HC-10.08 | Connect deliverable version management | Deployed | Prototype PR #34 → 8ebc3eb (Pages run 47251151259); migration 066000_deal_media + deal-media Edge Function live; deal-media dbtest 6/6; live-media e2e 67/0 against Pages |
| HC-10.09 | Implement media deletion and retention policies | Deployed | Prototype PR #34 → 8ebc3eb (Pages run 47251151259); migration 066000_deal_media + deal-media Edge Function live; deal-media dbtest 6/6; live-media e2e 67/0 against Pages |
| HC-10.10 | Test unauthorized media access | Deployed | Prototype PR #34 → 8ebc3eb (Pages run 47251151259); migration 066000_deal_media + deal-media Edge Function live; deal-media dbtest 6/6; live-media e2e 67/0 against Pages |

## 11. Invoices and payment records (P0)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-11.01 | Connect invoice generation | Deployed | PR #31 (0212293); migration 064000_invoices live; invoices dbtest; live-desk-actions 52/0 |
| HC-11.02 | Implement persistent invoice numbering | Deployed | PR #31 (0212293); migration 064000_invoices live; invoices dbtest; live-desk-actions 52/0 |
| HC-11.03 | Validate compensation calculations | In progress | Payment reports, receipts and obligations deployed (live-deal, live-desk-actions); partial/overdue views partial |
| HC-11.04 | Generate downloadable invoice PDFs | Deployed | PR #31 (0212293); migration 064000_invoices live; invoices dbtest; live-desk-actions 52/0 |
| HC-11.05 | Connect external payment-rail records | In progress | Payment reports, receipts and obligations deployed (live-deal, live-desk-actions); partial/overdue views partial |
| HC-11.06 | Implement business payment reporting | Deployed | PR #31 (0212293); migration 064000_invoices live; invoices dbtest; live-desk-actions 52/0 |
| HC-11.07 | Implement creator receipt confirmation | Deployed | PR #31 (0212293); migration 064000_invoices live; invoices dbtest; live-desk-actions 52/0 |
| HC-11.08 | Support partial payments | In progress | Payment reports, receipts and obligations deployed (live-deal, live-desk-actions); partial/overdue views partial |
| HC-11.09 | Track outstanding and overdue balances | In progress | Payment reports, receipts and obligations deployed (live-deal, live-desk-actions); partial/overdue views partial |
| HC-11.10 | Implement invoice history and export | Deployed | PR #31 (0212293); migration 064000_invoices live; invoices dbtest; live-desk-actions 52/0 |
| HC-11.11 | Ensure HC never automatically collects or releases funds | Deployed | No checkout or escrow anywhere; business pays creator directly; Creator Hub only records reports (live-deal, live-desk-actions) |

## 12. Usage rights and work history (P1)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-12.01 | Persist licensing duration and territories | In progress | Usage scope and end date computed from signed terms in the desk (Prototype PR #29 (8ee8294) and #31 (0212293); live-desk 91/0, live-desk-actions 52/0 against Pages); territories are not modelled yet |
| HC-12.02 | Persist organic and paid advertising rights | Deployed | live-deal e2e 63/0 against Pages (PR #29/#30); backend migrations 010000–050000 in ugc-platform PR #13 (open, not merged) |
| HC-12.03 | Track advertising authorization periods | Deployed | Paid-ad authorization period tracked on the server: my_usage_rights() (starts at delivery approval, paid_usage_days of the current executed agreement) shown on Notifications; migrations 071000 + 071100 live (20261204045954, 20261204050655); notifications dbtest 4/4 (DB 77/77); live-notify e2e 38/0; Prototype PR #41 → 13c3c69 (Pages run 47272830676); live-notify e2e 38/0 against Pages |
| HC-12.04 | Implement licence expiry calculations | Deployed | Expiry computed server-side (usage_rights_for): perpetual / not started / active / expiring / expired, days left; same rule as the desk; migrations 071000 + 071100 live (20261204045954, 20261204050655); notifications dbtest 4/4 (DB 77/77); live-notify e2e 38/0; Prototype PR #41 → 13c3c69 (Pages run 47272830676); live-notify e2e 38/0 against Pages |
| HC-12.05 | Connect 30/60/90-day reminders | Deployed | Reminders at 90/60/30/7 days and at expiry, each only if the licence is longer than the threshold, once per user and agreement, both sides; created when the user opens the app (no email/scheduler on Free, see ops/README.md); migrations 071000 + 071100 live (20261204045954, 20261204050655); notifications dbtest 4/4 (DB 77/77); live-notify e2e 38/0; Prototype PR #41 → 13c3c69 (Pages run 47272830676); live-notify e2e 38/0 against Pages |
| HC-12.06 | Implement renewal requests | Pending |  |
| HC-12.07 | Detect exclusivity conflicts | Pending |  |
| HC-12.08 | Implement bilateral work-history consent | Deployed | Bilateral work-card approval (live-deal 63/0) |
| HC-12.09 | Allow withdrawal of public portfolio consent | Pending |  |
| HC-12.10 | Connect approved collaboration records to profiles | In progress | Usage scope and end date computed from signed terms in the desk (Prototype PR #29 (8ee8294) and #31 (0212293); live-desk 91/0, live-desk-actions 52/0 against Pages); territories are not modelled yet |

## 13. Notifications and synchronization (P1)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-13.01 | Connect application notifications | Deployed | Database trigger on applications notifies the org owners/admins/members (not viewers); migrations 071000 + 071100 live (20261204045954, 20261204050655); notifications dbtest 4/4 (DB 77/77); live-notify e2e 38/0; Prototype PR #41 → 13c3c69 (Pages run 47272830676); live-notify e2e 38/0 against Pages |
| HC-13.02 | Connect invitation and agreement notifications | Deployed | Triggers: invitation sent/accepted/declined; terms proposed or countered; one side signed (signers asked); signed by both; declined; migrations 071000 + 071100 live (20261204045954, 20261204050655); notifications dbtest 4/4 (DB 77/77); live-notify e2e 38/0; Prototype PR #41 → 13c3c69 (Pages run 47272830676); live-notify e2e 38/0 against Pages |
| HC-13.03 | Connect milestone and deadline reminders | Deployed | Server-computed reminders from real data: production deadlines without approved delivery (7/3/1 days, today, overdue) and outstanding payment obligations (7/1 days, today, overdue; business told to pay the creator directly), to both deal parties only, deduped by deal, date and step; refreshed when Notifications opens and (throttled to 10 min) with the unread count; migration 081000 live as 20261204101936 (MD5 812b9e01 matches); deadline-reminders dbtest 2/2 (DB 101/101); live-reminders e2e 15/0 and live-notify 38/0 against Pages; Prototype PR #57 → d5e69ae (Pages run 47317318840; no CI path match); live files match HEAD; after migrations 080000/080100/080200/081000 live-feed 51/0, live-media 67/0, live-deal 78/0 against Pages; live-admin 46/0, live-notify 38/0 against Pages; security advisors add only the intended RPCs and RLS-on/no-policy tables (client_refusals, reminder_refreshes) |
| HC-13.04 | Connect delivery and revision notifications | Deployed | Triggers: delivery submitted (org), approved / changes requested with feedback (creator); migrations 071000 + 071100 live (20261204045954, 20261204050655); notifications dbtest 4/4 (DB 77/77); live-notify e2e 38/0; Prototype PR #41 → 13c3c69 (Pages run 47272830676); live-notify e2e 38/0 against Pages |
| HC-13.05 | Connect invoice and payment notifications | Deployed | Payments: reported (creator), confirmed/disputed (org) notify via triggers (Prototype PR #41 → 13c3c69 (Pages run 47272830676); live-notify e2e 38/0 against Pages); invoice issued notifies the business payments category via notif_on_invoice (migration 072000 live as 20261204052422); Prototype PR #42 → 6aecf86 (Pages run 47275225727); live-studio e2e 27/0 against Pages (incl. round cap refusal); after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-13.06 | Implement realtime updates | Pending |  |
| HC-13.07 | Implement polling fallback | Deployed | Unread badge polls unread_notification_count() every 60 s and on tab focus; the open page re-renders when the count changes; Prototype PR #41 → 13c3c69 (Pages run 47272830676); live-notify e2e 38/0 against Pages |
| HC-13.08 | Implement notification read status | Deployed | Per-user read_at on the server; Mark read / Mark all as read / Open marks read; other users cannot read or mark (RLS + RPC checks); migrations 071000 + 071100 live (20261204045954, 20261204050655); notifications dbtest 4/4 (DB 77/77); live-notify e2e 38/0; Prototype PR #41 → 13c3c69 (Pages run 47272830676); live-notify e2e 38/0 against Pages |
| HC-13.09 | Connect per-deal mute settings | Deployed | notification_mutes per (brief, creator) for each user; "Mute this deal" on a notification, Unmute in settings; moderation notices are never muted; migrations 071000 + 071100 live (20261204045954, 20261204050655); notifications dbtest 4/4 (DB 77/77); live-notify e2e 38/0; Prototype PR #41 → 13c3c69 (Pages run 47272830676); live-notify e2e 38/0 against Pages |
| HC-13.10 | Implement email preferences and opt-out | In progress | Per-category preferences saved on the server and honoured; email opt-in saved but no email is sent: needs a custom SMTP provider (Supabase built-in email is Auth-only, team members only); Prototype PR #41 → 13c3c69 (Pages run 47272830676); live-notify e2e 38/0 against Pages |

## 14. Analytics and reporting (P1)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-14.01 | Connect real creator earnings records | Deployed | "Your numbers" in the Deal Room desk (creator): agreed, confirmed received, reported awaiting confirmation, disputed, still to be paid and overdue per currency, confirmed by month (6 months), per deal; totals equal per-deal rows and match the brand side for shared deals; my_analytics() migration 074000_basic_analytics live (20261204060813); analytics dbtest 1/1 (DB 84/84); live-analytics e2e 51/0 (brand, creator, unrelated, anon, demo); Prototype PR #45 → 91901e7 (CI 47281493459, Pages run 47281851909); live-analytics e2e 51/0, live-desk 92/0, live-deal 63/0, sample-scope 69/0 against Pages; after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-14.02 | Connect business campaign spending | Deployed | Business side: committed, confirmed paid, awaiting the creator, disputed, still to pay and overdue per currency, by month and per deal from executed agreements and payment records; my_analytics() migration 074000_basic_analytics live (20261204060813); analytics dbtest 1/1 (DB 84/84); live-analytics e2e 51/0 (brand, creator, unrelated, anon, demo); Prototype PR #45 → 91901e7 (CI 47281493459, Pages run 47281851909); live-analytics e2e 51/0, live-desk 92/0, live-deal 63/0, sample-scope 69/0 against Pages; after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-14.03 | Connect application conversion analytics | Deployed | Funnel from my_deals(): open briefs (business), applications, invitations, accepted, in negotiation, signed, application->deal and invitation->deal rates; my_analytics() migration 074000_basic_analytics live (20261204060813); analytics dbtest 1/1 (DB 84/84); live-analytics e2e 51/0 (brand, creator, unrelated, anon, demo); Prototype PR #45 → 91901e7 (CI 47281493459, Pages run 47281851909); live-analytics e2e 51/0, live-desk 92/0, live-deal 63/0, sample-scope 69/0 against Pages; after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-14.04 | Connect campaign completion metrics | Deployed | Signed deals by delivery state (approved / in review / changes requested / not submitted) and paid in full; my_analytics() migration 074000_basic_analytics live (20261204060813); analytics dbtest 1/1 (DB 84/84); live-analytics e2e 51/0 (brand, creator, unrelated, anon, demo); Prototype PR #45 → 91901e7 (CI 47281493459, Pages run 47281851909); live-analytics e2e 51/0, live-desk 92/0, live-deal 63/0, sample-scope 69/0 against Pages; after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-14.05 | Connect upcoming deadlines and licence expiry | Deployed | Next 30 days and overdue: production deadlines not yet approved, payments outstanding, paid-usage licence ends (usage_rights_for), linked to each deal; my_analytics() migration 074000_basic_analytics live (20261204060813); analytics dbtest 1/1 (DB 84/84); live-analytics e2e 51/0 (brand, creator, unrelated, anon, demo); Prototype PR #45 → 91901e7 (CI 47281493459, Pages run 47281851909); live-analytics e2e 51/0, live-desk 92/0, live-deal 63/0, sample-scope 69/0 against Pages; after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-14.06 | Validate imported performance CSV data | In progress | report-desk.test (CSV parser guardrails) passes |
| HC-14.07 | Separate paid and organic performance | Pending |  |
| HC-14.08 | Label brand-reported results accurately | In progress | Source labels and sample scope (sample-scope 69/0 against Pages) |
| HC-14.09 | Exclude sample data from real analytics | Deployed | Analytics are computed only from server records for the signed-in side (no sample data; signed-out demo shows none; unrelated account sees none of the others' deals); sample-scope 69/0; my_analytics() migration 074000_basic_analytics live (20261204060813); analytics dbtest 1/1 (DB 84/84); live-analytics e2e 51/0 (brand, creator, unrelated, anon, demo); Prototype PR #45 → 91901e7 (CI 47281493459, Pages run 47281851909); live-analytics e2e 51/0, live-desk 92/0, live-deal 63/0, sample-scope 69/0 against Pages; after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |
| HC-14.10 | Implement chart filters and report exports | In progress | Per-deal CSV export (formula-injection safe) from the analytics; no chart filters yet; Prototype PR #45 → 91901e7 (CI 47281493459, Pages run 47281851909); live-analytics e2e 51/0, live-desk 92/0, live-deal 63/0, sample-scope 69/0 against Pages; after the migration live-feed 50/0, live-media 67/0, live-deal 63/0 against Pages |

## 15. Administration and moderation (P0)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-15.01 | Connect real account administration | Deployed | Real accounts listed/searched with email, type, orgs, status; platform roles admin/moderator granted by admins (never self); sample console never shown to real accounts; Prototype PR #37 → a34bc2c (Pages run 47265562949); migrations 069000/069100/069200 live (20261204040526, 20261204040819, 20261204042405); admin-moderation dbtest 6/6 (DB 70/70); live-admin e2e 38/0 against Pages |
| HC-15.02 | Connect organization management | Deployed | Organizations listed with owners, members, deals, suspended members; member list per org (team changes stay with org owners/admins); Prototype PR #37 → a34bc2c (Pages run 47265562949); migrations 069000/069100/069200 live (20261204040526, 20261204040819, 20261204042405); admin-moderation dbtest 6/6 (DB 70/70); live-admin e2e 38/0 against Pages |
| HC-15.03 | Implement account suspension and reinstatement | Deployed | Suspend (reason required) / reinstate; PostgREST pre-request hook refuses every request of a suspended account except my_account_status; Auth ban blocks sign-in; app banner explains; Prototype PR #37 → a34bc2c (Pages run 47265562949); migrations 069000/069100/069200 live (20261204040526, 20261204040819, 20261204042405); admin-moderation dbtest 6/6 (DB 70/70); live-admin e2e 38/0 against Pages |
| HC-15.04 | Implement content moderation queue | Deployed | Moderation queue grouped per post/comment, most-reported first; Remove / Keep resolve the reports; Prototype PR #37 → a34bc2c (Pages run 47265562949); migrations 069000/069100/069200 live (20261204040526, 20261204040819, 20261204042405); admin-moderation dbtest 6/6 (DB 70/70); live-admin e2e 38/0 against Pages |
| HC-15.05 | Connect user reports | Deployed | Feed reports (Prototype PR #35 → 0a36f47 (Pages run 47257188669); migrations 067000+068000 live; community-feed dbtest 10/10; live-feed e2e 50/0 against Pages) feed the admin queue; open/resolved views; Prototype PR #37 → a34bc2c (Pages run 47265562949); migrations 069000/069100/069200 live (20261204040526, 20261204040819, 20261204042405); admin-moderation dbtest 6/6 (DB 70/70); live-admin e2e 38/0 against Pages |
| HC-15.06 | Implement administrator audit logging | Deployed | audit_events written by every RPC and every admin action (admin.*); admin audit viewer with type filter and paging; Prototype PR #37 → a34bc2c (Pages run 47265562949); migrations 069000/069100/069200 live (20261204040526, 20261204040819, 20261204042405); admin-moderation dbtest 6/6 (DB 70/70); live-admin e2e 38/0 against Pages |
| HC-15.07 | Implement restricted support access | Deployed | Staff see no account by default; the holder grants read-only support access in Settings (1-72 h, reason required, can end it early) or an admin opens it with a justification (1-24 h; the holder is notified with the reason and sees it in Settings); support_account_view returns a read-only summary (no messages, files or payments, no acting as the user), refuses without an active grant, limits admin-opened access to its opener, and audits every grant, view and end (support.*); migration 079000 live as 20261204091956 (MD5 matches); support-access dbtest 2/2 (DB 96/96); Prototype PR #54 → 5973a63 (CI 47307749993, Pages run 47308253978); live files match HEAD; after each migration live-feed 50/0, live-media 67/0, live-deal 78/0 against Pages; after the merge live-support 25/0, live-admin 46/0, live-feed 51/0, live-notify 38/0, live-media 67/0, live-deal 78/0 against Pages; security advisors add only the intended RPCs and an RLS-on/no-policy table |
| HC-15.08 | Implement spam and rate-limit protections | Deployed | Rate-limit triggers on messages (120/h), deals (100/day), invitations (200/day), applications (100/day), team invites (50/day) plus feed/media limits; Prototype PR #37 → a34bc2c (Pages run 47265562949); migrations 069000/069100/069200 live (20261204040526, 20261204040819, 20261204042405); admin-moderation dbtest 6/6 (DB 70/70); live-admin e2e 38/0 against Pages; per-account overrides (B16): admin-only admin_set_limit_override with note, expiry of at most 365 days and audit (migration 077000 live as 20261204090351, MD5 matches); B18 added support_grants (080100, live as 20261204100600) and posts (080200, live as 20261204101628) keys, limit-overrides dbtest (DB 101/101); overrides only on the three named e2e test accounts (24 overrides, 90 days, renewal before Mar 4, 2027 in ops/RUNBOOK.md); Prototype PR #57 → d5e69ae (Pages run 47317318840; no CI path match); live files match HEAD |
| HC-15.09 | Implement abuse escalation procedures | Deployed | Reports carry a category; a severe category (violence, self-harm, child safety, hate) or a 3rd reporter hides the post/comment at once pending review, opens an escalation, notifies every admin and moderator (moderation.escalated) and is audited; the queue lists escalations first with a badge and categories; Keep/Remove resolves them; the feed uses an inline report form instead of a browser prompt; migration 078000 live as 20261204091418 (MD5 matches); abuse-escalation dbtest 2/2 (DB 96/96); Prototype PR #54 → 5973a63 (CI 47307749993, Pages run 47308253978); live files match HEAD; after each migration live-feed 50/0, live-media 67/0, live-deal 78/0 against Pages; after the merge live-support 25/0, live-admin 46/0, live-feed 51/0, live-notify 38/0, live-media 67/0, live-deal 78/0 against Pages; security advisors add only the intended RPCs and an RLS-on/no-policy table |
| HC-15.10 | Connect operational monitoring | Deployed | Admin-only monitoring panel from real data: live health probe (health_check RPC, auth health) plus scheduled health-check.yml runs, Free-plan DB/storage use, activity, signups by day, refusals by kind/function/recent (client-reported via log_client_refusal, 60/h, uuids and emails stripped, pruned after 30 d), rate-limit hits (errcode 54000) and accounts at a limit now, escalations, moderation and support access; admin_monitoring refuses non-admins; migration 080000 live as 20261204094708 (MD5 matches); admin-monitoring dbtest; live-monitor e2e 19/0; Prototype PR #56 → d7ddcd0 (CI 47312991045, Pages run 47313477054); live files match HEAD; after migrations 080000/080100/080200/081000 live-feed 51/0, live-media 67/0, live-deal 78/0 against Pages; live-admin 46/0, live-notify 38/0 against Pages; security advisors add only the intended RPCs and RLS-on/no-policy tables (client_refusals, reminder_refreshes) |

## 16. Pricing and commercial rules (P1)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-16.01 | Preserve free creator registration and applications | In progress | Creator registration and Handshakes are free in code (plans.js); not yet a server-side rule |
| HC-16.02 | Preserve free Digital Handshakes | In progress | Creator registration and Handshakes are free in code (plans.js); not yet a server-side rule |
| HC-16.03 | Enforce first five free business hires server-side | Deployed | Append-only org_hires ledger written by trigger; BEFORE INSERT trigger on agreement_acceptances refuses the acceptance that would execute a 6th new hire (whichever side accepts last); default 5, per-org allowance only by platform admins (audited); Plans page reads the server count; Prototype PR #39 → c59d234 (Pages run 47268856532); migration 070000 live (20261204043316); founding-hires dbtest 3/3 (DB 73/73); live-hires e2e 21/0 against Pages |
| HC-16.04 | Prevent duplicate or manipulated hire counts | Deployed | Hire = first executed agreement per (deal, creator); amendments and repeat acceptances never count; ledger and allowances have no browser grants and are immutable; org row locked against concurrent last-hire races; Prototype PR #39 → c59d234 (Pages run 47268856532); migration 070000 live (20261204043316); founding-hires dbtest 3/3 (DB 73/73); live-hires e2e 21/0 against Pages |
| HC-16.05 | Keep Phase 2 subscriptions clearly unavailable | In progress | Plans page shows Phase 2 tiers as unavailable (plans e2e) |
| HC-16.06 | Document founding-cohort eligibility | Pending |  |
| HC-16.07 | Finalize commercial terms and privacy policies | Pending |  |
| HC-16.08 | Verify no unintended payment or checkout paths | Pending |  |

## 17. UI/UX and accessibility (P1)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-17.01 | Preserve the approved Aqua Splash design system | Deployed | PR #23/#25 (single column, no right rail); layout e2e, responsive-design 171/171, theme 232/0 each milestone; PR #33 → adb143a (Pages run 47248557257); light-only e2e 48/0 against Pages |
| HC-17.02 | Audit typography and spacing consistency | Pending |  |
| HC-17.03 | Audit creator and business navigation | Pending |  |
| HC-17.04 | Verify desktop sidebar behavior | Deployed | PR #23/#25 (single column, no right rail); layout e2e, responsive-design 171/171, theme 232/0 each milestone |
| HC-17.05 | Verify tablet and mobile navigation | Deployed | PR #23/#25 (single column, no right rail); layout e2e, responsive-design 171/171, theme 232/0 each milestone |
| HC-17.06 | Remove unwanted duplicate panels | Deployed | PR #23/#25 (single column, no right rail); layout e2e, responsive-design 171/171, theme 232/0 each milestone |
| HC-17.07 | Audit forms and validation messages | Deployed | Form labels and names pass axe on all audited routes (Prototype PR #47 → 5bd744a (CI 47286274163 incl. axe step, Pages run 47286718606); a11y e2e 58/0, live-notify 38/0, live-profile 44/0, live-analytics 51/0, sample-scope 69/0 against Pages); all 206 server validation messages reviewed (plain language, unchanged); CH_errText maps raw network, session, permission and constraint errors to plain wording; desk errors shown in a role=alert box scrolled into view; Prototype PR #49 → 951b5cd (CI 47292815311, Pages run 47293212450); live-states 26/0 against Pages |
| HC-17.08 | Audit loading, empty and error states | Deployed | Offline after sign-in: feed, notifications, connected deals and the Work Hub desk show a plain-language alert (role=alert, never the raw Failed to fetch) with Try again that recovers; a signed-in account no longer falls back silently to the browser-only desk (unreachable vs signed-out); explicit empty states with a next step; real brand page lists no sample creators; live-states e2e 26/0; brand desk applicants paged 10 briefs at a time and long lists show 20 rows (78 -> 16 requests; desk ready ~0.8 s with 72 briefs); live-desk-paging 17/0 locally; Prototype PR #48 → 4366235 (Pages run 47289532842); live-desk-paging 17/0 against Pages (1.3 s, 16 requests); Prototype PR #49 → 951b5cd (CI 47292815311, Pages run 47293212450); live-states 26/0 against Pages |
| HC-17.09 | Audit charts and table responsiveness | Pending |  |
| HC-17.10 | Audit keyboard navigation and focus states | Deployed | Visible focus ring on every focusable control checked by tabbing (demo feed, deal room, auth, real deal page); [tabindex] elements get the ring; skip link moves focus to the main view without changing the route; the scrollable deal board is keyboard-reachable; axe-core 4.14.1 WCAG 2.0/2.1/2.2 A+AA audit (tests/a11y.e2e.js, also in CI): 8 static pages, 19 demo routes, 4 routes at 390 px, 10 routes each signed in as creator and brand plus one real deal: 0 violations (58/0); before: 46 failing pages; Prototype PR #47 → 5bd744a (CI 47286274163 incl. axe step, Pages run 47286718606); a11y e2e 58/0, live-notify 38/0, live-profile 44/0, live-analytics 51/0, sample-scope 69/0 against Pages |
| HC-17.11 | Audit color contrast and accessibility | Deployed | --muted-teal #397D80 -> #347679 (4.44:1 -> 4.9:1 on cloud white, 4.56:1 on the teal tint; same Aqua Splash hue) fixes buttons, avatars, links and flags; creator-card initials no longer grey on teal (1.52:1); link names match visible text; unread dot role=img; no empty company link; light-only 50/0, theme 232/0; axe-core 4.14.1 WCAG 2.0/2.1/2.2 A+AA audit (tests/a11y.e2e.js, also in CI): 8 static pages, 19 demo routes, 4 routes at 390 px, 10 routes each signed in as creator and brand plus one real deal: 0 violations (58/0); before: 46 failing pages; Prototype PR #47 → 5bd744a (CI 47286274163 incl. axe step, Pages run 47286718606); a11y e2e 58/0, live-notify 38/0, live-profile 44/0, live-analytics 51/0, sample-scope 69/0 against Pages |
| HC-17.12 | Test reduced-motion settings | Deployed | Global prefers-reduced-motion rule (transition/animation none) on every page via tokens.css; checked with reduced motion: no element animates; responsive-design 171/171 under reduced motion; Prototype PR #47 → 5bd744a (CI 47286274163 incl. axe step, Pages run 47286718606); a11y e2e 58/0, live-notify 38/0, live-profile 44/0, live-analytics 51/0, sample-scope 69/0 against Pages |
| HC-17.13 | Verify every button, link and route | Pending |  |

## 18. Testing and quality assurance (P0)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-18.01 | Run authentication test suite | In review | Run green each milestone (latest full local suite in qa-b6/suite2); logs under /workspace/creator-hub-review/qa-* |
| HC-18.02 | Run marketplace test suite | In review | Run green each milestone (latest full local suite in qa-b6/suite2); logs under /workspace/creator-hub-review/qa-* |
| HC-18.03 | Run profile test suite | In review | Run green each milestone (latest full local suite in qa-b6/suite2); logs under /workspace/creator-hub-review/qa-* |
| HC-18.04 | Run plans test suite | In review | Run green each milestone (latest full local suite in qa-b6/suite2); logs under /workspace/creator-hub-review/qa-* |
| HC-18.05 | Run Command Center store tests | In review | Run green each milestone (latest full local suite in qa-b6/suite2); logs under /workspace/creator-hub-review/qa-* |
| HC-18.06 | Run responsive-design tests | In review | Run green each milestone (latest full local suite in qa-b6/suite2); logs under /workspace/creator-hub-review/qa-* |
| HC-18.07 | Run Deal Room end-to-end tests | In review | Run green each milestone (latest full local suite in qa-b6/suite2); logs under /workspace/creator-hub-review/qa-* |
| HC-18.08 | Run Deal Studio tests | In review | Run green each milestone (latest full local suite in qa-b6/suite2); logs under /workspace/creator-hub-review/qa-* |
| HC-18.09 | Run dashboard tests | In review | Run green each milestone (latest full local suite in qa-b6/suite2); logs under /workspace/creator-hub-review/qa-* |
| HC-18.10 | Run reporting tests | In review | Run green each milestone (latest full local suite in qa-b6/suite2); logs under /workspace/creator-hub-review/qa-* |
| HC-18.11 | Test two independent authenticated accounts | In review | Two real accounts + unrelated third account in live-deal, live-desk, live-desk-actions, live-media, live-feed (all green against Pages) |
| HC-18.12 | Test unrelated third-account access denial | In review | Two real accounts + unrelated third account in live-deal, live-desk, live-desk-actions, live-media, live-feed (all green against Pages) |
| HC-18.13 | Test across multiple devices and sessions | In progress | Fresh sign-in/second context checks in live-deal; 390px checks |
| HC-18.14 | Test database failures and network interruptions | Pending |  |
| HC-18.15 | Test concurrent edits and duplicate requests | Pending |  |
| HC-18.16 | Test file upload and authorization failures | In review | live-media (GIF, renamed text, overwrite, third/anon denial) and live-feed (GIF, renamed image) green |
| HC-18.17 | Run security and dependency scans | Pending |  |
| HC-18.18 | Integrate all required tests into release CI | Pending |  |

## 19. Production deployment (P0)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-19.01 | Establish separate development and staging environments | In progress | ops/STAGING.md documents environments and staging setup; blocked: Free plan allows 2 active projects (owner has others) — needs a free slot or Pro |
| HC-19.02 | Configure production Supabase environment | Pending | Owner decision: production project (Pro recommended: daily backups, no pausing); checklist in ops/STAGING.md |
| HC-19.03 | Review and approve database migrations | In progress | Migrations reviewed in ugc-platform PR #13 (open); applied to creator-hub-beta (beta, not production) |
| HC-19.04 | Verify production authentication redirect URLs | Pending | Steps documented in ops/STAGING.md; needs the production/staging domain first |
| HC-19.05 | Configure deployment pipeline | In progress | Frontend: GitHub Pages deploy on merge to main; migrations applied by hand in order, then live-feed/live-media; procedure in ops/RUNBOOK.md; Prototype PR #40 → db54413 (Pages run 47269741573); scheduled health-check run 47269744564 succeeded, 7/7 against live; status e2e 11/0 against Pages; health_check migration live (20261204044359) |
| HC-19.06 | Configure production error monitoring | In progress | Health monitoring: scheduled GitHub Actions check every 6 h (site, Auth, database health_check, Edge Functions; failure emails owner) + public status.html; error monitoring with stack traces needs a Sentry-type account (owner); Prototype PR #40 → db54413 (Pages run 47269741573); scheduled health-check run 47269744564 succeeded, 7/7 against live; status e2e 11/0 against Pages; health_check migration live (20261204044359) |
| HC-19.07 | Configure database backup schedules | In progress | Manual logical backups (ops/backup.sh + ops/restore.sh, restore tested against local Postgres earlier); this workspace cannot reach Postgres (HTTP-only egress), so the backup runs in GitHub Actions: private repo ugc-platform PR #14 (branch ops/db-backup-workflow) adds a daily 08:23 UTC backup job reading the SUPABASE_DB_URL secret (Session pooler), failing loudly if it is missing, checking checksums and row counts, and uploading a private 7-day artifact; dry run against local Postgres OK (57 tables); waiting for the user to save the secret and merge PR #14 before the first run; no restore test in the job yet (needs the full migration set on main) ; Prototype PR #40 → db54413 (Pages run 47269741573); scheduled health-check run 47269744564 succeeded, 7/7 against live; status e2e 11/0 against Pages; health_check migration live (20261204044359) |
| HC-19.08 | Document rollback procedures | Deployed | ops/RUNBOOK.md: frontend revert PR, forward-fix migrations, function redeploy, restore into a new project, emergency switches (incl. disabling the pre-request hook); Prototype PR #40 → db54413 (Pages run 47269741573); scheduled health-check run 47269744564 succeeded, 7/7 against live; status e2e 11/0 against Pages; health_check migration live (20261204044359) |
| HC-19.09 | Verify deployed commit against approved SHA | Deployed | Every PR: changed files served by Pages compared byte-for-byte with main after the Pages run; procedure in ops/RUNBOOK.md; Prototype PR #40 → db54413 (Pages run 47269741573); scheduled health-check run 47269744564 succeeded, 7/7 against live; status e2e 11/0 against Pages; health_check migration live (20261204044359) |
| HC-19.10 | Run production smoke tests | Deployed | ops/health-check.mjs (7 checks) scheduled every 6 h + status.html (status e2e 11/0 against the real project) + live e2e suites against Pages; Prototype PR #40 → db54413 (Pages run 47269741573); scheduled health-check run 47269744564 succeeded, 7/7 against live; status e2e 11/0 against Pages; health_check migration live (20261204044359) |
| HC-19.11 | Configure custom domain and HTTPS | Pending | Needs a domain the owner buys; Pages custom domain + HTTPS are free (ops/README.md) |
| HC-19.12 | Remove or isolate fictional demo data | In progress | Sample data isolated from real accounts (sample-scope 69/0; real feed has no samples) |

## 20. Customer validation and launch (P1)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-20.01 | Recruit an initial creator testing cohort | Pending |  |
| HC-20.02 | Recruit initial business testing partners | Pending |  |
| HC-20.03 | Conduct creator onboarding usability tests | Pending |  |
| HC-20.04 | Conduct business hiring usability tests | Pending |  |
| HC-20.05 | Complete one real end-to-end collaboration | Pending |  |
| HC-20.06 | Verify real creator payment confirmation | Pending |  |
| HC-20.07 | Collect structured customer feedback | Pending |  |
| HC-20.08 | Resolve launch-blocking customer issues | Pending |  |
| HC-20.09 | Prepare help center and onboarding guides | Pending |  |
| HC-20.10 | Prepare launch marketing and distribution | Pending |  |
| HC-20.11 | Obtain final founder approval | Pending |  |
| HC-20.12 | Release the production platform | Pending |  |

## 21. Phase 2 — monetization and scaling (P2)

| ID | Item | Status | Evidence |
|---|---|---|---|
| HC-21.01 | Finalize Creator Premium subscription features | Pending |  |
| HC-21.02 | Finalize Business and Agency subscription features | Pending |  |
| HC-21.03 | Implement subscription billing after approval | Pending |  |
| HC-21.04 | Implement server-side paid entitlements | Pending |  |
| HC-21.05 | Implement subscription cancellation and renewal | Pending |  |
| HC-21.06 | Implement customer acquisition analytics | Pending |  |
| HC-21.07 | Develop referral and partnership programs | Pending |  |
| HC-21.08 | Optimize marketplace matching | Pending |  |
| HC-21.09 | Conduct database load and scalability tests | Pending |  |
| HC-21.10 | Evaluate native mobile applications | Pending |  |

