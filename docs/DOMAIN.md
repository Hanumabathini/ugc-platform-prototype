# CreatorsHire domain and email (creatorshire.com)

The brand is **CreatorsHire** and its domain is **https://creatorshire.com** (bought through Google Workspace, DNS at Squarespace Domains). Go-live was approved on Dec 11, 2026. The repository now has a `CNAME` file containing `creatorshire.com`; the old address https://hanumabathini.github.io/ugc-platform-prototype/ redirects to the domain once GitHub Pages applies it. DNS at Squarespace is changed separately.

## Addresses

| Purpose | Address |
| --- | --- |
| General contact | hello@creatorshire.com |
| Help and support (main mailbox) | support@creatorshire.com |
| Brand sales | brands@creatorshire.com |
| Creator onboarding | creators@creatorshire.com |
| Billing and subscriptions | billing@creatorshire.com |
| Automated "from" (sign-in and transactional email) | noreply@creatorshire.com (replies are not read) |

## What in the code points at the domain

- `<link rel="canonical">`, `og:url`, `og:site_name`, `og:title` and `og:description` on the public pages (`index`, `about`, `help`, `privacy`, `status`, `auth`).
- JSON-LD (`Organization` and `WebSite`) on `index.html`.
- `sitemap.xml` and the `Sitemap:` line in `robots.txt`; `admin.html` is `noindex` and listed as Disallow with the dashboard and shared-concept pages.
- `manifest.webmanifest` (`start_url` and `scope` are `/`, which is https://creatorshire.com/ once the site is on the domain). It has no icons yet and is linked from `index.html` only.
- Email links need no setting: `js/auth-client.js` builds `emailRedirectTo` and `redirectTo` from the folder the page is served from, so they follow the origin the app is opened on.
- Footers and the Help Center list the addresses above.

## Go-live checklist (status as of Dec 11, 2026)

1. GitHub Pages: Settings > Pages > Custom domain = `creatorshire.com`, then add a `CNAME` file containing `creatorshire.com` to `main`, and enforce HTTPS once the certificate is issued.
2. DNS at Squarespace Domains: replace the default website records with GitHub Pages A records for the apex (185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153) and a `www` CNAME to `hanumabathini.github.io`. Leave the Google Workspace MX, SPF, DKIM and DMARC records alone.
3. Supabase (project `creator-hub-beta`) Authentication > URL Configuration: set Site URL to `https://creatorshire.com` and add `https://creatorshire.com/**` and `https://www.creatorshire.com/**` to the redirect allow-list; keep the Pages URL there until the cutover is verified.
4. Supabase Auth email: when custom SMTP is set up, use `noreply@creatorshire.com` as the sender (Google Workspace SMTP or a transactional provider).
5. Point `ops/health-check.mjs` (`SITE_URL`) and `ops/RUNBOOK.md` at the new domain, and re-run the checks.
6. Submit `https://creatorshire.com/sitemap.xml` in Google Search Console (the domain property is **not** verified yet; add the Google verification TXT record at Squarespace first).
7. Add manifest icons (no real logos) if the app should be installable.
