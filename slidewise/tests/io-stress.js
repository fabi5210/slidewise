// node tests/io-stress.js <out.pptx> — every shape/transition/animation, for schema validation
const path = require('path'), fs = require('fs');
const { open } = require(path.resolve(__dirname, '../../tools/harness.js'));
(async () => {
  const h = await open();
  const out = await h.page.evaluate(async () => {
    const M = SW.model, T = M.textBodyFromString;
    const c = document.createElement('canvas'); c.width = c.height = 20; c.getContext('2d').fillRect(0, 0, 10, 10);
    const img = await SW.media.add(c.toDataURL());
    SW.store.mutate('stress', d => {
      const layout = d.slides[0].layoutId;
      const prsts = SW.shapes.catalog().flatMap(c => c.items.map(i => typeof i === 'string' ? i : i.id || i.prst));
      for (let i = 0; i < prsts.length; i += 40) {
        const s = M.newSlide(d, layout); s.elements = prsts.slice(i, i + 40).map((p, k) => M.newElement('shape', { prst: p, x: (k % 8) * 150, y: Math.floor(k / 8) * 130, w: 120, h: 100 })); d.slides.push(s);
      }
      SW.transitions.list.forEach(t => (t.options.length ? t.options : [[undefined]]).forEach(o => { const s = M.newSlide(d, layout); s.transition = { type: t.id, dir: o[0], dur: 1, sound: 'Chime' }; d.slides.push(s); }));
      const s = M.newSlide(d, layout);
      s.elements = [
        M.newElement('shape', { id: 'tx', x: 10, y: 10, w: 400, h: 300, textBox: true, link: { url: 'https://example.com/?a=1&b=2' }, text: { anchor: 'ctr', autofit: 'norm', paras: [
          { algn: 'ctr', lvl: 1, bullet: { type: 'num', numType: 'romanLc', startAt: 2, color: '#ff0000', size: 80 }, lnSpc: { pct: 90 }, spcBef: { pts: 6 }, runs: [{ t: 'bold', b: true, i: true, u: true, s: true, sz: 24, color: { scheme: 'accent3', lumMod: .5 }, font: '+mj', hl: '#ffff00', spc: 1, sup: true }, { br: true }, { t: '2', field: 'slidenum' }, { t: 'x', link: { slide: d.slides[0].id }, fx: { outline: { w: 1, color: '#000000' }, shadow: { color: '#000000', blur: 2, dist: 2, angle: 45 }, glow: { color: '#00ff00', radius: 4 } } }] },
          { bullet: { type: 'char', char: '•', font: 'Arial' }, runs: [{ t: 'n', link: { action: 'next' } }] }, { bullet: { type: 'none' }, runs: [] }] } }),
        M.newElement('image', { id: 'im', src: img, x: 500, y: 10, w: 100, h: 100, crop: { l: .1, t: 0, r: .1, b: 0 }, prst: 'ellipse', effects: { softEdge: 3, reflection: { blur: 1, dist: 1, size: .5 }, glow: { color: '#ff0000', radius: 3 }, shadow: { type: 'inner', blur: 3, dist: 2, angle: 90 } } }),
        M.newElement('shape', { id: 'pf', x: 10, y: 350, w: 100, h: 100, fill: { type: 'pattern', pattern: 'cross', fg: '#000000', bg: '#ffffff' }, flipH: true, adj: {}, line: { type: 'solid', color: '#000000', w: 6, cap: 'round', join: 'bevel', compound: 'dbl' } }),
        M.newElement('shape', { id: 'bf', x: 150, y: 350, w: 100, h: 100, fill: { type: 'image', src: img, mode: 'tile', alpha: .5 } }),
        M.newElement('shape', { id: 'rg', x: 300, y: 350, w: 100, h: 100, fill: { type: 'gradient', kind: 'radial', stops: [{ pos: 0, color: 'rgba(255,0,0,.5)' }, { pos: 1, color: '#0000ff' }] }, effects: { opacity: .5 } }),
        M.newElement('ink', { id: 'ik', x: 0, y: 0, w: 200, h: 100, paths: [{ d: 'M 0 0 l .01 0 L 100 50', color: '#ff0000', w: 2, alpha: .5, tool: 'pen' }] }),
        M.newElement('icon', { id: 'ic', x: 500, y: 350, w: 80, h: 80, icon: { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>' } }),
        M.newElement('video', { id: 'vd', x: 700, y: 350, w: 80, h: 80, src: 'https://example.com/v.mp4', play: {} })
      ];
      for (const kind of ['column', 'bar', 'line', 'pie', 'doughnut', 'area', 'scatter', 'bubble', 'radar', 'stock', 'waterfall'])
        s.elements.push(M.newElement('chart', { x: 800, y: 10, w: 300, h: 200, chart: { kind, grouping: 'stacked', title: { show: true, text: kind }, legend: { show: true, pos: 'r' }, cats: ['a', 'b'], series: [{ name: 's', vals: [1, 2], color: { scheme: 'accent2' } }], axes: { cat: { show: true, title: 'x', grid: true }, val: { show: true, grid: true, min: 0, max: 5, numFmt: '0' } }, labels: { show: true, value: true } } }));
      s.anims = SW.anim.effects.map((e, i) => ({ id: 'z' + i, target: ['tx', 'im', 'pf'][i % 3], effect: e.id, cat: e.cat, trigger: ['click', 'with', 'after'][i % 3], dur: .5, delay: .1, repeat: i % 7 === 0 ? 2 : i % 11 === 0 ? 'untilEnd' : 1, autoReverse: i % 5 === 0, opts: i === 3 ? { clickTarget: 'bf' } : undefined }));
      s.notes = T('n'); s.comments = [{ id: 'k', author: 'A', initials: 'A', text: 'hi', date: Date.now(), replies: [] }];
      d.slides.push(s);
      d.showSettings = Object.assign({}, d.showSettings, { slideRange: { from: 1, to: 2 }, penColor: '#ff0000', loop: true, type: 'kiosk' });
    });
    const blob = await SW.io.exportPptx(SW.store.deck());
    const back = await SW.io.importPptx(await blob.arrayBuffer());
    return { data: (await SW.util.blobToDataUrl(blob)).split(',')[1], n: SW.store.deck().slides.length, back: back.slides.length };
  });
  fs.writeFileSync(process.argv[2], Buffer.from(out.data, 'base64'));
  console.log('slides', out.n, 'reimported', out.back);
  const errs = await h.errors(); console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await h.close();
})();
