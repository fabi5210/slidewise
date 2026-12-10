// Regenerates the DATA block of js/data/shapes-geom.js from research/preset-shapes.js.
// usage: node tests/shapes-build.js
const fs = require('fs'), path = require('path');
global.window = global;
require(path.resolve(__dirname, '../../research/preset-shapes.js'));
const P = global.PRESET_SHAPES, out = {};
Object.keys(P).sort().forEach(k => {
  const d = P[k], o = {};
  ['av', 'gd', 'ah', 'cxn', 'rect'].forEach(f => { if (d[f] && d[f].length) o[f] = d[f]; });
  o.paths = (d.paths || []).map(p => { const q = { c: p.c }; if (p.fill && p.fill !== 'norm') q.fill = p.fill; if (p.stroke === 'false') q.stroke = 'false'; if (p.w) q.w = p.w; if (p.h) q.h = p.h; return q; });
  out[k] = o;
});
const file = path.resolve(__dirname, '../js/data/shapes-geom.js');
let src = fs.readFileSync(file, 'utf8');
const a = src.indexOf('/*<DATA>*/'), b = src.indexOf('/*</DATA>*/');
src = src.slice(0, a) + '/*<DATA>*/' + JSON.stringify(out) + src.slice(b);
fs.writeFileSync(file, src);
console.log('wrote', file, (src.length / 1024).toFixed(0) + 'KB', Object.keys(out).length, 'shapes');
