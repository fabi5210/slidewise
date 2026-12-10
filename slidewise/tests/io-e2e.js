// node tests/io-e2e.js <outDir>
const path = require('path'), fs = require('fs');
const { open } = require(path.resolve(__dirname, '../../tools/harness.js'));
const dir = process.argv[2] || require('os').tmpdir();
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
(async () => {
  const h = await open(), p = h.page;
  await p.evaluate(async () => {
    const M = SW.model, E = (t, o) => M.newElement(t, o), T = M.textBodyFromString;
    const c = document.createElement('canvas'); c.width = 80; c.height = 60; const g = c.getContext('2d'); g.fillStyle = '#e07020'; g.fillRect(0, 0, 80, 60);
    const img = await SW.media.add(c.toDataURL());
    SW.store.mutate('setup', d => {
      while (d.slides.length < 3) d.slides.push(M.newSlide(d, d.slides[0].layoutId));
      const [a, b, s3] = d.slides;
      a.elements.forEach((el, i) => { el.text = T(i ? 'Subtitle & <text>' : 'Quarterly Review'); });
      a.notes = T('Speaker notes here');
      a.transition = { type: 'push', dir: 'l', dur: 1, onClick: true, after: 3 };
      b.elements = [
        E('shape', { id: 'r', prst: 'roundRect', x: 60, y: 60, w: 300, h: 160, text: T('Rounded\nTwo lines'), fill: { type: 'gradient', kind: 'linear', angle: 90, stops: [{ pos: 0, color: '#ff0000' }, { pos: 1, color: { scheme: 'accent2' } }] }, line: { type: 'solid', color: '#000000', w: 2, dash: 'dash' }, effects: { shadow: { type: 'outer', color: '#000000', blur: 4, dist: 3, angle: 45 } } }),
        E('image', { id: 'i', src: img, x: 420, y: 60, w: 240, h: 180 }),
        E('shape', { id: 'l', prst: 'straightConnector1', x: 60, y: 300, w: 300, h: 80, line: { type: 'solid', color: '#0000ff', w: 3, tail: { type: 'triangle' } } }),
        E('table', { id: 't', x: 60, y: 420, w: 480, h: 80, table: { cols: [240, 240], rows: [{ h: 40, cells: [{ text: T('A') }, { text: T('B') }] }, { h: 40, cells: [{ text: T('1') }, { text: T('2') }] }], style: '', flags: { firstRow: true, bandRow: true } } }),
        E('chart', { id: 'c', x: 700, y: 300, w: 480, h: 320, chart: { kind: 'column', grouping: 'clustered', title: { show: true, text: 'Sales' }, legend: { show: true, pos: 'b' }, cats: ['Q1', 'Q2'], series: [{ name: 'North', vals: [3, 5] }, { name: 'South', vals: [4, 2] }], axes: { cat: { show: true }, val: { show: true, grid: true } }, labels: { show: false } } }),
        E('group', { id: 'g', x: 700, y: 60, w: 300, h: 100, children: [E('shape', { prst: 'ellipse', x: 700, y: 60, w: 100, h: 100 }), E('shape', { prst: 'star5', x: 900, y: 60, w: 100, h: 100 })] }),
        E('shape', { id: 'f', custGeom: { w: 100, h: 100, paths: [{ d: 'M0 0 L100 0 Q100 100 50 100 A50 50 0 0 1 0 50 Z' }] }, x: 420, y: 270, w: 100, h: 100, rot: 20 })
      ];
      b.anims = [{ id: 'a1', target: 'r', effect: 'fly', cat: 'entrance', trigger: 'click', dur: .5, delay: 0, dir: 'left' },
        { id: 'a2', target: 'i', effect: 'spin', cat: 'emphasis', trigger: 'after', dur: 1, delay: 0 },
        { id: 'a3', target: 'c', effect: 'fade', cat: 'exit', trigger: 'click', dur: .5, delay: .2 }];
      s3.hidden = true; s3.background = { type: 'solid', color: '#103050' };
      d.customShows = [{ id: 'cs', name: 'Short', slideIds: [a.id, b.id] }];
    });
  });
  const b64 = fn => p.evaluate(`(async()=>{const b=await (${fn})(); return (await SW.util.blobToDataUrl(b)).split(',')[1]})()`);
  const save = async (name, fn) => { const buf = Buffer.from(await b64(fn), 'base64'); fs.writeFileSync(path.join(dir, name), buf); return buf; };
  const pptx = await save('deck.pptx', '() => SW.io.exportPptx(SW.store.deck())');
  ok(pptx.length > 5000, 'pptx exported ' + pptx.length);
  const r = await p.evaluate(async () => {
    const d = await SW.io.importPptx(await (await SW.io.exportPptx(SW.store.deck())).arrayBuffer());
    return { n: d.slides.length, types: d.slides[1].elements.map(e => e.type), text: SW.model.textOf(d.slides[0].elements[0].text), notes: SW.model.textOf(d.slides[0].notes),
      tr: d.slides[0].transition, anims: d.slides[1].anims.map(a => [a.effect, a.cat, a.trigger]), hidden: d.slides[2].hidden, cs: d.customShows.map(c => [c.name, c.slideIds.length]), size: d.size };
  });
  console.log(JSON.stringify(r));
  ok(r.n === 3 && r.hidden && r.size.w === 1280, 'round trip slides/hidden/size');
  ok(['shape', 'image', 'table', 'chart', 'group'].every(t => r.types.includes(t)), 'round trip element types');
  ok(r.text === 'Quarterly Review' && r.notes === 'Speaker notes here', 'round trip text + notes');
  ok(r.tr && r.tr.type === 'push' && r.tr.after === 3, 'round trip transition');
  ok(r.anims.length === 3 && r.anims[0][0] === 'fly', 'round trip animations');
  await p.evaluate(async () => { const d = await SW.io.importPptx(await (await SW.io.exportPptx(SW.store.deck())).arrayBuffer()); window.__orig = SW.store.deck(); SW.store.load(d, {}); SW.store.setCurrentSlide(d.slides[1].id); });
  await p.waitForTimeout(500); await h.shot(path.join(dir, 'imported.png'));
  await p.evaluate(() => { SW.store.load(window.__orig, {}); SW.store.setCurrentSlide(window.__orig.slides[1].id); });
  await p.waitForTimeout(300); await h.shot(path.join(dir, 'original.png'));
  const pdf = await save('deck.pdf', '() => SW.io.toPdf()');
  ok(pdf.slice(0, 5).toString() === '%PDF-' && pdf.length > 5000, 'pdf ' + pdf.length);
  const png = await save('slide2.png', '() => SW.cmd.run("file.exportImage", {download:false})');
  ok(png.slice(1, 4).toString() === 'PNG' && png.length > 5000, 'png ' + png.length);
  const zip = await save('images.zip', '() => SW.cmd.run("file.exportPng", {download:false})');
  ok(zip.slice(0, 2).toString() === 'PK', 'png zip');
  const html = await save('deck.html', '() => SW.io.toHtml()');
  const page2 = await p.context().newPage(); await page2.goto('file://' + path.resolve(dir, 'deck.html'));
  await page2.keyboard.press('ArrowRight');
  ok((await page2.textContent('#count')).startsWith('2 /'), 'html export plays'); await page2.close();
  for (const o of [{ layout: 'slides' }, { layout: 'notes' }, { layout: 'handouts', perPage: 6 }, { layout: 'handouts', perPage: 3 }, { layout: 'outline' }]) {
    const n = await p.evaluate(o => { SW.io.buildPrint(o); return document.querySelectorAll('.sw-print-root .sw-slide, .sw-print-root h3').length; }, o);
    ok(n >= 3, 'print ' + o.layout + (o.perPage || ''));
    await p.emulateMedia({ media: 'print' });
    fs.writeFileSync(path.join(dir, 'print-' + o.layout + (o.perPage || '') + '.pdf'), await p.pdf({ preferCSSPageSize: true, printBackground: true }).catch(() => Buffer.alloc(0)));
    await p.emulateMedia({ media: 'screen' });
    await p.evaluate(() => SW.io.endPrint());
  }
  await p.evaluate(() => SW.cmd.run('file.print')); ok(await p.locator('.sw-dlg').count() === 1, 'print dialog'); await p.locator('.sw-dlg-x').click();
  await p.evaluate(() => SW.cmd.run('file.export')); ok(await p.locator('.sw-dlg').count() === 1, 'export dialog'); await p.locator('.sw-dlg-x').click();
  ok((await p.evaluate(async () => (await SW.cmd.run('file.exportOutline', { download: false })).text())).includes('Quarterly Review'), 'outline export');
  for (const id of ['file.exportPptx', 'file.exportPdf', 'file.save']) {
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.evaluate(id => { SW.cmd.run(id); }, id)]);
    ok(!!dl.suggestedFilename(), 'download ' + dl.suggestedFilename());
  }
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => { SW.store.setState({ dirty: false }); SW.cmd.run('file.open'); })]);
  await chooser.setFiles(path.join(dir, 'deck.pptx')); await p.waitForTimeout(1000);
  ok(await p.evaluate(() => SW.store.state.fileName === 'deck' && SW.store.deck().slides.length === 3), 'open .pptx via file picker');
  await p.evaluate(() => SW.io.storeSession()); await p.reload();
  await p.waitForFunction(() => document.documentElement.getAttribute('data-sw-ready') === '1');
  ok(await p.evaluate(() => SW.store.state.fileName === 'deck' && SW.store.deck().slides.length === 3), 'session restored after reload');
  const swp = await p.evaluate(async () => { const b = await SW.io.saveNative(null, { download: false }); const d = await SW.io.openNative(b); return d.slides.length; });
  ok(swp === 3, 'native round trip');
  const errs = await h.errors(); ok(!errs.length, 'no errors\n' + errs.join('\n'));
  await h.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
