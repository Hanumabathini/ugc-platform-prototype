/* HC-16.08 no unintended payment or checkout paths (no network, no browser). CreatorsHire takes 0% commission and processes
 * no money: businesses pay creators directly, and the deal room only records that. Phase 2 subscriptions are not for sale.
 * Fails when a tracked page, script or style:
 * - links to, posts to or loads anything from a payment processor or checkout host;
 * - has a card, CVC or bank-account entry field;
 * - has a button or link that sells something (upgrade, subscribe, buy, checkout, pay now, start trial, add to cart);
 * - sends a request to a host other than the Supabase project (fetch / XMLHttpRequest / sendBeacon / WebSocket / form action);
 * and checks that the plans page lists Phase 2 as unavailable with no enabled purchase control.
 * Words that only NAME a way two parties pay each other (the payment-rail labels in the deal room) are allowed.
 * node tests/payment-paths.test.js */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, name, info) => { if (c) { pass++; console.log('ok   ' + name); } else { fail++; console.log('FAIL ' + name + (info ? ' :: ' + info : '')); } };

const files = execSync('git ls-files', { cwd: ROOT }).toString().split('\n').filter(Boolean);
const code = files.filter(f => /\.(html|js|css)$/.test(f) && !/^(tests|node_modules|qa-|js\/vendor|command-center\/fixtures)/.test(f) && !/\.min\.js$/.test(f));
ok(code.length > 30, 'pages, scripts and styles found', code.length);
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
function strip(f, s) {            // drop comments so "no checkout" notes do not trip the scan
  if (/\.html$/.test(f)) s = s.replace(/<!--[\s\S]*?-->/g, '');
  return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'`\\])\/\/[^\n]*/g, '$1');
}
const found = (re, pick) => { const out = []; for (const f of code) { const s = strip(f, src(f)); for (const m of s.matchAll(re)) out.push(f + ': ' + (pick ? pick(m) : m[0]).slice(0, 90)); } return out; };

const HOSTS = 'stripe\\.com|stripe\\.network|paypal\\.com|paypalobjects\\.com|paddle\\.com|lemonsqueezy\\.com|gumroad\\.com|square\\.link|squareup\\.com|venmo\\.com|cash\\.app|razorpay\\.com|braintreegateway\\.com|checkout\\.com|adyen\\.com|klarna\\.com|affirm\\.com|buy\\.stripe|pay\\.google\\.com|applepay|shopify\\.com|chargebee\\.com|recurly\\.com|wise\\.com|payoneer\\.com';
const hostRefs = found(new RegExp('(?:https?:)?//[a-z0-9.-]*(?:' + HOSTS + ')', 'gi'));
ok(hostRefs.length === 0, 'no link, script or request goes to a payment processor or checkout host', hostRefs.join(' | '));

const card = found(/autocomplete\s*=\s*["']?(?:cc-|payment)|name\s*=\s*["'](?:card[-_ ]?number|cvc|cvv|iban|routing[-_ ]?number|account[-_ ]?number)["']|id\s*=\s*["'](?:card[-_ ]?number|cvc|cvv)["']|data-stripe|<(?:input|label)[^>]*>\s*(?:card number|cvc|cvv|security code)/gi);
ok(card.length === 0, 'no card, CVC or bank-account entry field', card.join(' | '));

const sells = found(/<(button|a)\b[^>]*>\s*(?:<[^>]+>\s*)*[^<]{0,40}\b(upgrade|subscribe|buy now|buy |checkout|check out|pay now|pay with|start (?:your )?(?:free )?trial|add to cart|purchase|go premium|get premium)\b[^<]{0,40}</gi);
ok(sells.length === 0, 'no button or link sells anything', sells.join(' | '));

// Requests may only go to the Supabase project (URL from auth-config.js) or to the same site.
const cfg = src('js/auth-config.js'); const proj = (cfg.match(/url:\s*'(https:\/\/[^']+)'/) || [])[1] || '';
ok(/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(proj), 'auth-config.js points at one Supabase project', proj);
const reqs = found(/(?:fetch|sendBeacon|XMLHttpRequest[^;]{0,40}open|new WebSocket|new EventSource)\s*\(\s*(?:[^,)]*,\s*)?["'`](https?:|wss?:)\/\/[^"'`]+/gi);
// js/monitor-live.js reads the public GitHub Actions status of the health check (no account data, no money).
const ALLOWED = [proj.replace('https://', ''), 'api.github.com/repos/'];
ok(reqs.filter(r => !ALLOWED.some(a => r.includes(a))).length === 0, 'every outgoing request targets the Supabase project (or the public health-check status)', reqs.join(' | '));
const forms = found(/<form\b[^>]*\baction\s*=\s*["']\s*(?:https?:)?\/\/[^"']+/gi);
ok(forms.length === 0, 'no form posts to another site', forms.join(' | '));

// Phase 2 stays unavailable: the plans page marks it so and offers no enabled control for it.
const plans = strip('js/plans.js', src('js/plans.js'));
ok(/Phase 2/i.test(src('js/plans.js')) && /unavailable|not available|not for sale|coming/i.test(plans), 'plans.js labels Phase 2 tiers as unavailable');
const enabled = (plans.match(/<button\b(?![^>]*\bdisabled\b)[^>]*>/gi) || []).filter(b => !/data-plan-toggle|aria-expanded|type="button" class="[^"]*tab/i.test(b));
ok(enabled.length === 0, 'plans.js draws no enabled buttons', enabled.join(' | '));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
