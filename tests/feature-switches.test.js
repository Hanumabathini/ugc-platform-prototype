/* Offline guard: the deployed js/auth-config.js switches off research ideas whose migrations are not live yet.
 *   payment_presets (B2) is false, and with it js/payment-presets-live.js adds nothing (no CH_PAYMENT_PRESETS).
 * Run: node tests/feature-switches.test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
function ok(c, n) { if (c) { pass++; console.log('ok  ', n); } else { fail++; console.log('FAIL', n); } }
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const win = {}; win.window = win;
vm.runInNewContext(read('js/auth-config.js'), win);
ok(win.CH_AUTH_CONFIG && /^https:\/\//.test(win.CH_AUTH_CONFIG.url), 'auth-config still sets the project URL');
ok(win.CH_FEATURES && win.CH_FEATURES.payment_presets === false, 'payment_presets (B2) is switched off');
vm.runInNewContext(read('js/payment-presets-live.js'), win);
ok(!win.CH_PAYMENT_PRESETS, 'with the switch off, payment-presets-live.js adds nothing');
const html = read('index.html');
ok(html.indexOf('js/auth-config.js') > -1 && html.indexOf('js/auth-config.js') < html.indexOf('js/payment-presets-live.js'), 'index.html loads auth-config.js before payment-presets-live.js');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
