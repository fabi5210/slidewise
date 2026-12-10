// Shared headless-browser test harness for Slidewise.  Usage from any script:
//   const { open } = require('/abs/path/to/tools/harness.js');
//   const h = await open({ width: 1600, height: 900 });       // loads slidewise/index.html over file://
//   const r = await h.page.evaluate(() => SW.store.state.deck.slides.length);
//   await h.shot('/abs/out.png');  console.log(h.errors());   await h.close();
// h.errors() -> console errors + uncaught exceptions + SW.errors collected so far.
const path = require('path');
const { chromium } = require('playwright');
const INDEX = path.resolve(__dirname, '..', 'slidewise', 'index.html');
async function open(opts = {}) {
  const browser = await chromium.launch({ headless: true, channel: 'chromium' });
  const ctx = await browser.newContext({ viewport: { width: opts.width || 1600, height: opts.height || 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push('console.error: ' + m.text()); if (m.type() === 'warning' && /\[SW/.test(m.text())) errs.push('warn: ' + m.text()); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message + (e.stack ? '\n' + e.stack.split('\n').slice(0, 3).join('\n') : '')));
  page.on('requestfailed', r => errs.push('requestfailed: ' + r.url().split('/').slice(-2).join('/')));
  await page.goto('file://' + INDEX + (opts.hash || ''));
  await page.waitForFunction(() => document.documentElement.getAttribute('data-sw-ready') === '1', null, { timeout: 15000 }).catch(() => errs.push('TIMEOUT waiting for data-sw-ready'));
  return {
    page, browser,
    errors: async () => errs.concat((await page.evaluate(() => (window.SW && SW.errors) || []).catch(() => [])).map(e => `SW.error: ${e.msg} @${e.src}:${e.line}`)),
    shot: (file, o = {}) => page.screenshot(Object.assign({ path: file }, o)),
    close: () => browser.close()
  };
}
module.exports = { open, INDEX };
