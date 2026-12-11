# CreatorsHire operations (HC-19)

What runs where, what is checked, and what still needs a paid plan or an account only the
owner can create. Every page here describes the **beta** setup (GitHub Pages + the Supabase
project `creator-hub-beta`, Free plan). Nothing in this folder contains secrets.

| Document | Covers |
|---|---|
| [RUNBOOK.md](RUNBOOK.md) | Deploy, verify, roll back, incidents, emergency switches |
| [BACKUP-RESTORE.md](BACKUP-RESTORE.md) | Free-plan backups with `ops/backup.sh`, restore with `ops/restore.sh`, storage files |
| [STAGING.md](STAGING.md) | Environments today, how to add staging, what blocks it |
| `health-check.mjs` + `.github/workflows/health-check.yml` | Scheduled smoke check every 6 hours (site, Auth, database, Edge Functions) |
| [`status.html`](../status.html) | Public status page: the same checks, run from the visitor's browser |

## Free plan: what is in place, and what is not

Plan facts were checked on 2026-12-03 against supabase.com/pricing and the Supabase backups and pausing docs.

| Need | In place on Free | Needs a paid plan or an owner action |
|---|---|---|
| Database backups | Manual logical backups with `ops/backup.sh` (pg_dump). The restore was tested end to end against local Postgres. | Automatic daily backups (Pro, 7 days) or Point-in-Time Recovery (paid add-on). Running `backup.sh` needs the **database password**, which only the owner has. Off-site storage needs a private place the owner chooses (not this public repo). |
| Monitoring | Scheduled GitHub Actions health check every 6 h; a failed run emails the repo owner; `status.html` | Error monitoring with stack traces (e.g. Sentry) needs an account and DSN from the owner. Log retention is 1 day on Free (7 days on Pro). |
| Staying online | The 6-hourly check touches the database, so the project does not look inactive | Free projects pause after 1 week of low activity; only paid projects never pause |
| Staging | Documented in STAGING.md | Free allows **2 active projects** per owner. The owner already has other projects (not touched), so a staging project needs a free slot or Pro. |
| Leaked-password protection | Not available | Pro plan |
| Notifications (HC-13) | In-app notifications from database triggers (applications, invitations, messages, terms and signatures, deliveries, payments, moderation decisions, usage-rights reminders), read/unread, per-category preferences and per-deal mutes. The unread badge polls every 60 s. | — |
| Invite / notification email | Not sent. The email preference is saved, and the page says plainly that email is not on yet. | Supabase's built-in email only sends Auth emails (sign-up, reset), only to the project's team members, at a low rate. Notification email needs a custom SMTP provider account (works on Free) plus a sender (an Edge Function or a scheduled job). |
| Usage-rights reminders (HC-12) | Created at 90/60/30/7 days before paid usage ends, and at expiry, when either side opens the app. Each fires only if the licence is longer than the threshold. | Reminders for someone who never opens the app need email (above) or a scheduled job |
| Custom domain + HTTPS | GitHub Pages HTTPS on `hanumabathini.github.io` | Domain bought: `creatorshire.com` (not pointed at Pages yet; steps in [docs/DOMAIN.md](../docs/DOMAIN.md)). Pages custom domains are free. A Supabase custom domain is a paid add-on. |
| Production project | Not created. `creator-hub-beta` is beta. | Owner decision (a separate project, likely on Pro for backups and no pausing) |
