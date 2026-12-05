# Verified socials (platform upgrade 6)

Feature switch: `verified_socials` in `js/auth-config.js` (`CH_FEATURES`). Backend: `20261203122000_verified_socials.sql` (PR #13 on the backend, not applied live yet).

## What ships now (manual, no platform API)

* Creators link up to 6 handles (TikTok, Instagram, YouTube, X, Pinterest, Facebook) on their profile, with an optional follower count and engagement %.
* The numbers are **self-reported** and say so, with an "as of" date. Creator Hub never shows a number it did not get from the creator or a reviewer.
* Verification is reviewed by platform admins or moderators (admin.html, "Social verification"):
  * **Code in bio**: the creator adds a one-time `CH-XXXXXX` code to the bio; the reviewer opens the account and checks it.
  * **Screenshot**: the creator uploads a screenshot of the signed-in profile (private bucket `social-proofs`, 5 MB, PNG/JPG/WebP); only the owner and reviewers can read it (5-minute signed link).
  * The reviewer may enter the follower count / engagement they saw; the profile then says "checked by Creator Hub".
  * Changing the handle removes the badge (new code); changing the numbers keeps the badge but marks the numbers self-reported again.
* Platform names are plain text; no platform logos are used.

## The pluggable part

`social_verification_methods` lists the ways to verify (`bio_code`, `screenshot`, and a reserved, disabled `platform_api`). The front end offers only enabled, non-automated methods returned by `my_socials()`. An automated method would be a server-side Edge Function (service role) that completes an OAuth check and sets `status = 'verified'`, `stats_source = 'admin_checked'` (or a new `'api'` value) with the numbers the API returned. Nothing in the browser can set those fields.

## Developer access needed for an API check (none is set up)

| Platform | Programme | What it gives | Notes |
| --- | --- | --- | --- |
| TikTok | TikTok for Developers: Login Kit + Display API (`user.info.basic`, `user.info.stats`) | proof of account ownership, follower count, likes | App review by TikTok; redirect URI on the production domain |
| Instagram | Meta for Developers: Instagram API with Instagram Login (business/creator accounts) | ownership, `followers_count`, media insights | Meta app review + business verification; personal accounts are not supported |
| YouTube | Google Cloud: YouTube Data API v3 with OAuth (`youtube.readonly`) | channel ownership, `subscriberCount` (rounded by YouTube) | OAuth consent screen verification; quota |
| X | X API (paid tier) with OAuth 2.0 | ownership, `public_metrics.followers_count` | Paid access level required |
| Pinterest | Pinterest API v5 (`user_accounts:read`) | ownership, follower count | App approval |
| Facebook | Meta Graph API (Pages) | Page ownership, `followers_count` | Pages only, app review |

Each needs: an app registered under the Creator Hub business, client id/secret stored as Supabase Edge Function secrets (never in this repo), an Edge Function for the OAuth callback, and a privacy-policy update. Until then the manual flow above is the only one.
