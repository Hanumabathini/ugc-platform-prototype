/* Feature switches (docs/FEATURE-SWITCHES.md): the one list in js/auth-config.js against the code.
 * Fails when code reads CH_FEATURES.<key> for a key that is not in the list, when a key is listed twice,
 * or when a listed value is not true/false. node tests/feature-switch-list.test.js
 * (tests/feature-switches.test.js separately guards that payment_presets stays off until its migration is live.) */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, name, info) => { if (c) { pass++; console.log('ok   ' + name); } else { fail++; console.log('FAIL ' + name + (info ? ' :: ' + info : '')); } };

const src = fs.readFileSync(path.join(ROOT, 'js/auth-config.js'), 'utf8');
const block = (src.match(/window\.CH_FEATURES = Object\.assign\(\{([\s\S]*?)\}, window\.CH_FEATURES \|\| \{\}\);/) || [])[1] || '';
ok(block.length > 0, 'js/auth-config.js defines window.CH_FEATURES as one list');
const keys = [...block.matchAll(/^\s*([a-z_]+):\s*(\w+)/gm)].map(m => [m[1], m[2]]);
const names = keys.map(k => k[0]);
ok(names.length >= 1, 'the list has keys', names.length);
ok(new Set(names).size === names.length, 'no key is listed twice', names.filter((n, i) => names.indexOf(n) !== i).join(', '));
ok(keys.every(k => k[1] === 'true' || k[1] === 'false'), 'every value is true or false', keys.filter(k => k[1] !== 'true' && k[1] !== 'false').map(k => k[0]).join(', '));
global.window = {};
require(path.join(ROOT, 'js/auth-config.js'));
ok(window.CH_FEATURES && Object.keys(window.CH_FEATURES).length === names.length, 'the list loads in a browser-like global');
global.window = { CH_FEATURES: { pwa: false } };
delete require.cache[require.resolve(path.join(ROOT, 'js/auth-config.js'))];
require(path.join(ROOT, 'js/auth-config.js'));
ok(window.CH_FEATURES.pwa === false && window.CH_FEATURES.rate_card === true, 'a value set before the file loads (tests, overrides) wins');

const used = new Set();
for (const dir of ['js', 'command-center']) {
  const d = path.join(ROOT, dir);
  if (!fs.existsSync(d)) continue;
  for (const f of fs.readdirSync(d).filter(x => x.endsWith('.js') && x !== 'auth-config.js')) {
    for (const m of fs.readFileSync(path.join(d, f), 'utf8').matchAll(/CH_FEATURES\.([a-z_]+)/g)) used.add(m[1] + ' (' + dir + '/' + f + ')');
  }
}
const missing = [...used].filter(u => !names.includes(u.split(' ')[0]));
ok(missing.length === 0, 'every switch the code reads is in the list', missing.join(', '));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
