const { chromium } = require('../../tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chromium' }); const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + path.resolve(__dirname, 'shapes-contact.html'));
  await p.screenshot({ path: process.argv[2] || '/tmp/contact.png', fullPage: true });
  console.log('errors', errs); await b.close();
})();
