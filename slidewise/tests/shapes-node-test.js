// Node sanity test for SW.shapes: compare with research evaluator, NaN check, adjust-handle inversion consistency.
global.window = global; global.SW = {};
require('../../research/preset-shapes.js'); require('../../research/preset-shape-eval.js');
require('../js/data/shapes-geom.js');
const S = SW.shapes; let bad = 0;
S.list().forEach(id => {
  const ref = PresetGeom.path(id, 300, 200, null), mine = S.get(id).path(300, 200, null);
  const dm = mine.paths.map(p => p.d).join('|'), dr = ref.paths.map(p => p.d).join('|');
  if (dm !== dr) { bad++; console.log('DIFF path', id); }
  if (/NaN|undefined/.test(dm)) { bad++; console.log('NaN', id); }
  // handles self-consistency
  const el = { prst: id, w: 300, h: 200, adj: {} };
  const hs = S.adjustHandles(el);
  hs.forEach((h, i) => {
    const p = h.set(h.x, h.y), def = S.get(id).adjDefaults;
    Object.keys(p).forEach(k => {
      const cur = def[k]; // compare resulting handle position
      const el2 = { prst: id, w: 300, h: 200, adj: p }; const h2 = S.adjustHandles(el2)[i];
      if (Math.abs(h2.x - h.x) > 0.6 || Math.abs(h2.y - h.y) > 0.6) { bad++; console.log('HANDLE', id, i, k, 'def', cur, '->', p[k], h.x.toFixed(1), h.y.toFixed(1), h2.x.toFixed(1), h2.y.toFixed(1)); }
    });
  });
  // random drag
  hs.forEach((h, i) => {
    const tx = 20 + Math.random() * 260, ty = 20 + Math.random() * 160;
    const p = h.set(tx, ty); const el2 = { prst: id, w: 300, h: 200, adj: p }; const h2 = S.adjustHandles(el2)[i];
    if (!isFinite(h2.x) || !isFinite(h2.y)) { bad++; console.log('NONFINITE', id, p); }
  });
  const sites = S.connectionSites(id, 300, 200); if (sites.some(s => !isFinite(s.x))) { bad++; console.log('SITE NaN', id); }
});
console.log('shapes', S.list().length, 'bad', bad);
const cat = S.catalog(); console.log(cat.map(c => c.cat + ':' + c.items.length).join(' '), 'more', S._more.length, S._more.map(m=>m.key).join(','));
