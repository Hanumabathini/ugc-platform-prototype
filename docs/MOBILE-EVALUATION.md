# Native mobile application evaluation

Checklist item: HC-21.10 · Type: evaluation (no app was built, no store account was opened, nothing was submitted).
Measured against the repository at the commit that merged this document.

## 1. Recommendation (short)

**Do not build a native app now. Make the existing web app installable (a PWA) first, and revisit native when specific triggers below are met.**

Reasons:
1. Creator Hub is a hiring network used in bursts (post a brief, apply, sign terms, review a delivery). Those flows are forms, lists and documents, which the responsive web app already covers at 320–1920 px (CI runs the Responsive design QA at nine viewport sizes, and a dedicated layout test at 390 px).
2. A native app is a second product: two store reviews, two release processes, a second UI codebase (or a cross-platform rewrite of a 1.17 MB, 35-script static SPA), and a second set of security reviews. A team of one cannot carry that while the web product is still moving daily.
3. The main reasons teams go native (reliable push notifications, camera and file capture, offline use, a home-screen icon) are mostly available to an installed PWA today. What is missing can be listed and decided later.
4. Store rules add risk specific to this product (see 5). Better to learn about them cheaply with a PWA before committing.

## 2. What the app is today (facts from the repo)

| Fact | Value |
|---|---|
| Front end | Static single-page app on GitHub Pages: plain HTML, CSS and 35 JS files, no build step |
| First-load size | JS 1.17 MB raw (about 343 KB gzipped), CSS 176 KB raw (about 42 KB gzipped) |
| Back end | Supabase (Postgres with row-level security, SECURITY DEFINER functions, Auth, Storage, Edge Functions) |
| Responsive coverage | Viewport meta with `viewport-fit=cover`, theme colour set, CI at 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920 px |
| PWA parts present | None: no web app manifest, no service worker, no touch icons |
| Uploads | Portfolio and delivery files use the browser file picker (images and mp4/mov video) |
| Notifications | In-app list, deadline/payment/licence reminders on open. No push, no email delivery yet |
| Money | Creator Hub never holds or moves money; payments are recorded only |

## 3. Options compared

| | A. Responsive web (today) | B. PWA (installable) | C. Capacitor-style wrapper around the web app | D. Cross-platform native (React Native / Flutter) | E. Two native apps (Swift and Kotlin) |
|---|---|---|---|---|---|
| Build effort (one developer, from today) | none | about 3–5 days | about 2–4 weeks including store setup | about 3–5 months (rewrite the UI, re-implement auth, uploads, deal rooms) | 6+ months, two skill sets |
| Store presence | no | no (can be added later via wrappers) | yes | yes | yes |
| Home-screen icon, full-screen launch | no | yes | yes | yes | yes |
| Push notifications | no | yes on Android and Chrome; on iPhone only after being added to the Home Screen (iOS 16.4 and later) | yes | yes | yes |
| Camera / video capture | file picker only | file picker, plus camera capture through the same input | yes (plugin) | yes | yes |
| Offline | none | read-only shell and cached lists possible | same as PWA, plus local storage | full | full |
| Updates | instant | instant | web part instant, native shell needs store review | store review | store review |
| Ongoing cost | none | none | store fees plus upkeep | store fees plus two codebases' worth of upkeep | highest |
| Main risk | no re-engagement | iOS PWA limits | store rejection for a thin wrapper | rewrite drift from the web app | cost |

Store fees to budget: Apple Developer Program (about USD 99 per year) and Google Play (one-time registration, about USD 25). Re-verify current amounts before committing money; this document did not check live pricing.

## 4. Fit with the product

| Flow | Web / PWA is enough? | Native would add |
|---|---|---|
| Browse briefs and creators | Yes | Nicer scrolling and transitions |
| Apply with a note | Yes | Nothing meaningful |
| Offer and sign (Digital Handshake) | Yes; long text, tables and checkboxes work well | Biometric confirm for signing (nice-to-have) |
| Delivery upload (video) | Works through the file picker; large uploads on mobile networks need retry and progress handling | Background upload, resumable by the OS |
| Messages and notifications | Weak without push | Push on every platform without the home-screen step |
| Concept studio, reviews, settings | Yes | Nothing |

The only flows where native is clearly better are push-driven re-engagement and big-video upload. Both can be improved on the web (see 6).

## 5. Risks to check before any native work

1. **App-store review of wrappers.** Apple's guidelines reject apps that are only a website in a frame ("minimum functionality"). A wrapper needs real native value (push, share sheet, camera) to be accepted. Check the current guideline text.
2. **Payments rules.** Creator Hub charges no commission today and takes no payment, but a future Business subscription sold inside an iOS app could fall under Apple's in-app purchase rules, which matter for the "0% commission, simple subscription" model. Read current rules for subscriptions and for person-to-person services before building billing into an app.
3. **User-generated content rules.** Apps with a community feed need report, block and moderation tools. Creator Hub already has hide, mute, block and report; confirm each store's checklist against what exists.
4. **Account deletion.** Stores require in-app account deletion. Already present in Settings.
5. **Privacy disclosures.** Both stores need a data-use declaration; the existing SCHEMA.md and privacy page are a starting point.
6. **Auth.** A wrapper would use the same Supabase Auth; deep links for magic-link and password-reset emails need configuring per platform.
7. **Security review.** Anything native that stores tokens should use the platform keychain, not web storage.

## 6. Plan: what to do instead (all web, reversible)

1. Add a web app manifest, touch icons and a minimal service worker (cache the shell only; never cache authenticated API data). Effort 1–2 days.
2. Test "Add to Home Screen" on one iPhone and one Android phone, in light mode, with real screenshots.
3. Add web push for installed PWAs only after email notifications ship, so there is a reliable channel to compare against.
4. Improve large uploads on mobile: progress, retry, and a clear failure message.
5. Measure: share of sessions at 390 px or narrower, install rate, and notification opt-in rate. Add only privacy-respecting counts.

## 7. Triggers to revisit native (decide with numbers)

Revisit when at least two of these hold for a month:
- More than half of active users are on phones and re-engagement (return rate) is the limiting metric.
- PWA push opt-in or delivery is too weak on iPhone to matter.
- Creators ask repeatedly for background video upload or in-app capture.
- A funding or business reason exists for store presence (partnerships, discoverability).

If triggered, choose option C (wrapper around the web app, adding native push and camera) before any rewrite. Choose D only if the web code is being rewritten anyway.

## 8. Cost summary

| Path | One-time effort | Yearly fixed cost | Ongoing effort |
|---|---|---|---|
| Stay web | 0 | 0 | existing |
| PWA | 3–5 days | 0 | small |
| Wrapper | 2–4 weeks | about USD 99 + store registration | store releases, review handling |
| Cross-platform native | 3–5 months | same | second codebase |
| Two native apps | 6+ months | same | two codebases |

Effort figures are estimates for one experienced developer, not quotes.

## 9. Not done

No prototype, no store account, no manifest or service worker was added by this evaluation. The recommendation is the evaluation's output; the owner decides whether to proceed with step 1 of section 6.
