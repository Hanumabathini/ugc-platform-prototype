/* Supabase connection for Creator Hub sign-in.

   Both values come from the Supabase dashboard: Project Settings → API Keys / Data API.

   The publishable ("anon public") key is meant to be public: it only lets a browser do what
   Row Level Security on each table allows. NEVER put the service_role / secret key here.

   While either value is empty, sign-in is switched off and the app stays locked. */

window.CH_AUTH_CONFIG = {

  url: 'https://fzslnrmxewcthtjnqqhy.supabase.co',

  publishableKey: 
'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ6c2xucm14ZXdjdGh0am5xcWh5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNzkwNzIsImV4cCI6MjExMTg1NTA3Mn0.tTU7FrAw3gd1Sqgbhc1i0U_IWwg15JioD1CyERd9DJY'

};
