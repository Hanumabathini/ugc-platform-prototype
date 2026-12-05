# Installable app and push notifications (platform upgrade 7)

Feature switch: `pwa` in `js/auth-config.js` (`CH_FEATURES`). `false` removes the manifest link, unregisters the worker and clears its cache on the next visit; no code change needed.

## What is in this repository

| File | What it does |
| --- | --- |
| `manifest.webmanifest` | Name, light colours (`#F5F8F7`), standalone display, scope `./`, start `index.html#/feed`, our own "CH" mark as SVG icons (`img/app/`). |
| `sw.js` | Service worker. Network-first cache of **this site's own static files only**, so the last copy opens offline and a deploy shows on the next load. Push and notification-click handlers. |
| `js/pwa.js` | Registers the worker, the install bar ("Not now" hides it for 30 days), and the **Notifications > App and push** card (install, push on/off per device). |
| `tests/pwa-sw.test.js`, `tests/pwa.e2e.js` | Caching rules, push payload handling, install, push on/off, switch-off. |

### Never caching API responses (GitHub Pages)

The Supabase API, auth, storage, Edge Functions and Realtime live on another origin (`*.supabase.co`). `sw.js` returns early for every cross-origin request, every non-GET request, every request with an `Authorization` header, every URL with `/rest/v1/`, `/auth/v1/`, `/storage/v1/`, `/functions/v1/`, `/realtime/v1/` or `token=`, and stores only plain `200` same-origin responses that are not JSON. `tests/pwa-sw.test.js` and `tests/pwa.e2e.js` check that the cache never holds an API answer.

Icons: SVG icons are used because the GitHub connector here only writes text files. PNG versions (192, 512, maskable 512, 180 apple-touch) were generated and are kept outside the repo (`/workspace/creator-hub-notes/pwa-icons/` on the work box); add them with git if an older Android or a store listing needs PNGs.

## Backend (PR #13, scratch-tested only, NOT applied)

`20261203123000_web_push.sql`:
* `push_devices` (one row per browser endpoint, private) and `save_push_device`, `delete_push_device`, `my_push_devices`.
* `push_outbox`: every new notification for an account with a device is queued (trigger on `notifications`).
* `claim_push_batch`, `finish_push`: service role only, for the sender.

`supabase/functions/send-push/index.ts`: the sender (stub, **not deployed**). Payload = notification title, a short body and an in-app link; never message text, files or payment details.

## Turning it on later (nothing below has been done)

1. Apply `20261203123000_web_push.sql` to the live project the usual way (it is recorded on backend PR #13).
2. Generate VAPID keys once, on a trusted machine: `npx web-push generate-vapid-keys`. Keep the private key secret.
3. Set the Edge Function secrets (never in this repo):
   `supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:<support address> PUSH_CRON_SECRET=<random>`
4. Deploy: `supabase functions deploy send-push --no-verify-jwt` (it checks `x-push-cron` itself).
5. Schedule it every minute (pg_cron + pg_net, or any scheduler) with `POST` and header `x-push-cron: <PUSH_CRON_SECRET>`.
6. Put the **public** key in `js/auth-config.js` as `CH_AUTH_CONFIG.vapidPublicKey`. Until then the card says push is not set up and nothing is subscribed.
7. Run `tests/pwa.e2e.js` and a manual check on Chrome (desktop + Android) and Safari on iOS 16.4+ (push works there only after Add to Home Screen).
