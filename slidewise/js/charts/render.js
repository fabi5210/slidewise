/* svg-charts.js - dependency-free SVG chart renderer (classic script). Returns an SVG *string*.
 *   SvgCharts.render({kind:'column', grouping:'clustered', cats:['Q1','Q2'], series:[{name:'A', vals:[1,2], color:'#4472C4'}], opts:{title:'x', legend:'b', dataLabels:true}}, 480, 300)
 * kind: column | bar | line | area | pie | doughnut | scatter | radar
 * grouping (column/bar/area): clustered | stacked | percentStacked   (line/area/scatter: opts.smooth, opts.markers)
 * scatter series: {name, xs:[...], vals:[...]}   (vals = y)
 * All sizes are in the same units as w,h (pt==px in the deck model).
 */
(function (root) {
  'use strict';
  var PAL = ['#4472C4', '#ED7D31', '#A5A5A5', '#FFC000', '#5B9BD5', '#70AD47', '#264478', '#9E480E', '#636363', '#997300'];
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function f(n) { return +n.toFixed(2); }
  function fmt(v) { var a = Math.abs(v); if (a >= 1e9) return f(v / 1e9) + 'B'; if (a >= 1e6) return f(v / 1e6) + 'M'; if (a >= 1e4) return f(v / 1e3) + 'K'; return String(+v.toFixed(2)); }

  // "nice" axis scale (1-2-5 steps)
  function niceScale(min, max, target) {
    target = target || 5; if (min === max) { max = min + 1; }
    var span = max - min, raw = span / target, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
    var step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
    return { min: Math.floor(min / step) * step, max: Math.ceil(max / step) * step, step: step };
  }
  function ticks(sc) { var t = []; for (var v = sc.min; v <= sc.max + sc.step * 1e-9; v += sc.step) t.push(+v.toFixed(10)); return t; }

  function render(ch, W, H) {
    var o = ch.opts || {}, fs = o.fontSize || 11, font = o.font || 'Calibri, Carlito, Arial, sans-serif', ink = o.textColor || '#595959', grid = o.gridColor || '#D9D9D9';
    var S = ch.series || [], cats = ch.cats || [], kind = ch.kind || 'column', grouping = ch.grouping || 'clustered';
    S.forEach(function (s, i) { s.color = s.color || PAL[i % PAL.length]; });
    var out = ['<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" font-family="' + esc(font) + '" font-size="' + fs + '" fill="' + ink + '">'];
    var top = 8, bot = 8, left = 8, right = 8;
    if (o.title) { out.push('<text x="' + W / 2 + '" y="' + (fs * 1.6) + '" text-anchor="middle" font-size="' + fs * 1.5 + '" fill="#404040">' + esc(o.title) + '</text>'); top += fs * 2.4; }
    var legendPos = o.legend === undefined ? 'b' : o.legend;
    var pieLike = kind === 'pie' || kind === 'doughnut';
    var legendItems = pieLike ? cats.map(function (c, i) { return { name: c, color: (S[0] && S[0].colors && S[0].colors[i]) || PAL[i % PAL.length] }; }) : S.map(function (s) { return { name: s.name, color: s.color }; });
    if (legendPos && legendPos !== 'none' && legendItems.length) {
      if (legendPos === 'b' || legendPos === 't') {
        var lw = 0, items = legendItems.map(function (it) { var w = 16 + it.name.length * fs * .55 + 12; lw += w; return w; }), x = (W - lw) / 2, y = legendPos === 'b' ? H - 10 : top + fs;
        legendItems.forEach(function (it, i) { out.push('<rect x="' + f(x) + '" y="' + (y - 8) + '" width="9" height="9" fill="' + it.color + '"/><text x="' + f(x + 13) + '" y="' + y + '">' + esc(it.name) + '</text>'); x += items[i]; });
        if (legendPos === 'b') bot += fs * 2; else top += fs * 2;
      } else { // right
        var maxw = Math.max.apply(null, legendItems.map(function (i) { return i.name.length; })) * fs * .55 + 22, x0 = W - maxw - 6, y0 = H / 2 - legendItems.length * fs * .75;
        legendItems.forEach(function (it, i) { out.push('<rect x="' + f(x0) + '" y="' + f(y0 + i * fs * 1.5) + '" width="9" height="9" fill="' + it.color + '"/><text x="' + f(x0 + 13) + '" y="' + f(y0 + i * fs * 1.5 + 9) + '">' + esc(it.name) + '</text>'); });
        right += maxw + 10;
      }
    }
    var cx0 = left, cy0 = top, cw = W - left - right, chh = H - top - bot;

    if (pieLike) {
      var vals = (S[0] ? S[0].vals : []).map(function (v) { return Math.max(0, v); }), tot = vals.reduce(function (a, b) { return a + b; }, 0) || 1;
      var r = Math.min(cw, chh) / 2 - 4, cx = cx0 + cw / 2, cy = cy0 + chh / 2, hole = kind === 'doughnut' ? r * ((o.holeSize || 50) / 100) : 0, a0 = (o.firstSliceAng || 0) * Math.PI / 180 - Math.PI / 2;
      vals.forEach(function (v, i) {
        var a1 = a0 + v / tot * 2 * Math.PI, large = a1 - a0 > Math.PI ? 1 : 0, col = legendItems[i].color, d;
        if (v / tot > .9999) d = 'M' + f(cx - r) + ' ' + f(cy) + 'A' + r + ' ' + r + ' 0 1 1 ' + f(cx + r) + ' ' + f(cy) + 'A' + r + ' ' + r + ' 0 1 1 ' + f(cx - r) + ' ' + f(cy) + (hole ? 'M' + f(cx - hole) + ' ' + f(cy) + 'A' + hole + ' ' + hole + ' 0 1 0 ' + f(cx + hole) + ' ' + f(cy) + 'A' + hole + ' ' + hole + ' 0 1 0 ' + f(cx - hole) + ' ' + f(cy) : '') + 'Z';
        else {
          var p = function (rad, a) { return f(cx + rad * Math.cos(a)) + ' ' + f(cy + rad * Math.sin(a)); };
          d = 'M' + p(r, a0) + 'A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + p(r, a1) + (hole ? 'L' + p(hole, a1) + 'A' + hole + ' ' + hole + ' 0 ' + large + ' 0 ' + p(hole, a0) : 'L' + f(cx) + ' ' + f(cy)) + 'Z';
        }
        out.push('<path d="' + d + '" fill="' + col + '" fill-rule="evenodd" stroke="#fff" stroke-width="1.5"/>');
        if (o.dataLabels && v > 0) { var am = (a0 + a1) / 2, rr = hole ? (r + hole) / 2 : r * .65; out.push('<text x="' + f(cx + rr * Math.cos(am)) + '" y="' + f(cy + rr * Math.sin(am) + fs * .35) + '" text-anchor="middle" fill="#fff" font-weight="bold">' + (o.showPercent === false ? fmt(v) : Math.round(v / tot * 100) + '%') + '</text>'); }
        a0 = a1;
      });
      out.push('</svg>'); return out.join('');
    }

    if (kind === 'radar') {
      var n = cats.length, all = [].concat.apply([], S.map(function (s) { return s.vals; })), sc = niceScale(0, Math.max.apply(null, all), 4), tk = ticks(sc);
      var R = Math.min(cw, chh) / 2 - fs * 1.8, cx = cx0 + cw / 2, cy = cy0 + chh / 2;
      var pt = function (i, v) { var a = -Math.PI / 2 + i * 2 * Math.PI / n, rr = v / sc.max * R; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
      tk.slice(1).forEach(function (t) { out.push('<polygon points="' + cats.map(function (_, i) { return pt(i, t).map(f).join(','); }).join(' ') + '" fill="none" stroke="' + grid + '"/>'); });
      cats.forEach(function (c, i) { var e = pt(i, sc.max), l = pt(i, sc.max * 1.12); out.push('<line x1="' + f(cx) + '" y1="' + f(cy) + '" x2="' + f(e[0]) + '" y2="' + f(e[1]) + '" stroke="' + grid + '"/><text x="' + f(l[0]) + '" y="' + f(l[1] + fs * .35) + '" text-anchor="middle">' + esc(c) + '</text>'); });
      S.forEach(function (s) { var pts = s.vals.map(function (v, i) { return pt(i, v).map(f).join(','); }).join(' '); out.push('<polygon points="' + pts + '" fill="' + s.color + '" fill-opacity="' + (o.radarFill ? .25 : 0) + '" stroke="' + s.color + '" stroke-width="2"/>'); });
      out.push('</svg>'); return out.join('');
    }

    // ---- axis charts: column/bar/line/area/scatter ----
    var horizontal = kind === 'bar', isScatter = kind === 'scatter';
    var stacked = grouping === 'stacked' || grouping === 'percentStacked', pct = grouping === 'percentStacked';
    var vmin = 0, vmax = 0, xmin = 0, xmax = 0;
    if (isScatter) {
      var ys = [].concat.apply([], S.map(function (s) { return s.vals; })), xs = [].concat.apply([], S.map(function (s) { return s.xs; }));
      vmin = Math.min.apply(null, ys.concat(0)); vmax = Math.max.apply(null, ys); xmin = Math.min.apply(null, xs.concat(0)); xmax = Math.max.apply(null, xs);
    } else if (pct) { vmin = 0; vmax = 1; }
    else if (stacked || kind === 'area' && grouping === 'stacked') {
      cats.forEach(function (_, i) { var pos = 0, neg = 0; S.forEach(function (s) { var v = s.vals[i] || 0; if (v >= 0) pos += v; else neg += v; }); vmax = Math.max(vmax, pos); vmin = Math.min(vmin, neg); });
    } else { S.forEach(function (s) { s.vals.forEach(function (v) { vmax = Math.max(vmax, v); vmin = Math.min(vmin, v); }); }); }
    var vs = pct ? { min: 0, max: 1, step: .2 } : niceScale(vmin, vmax, 5), xsC = isScatter ? niceScale(xmin, xmax, 6) : null;
    var vt = ticks(vs), lblW = Math.max.apply(null, vt.map(function (t) { return (pct ? Math.round(t * 100) + '%' : fmt(t)).length; })) * fs * .6 + 8;
    var catLblH = fs * 1.8, px0 = cx0 + (horizontal ? Math.max(lblW * .6, Math.max.apply(null, cats.map(function (c) { return String(c).length; }).concat(1)) * fs * .55 + 8) : lblW), py0 = cy0 + fs * .6, px1 = cx0 + cw - 8, py1 = cy0 + chh - catLblH;
    var pw = px1 - px0, ph = py1 - py0;
    var vpos = function (v) { return horizontal ? px0 + (v - vs.min) / (vs.max - vs.min) * pw : py1 - (v - vs.min) / (vs.max - vs.min) * ph; };
    var tickText = function (t) { return pct ? Math.round(t * 100) + '%' : fmt(t); };
    // gridlines + value axis labels
    vt.forEach(function (t) {
      if (horizontal) { var x = vpos(t); out.push('<line x1="' + f(x) + '" y1="' + f(py0) + '" x2="' + f(x) + '" y2="' + f(py1) + '" stroke="' + grid + '"/><text x="' + f(x) + '" y="' + f(py1 + fs * 1.3) + '" text-anchor="middle">' + tickText(t) + '</text>'); }
      else { var y = vpos(t); out.push('<line x1="' + f(px0) + '" y1="' + f(y) + '" x2="' + f(px1) + '" y2="' + f(y) + '" stroke="' + grid + '"/><text x="' + f(px0 - 6) + '" y="' + f(y + fs * .35) + '" text-anchor="end">' + tickText(t) + '</text>'); }
    });
    if (isScatter) {
      ticks(xsC).forEach(function (t) { var x = px0 + (t - xsC.min) / (xsC.max - xsC.min) * pw; out.push('<line x1="' + f(x) + '" y1="' + f(py0) + '" x2="' + f(x) + '" y2="' + f(py1) + '" stroke="' + grid + '"/><text x="' + f(x) + '" y="' + f(py1 + fs * 1.3) + '" text-anchor="middle">' + fmt(t) + '</text>'); });
      S.forEach(function (s) { s.vals.forEach(function (v, i) { var x = px0 + (s.xs[i] - xsC.min) / (xsC.max - xsC.min) * pw; out.push('<circle cx="' + f(x) + '" cy="' + f(vpos(v)) + '" r="' + (o.markerSize || 4) + '" fill="' + s.color + '"/>'); }); });
      out.push('</svg>'); return out.join('');
    }
    var n = cats.length, band = (horizontal ? ph : pw) / Math.max(1, n), zero = vpos(Math.max(vs.min, 0));
    // category labels
    cats.forEach(function (c, i) { var m = (i + .5) * band; if (horizontal) out.push('<text x="' + f(px0 - 6) + '" y="' + f(py0 + m + fs * .35) + '" text-anchor="end">' + esc(c) + '</text>'); else out.push('<text x="' + f(px0 + m) + '" y="' + f(py1 + fs * 1.3) + '" text-anchor="middle">' + esc(c) + '</text>'); });
    if (kind === 'column' || kind === 'bar') {
      var gap = (o.gapWidth == null ? 150 : o.gapWidth) / 100, k = stacked ? 1 : S.length, bw = band / (k + gap);
      cats.forEach(function (_, i) {
        var posAcc = 0, negAcc = 0, tot = 0; if (pct) S.forEach(function (s) { tot += Math.abs(s.vals[i] || 0); });
        S.forEach(function (s, si) {
          var v = s.vals[i] || 0; if (pct) v = tot ? v / tot : 0; var a, b;
          if (stacked) { if (v >= 0) { a = posAcc; posAcc += v; b = posAcc; } else { a = negAcc; negAcc += v; b = negAcc; } } else { a = 0; b = v; }
          var off = stacked ? (band - bw) / 2 : (band - bw * k) / 2 + si * bw, p1 = vpos(a), p2 = vpos(b), rect;
          if (horizontal) rect = [Math.min(p1, p2), py0 + i * band + off, Math.abs(p2 - p1), bw]; else rect = [px0 + i * band + off, Math.min(p1, p2), bw, Math.abs(p2 - p1)];
          out.push('<rect x="' + f(rect[0]) + '" y="' + f(rect[1]) + '" width="' + f(rect[2]) + '" height="' + f(rect[3]) + '" fill="' + s.color + '"/>');
          if (o.dataLabels) out.push('<text x="' + f(horizontal ? rect[0] + rect[2] + 3 : rect[0] + rect[2] / 2) + '" y="' + f(horizontal ? rect[1] + rect[3] / 2 + fs * .35 : rect[1] - 3) + '" text-anchor="' + (horizontal ? 'start' : 'middle') + '">' + (pct ? Math.round(v * 100) + '%' : fmt(s.vals[i] || 0)) + '</text>');
        });
      });
      out.push('<line x1="' + f(horizontal ? zero : px0) + '" y1="' + f(horizontal ? py0 : zero) + '" x2="' + f(horizontal ? zero : px1) + '" y2="' + f(horizontal ? py1 : zero) + '" stroke="#BFBFBF"/>');
    } else { // line / area
      var acc = new Array(n).fill(0);
      S.forEach(function (s) {
        var pts = s.vals.map(function (v, i) { var base = acc[i]; if (grouping === 'stacked') acc[i] += v; return [px0 + (i + .5) * band, vpos(grouping === 'stacked' ? acc[i] : v), vpos(base)]; });
        var d = o.smooth ? smoothPath(pts) : pts.map(function (p, i) { return (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1]); }).join('');
        if (kind === 'area') out.push('<path d="' + d + 'L' + f(pts[n - 1][0]) + ' ' + f(grouping === 'stacked' ? pts[n - 1][2] : zero) + (grouping === 'stacked' ? pts.slice().reverse().map(function (p) { return 'L' + f(p[0]) + ' ' + f(p[2]); }).join('') : 'L' + f(pts[0][0]) + ' ' + f(zero)) + 'Z" fill="' + s.color + '" fill-opacity=".75"/>');
        else out.push('<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="' + (o.lineWidth || 2.25) + '" stroke-linejoin="round" stroke-linecap="round"/>');
        if (kind === 'line' && o.markers !== false) pts.forEach(function (p) { out.push('<circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="3.5" fill="' + s.color + '"/>'); });
        if (o.dataLabels) pts.forEach(function (p, i) { out.push('<text x="' + f(p[0]) + '" y="' + f(p[1] - 6) + '" text-anchor="middle">' + fmt(s.vals[i]) + '</text>'); });
      });
    }
    out.push('</svg>'); return out.join('');
  }
  // Catmull-Rom -> cubic Bezier
  function smoothPath(p) {
    if (p.length < 3) return p.map(function (q, i) { return (i ? 'L' : 'M') + f(q[0]) + ' ' + f(q[1]); }).join('');
    var d = 'M' + f(p[0][0]) + ' ' + f(p[0][1]);
    for (var i = 0; i < p.length - 1; i++) {
      var p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2, t = 1 / 6;
      d += 'C' + f(p1[0] + (p2[0] - p0[0]) * t) + ' ' + f(p1[1] + (p2[1] - p0[1]) * t) + ' ' + f(p2[0] - (p3[0] - p1[0]) * t) + ' ' + f(p2[1] - (p3[1] - p1[1]) * t) + ' ' + f(p2[0]) + ' ' + f(p2[1]);
    }
    return d;
  }
  root.SW._svgCharts = { render: render, niceScale: niceScale, palette: PAL };
})(typeof window !== 'undefined' ? window : globalThis);

(function(){ 'use strict'; var SW=window.SW; SW.charts=SW.charts||{};
SW.charts.defaultChart=function(kind){return {kind:kind||'column',grouping:'clustered',title:{show:true,text:'Chart Title'},legend:{show:true,pos:'b'},cats:['Category 1','Category 2','Category 3','Category 4'],series:[{name:'Series 1',vals:[4.3,2.5,3.5,4.5]},{name:'Series 2',vals:[2.4,4.4,1.8,2.8]},{name:'Series 3',vals:[2,2,3,5]}],axes:{cat:{show:true},val:{show:true,grid:true}},labels:{show:false},style:1};};
SW.charts.render=function(chart,w,h){var c=SW.util.clone(chart||SW.charts.defaultChart()); c.grouping=c.grouping==='percent'?'percentStacked':c.grouping; c.series.forEach(function(s){s.xs=s.x||s.vals.map(function(_,i){return i+1;});}); c.opts={title:c.title&&c.title.show?c.title.text:'',legend:c.legend&&c.legend.show?c.legend.pos:'none',dataLabels:c.labels&&c.labels.show}; var div=document.createElement('div'); div.innerHTML=SW._svgCharts.render(c,Math.max(1,w),Math.max(1,h)); return div.firstChild;};
SW.onReady(function(){if(SW.render && SW.render.registerType) SW.render.registerType('chart',function(e,ctx){return SW.charts.render(e.chart,e.w,e.h,ctx);});},30);
})();
