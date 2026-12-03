/* Supabase connection for Creator Hub sign-in.
   Both values come from the Supabase dashboard: Project Settings → API Keys / Data API.
   The publishable ("anon public") key is meant to be public: it only lets a browser do what
   Row Level Security on each table allows. NEVER put the service_role / secret key here.
   While either value is empty, sign-in is switched off and the app stays locked. */
window.CH_AUTH_CONFIG = {
  url: '',
  publishableKey: ''
};
