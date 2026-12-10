#!/usr/bin/env node
// Smoke check: node tools/check.js [--shot out.png] [--eval "js expression"] [--w 1600] [--h 900]
// Prints load errors; optional expression is evaluated in the page (JSON printed); optional screenshot.
const { open } = require('./harness.js');
(async () => {
  const a = process.argv.slice(2); const get = k => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : null; };
  const h = await open({ width: +get('w') || 1600, height: +get('h') || 900 });
  const ex = get('eval');
  if (ex) { try { console.log('EVAL:', JSON.stringify(await h.page.evaluate(ex), null, 1)); } catch (e) { console.log('EVAL ERROR:', e.message); } }
  if (get('shot')) await h.shot(get('shot'));
  await new Promise(r => setTimeout(r, 300));
  const errs = await h.errors();
  console.log(errs.length ? 'ERRORS (' + errs.length + '):\n' + errs.join('\n') : 'NO ERRORS');
  await h.close();
})();
