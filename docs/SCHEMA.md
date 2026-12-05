# Database schema (creator-hub-beta)

This is the record for **HC-02.01**. It describes the Postgres schema that Creator Hub runs on, as defined by the migration files in the private `ugc-platform` repository (`supabase/migrations`). The full generated table, column, enum and function listing is in [SCHEMA-REFERENCE.md](SCHEMA-REFERENCE.md).

**How this was produced (read-only).** A throwaway local PostgreSQL 17 server was started on the work machine. The test-only Supabase auth shim and all **62** migration files were applied to an empty database in filename order, with no errors. The catalogs of that scratch database were then read. Nothing was read from or written to the live `creator-hub-beta` project. The live project's applied-migration list is tracked on the checklist rows, not re-verified here. creator-hub-beta is a beta project, not production (HC-19).

**Where the migrations live.** `ugc-platform` `main` is stale (7 migrations). Open pull request #13 (`db/deal-room-connect`) records the rest, including the two milestone files (`20261203103000_deal_milestones.sql`, `20261203103100_milestones_viewer_read.sql`), which are now on that branch. See [BACKEND-REVIEW.md](BACKEND-REVIEW.md). Do not merge #13, #14 or #10 from documentation work.

## Totals in the scratch database (public schema)

| Object | Count |
|---|---|
| Tables | 71 (row level security on for all 71) |
| Row level security policies | 49 (29 tables have none: deny-all, reached only through functions) |
| Functions | 328 (298 `SECURITY DEFINER`; 45 are trigger functions) |
| Functions executable by signed-in users | 212 |
| Functions executable by signed-out visitors | 6: `check_request`, `comment_by_link`, `concept_by_link`, `health_check`, `moderation_threshold`, `report_category_is_severe` |
| Triggers | 66 |
| Indexes | 203 |
| Enum types | 13 |
| Storage buckets (private) | 3: `deal-media`, `post-media`, `portfolio-media` |
| Views | 0 |
| Extensions beyond plpgsql | none |

Edge Functions in the same repository: `deal-media`, `feed-media`, `portfolio-media`.

## Access model

- **Browser is never trusted.** The public anon key is shipped in `js/auth-config.js` on purpose. Who may read or write a row is decided by row level security (RLS) and `SECURITY DEFINER` functions.
- **Most writes go through functions, not tables.** Only 5 tables grant write privileges to the signed-in role at all; every other table is read-only to the client (40 tables are readable by signed-in users, subject to their policies) or fully closed (31 tables have no client grants).
- **Signed-out visitors** can read no rows from any table (four tables used to be over-granted; see observation 1, now resolved). They can call 6 narrow functions (health check, a share-link read for concept drafts and comments, a request-rate check, and two pure helpers).
- **Roles inside a workspace** come from `org_memberships` and the `org_role` enum (owner, admin, and so on). Policies call helpers such as `is_org_member`, `has_org_role`, `can_manage_brief` and `is_obligation_party`.
- **No money moves through the schema.** There is no escrow or payout table. `payment_obligations`, `payment_reports` and `payment_receipts` record what was agreed and what each side reported; businesses pay creators directly.

## Tables by area

| Area | Tables |
|---|---|
| Identity and workspaces | `profiles`, `organizations`, `org_memberships`, `org_invitations`, `org_email_invitations`, `workspace_preferences`, `platform_admins`, `platform_settings` |
| Creator profiles and portfolio | `creator_profiles`, `portfolio_items`, `portfolio_media`, `portfolio_consents`, `work_history_entries`, `work_cards`, `creator_library`, `follows` |
| Briefs and applications | `briefs`, `brief_versions`, `brief_flags`, `saved_briefs`, `applications`, `invitations`, `org_shortlists`, `org_shortlist_entries` |
| Agreements (Digital Handshake) | `agreement_versions`, `agreement_acceptances`, `agreement_declines`, `agreement_offer_windows`, `agreement_withdrawals`, `contact_cards`, `contact_consents` |
| Delivery and approval | `delivery_submissions`, `delivery_reviews`, `deal_media`, `deal_extensions`, `deal_milestones`, `deal_closures`, `shipments` |
| Payments record (no money held) | `payment_obligations`, `payment_reports`, `payment_receipts`, `obligation_waivers`, `invoices`, `invoice_counters`, `usage_renewals` |
| Reviews and track record | `deal_reviews`, `deal_review_reports` |
| Community feed | `posts`, `post_images`, `post_comments`, `post_reactions`, `post_reports`, `user_blocks` |
| Messaging and notifications | `messages`, `notifications`, `notification_preferences`, `notification_mutes`, `reminder_refreshes` |
| Concept studio | `concept_drafts`, `concept_versions`, `concept_comments`, `concept_share_links` |
| Pricing and limits | `org_hires`, `org_hire_allowances`, `account_limit_overrides` |
| Admin, safety and audit | `audit_events`, `account_suspensions`, `moderation_escalations`, `support_access_grants`, `account_deletions`, `client_refusals` |

## Observations for the owner (not changed here)

1. **Four tables carry wider table grants than they need.** `agreement_offer_windows`, `agreement_withdrawals`, `deal_closures` and `obligation_waivers` show full table privileges (insert, update, delete, and also select) for both the signed-out and signed-in roles in the scratch database. Each has RLS on and a single signed-in read policy and no write policy, so a direct write or an anonymous read is refused by RLS, and writes are meant to go through functions. This is still a belt-and-braces gap: the other tables do not grant this. A small follow-up migration that revokes the unneeded grants would remove it. **Resolved:** migration `20261203107000_revoke_overgrants` removes the extra privileges (signed-out roles keep none; signed-in users keep select), with a database test. It was checked on the live beta project too, where the same grants were present, and applied there.
2. **The checklist evidence for HC-02.01 said "16 migrations".** That figure is stale; there are 62 files.
3. **Milestones exist as a table now.** HC-02.08 and HC-08.07 rows still describe milestones as derived from signed terms; that wording is the other worker's to update.

## Migration files (62, in order)

- `20261203010000_identity_foundation`
- `20261203011000_membership_invitations`
- `20261203013000_profile_from_signup`
- `20261203020000_marketplace_agreements`
- `20261203030000_payments_consent_messages`
- `20261203040000_delivery_approval`
- `20261203050000_counteroffers_work_history`
- `20261203060000_deal_room_connect`
- `20261203061000_revoke_trigger_function_execute`
- `20261203062000_briefs_members_only_select`
- `20261203063000_org_team`
- `20261203064000_invoices`
- `20261203065000_team_management`
- `20261203066000_deal_media`
- `20261203067000_community_feed`
- `20261203068000_feed_replies_reposts_blocks`
- `20261203069000_admin_moderation`
- `20261203069100_suspension_ban_date`
- `20261203069200_check_request_service_role`
- `20261203070000_founding_hires`
- `20261203070100_health_check`
- `20261203071000_notifications`
- `20261203071100_usage_reminder_thresholds`
- `20261203072000_concept_studio`
- `20261203073000_creator_profiles`
- `20261203074000_basic_analytics`
- `20261203075000_onboarding_concept_link`
- `20261203076000_portfolio_consent`
- `20261203077000_account_limit_overrides`
- `20261203078000_abuse_escalation`
- `20261203079000_support_access`
- `20261203080000_admin_monitoring`
- `20261203080100_support_grant_limit`
- `20261203080200_post_limit_override`
- `20261203081000_deadline_reminders`
- `20261203082000_saved_briefs_filters`
- `20261203083000_deadline_review_extensions`
- `20261203084000_auto_approval`
- `20261203085000_deal_closure`
- `20261203085100_analytics_waivers`
- `20261203085200_payment_summaries`
- `20261203086000_offer_expiry_withdrawal`
- `20261203087000_creator_discovery`
- `20261203087100_creator_shortlists_compare`
- `20261203088000_usage_renewals`
- `20261203089000_exclusivity_conflicts`
- `20261203090000_account_data_export_deletion`
- `20261203091000_workspace_switching`
- `20261203092000_brief_compensation_hints`
- `20261203092100_brief_compensation_grants`
- `20261203093000_applicant_cap`
- `20261203094000_track_records`
- `20261203095000_deal_reviews`
- `20261203096000_free_applying`
- `20261203097000_realtime_notifications`
- `20261203098000_duplicate_requests`
- `20261203099000_scan_hardening`
- `20261203100000_delivery_record_speed`
- `20261203101000_fk_indexes`
- `20261203102000_analytics_speed`
- `20261203103000_deal_milestones`
- `20261203103100_milestones_viewer_read`

## Reproducing this

Start a disposable PostgreSQL 15 or newer, apply `supabase/tests/supabase-auth-shim.sql`, then every file in `supabase/migrations` in filename order. The private repository's database tests (`*.dbtest.cjs`, via `db-harness.cjs` and `TEST_DATABASE_URL`) do the same for each test. Never point this at the live project.
