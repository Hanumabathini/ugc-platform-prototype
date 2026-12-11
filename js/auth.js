/* CreatorsHire sign-in pages, wired to Supabase Auth (no demo accounts, no fake logins). */

(function () {

  var A = window.CH_AUTH;

  var sb = A.client;

  var $ = function (id) { return document.getElementById(id); };

  var params = new URLSearchParams(location.search);

  var hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));

  if (params.get('deleted') === '1') { var del = $('accountDeleted'); if (del) del.hidden = false; } // HC-03.12

  var VIEWS = ['login', 'signup', 'verify', 'forgot', 'reset', 'link', 'welcome'];

  var TITLES = { login: 'Log in', signup: 'Join', verify: 'Check your email', forgot: 'Reset password', reset: 'Choose a new password', link: 'Link not valid', welcome: 'Welcome' };

  var PENDING = 'ch.pendingEmail';

  var RESEND_WAIT = 60; // Supabase allows one email per address per 60 seconds by default

  function show(view) {

    if (VIEWS.indexOf(view) < 0) view = 'login';

    VIEWS.forEach(function (v) { $('view-' + v).hidden = v !== view; });

    document.title = TITLES[view] + ', CreatorsHire';

    show.current = view;

    if (view === 'verify') initVerify();

    if (view === 'signup') initSignup();

  }

  function goApp() {

    location.replace(A.appUrl + A.safeNext(params.get('next')));

  }

  function store(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} }

  function read(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function pwRules(v) { return { len: v.length >= 8, letter: /[A-Za-z]/.test(v), num: /[0-9]/.test(v) }; }

  function pwOk(v) { var r = pwRules(v); return r.len && r.letter && r.num; }

  function setErr(inputId, msg) {

    var el = $(inputId), e = $(inputId + 'Err');

    if (e) e.textContent = msg || '';

    if (el) { if (msg) { el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-errormessage', inputId + 'Err'); } else { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-errormessage'); } }

    return !msg;

  }

  function busy(btn, on, label) {

    if (on) { btn.dataset.label = btn.textContent; btn.textContent = label; btn.disabled = true; }

    else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = !A.configured; }

  }

  function firstInvalid(form) { var f = form.querySelector('[aria-invalid=true]'); if (f) f.focus(); }

  // Turn Supabase errors into what went wrong and what to do next.

  function friendly(err, ctx) {

    var code = err && (err.code || ''), status = err && err.status;

    if (!err) return '';

    if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || status === 429)

      return 'Too many attempts in a short time. Wait a minute, then try again.';

    if (err.name === 'AuthRetryableFetchError' || status === 0 || /fetch|network/i.test(err.message || ''))

      return "We couldn't reach CreatorsHire. Check your connection and try again.";

    if (code === 'user_banned' || /banned/i.test(err.message || ''))

      return 'This account is suspended. If you think this is a mistake, contact CreatorsHire support.';

    if (ctx === 'login' && (code === 'invalid_credentials' || status === 400))

      return 'That email and password don\'t match an account. Check both and try again, or reset your password.';

    if (code === 'weak_password') return 'That password is too easy to guess. Make it longer, or mix in more numbers and letters.';

    if (code === 'same_password') return "That's your current password. Choose a new one.";

    if (code === 'signup_disabled') return 'New accounts are paused right now. Please try again later.';

    if (code === 'user_already_exists' || code === 'email_exists')

      return "We couldn't create an account with those details. If you've joined before, log in or reset your password.";

    if (code === 'session_not_found' || code === 'session_expired' || status === 401 || status === 403)

      return 'Your reset link has expired. Ask for a new one.';

    return 'Something went wrong on our side. Please try again in a moment.';

  }

  /* ---------- show / hide password ---------- */

  document.querySelectorAll('.pw-toggle').forEach(function (b) {

    b.addEventListener('click', function () {

      var inp = $(b.getAttribute('aria-controls')), reveal = inp.type === 'password';

      inp.type = reveal ? 'text' : 'password';

      b.textContent = reveal ? 'Hide' : 'Show';

      b.setAttribute('aria-pressed', String(reveal));

      b.setAttribute('aria-label', (reveal ? 'Hide' : 'Show') + ' password');

    });

    b.setAttribute('aria-label', 'Show password');

  });

  /* ---------- live password rules ---------- */

  function bindRules(inputId, listId) {

    var inp = $(inputId), list = $(listId);

    inp.addEventListener('input', function () {

      var r = pwRules(inp.value);

      list.querySelectorAll('li').forEach(function (li) { li.classList.toggle('ok', !!r[li.dataset.rule]); });

      if (inp.getAttribute('aria-invalid') && pwOk(inp.value)) setErr(inputId, '');

    });

  }

  bindRules('suPassword', 'suRules');

  bindRules('rsPassword', 'rsRules');

  /* ---------- log in ---------- */

  $('loginForm').addEventListener('submit', async function (e) {

    e.preventDefault();

    var email = $('loginEmail').value.trim(), pw = $('loginPassword').value;

    $('loginMsg').textContent = '';

    var ok = setErr('loginEmail', !email ? 'Enter your email.' : !EMAIL_RE.test(email) ? 'Enter an email like name@example.com.' : '');

    ok = setErr('loginPassword', pw ? '' : 'Enter your password.') && ok;

    if (!ok) return firstInvalid(this);

    if (!A.configured) return;

    var btn = $('loginSubmit'); busy(btn, true, 'Logging in…');

    var res = await sb.auth.signInWithPassword({ email: email, password: pw });

    if (res.error) {

      busy(btn, false);

      if (res.error.code === 'email_not_confirmed') { store(PENDING, email); store('ch.resendAt', null); show('verify'); return; }

      $('loginMsg').textContent = friendly(res.error, 'login');

      return;

    }

    goApp();

  });

  /* ---------- sign up ---------- */

  var chosenRole = null;

  function initSignup() {

    var pre = params.get('role');

    if (!chosenRole && (pre === 'creator' || pre === 'business')) {

      var r = document.querySelector('input[name=role][value=' + pre + ']'); if (r) r.checked = true;

    }

  }

  function signupStep(n) {

    $('roleForm').hidden = n !== 1;

    $('signupForm').hidden = n !== 2;

    if (n === 1) {

      $('signupTitle').textContent = 'Who are you here as?';

      $('signupStandfirst').textContent = "This decides the home you'll land in. Creators and businesses each get their own space, built for the work they do.";

    } else {

      var biz = chosenRole === 'business';

      $('signupTitle').textContent = biz ? 'Tell us about you and your brand.' : 'Tell us who you are.';

      $('signupStandfirst').textContent = biz

        ? 'Your brand hires here, through the people who run it. The Founding Cohort includes your first 5 hires free.'

        : 'Your profile is how brands that fit your work find you — and how you set your terms.';

      $('chosenRole').textContent = biz ? 'business' : 'creator';

      $('companyField').hidden = !biz;

      $('suCompany').required = biz;

      $('suName').focus();

    }

  }

  $('roleForm').addEventListener('submit', function (e) {

    e.preventDefault();

    var r = document.querySelector('input[name=role]:checked');

    if (!r) { $('roleErr').textContent = 'Choose Creator or Business to continue.'; document.querySelector('input[name=role]').focus(); return; }

    $('roleErr').textContent = '';

    chosenRole = r.value;

    signupStep(2);

  });

  document.querySelectorAll('input[name=role]').forEach(function (r) { r.addEventListener('change', function () { $('roleErr').textContent = ''; }); });

  $('changeRole').addEventListener('click', function () { signupStep(1); var r = document.querySelector('input[name=role]:checked'); if (r) r.focus(); });

  $('signupForm').addEventListener('submit', async function (e) {

    e.preventDefault();

    $('signupMsg').textContent = '';

    var name = $('suName').value.trim(), company = $('suCompany').value.trim();

    var email = $('suEmail').value.trim(), pw = $('suPassword').value, biz = chosenRole === 'business';

    var ok = setErr('suName', !name ? 'Enter your name.' : name.length > 80 ? 'Keep your name under 80 characters.' : '');

    if (biz) ok = setErr('suCompany', company ? '' : 'Enter your brand or company name.') && ok; else setErr('suCompany', '');

    ok = setErr('suEmail', !email ? 'Enter your email.' : !EMAIL_RE.test(email) ? 'Enter an email like name@example.com.' : '') && ok;

    ok = setErr('suPassword', !pw ? 'Choose a password.' : pwOk(pw) ? '' : 'Your password needs every rule above ticked.') && ok;

    if (!ok) return firstInvalid(this);

    if (!A.configured) return;

    var data = { role: chosenRole, full_name: name };

    if (biz) data.company_name = company;

    var btn = $('signupSubmit'); busy(btn, true, 'Creating your account…');

    var res = await sb.auth.signUp({ email: email, password: pw, options: { data: data, emailRedirectTo: A.authUrl + '?view=welcome' } });

    busy(btn, false);

    if (res.error) {

      if (res.error.code === 'weak_password') { setErr('suPassword', friendly(res.error)); $('suPassword').focus(); return; }

      $('signupMsg').textContent = friendly(res.error, 'signup');

      return;

    }

    /* Audit log (admin console): guarded — admin.js is not loaded on this
       page, so this is a no-op here unless the console's script is present. */
    if (typeof window.CH_ADMIN_LOG === 'function') window.CH_ADMIN_LOG('auth.signup', 'Account created: ' + (biz ? 'business' : 'creator') + ', ' + email + '.');

    if (res.data && res.data.session) { goApp(); return; } // project has email confirmation switched off

    store(PENDING, email);

    store('ch.resendAt', String(Date.now() + RESEND_WAIT * 1000));

    history.replaceState(null, '', 'auth.html?view=verify');

    show('verify');

  });

  /* ---------- check your email + resend ---------- */

  var timer = null;

  function initVerify() {

    var email = read(PENDING);

    $('verifyEmail').textContent = email || 'your address';

    var btn = $('resendBtn');

    if (!email) { btn.hidden = true; $('resendMsg').textContent = 'To get a new link, log in with your email and password.'; return; }

    tick();

  }

  function tick() {

    clearInterval(timer);

    var btn = $('resendBtn');

    function upd() {

      var left = Math.ceil(((+read('ch.resendAt') || 0) - Date.now()) / 1000);

      if (left > 0) { btn.disabled = true; btn.textContent = 'Send again in ' + left + 's'; }

      else { clearInterval(timer); btn.disabled = !A.configured; btn.textContent = 'Send the link again'; }

    }

    upd(); timer = setInterval(upd, 1000);

  }

  $('resendBtn').addEventListener('click', async function () {

    var email = read(PENDING); if (!email || !A.configured) return;

    var btn = this; btn.disabled = true; btn.textContent = 'Sending…';

    var res = await sb.auth.resend({ type: 'signup', email: email, options: { emailRedirectTo: A.authUrl + '?view=welcome' } });

    store('ch.resendAt', String(Date.now() + RESEND_WAIT * 1000));

    $('resendMsg').textContent = res.error ? friendly(res.error) : 'Sent. Give it a minute, and check spam too.';

    tick();

  });

  /* ---------- forgot password (never says whether the email exists) ---------- */

  $('forgotForm').addEventListener('submit', async function (e) {

    e.preventDefault();

    $('forgotMsg').textContent = '';

    var email = $('fgEmail').value.trim();

    if (!setErr('fgEmail', !email ? 'Enter your email.' : !EMAIL_RE.test(email) ? 'Enter an email like name@example.com.' : '')) return firstInvalid(this);

    if (!A.configured) return;

    var btn = $('forgotSubmit'); busy(btn, true, 'Sending…');

    var res = await sb.auth.resetPasswordForEmail(email, { redirectTo: A.authUrl + '?view=reset' });

    busy(btn, false);

    var err = res.error;

    // Only connection and rate-limit problems are shown; anything else gets the same answer as success.

    if (err && (err.status === 429 || err.status === 0 || err.name === 'AuthRetryableFetchError')) { $('forgotMsg').textContent = friendly(err); return; }

    $('forgotEmailShown').textContent = email;

    $('forgotForm').hidden = true; $('forgotDone').hidden = false;

  });

  /* ---------- choose a new password ---------- */

  $('resetForm').addEventListener('submit', async function (e) {

    e.preventDefault();

    $('resetMsg').textContent = '';

    var pw = $('rsPassword').value, c = $('rsConfirm').value;

    var ok = setErr('rsPassword', !pw ? 'Choose a new password.' : pwOk(pw) ? '' : 'Your password needs every rule above ticked.');

    ok = setErr('rsConfirm', !c ? 'Type the new password again.' : c !== pw ? "The two passwords don't match." : '') && ok;

    if (!ok) return firstInvalid(this);

    if (!A.configured) return;

    var btn = $('resetSubmit'); busy(btn, true, 'Saving…');

    var res = await sb.auth.updateUser({ password: pw });

    busy(btn, false);

    if (res.error) {

      if (res.error.code === 'weak_password' || res.error.code === 'same_password') { setErr('rsPassword', friendly(res.error)); return; }

      $('resetMsg').textContent = friendly(res.error, 'reset');

      return;

    }

    $('resetForm').hidden = true; $('resetDone').hidden = false;

    $('resetContinue').focus();

  });

  /* ---------- start ---------- */

  async function start() {

    var view = params.get('view') || 'login';

    if (!A.configured) {

      $('notConfigured').hidden = false;

      // The public prototype can be explored without credentials only before
      // any backend configuration exists. Do not create a session or account.

      var cfg = window.CH_AUTH_CONFIG;

      if (cfg && cfg.url === '' && cfg.publishableKey === '') {

        var demo = document.createElement('a');

        demo.id = 'chDemoLink';

        demo.className = 'btn';

        demo.href = A.appUrl + '?demo=1' + A.safeNext(params.get('next'));

        demo.textContent = 'Explore full demo — no login required';

        demo.style.marginTop = '16px';

        $('notConfigured').appendChild(demo);

        document.querySelectorAll('#loginForm input, #signupForm input, #forgotForm input').forEach(function (input) { input.disabled = true; });

      }

      document.querySelectorAll('button[type=submit], #resendBtn').forEach(function (b) { b.disabled = true; });

      if (view === 'reset' || view === 'welcome') view = 'link';

      show(view);

      if (view === 'signup') signupStep(1);

      return;

    }

    // Email links that failed come back with an error instead of a code.

    if (params.get('error') || hashParams.get('error') || params.get('error_code') || hashParams.get('error_code')) {

      history.replaceState(null, '', 'auth.html?view=link');

      show('link'); return;

    }

    var hadCode = params.has('code');

    var recovery = false;

    sb.auth.onAuthStateChange(function (event) { if (event === 'PASSWORD_RECOVERY') recovery = true; });

    // getSession waits for the client to finish exchanging any ?code= from an email link.

    var got = await sb.auth.getSession();

    var session = got.data && got.data.session;

    if (hadCode) history.replaceState(null, '', 'auth.html?view=' + encodeURIComponent(view));

    if (view === 'reset') {

      if (session) { show('reset'); $('rsPassword').focus(); } else show('link');

      return;

    }

    if (view === 'welcome') {

      if (session) {

        store(PENDING, null);

        var role = A.appRole(session.user);

        $('welcomeText').textContent = role === 'brand' ? 'Opening your business home…' : 'Opening your creator home…';

        show('welcome');

        setTimeout(goApp, 900);

        $('welcomeContinue').hidden = false;

      } else show('link');

      return;

    }

    if (session && (view === 'login' || view === 'signup')) { goApp(); return; }

    show(view);

    if (view === 'signup') signupStep(1);

  }

  start();

})();
