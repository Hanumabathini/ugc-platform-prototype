/* Supabase connection for CreatorsHire sign-in.

   Both values come from the Supabase dashboard: Project Settings → API Keys / Data API.

   The publishable ("anon public") key is meant to be public: it only lets a browser do what
   Row Level Security on each table allows. NEVER put the service_role / secret key here.

   While either value is empty, sign-in is switched off and the app stays locked. */

/* Feature switches: ONE list for every optional feature. Set a feature to false to turn it off everywhere
   (its screens, buttons and server calls disappear) without touching its code; set it back to true to restore it.
   A feature missing from this list counts as on. Each feature lives in its own pull request, so it can also be
   reverted cleanly. Server functions stay in place when a switch is off; they are simply not called.
   Documented in docs/FEATURE-SWITCHES.md; tests/feature-switch-list.test.js checks this list against the code.
   The line at the end of this file keeps payment_presets off whatever is set before it (see PR 180). */
window.CH_FEATURES = Object.assign({
  // Platform upgrades (December 2026)
  brief_recs: true,         // 1. Recommended creators on each brief (+ E3 match reasons)
  rate_card: true,          // 2. Rate card, "Fits your rate", public media kit (kit.html)
  video_notes: true,        // 3. Timestamped video feedback on delivery rounds
  usage_tracker: true,      // 4. Usage-rights tracker and renewal offers
  hire_again: true,         // 5. Hire again from a finished deal
  verified_socials: true,   // 6. Verified TikTok / Instagram handles
  pwa: true,                // 7. Installable app and push notifications
  invoice_reminders: true,  // 8. Invoices from agreed terms and polite payment reminders
  // Research ideas (December 2026)
  offer_health: true,       // B1. Offer health check in the Digital Handshake
  revision_scope: true,     // C2. Revision scope tags and add-on offers
  kickoff: true,            // C1. Kick-off checklist
  closeout: true,           // A4. Applicant close-out
  responsiveness: true,     // A5. Responsiveness stats
  verified_business: true,  // A3. Verified business badge
  brief_presets: true,      // A1. Brief presets and clarity meter
  brief_qa: true,           // A2. Brief Q&A and screening question
  payment_presets: false,   // B2. Kill fee and payment presets (off until 20261203132000 is live; see the line at the end)
  disclosure: true,         // B4. Disclosure requirement
  progress_steps: true,     // C3. Progress steps and "ask for an update"
  review_dimensions: true,  // D1. Review dimensions
  intro_video: true,        // E1. Intro video link
  packages: true,           // E2. Packages on the rate card
  match_reasons: true,      // E3. Why this match + recommended briefs
  creator_home: true,       // R1. Creator home: greeting, summary row, monthly checklist
  pipeline_board: true,     // R2. Deals pipeline board
  brand_kit: true,          // R3. Brand kit on briefs
  social_stats: true        // R4. Social stats on creator profiles
}, window.CH_FEATURES || {});

window.CH_AUTH_CONFIG = {

  url: 'https://fzslnrmxewcthtjnqqhy.supabase.co',

  publishableKey: 
'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ6c2xucm14ZXdjdGh0am5xcWh5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNzkwNzIsImV4cCI6MjExMTg1NTA3Mn0.tTU7FrAw3gd1Sqgbhc1i0U_IWwg15JioD1CyERd9DJY'

};

/* Feature switches for research ideas. A module whose key is false here does nothing and reads nothing.
   payment_presets (idea B2): off until migration 20261203132000_payment_presets.sql is applied to the live
   project. Without it the cancel form shows "Could not read the kill fee" (deal_kill_fee is missing). */
window.CH_FEATURES = Object.assign({}, window.CH_FEATURES, { payment_presets: false });
