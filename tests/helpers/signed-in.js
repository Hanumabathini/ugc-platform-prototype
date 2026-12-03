/* Test helper: opens the locked app as a signed-in user without a Supabase project.
   Points js/auth-config.js at a stub project and seeds a supabase-js session in localStorage,
   which is exactly where supabase-js keeps a real session. role: 'creator' | 'business' | undefined;
   company: optional company_name, as the business signup form stores it. */
const STUB = 'https://stub-project.supabase.test';
module.exports = async function signedIn(ctx, opts = {}) {
  await ctx.route('**/js/auth-config.js', r => r.fulfill({ contentType: 'text/javascript',
    body: `window.CH_AUTH_CONFIG={url:'${STUB}',publishableKey:'sb_publishable_test'};` }));
  await ctx.route(STUB + '/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const meta = { full_name: opts.name || 'Test Member' };
  if (opts.role) meta.role = opts.role;
  if (opts.company) meta.company_name = opts.company;
  const session = { access_token: 'e30.' + Buffer.from(JSON.stringify({ exp })).toString('base64url') + '.sig', token_type: 'bearer',
    expires_in: 3600, expires_at: exp, refresh_token: 'test-refresh',
    user: { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', email: 'member@example.com', user_metadata: meta, app_metadata: {} } };
  await ctx.addInitScript(s => { try { localStorage.setItem('sb-stub-project-auth-token', s); } catch (e) {} }, JSON.stringify(session));
};
