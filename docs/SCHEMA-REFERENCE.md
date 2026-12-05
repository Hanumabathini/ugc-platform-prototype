# Schema reference (generated)

Generated from a scratch local PostgreSQL 17 database built from the 62 migration files in the `ugc-platform` repository (applied in order on top of the test-only Supabase auth shim `supabase/tests/supabase-auth-shim.sql`). Nothing was read from or written to the live `creator-hub-beta` project. Overview and findings: [SCHEMA.md](SCHEMA.md).

## Tables (71)

### `account_deletions`

RLS on, 0 policies. Primary key: `(user_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `user_id` | uuid | no |  |
| `account_type` | account_type | no |  |
| `deleted_at` | timestamp with time zone | no | `now()` |
| `summary` | jsonb | no | `'{}'::jsonb` |

### `account_limit_overrides`

RLS on, 0 policies. Primary key: `(user_id, limit_key)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `user_id` | uuid | no |  |
| `limit_key` | text | no |  |
| `max_count` | integer | no |  |
| `note` | text | no |  |
| `set_by` | uuid | yes |  |
| `set_at` | timestamp with time zone | no | `now()` |
| `expires_at` | timestamp with time zone | no |  |

Foreign keys:

- `FOREIGN KEY (set_by) REFERENCES profiles(id)`
- `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `account_suspensions`

RLS on, 0 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `user_id` | uuid | no |  |
| `reason` | text | no |  |
| `suspended_by` | uuid | yes |  |
| `suspended_at` | timestamp with time zone | no | `now()` |
| `lifted_at` | timestamp with time zone | yes |  |
| `lifted_by` | uuid | yes |  |
| `lift_note` | text | yes |  |

Foreign keys:

- `FOREIGN KEY (lifted_by) REFERENCES profiles(id)`
- `FOREIGN KEY (suspended_by) REFERENCES profiles(id)`
- `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `agreement_acceptances`

RLS on, 1 policy. Primary key: `(agreement_id, party)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `agreement_id` | uuid | no |  |
| `party` | agreement_party | no |  |
| `accepted_by` | uuid | no |  |
| `terms_hash` | text | no |  |
| `accepted_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (accepted_by) REFERENCES profiles(id)`
- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`

### `agreement_declines`

RLS on, 1 policy. Primary key: `(agreement_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `agreement_id` | uuid | no |  |
| `party` | agreement_party | no |  |
| `declined_by` | uuid | no |  |
| `reason` | text | no | `''::text` |
| `terms_hash` | text | no |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`
- `FOREIGN KEY (declined_by) REFERENCES profiles(id)`

### `agreement_offer_windows`

RLS on, 1 policy. Primary key: `(agreement_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `agreement_id` | uuid | no |  |
| `valid_days` | integer | no |  |
| `expires_on` | date | no |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`

### `agreement_versions`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `org_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `version` | integer | no |  |
| `amount_minor` | bigint | no |  |
| `currency` | character(3) | no |  |
| `deposit_minor` | bigint | no | `0` |
| `deposit_due_date` | date | yes |  |
| `payment_due_days` | integer | no |  |
| `deliverables` | text | no |  |
| `production_deadline` | date | no |  |
| `revision_allowance` | integer | no |  |
| `extra_revision_fee_minor` | bigint | no | `0` |
| `usage` | usage_scope | no |  |
| `paid_usage_days` | integer | yes |  |
| `whitelisting` | permission_choice | no |  |
| `exclusivity` | text | no | `''::text` |
| `ai_and_likeness` | permission_choice | no |  |
| `cancellation_terms` | text | no |  |
| `dispute_procedure` | text | no |  |
| `terms_hash` | text | no |  |
| `proposed_by` | uuid | no |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `review_days` | integer | yes |  |
| `category` | text | yes |  |
| `exclusivity_days` | integer | yes |  |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`
- `FOREIGN KEY (proposed_by) REFERENCES profiles(id)`

### `agreement_withdrawals`

RLS on, 1 policy. Primary key: `(agreement_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `agreement_id` | uuid | no |  |
| `party` | agreement_party | no |  |
| `withdrawn_by` | uuid | no |  |
| `reason` | text | no | `''::text` |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`
- `FOREIGN KEY (withdrawn_by) REFERENCES profiles(id) ON DELETE CASCADE`

### `applications`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `brief_version` | integer | no |  |
| `note` | text | no | `''::text` |
| `status` | application_status | no | `'applied'::application_status` |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (brief_id, brief_version) REFERENCES brief_versions(brief_id, version)`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `audit_events`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | bigint | no |  |
| `occurred_at` | timestamp with time zone | no | `now()` |
| `actor_id` | uuid | yes |  |
| `org_id` | uuid | yes |  |
| `action` | text | no |  |
| `subject_id` | uuid | yes |  |
| `details` | jsonb | no | `'{}'::jsonb` |

### `brief_flags`

RLS on, 0 policies. Primary key: `(brief_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `brief_id` | uuid | no |  |
| `reason` | text | no |  |
| `flagged_by` | uuid | yes |  |
| `flagged_at` | timestamp with time zone | no | `now()` |
| `cleared_at` | timestamp with time zone | yes |  |
| `cleared_by` | uuid | yes |  |
| `clear_note` | text | yes |  |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (cleared_by) REFERENCES profiles(id)`
- `FOREIGN KEY (flagged_by) REFERENCES profiles(id)`

### `brief_versions`

RLS on, 1 policy. Primary key: `(brief_id, version)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `brief_id` | uuid | no |  |
| `version` | integer | no |  |
| `title` | text | no |  |
| `description` | text | no | `''::text` |
| `budget_minor` | bigint | no |  |
| `currency` | character(3) | no |  |
| `deadline` | date | no |  |
| `deadline_time_zone` | text | no | `'UTC'::text` |
| `usage` | usage_scope | no |  |
| `paid_usage_days` | integer | yes |  |
| `deliverable_count` | integer | no | `1` |
| `revision_allowance` | integer | no | `1` |
| `platforms` | text | no | `''::text` |
| `created_by` | uuid | no |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `compensation` | text | no | `'paid'::text` |
| `product_details` | text | no | `''::text` |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES profiles(id)`

### `briefs`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `org_id` | uuid | no |  |
| `status` | brief_status | no | `'draft'::brief_status` |
| `current_version` | integer | no | `1` |
| `created_by` | uuid | no |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `updated_at` | timestamp with time zone | no | `now()` |
| `applicant_cap` | integer | yes |  |

Foreign keys:

- `FOREIGN KEY (created_by) REFERENCES profiles(id)`
- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`

### `client_refusals`

RLS on, 0 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | bigint | no |  |
| `user_id` | uuid | no |  |
| `fn` | text | no |  |
| `code` | text | no | `''::text` |
| `kind` | text | no |  |
| `message` | text | no | `''::text` |
| `route` | text | no | `''::text` |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `concept_comments`

RLS on, 0 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `version_id` | uuid | no |  |
| `author_id` | uuid | yes |  |
| `guest_name` | text | yes |  |
| `link_id` | uuid | yes |  |
| `field` | text | no | `'general'::text` |
| `body` | text | no |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE SET NULL`
- `FOREIGN KEY (link_id) REFERENCES concept_share_links(id) ON DELETE SET NULL`
- `FOREIGN KEY (version_id) REFERENCES concept_versions(id) ON DELETE CASCADE`

### `concept_drafts`

RLS on, 0 policies. Primary key: `(brief_id, creator_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `body` | jsonb | no |  |
| `updated_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES auth.users(id) ON DELETE CASCADE`

### `concept_share_links`

RLS on, 0 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `version_id` | uuid | no |  |
| `token_hash` | text | no |  |
| `mode` | text | no |  |
| `created_by` | uuid | no |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `expires_at` | timestamp with time zone | no |  |
| `revoked_at` | timestamp with time zone | yes |  |

Foreign keys:

- `FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE CASCADE`
- `FOREIGN KEY (version_id) REFERENCES concept_versions(id) ON DELETE CASCADE`

### `concept_versions`

RLS on, 0 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `version` | integer | no |  |
| `label` | text | no | `''::text` |
| `body` | jsonb | no |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `shared_at` | timestamp with time zone | yes |  |
| `status` | text | no | `'private'::text` |
| `decided_by` | uuid | yes |  |
| `decided_at` | timestamp with time zone | yes |  |
| `feedback` | text | no | `''::text` |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES auth.users(id) ON DELETE CASCADE`
- `FOREIGN KEY (decided_by) REFERENCES auth.users(id)`

### `contact_cards`

RLS on, 3 policies. Primary key: `(user_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `user_id` | uuid | no |  |
| `email` | text | no | `''::text` |
| `phone` | text | no | `''::text` |
| `handle` | text | no | `''::text` |
| `updated_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `contact_consents`

RLS on, 1 policy. Primary key: `(agreement_id, party)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `agreement_id` | uuid | no |  |
| `party` | agreement_party | no |  |
| `consented_by` | uuid | no |  |
| `consented_at` | timestamp with time zone | no | `now()` |
| `withdrawn_at` | timestamp with time zone | yes |  |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`
- `FOREIGN KEY (consented_by) REFERENCES profiles(id)`

### `creator_library`

RLS on, 0 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `creator_id` | uuid | no |  |
| `kind` | text | no |  |
| `name` | text | no | `''::text` |
| `body` | jsonb | no |  |
| `tags` | text | no | `''::text` |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (creator_id) REFERENCES auth.users(id) ON DELETE CASCADE`

### `creator_profiles`

RLS on, 0 policies. Primary key: `(user_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `user_id` | uuid | no |  |
| `pronouns` | text | no | `''::text` |
| `niches` | text[] | no | `'{}'::text[]` |
| `skills` | text[] | no | `'{}'::text[]` |
| `formats` | text[] | no | `'{}'::text[]` |
| `services` | text[] | no | `'{}'::text[]` |
| `languages` | text[] | no | `'{}'::text[]` |
| `rate_usd` | integer | yes |  |
| `turnaround_days` | integer | yes |  |
| `usage_windows` | text[] | no | `'{}'::text[]` |
| `open_to_deals` | boolean | no | `true` |
| `availability` | text | no | `'available'::text` |
| `available_from` | date | yes |  |
| `weekly_capacity` | integer | yes |  |
| `availability_note` | text | no | `''::text` |
| `experience` | jsonb | no | `'[]'::jsonb` |
| `partners` | jsonb | no | `'[]'::jsonb` |
| `created_at` | timestamp with time zone | no | `now()` |
| `updated_at` | timestamp with time zone | no | `now()` |
| `onboarded_at` | timestamp with time zone | yes |  |

Foreign keys:

- `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `deal_closures`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `agreement_id` | uuid | no |  |
| `kind` | text | no |  |
| `reason` | text | no | `''::text` |
| `still_owed_minor` | bigint | yes |  |
| `remaining_minor` | bigint | yes |  |
| `currency` | character(3) | yes |  |
| `requested_by` | uuid | no |  |
| `requested_side` | text | no |  |
| `status` | text | no | `'pending'::text` |
| `decided_by` | uuid | yes |  |
| `decided_at` | timestamp with time zone | yes |  |
| `decision_note` | text | no | `''::text` |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`
- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (decided_by) REFERENCES profiles(id) ON DELETE SET NULL`
- `FOREIGN KEY (requested_by) REFERENCES profiles(id) ON DELETE CASCADE`

### `deal_extensions`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `agreement_id` | uuid | no |  |
| `kind` | text | no |  |
| `submission_id` | uuid | yes |  |
| `from_date` | date | no |  |
| `to_date` | date | no |  |
| `reason` | text | no | `''::text` |
| `requested_by` | uuid | no |  |
| `requested_side` | text | no |  |
| `status` | text | no | `'pending'::text` |
| `decided_by` | uuid | yes |  |
| `decided_at` | timestamp with time zone | yes |  |
| `decision_note` | text | no | `''::text` |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`
- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (decided_by) REFERENCES profiles(id)`
- `FOREIGN KEY (requested_by) REFERENCES profiles(id)`
- `FOREIGN KEY (submission_id) REFERENCES delivery_submissions(id) ON DELETE CASCADE`

### `deal_media`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `org_id` | uuid | no |  |
| `agreement_id` | uuid | no |  |
| `uploader_id` | uuid | no |  |
| `object_path` | text | no |  |
| `display_name` | text | no |  |
| `mime_type` | text | no |  |
| `byte_size` | bigint | no |  |
| `state` | text | no | `'pending'::text` |
| `sha256` | text | yes |  |
| `reject_reason` | text | no | `''::text` |
| `created_at` | timestamp with time zone | no | `now()` |
| `checked_at` | timestamp with time zone | yes |  |
| `deleted_at` | timestamp with time zone | yes |  |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`
- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`
- `FOREIGN KEY (uploader_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `deal_milestones`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `title` | text | no |  |
| `note` | text | no | `''::text` |
| `due_date` | date | no |  |
| `created_by` | uuid | no |  |
| `created_side` | text | no |  |
| `done_at` | timestamp with time zone | yes |  |
| `done_by` | uuid | yes |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `updated_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (created_by) REFERENCES profiles(id)`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (done_by) REFERENCES profiles(id)`

### `deal_review_reports`

RLS on, 0 policies. Primary key: `(review_id, reporter_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `review_id` | uuid | no |  |
| `reporter_id` | uuid | no |  |
| `reason` | text | no |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `resolved_at` | timestamp with time zone | yes |  |

Foreign keys:

- `FOREIGN KEY (reporter_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (review_id) REFERENCES deal_reviews(id) ON DELETE CASCADE`

### `deal_reviews`

RLS on, 0 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `org_id` | uuid | no |  |
| `reviewer_side` | text | no |  |
| `reviewer_id` | uuid | yes |  |
| `rating` | integer | no |  |
| `comment` | text | no | `''::text` |
| `created_at` | timestamp with time zone | no | `now()` |
| `hidden_at` | timestamp with time zone | yes |  |
| `hidden_by` | uuid | yes |  |
| `hidden_reason` | text | yes |  |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (hidden_by) REFERENCES profiles(id) ON DELETE SET NULL`
- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`
- `FOREIGN KEY (reviewer_id) REFERENCES profiles(id) ON DELETE SET NULL`

### `delivery_reviews`

RLS on, 1 policy. Primary key: `(submission_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `submission_id` | uuid | no |  |
| `decision` | review_decision | no |  |
| `feedback` | text | no | `''::text` |
| `reviewed_by` | uuid | yes |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `auto_approved` | boolean | no | `false` |

Foreign keys:

- `FOREIGN KEY (reviewed_by) REFERENCES profiles(id)`
- `FOREIGN KEY (submission_id) REFERENCES delivery_submissions(id) ON DELETE CASCADE`

### `delivery_submissions`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `round` | integer | no |  |
| `agreement_id` | uuid | no |  |
| `note` | text | no | `''::text` |
| `content_url` | text | yes |  |
| `asset_ids` | uuid[] | no | `'{}'::uuid[]` |
| `created_at` | timestamp with time zone | no | `now()` |
| `concept_version_id` | uuid | yes |  |
| `concept_version` | integer | yes |  |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`
- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (concept_version_id) REFERENCES concept_versions(id) ON DELETE SET NULL`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `follows`

RLS on, 1 policy. Primary key: `(follower_id, followee_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `follower_id` | uuid | no |  |
| `followee_id` | uuid | no |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (followee_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (follower_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `invitations`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `brief_version` | integer | no |  |
| `status` | invitation_status | no | `'pending'::invitation_status` |
| `invited_by` | uuid | no |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `responded_at` | timestamp with time zone | yes |  |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (brief_id, brief_version) REFERENCES brief_versions(brief_id, version)`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (invited_by) REFERENCES profiles(id)`

### `invoice_counters`

RLS on, 0 policies. Primary key: `(creator_id, year)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `creator_id` | uuid | no |  |
| `year` | integer | no |  |
| `last_seq` | integer | no |  |

Foreign keys:

- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `invoices`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `number` | text | no |  |
| `creator_id` | uuid | no |  |
| `org_id` | uuid | no |  |
| `agreement_id` | uuid | no |  |
| `obligation_id` | uuid | yes |  |
| `kind` | obligation_kind | no |  |
| `amount_minor` | bigint | no |  |
| `currency` | character(3) | no |  |
| `due_date` | date | no |  |
| `issued_at` | timestamp with time zone | no | `now()` |
| `agreement_version` | integer | no |  |
| `brief_title` | text | no |  |
| `creator_name` | text | no |  |
| `org_name` | text | no |  |
| `deliverables` | text | no |  |
| `usage_summary` | text | no |  |
| `payment_instructions` | text | no | `''::text` |

Foreign keys:

- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (obligation_id) REFERENCES payment_obligations(id) ON DELETE SET NULL`
- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`

### `messages`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `sender_id` | uuid | no |  |
| `body` | text | no |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (sender_id) REFERENCES profiles(id)`

### `moderation_escalations`

RLS on, 0 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `post_id` | uuid | no |  |
| `comment_id` | uuid | yes |  |
| `trigger` | text | no |  |
| `category` | text | no |  |
| `reporters` | integer | no | `1` |
| `created_at` | timestamp with time zone | no | `now()` |
| `updated_at` | timestamp with time zone | no | `now()` |
| `resolved_at` | timestamp with time zone | yes |  |
| `resolved_by` | uuid | yes |  |
| `resolution` | text | yes |  |

Foreign keys:

- `FOREIGN KEY (comment_id) REFERENCES post_comments(id) ON DELETE CASCADE`
- `FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE`
- `FOREIGN KEY (resolved_by) REFERENCES profiles(id)`

### `notification_mutes`

RLS on, 0 policies. Primary key: `(user_id, brief_id, creator_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `user_id` | uuid | no |  |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

### `notification_preferences`

RLS on, 0 policies. Primary key: `(user_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `user_id` | uuid | no |  |
| `disabled_categories` | text[] | no | `'{}'::text[]` |
| `email_opt_in` | boolean | no | `false` |
| `updated_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

### `notifications`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `user_id` | uuid | no |  |
| `category` | text | no |  |
| `kind` | text | no |  |
| `title` | text | no |  |
| `body` | text | no | `''::text` |
| `brief_id` | uuid | yes |  |
| `creator_id` | uuid | yes |  |
| `post_id` | uuid | yes |  |
| `repeat_count` | integer | no | `1` |
| `dedupe_key` | text | yes |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `read_at` | timestamp with time zone | yes |  |

Foreign keys:

- `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

### `obligation_waivers`

RLS on, 1 policy. Primary key: `(obligation_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `obligation_id` | uuid | no |  |
| `closure_id` | uuid | no |  |
| `waived_minor` | bigint | no |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (closure_id) REFERENCES deal_closures(id) ON DELETE CASCADE`
- `FOREIGN KEY (obligation_id) REFERENCES payment_obligations(id) ON DELETE CASCADE`

### `org_email_invitations`

RLS on, 0 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `org_id` | uuid | no |  |
| `email` | text | no |  |
| `role` | org_role | no |  |
| `invited_by` | uuid | no |  |
| `status` | org_invitation_status | no | `'pending'::org_invitation_status` |
| `created_at` | timestamp with time zone | no | `now()` |
| `responded_at` | timestamp with time zone | yes |  |
| `responded_by` | uuid | yes |  |

Foreign keys:

- `FOREIGN KEY (invited_by) REFERENCES profiles(id)`
- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`
- `FOREIGN KEY (responded_by) REFERENCES profiles(id)`

### `org_hire_allowances`

RLS on, 0 policies. Primary key: `(org_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `org_id` | uuid | no |  |
| `free_hires` | integer | no |  |
| `note` | text | no |  |
| `set_by` | uuid | yes |  |
| `set_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`
- `FOREIGN KEY (set_by) REFERENCES profiles(id)`

### `org_hires`

RLS on, 0 policies. Primary key: `(brief_id, creator_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `org_id` | uuid | no |  |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `agreement_id` | uuid | no |  |
| `hired_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`
- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`

### `org_invitations`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `org_id` | uuid | no |  |
| `invitee_id` | uuid | no |  |
| `role` | org_role | no |  |
| `invited_by` | uuid | no |  |
| `status` | org_invitation_status | no | `'pending'::org_invitation_status` |
| `created_at` | timestamp with time zone | no | `now()` |
| `responded_at` | timestamp with time zone | yes |  |

Foreign keys:

- `FOREIGN KEY (invited_by) REFERENCES profiles(id)`
- `FOREIGN KEY (invitee_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`

### `org_memberships`

RLS on, 3 policies. Primary key: `(org_id, user_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `org_id` | uuid | no |  |
| `user_id` | uuid | no |  |
| `role` | org_role | no |  |
| `added_by` | uuid | yes |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (added_by) REFERENCES profiles(id)`
- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`
- `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `org_shortlist_entries`

RLS on, 1 policy. Primary key: `(shortlist_id, creator_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `shortlist_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `note` | text | no | `''::text` |
| `added_by` | uuid | yes |  |
| `added_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (added_by) REFERENCES profiles(id) ON DELETE SET NULL`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (shortlist_id) REFERENCES org_shortlists(id) ON DELETE CASCADE`

### `org_shortlists`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `org_id` | uuid | no |  |
| `name` | text | no |  |
| `created_by` | uuid | yes |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL`
- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`

### `organizations`

RLS on, 2 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `kind` | organization_kind | no |  |
| `name` | text | no |  |
| `created_by` | uuid | no |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `updated_at` | timestamp with time zone | no | `now()` |
| `website` | text | yes |  |

Foreign keys:

- `FOREIGN KEY (created_by) REFERENCES profiles(id)`

### `payment_obligations`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `agreement_id` | uuid | no |  |
| `org_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `kind` | obligation_kind | no |  |
| `amount_minor` | bigint | no |  |
| `currency` | character(3) | no |  |
| `due_date` | date | no |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`

### `payment_receipts`

RLS on, 1 policy. Primary key: `(report_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `report_id` | uuid | no |  |
| `status` | receipt_status | no |  |
| `note` | text | no | `''::text` |
| `responded_by` | uuid | no |  |
| `responded_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (report_id) REFERENCES payment_reports(id) ON DELETE CASCADE`
- `FOREIGN KEY (responded_by) REFERENCES profiles(id)`

### `payment_reports`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `obligation_id` | uuid | no |  |
| `amount_minor` | bigint | no |  |
| `paid_on` | date | no |  |
| `method` | text | no |  |
| `reference` | text | no | `''::text` |
| `reported_by` | uuid | no |  |
| `reported_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (obligation_id) REFERENCES payment_obligations(id) ON DELETE CASCADE`
- `FOREIGN KEY (reported_by) REFERENCES profiles(id)`

### `platform_admins`

RLS on, 0 policies. Primary key: `(user_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `user_id` | uuid | no |  |
| `role` | text | no |  |
| `granted_by` | uuid | yes |  |
| `granted_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (granted_by) REFERENCES profiles(id)`
- `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `platform_settings`

RLS on, 0 policies. Primary key: `(key)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `key` | text | no |  |
| `value` | bigint | no |  |
| `updated_by` | uuid | yes |  |
| `updated_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (updated_by) REFERENCES profiles(id)`

### `portfolio_consents`

RLS on, 0 policies. Primary key: `(brief_id, creator_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `status` | text | no | `'pending'::text` |
| `requests` | integer | no | `1` |
| `requested_at` | timestamp with time zone | no | `now()` |
| `decided_at` | timestamp with time zone | yes |  |
| `decided_by` | uuid | yes |  |
| `note` | text | no | `''::text` |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (decided_by) REFERENCES auth.users(id) ON DELETE SET NULL`

### `portfolio_items`

RLS on, 0 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `creator_id` | uuid | no |  |
| `position` | integer | no |  |
| `title` | text | no |  |
| `kind` | text | no | `''::text` |
| `brand` | text | no | `''::text` |
| `format` | text | no | `''::text` |
| `link` | text | no | `''::text` |
| `result` | text | no | `''::text` |
| `media_id` | uuid | yes |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `brief_id` | uuid | yes |  |
| `permission_attested` | boolean | no | `false` |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE SET NULL`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (media_id) REFERENCES portfolio_media(id) ON DELETE SET NULL`

### `portfolio_media`

RLS on, 0 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `owner_id` | uuid | no |  |
| `object_path` | text | no |  |
| `display_name` | text | no |  |
| `mime_type` | text | no |  |
| `byte_size` | bigint | no |  |
| `state` | text | no | `'pending'::text` |
| `sha256` | text | yes |  |
| `reject_reason` | text | yes |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `checked_at` | timestamp with time zone | yes |  |
| `deleted_at` | timestamp with time zone | yes |  |

Foreign keys:

- `FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `post_comments`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `post_id` | uuid | no |  |
| `author_id` | uuid | no |  |
| `body` | text | no |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `edited_at` | timestamp with time zone | yes |  |
| `deleted_at` | timestamp with time zone | yes |  |
| `hidden_at` | timestamp with time zone | yes |  |
| `parent_id` | uuid | yes |  |

Foreign keys:

- `FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (parent_id) REFERENCES post_comments(id) ON DELETE CASCADE`
- `FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE`

### `post_images`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `owner_id` | uuid | no |  |
| `object_path` | text | no |  |
| `display_name` | text | no |  |
| `mime_type` | text | no |  |
| `byte_size` | bigint | no |  |
| `state` | text | no | `'pending'::text` |
| `sha256` | text | yes |  |
| `reject_reason` | text | yes |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `checked_at` | timestamp with time zone | yes |  |
| `deleted_at` | timestamp with time zone | yes |  |

Foreign keys:

- `FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `post_reactions`

RLS on, 1 policy. Primary key: `(post_id, user_id, kind)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `post_id` | uuid | no |  |
| `user_id` | uuid | no |  |
| `kind` | text | no |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE`
- `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `post_reports`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `post_id` | uuid | no |  |
| `comment_id` | uuid | yes |  |
| `reporter_id` | uuid | no |  |
| `reason` | text | no |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `resolved_at` | timestamp with time zone | yes |  |
| `resolution` | text | yes |  |
| `category` | text | no | `'other'::text` |

Foreign keys:

- `FOREIGN KEY (comment_id) REFERENCES post_comments(id) ON DELETE CASCADE`
- `FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE`
- `FOREIGN KEY (reporter_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `posts`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `author_id` | uuid | no |  |
| `body` | text | no |  |
| `image_id` | uuid | yes |  |
| `tags` | text[] | no | `'{}'::text[]` |
| `created_at` | timestamp with time zone | no | `now()` |
| `edited_at` | timestamp with time zone | yes |  |
| `deleted_at` | timestamp with time zone | yes |  |
| `hidden_at` | timestamp with time zone | yes |  |
| `repost_of` | uuid | yes |  |

Foreign keys:

- `FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (image_id) REFERENCES post_images(id)`
- `FOREIGN KEY (repost_of) REFERENCES posts(id) ON DELETE SET NULL`

### `profiles`

RLS on, 3 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no |  |
| `account_type` | account_type | no |  |
| `display_name` | text | no |  |
| `headline` | text | yes |  |
| `bio` | text | yes |  |
| `location` | text | yes |  |
| `is_discoverable` | boolean | no | `false` |
| `created_at` | timestamp with time zone | no | `now()` |
| `updated_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE`

### `reminder_refreshes`

RLS on, 0 policies. Primary key: `(user_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `user_id` | uuid | no |  |
| `refreshed_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `saved_briefs`

RLS on, 0 policies. Primary key: `(creator_id, brief_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `creator_id` | uuid | no |  |
| `brief_id` | uuid | no |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `shipments`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `agreement_id` | uuid | no |  |
| `carrier` | text | no |  |
| `tracking_reference` | text | no | `''::text` |
| `shipped_on` | date | no |  |
| `recorded_by` | uuid | no |  |
| `received_at` | timestamp with time zone | yes |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`
- `FOREIGN KEY (recorded_by) REFERENCES profiles(id)`

### `support_access_grants`

RLS on, 0 policies. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `account_id` | uuid | no |  |
| `source` | text | no |  |
| `reason` | text | no |  |
| `opened_by` | uuid | no |  |
| `created_at` | timestamp with time zone | no | `now()` |
| `expires_at` | timestamp with time zone | no |  |
| `revoked_at` | timestamp with time zone | yes |  |
| `revoked_by` | uuid | yes |  |

Foreign keys:

- `FOREIGN KEY (account_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (opened_by) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (revoked_by) REFERENCES profiles(id) ON DELETE SET NULL`

### `usage_renewals`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `agreement_id` | uuid | no |  |
| `extra_days` | integer | no |  |
| `fee_minor` | bigint | no | `0` |
| `currency` | character(3) | no |  |
| `note` | text | no | `''::text` |
| `from_end` | date | no |  |
| `requested_by` | uuid | no |  |
| `requested_side` | text | no |  |
| `status` | text | no | `'pending'::text` |
| `decided_by` | uuid | yes |  |
| `decided_at` | timestamp with time zone | yes |  |
| `decision_note` | text | no | `''::text` |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`
- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (decided_by) REFERENCES profiles(id)`
- `FOREIGN KEY (requested_by) REFERENCES profiles(id)`

### `user_blocks`

RLS on, 1 policy. Primary key: `(blocker_id, blocked_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `blocker_id` | uuid | no |  |
| `blocked_id` | uuid | no |  |
| `created_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (blocked_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (blocker_id) REFERENCES profiles(id) ON DELETE CASCADE`

### `work_cards`

RLS on, 1 policy. Primary key: `(entry_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `entry_id` | uuid | no |  |
| `headline` | text | no |  |
| `summary` | text | no | `''::text` |
| `card_hash` | text | no |  |
| `creator_approved_hash` | text | yes |  |
| `business_approved_hash` | text | yes |  |
| `updated_by` | uuid | no |  |
| `updated_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (entry_id) REFERENCES work_history_entries(id) ON DELETE CASCADE`
- `FOREIGN KEY (updated_by) REFERENCES profiles(id)`

### `work_history_entries`

RLS on, 1 policy. Primary key: `(id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` |
| `brief_id` | uuid | no |  |
| `creator_id` | uuid | no |  |
| `org_id` | uuid | no |  |
| `agreement_id` | uuid | no |  |
| `submission_id` | uuid | no |  |
| `title` | text | no |  |
| `deliverables` | text | no |  |
| `approved_at` | timestamp with time zone | no |  |

Foreign keys:

- `FOREIGN KEY (agreement_id) REFERENCES agreement_versions(id) ON DELETE CASCADE`
- `FOREIGN KEY (brief_id) REFERENCES briefs(id) ON DELETE CASCADE`
- `FOREIGN KEY (creator_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE`
- `FOREIGN KEY (submission_id) REFERENCES delivery_submissions(id) ON DELETE CASCADE`

### `workspace_preferences`

RLS on, 0 policies. Primary key: `(user_id)`.

| Column | Type | Null | Default |
|---|---|---|---|
| `user_id` | uuid | no |  |
| `active_org` | uuid | yes |  |
| `updated_at` | timestamp with time zone | no | `now()` |

Foreign keys:

- `FOREIGN KEY (active_org) REFERENCES organizations(id) ON DELETE SET NULL`
- `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`

## Enum types (13)

| Type | Values |
|---|---|
| `account_type` | creator, business |
| `agreement_party` | business, creator |
| `application_status` | applied, withdrawn |
| `brief_status` | draft, open, closed |
| `invitation_status` | pending, accepted, declined |
| `obligation_kind` | deposit, balance |
| `org_invitation_status` | pending, accepted, declined, revoked |
| `org_role` | owner, admin, member, viewer |
| `organization_kind` | brand, agency |
| `permission_choice` | not_permitted, permitted |
| `receipt_status` | confirmed, disputed |
| `review_decision` | approved, changes_requested |
| `usage_scope` | organic, paid, organic_and_paid |

## Functions callable by signed-in users (212)

Each is executable by the `authenticated` role (a few by `anon`, marked). `definer` = `SECURITY DEFINER` (access rules are inside the function).

| Function | Arguments | Security | anon |
|---|---|---|---|
| `accept_agreement` | `target_agreement uuid, quoted_hash text` | definer |  |
| `account_deletion_blockers` | `` | definer |  |
| `add_comment` | `target_post uuid, comment_body text, parent_comment uuid` | definer |  |
| `add_concept_comment` | `target_version uuid, comment_field text, comment_body text` | definer |  |
| `add_deal_milestone` | `target_brief uuid, target_creator uuid, m_title text, m_due date, m_note text` | definer |  |
| `admin_accounts` | `search text, page_offset integer, page_size integer` | definer |  |
| `admin_audit_log` | `page_offset integer, page_size integer, action_prefix text` | definer |  |
| `admin_brief_settings` | `` | definer |  |
| `admin_briefs` | `only_flagged boolean, search text, page_offset integer, page_size integer` | definer |  |
| `admin_clear_brief_flag` | `target_brief uuid, note text` | definer |  |
| `admin_flag_brief` | `target_brief uuid, flag_reason text` | definer |  |
| `admin_hide_review` | `target_review uuid, hide_reason text` | definer |  |
| `admin_hire_allowances` | `` | definer |  |
| `admin_limit_overrides` | `` | definer |  |
| `admin_moderate` | `target_post uuid, target_comment uuid, decision text, moderation_note text` | definer |  |
| `admin_moderation_queue` | `queue_status text` | definer |  |
| `admin_monitoring` | `window_hours integer` | definer |  |
| `admin_open_support_access` | `target_user uuid, justification text, access_hours integer` | definer |  |
| `admin_org_members` | `target_org uuid` | definer |  |
| `admin_organizations` | `search text, page_offset integer, page_size integer` | definer |  |
| `admin_overview` | `` | definer |  |
| `admin_reinstate_account` | `target uuid, reinstate_note text` | definer |  |
| `admin_restore_review` | `target_review uuid, restore_note text` | definer |  |
| `admin_review_reports` | `only_open boolean` | definer |  |
| `admin_set_hire_allowance` | `target_org uuid, new_free_hires integer, allowance_note text` | definer |  |
| `admin_set_limit_override` | `target_user uuid, key text, new_max integer, override_note text, days integer` | definer |  |
| `admin_set_low_budget_hint` | `new_minor bigint, change_note text` | definer |  |
| `admin_set_platform_role` | `target uuid, new_role text` | definer |  |
| `admin_support_grants` | `` | definer |  |
| `admin_suspend_account` | `target uuid, suspend_reason text` | definer |  |
| `agreement_status` | `target_agreement uuid` | definer |  |
| `agreement_turn` | `target_agreement uuid` | definer |  |
| `answer_deadline_extension` | `target_extension uuid, approve boolean, note text` | definer |  |
| `answer_deal_closure` | `target_closure uuid, accept boolean, note text` | definer |  |
| `answer_usage_renewal` | `target_renewal uuid, accept boolean, note text` | definer |  |
| `apply_to_brief` | `target_brief uuid, read_version integer, application_note text` | definer |  |
| `approve_work_card` | `target_entry uuid, quoted_hash text, approve boolean` | definer |  |
| `brief_applicants` | `target_brief uuid` | definer |  |
| `brief_brand_reviews` | `target_brief uuid, page_size integer` | definer |  |
| `brief_hints` | `target_org uuid` | definer |  |
| `brief_org` | `target_brief uuid` | definer |  |
| `brief_payment_records` | `target_briefs uuid[]` | definer |  |
| `brief_review_summaries` | `target_briefs uuid[]` | definer |  |
| `can_manage_brief` | `target_brief uuid` | definer |  |
| `check_request` | `` | definer | yes |
| `comment_by_link` | `token text, guest text, comment_field text, comment_body text` | definer | yes |
| `community_feed` | `feed_mode text, page_offset integer, page_size integer, only_post uuid` | definer |  |
| `compare_creators` | `target_creators uuid[]` | definer |  |
| `concept_by_link` | `token text` | definer | yes |
| `confirm_shipment_received` | `target_shipment uuid` | definer |  |
| `contact_shared` | `target_agreement uuid` | definer |  |
| `counter_agreement` | `target_agreement uuid, quoted_hash text, terms jsonb` | definer |  |
| `create_brief` | `target_org uuid, terms jsonb` | definer |  |
| `create_concept_link` | `target_version uuid, link_mode text, valid_days integer` | definer |  |
| `create_organization` | `org_name text, org_kind organization_kind` | definer |  |
| `create_post` | `post_body text, post_image uuid, post_tags text[]` | definer |  |
| `create_repost` | `target_post uuid, repost_note text` | definer |  |
| `create_shortlist` | `target_org uuid, list_name text` | definer |  |
| `creator_delivery_records` | `target_creators uuid[]` | definer |  |
| `creator_profile` | `target uuid` | definer |  |
| `creator_profile_visible` | `target uuid` | definer |  |
| `creator_review_summaries` | `target_creators uuid[]` | definer |  |
| `creator_reviews` | `target_creator uuid, page_size integer` | definer |  |
| `creator_search_facets` | `` | definer |  |
| `deal_contacts` | `target_agreement uuid` | definer |  |
| `deal_dates` | `target_brief uuid, target_creator uuid` | definer |  |
| `deal_exclusivity` | `target_brief uuid, target_creator uuid` | definer |  |
| `deal_media_attached` | `target_media uuid` | definer |  |
| `deal_media_can_read_object` | `object_name text` | definer |  |
| `deal_media_can_upload_object` | `object_name text` | definer |  |
| `deal_media_for_check` | `target_media uuid` | definer |  |
| `deal_media_readable` | `m deal_media` | definer |  |
| `deal_review_state` | `target_brief uuid, target_creator uuid` | definer |  |
| `deal_usage` | `target_brief uuid, target_creator uuid` | definer |  |
| `decide_concept` | `target_version uuid, approve boolean, decision_feedback text` | definer |  |
| `decide_portfolio_consent` | `target_brief uuid, target_creator uuid, grant_consent boolean, decision_note text` | definer |  |
| `decline_agreement` | `target_agreement uuid, quoted_hash text, decline_reason text` | definer |  |
| `delete_comment` | `target_comment uuid` | definer |  |
| `delete_deal_milestone` | `target_milestone uuid` | definer |  |
| `delete_library_item` | `target_item uuid` | definer |  |
| `delete_my_account` | `confirm text` | definer |  |
| `delete_post` | `target_post uuid` | definer |  |
| `delete_shortlist` | `target_list uuid` | definer |  |
| `delivery_summary` | `target_agreement uuid` | definer |  |
| `edit_comment` | `target_comment uuid, comment_body text` | definer |  |
| `edit_post` | `target_post uuid, post_body text` | definer |  |
| `export_my_data` | `` | definer |  |
| `extend_review_window` | `target_brief uuid, target_creator uuid` | definer |  |
| `feed_blocked` | `other uuid` | definer |  |
| `feed_clean_tags` | `raw text[]` | invoker |  |
| `feed_require_user` | `` | definer |  |
| `follow_counts` | `target_profile uuid` | definer |  |
| `free_applying_audit` | `` | definer |  |
| `grant_support_access` | `access_hours integer, access_reason text` | definer |  |
| `has_org_role` | `target_org uuid, allowed org_role[]` | definer |  |
| `health_check` | `` | definer | yes |
| `invite_creator` | `target_brief uuid, target_creator uuid` | definer |  |
| `invite_org_member` | `target_org uuid, target_user uuid, offered_role org_role` | definer |  |
| `invite_org_member_by_email` | `target_org uuid, invitee_email text, offered_role org_role` | definer |  |
| `is_agreement_party` | `target_agreement uuid` | definer |  |
| `is_brief_participant` | `target_brief uuid` | definer |  |
| `is_conversation_party` | `target_brief uuid, target_creator uuid` | definer |  |
| `is_obligation_party` | `target_obligation uuid` | definer |  |
| `is_org_member` | `target_org uuid` | definer |  |
| `issue_invoice` | `target_obligation uuid, instructions text` | definer |  |
| `list_deal_milestones` | `target_brief uuid, target_creator uuid` | definer |  |
| `log_client_refusal` | `fn_name text, err_code text, err_message text, at_route text` | definer |  |
| `mark_notifications_read` | `ids uuid[]` | definer |  |
| `moderation_threshold` | `` | invoker | yes |
| `my_account_status` | `` | definer |  |
| `my_analytics` | `` | definer |  |
| `my_blocks` | `` | definer |  |
| `my_concept_studio` | `target_brief uuid, target_creator uuid` | definer |  |
| `my_creator_profile` | `` | definer |  |
| `my_deal_closures` | `` | definer |  |
| `my_deals` | `` | definer |  |
| `my_delivery_record` | `` | definer |  |
| `my_hire_allowances` | `` | definer |  |
| `my_notification_settings` | `` | definer |  |
| `my_notifications` | `page_size integer, before timestamp with time zone` | definer |  |
| `my_org_invitations` | `` | definer |  |
| `my_purgeable_deal_media` | `` | definer |  |
| `my_purgeable_portfolio_media` | `` | definer |  |
| `my_purgeable_post_images` | `` | definer |  |
| `my_review_tasks` | `` | definer |  |
| `my_support_access` | `` | definer |  |
| `my_usage_rights` | `` | definer |  |
| `my_workspaces` | `` | definer |  |
| `open_briefs` | `` | definer |  |
| `optional_integer` | `value jsonb, field text` | invoker |  |
| `org_payment_records` | `target_orgs uuid[]` | definer |  |
| `org_review_summaries` | `target_orgs uuid[]` | definer |  |
| `org_shortlists` | `target_org uuid` | definer |  |
| `org_team` | `target_org uuid` | definer |  |
| `payment_summaries` | `target_agreements uuid[]` | invoker |  |
| `payment_summary` | `target_agreement uuid` | definer |  |
| `platform_role` | `` | definer |  |
| `portfolio_consent` | `target_brief uuid, target_creator uuid` | definer |  |
| `portfolio_media_can_read_object` | `object_name text` | definer |  |
| `portfolio_media_can_upload_object` | `object_name text` | definer |  |
| `portfolio_media_for_check` | `target_media uuid` | definer |  |
| `post_comments_list` | `target_post uuid` | definer |  |
| `post_image_can_read_object` | `object_name text` | definer |  |
| `post_image_can_upload_object` | `object_name text` | definer |  |
| `post_image_for_check` | `target_image uuid` | definer |  |
| `post_is_visible` | `target_post uuid` | definer |  |
| `propose_agreement` | `target_brief uuid, target_creator uuid, terms jsonb` | definer |  |
| `public_work_cards` | `target_creator uuid` | definer |  |
| `record_shipment` | `target_agreement uuid, shipping_carrier text, tracking text, shipped_date date` | definer |  |
| `rehire_creator` | `source_brief uuid, target_creator uuid, new_deadline date` | definer |  |
| `remove_org_member` | `target_org uuid, target_user uuid` | invoker |  |
| `rename_shortlist` | `target_list uuid, list_name text` | definer |  |
| `report_category_is_severe` | `cat text` | invoker | yes |
| `report_deal_review` | `target_review uuid, report_reason text` | definer |  |
| `report_payment` | `target_obligation uuid, paid_amount_minor bigint, paid_date date, paid_method text, paid_reference text` | definer |  |
| `report_post` | `target_post uuid, report_reason text, target_comment uuid, report_category text` | definer |  |
| `request_deadline_extension` | `target_brief uuid, target_creator uuid, new_date date, reason text` | definer |  |
| `request_deal_closure` | `target_brief uuid, target_creator uuid, closure_kind text, reason text, still_owed_minor bigint` | definer |  |
| `request_deal_media_delete` | `target_media uuid` | definer |  |
| `request_portfolio_consent` | `target_brief uuid` | definer |  |
| `request_usage_renewal` | `target_brief uuid, target_creator uuid, extra_days integer, fee_minor bigint, note text` | definer |  |
| `require_integer` | `value jsonb, field text` | invoker |  |
| `require_text` | `value jsonb, field text` | invoker |  |
| `reserve_deal_media` | `target_agreement uuid, file_name text, file_type text, file_bytes bigint` | definer |  |
| `reserve_portfolio_media` | `file_name text, file_type text, file_bytes bigint` | definer |  |
| `reserve_post_image` | `file_name text, file_type text, file_bytes bigint` | definer |  |
| `respond_to_invitation` | `target_invitation uuid, seen_version integer, accept boolean` | definer |  |
| `respond_to_org_email_invitation` | `target_invitation uuid, accept boolean` | definer |  |
| `respond_to_org_invitation` | `target_invitation uuid, accept boolean` | definer |  |
| `respond_to_payment_report` | `target_report uuid, received boolean, response_note text` | definer |  |
| `restore_concept_version` | `target_version uuid` | definer |  |
| `review_delivery` | `target_submission uuid, approve boolean, review_feedback text` | definer |  |
| `revise_brief` | `target_brief uuid, terms jsonb` | definer |  |
| `revoke_concept_link` | `target_link uuid` | definer |  |
| `revoke_org_email_invitation` | `target_invitation uuid` | definer |  |
| `revoke_org_invitation` | `target_invitation uuid` | definer |  |
| `revoke_support_access` | `grant_id uuid` | definer |  |
| `save_concept_draft` | `target_brief uuid, draft jsonb` | definer |  |
| `save_concept_version` | `target_brief uuid, version_label text` | definer |  |
| `save_creator_profile` | `profile jsonb` | definer |  |
| `save_library_item` | `item_kind text, item_name text, item_body jsonb, item_tags text` | definer |  |
| `save_work_card` | `target_entry uuid, card_headline text, card_summary text` | definer |  |
| `search_creators` | `search_text text, niche_filter text, format_filter text, language_filter text, max_rate_usd integer, availa...` | definer |  |
| `search_open_briefs` | `search_text text, min_budget_minor bigint, usage_filter text, platform_text text, due_within_days integer, ...` | definer |  |
| `send_message` | `target_brief uuid, target_creator uuid, message_body text` | definer |  |
| `set_applicant_cap` | `target_brief uuid, new_cap integer` | definer |  |
| `set_block` | `target_profile uuid, blocked boolean` | definer |  |
| `set_brief_saved` | `target_brief uuid, keep boolean` | definer |  |
| `set_brief_status` | `target_brief uuid, next_status brief_status` | definer |  |
| `set_contact_consent` | `target_agreement uuid, consent boolean` | definer |  |
| `set_deal_milestone_done` | `target_milestone uuid, is_done boolean` | definer |  |
| `set_deal_mute` | `target_brief uuid, target_creator uuid, muted boolean` | definer |  |
| `set_email_notifications` | `opt_in boolean` | definer |  |
| `set_follow` | `target_profile uuid, following boolean` | definer |  |
| `set_notification_category` | `target_category text, enabled boolean` | definer |  |
| `set_org_member_role` | `target_org uuid, target_user uuid, new_role org_role` | invoker |  |
| `set_org_website` | `target_org uuid, new_website text` | definer |  |
| `set_reaction` | `target_post uuid, reaction_kind text, reacted boolean` | definer |  |
| `share_concept_version` | `target_version uuid` | definer |  |
| `shortlist_creator` | `target_list uuid, target_creator uuid, entry_note text` | definer |  |
| `submit_deal_review` | `target_brief uuid, target_creator uuid, stars integer, review_comment text` | definer |  |
| `submit_delivery` | `target_agreement uuid, submission_note text, url text, assets uuid[]` | definer |  |
| `support_account_view` | `target_user uuid` | definer |  |
| `switch_workspace` | `target_org uuid` | definer |  |
| `unread_notification_count` | `` | definer |  |
| `unshortlist_creator` | `target_list uuid, target_creator uuid` | definer |  |
| `update_deal_milestone` | `target_milestone uuid, m_title text, m_due date, m_note text` | definer |  |
| `withdraw_deadline_extension` | `target_extension uuid` | definer |  |
| `withdraw_deal_closure` | `target_closure uuid` | definer |  |
| `withdraw_offer` | `target_agreement uuid, reason text` | definer |  |
| `withdraw_usage_renewal` | `target_renewal uuid` | definer |  |
| `work_card_is_public` | `target_entry uuid` | definer |  |

## Internal functions and triggers

71 further functions are not executable by `authenticated` or `anon` (helpers called from other functions, cron or admin paths), and 45 are trigger functions. Names:

`account_limit`, `active_support_grant`, `agreement_is_executed`, `agreement_signed_on`, `agreement_terms_hash`, `apply_auto_approval`, `approved_balance_due`, `brief_applied_count`, `cd_like`, `concept_clean`, `concept_is_filled`, `concept_link_token_hash`, `concept_round_cap`, `concept_side`, `cp_json`, `cp_list`, `cp_rows`, `cp_text`, `creator_onboarding`, `current_executed_agreement`, `deal_closure_state`, `deal_delivery_rows`, `deal_money_left`, `deal_side`, `effective_deadline`, `escalate_report`, `exclusivity_conflicts_of`, `expire_deal_closures`, `expire_deal_extensions`, `expire_usage_renewals`, `export_section`, `insert_agreement_version`, `insert_brief_version`, `is_suspended`, `money_text`, `my_email`, `notif_actor`, `notif_brief_title`, `notif_name`, `notif_org_name`, `notify_deal_side`, `notify_exclusivity_conflicts`, `notify_org`, `notify_usage_side`, `notify_user`, `obligation_waived`, `offer_expired`, `open_version_for_creator`, `org_free_hires`, `org_payment_rows`, `platform_role_of`, `portfolio_item_shown`, `record_deal_media_check`, `record_portfolio_media_check`, `record_post_image_check`, `refresh_deadline_reminders`, `refresh_usage_reminders`, `refusal_kind`, `reminder_step`, `renewal_side`, `renewed_usage_days`, `require_business_account`, `require_platform_role`, `review_published`, `review_window`, `safe_time_zone`, `shortlist_for_edit`, `usage_rights_for`, `visible_brief_orgs`, `work_card_side`, `write_audit_event`

Trigger functions: `applications_fixed_order`, `apply_approved_due_date`, `audit_membership_change`, `audit_org_change`, `block_acceptance_after_decline`, `block_acceptance_of_closed_offer`, `block_closed_deal_work`, `block_version_after_payment`, `clear_workspace_preference`, `create_obligations_on_execution`, `create_profile_from_signup`, `creator_mark_onboarded`, `delivery_link_concept`, `guard_concept_version`, `guard_deal_review_update`, `guard_delivery_assets`, `guard_invoice_update`, `guard_last_owner`, `guard_membership`, `guard_obligation_update`, `guard_org_identity`, `guard_profile_identity`, `hire_guard`, `hire_record`, `notif_on_acceptance`, `notif_on_agreement_version`, `notif_on_application`, `notif_on_concept_comment`, `notif_on_concept_version`, `notif_on_content_hidden`, `notif_on_decline`, `notif_on_invitation`, `notif_on_invoice`, `notif_on_message`, `notif_on_payment_receipt`, `notif_on_payment_report`, `notif_on_reinstated`, `notif_on_report_resolved`, `notif_on_review`, `notif_on_submission`, `prompt_deal_reviews`, `rate_limit_guard`, `record_work_history`, `reject_change`, `touch_updated_at`
