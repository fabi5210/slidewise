/* js/charts/render.js — OWNER: C agent. Dependency-free SVG charts that follow the slide theme.
   Public API
     SW.charts.defaultChart(kind) -> chart model
     SW.charts.render(chart, w, h, ctx) -> SVGElement          (ctx.theme supplies colours and font)
     SW.charts.seriesColor(chart, i, theme) -> css colour
     SW.charts.palettes ; SW.charts.styles ; SW.charts.types   (types: gallery entries for the Insert Chart dialog)
     SW.charts.groupNodesForAnim(svg, build) -> [[node]]       (by series or by category) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var C = SW.charts = SW.charts || {};

  function accents(list) { return list.map(function (n) { return { scheme: 'accent' + n }; }); }
  function shades(n) {
    var base = 'accent' + n;
    return [{ scheme: base }, { scheme: base, lumMod: 0.65 }, { scheme: base, lumMod: 0.6, lumOff: 0.4 }, { scheme: base, lumMod: 0.5 }, { scheme: base, lumMod: 0.4, lumOff: 0.6 }, { scheme: base, lumMod: 0.8, lumOff: 0.2 }];
  }
  C.palettes = [
    { id: 'colorful1', name: 'Colorful Palette 1', colors: accents([1, 2, 3, 4, 5, 6]) },
    { id: 'colorful2', name: 'Colorful Palette 2', colors: accents([1, 3, 5, 2, 4, 6]) },
    { id: 'colorful3', name: 'Colorful Palette 3', colors: accents([2, 4, 6, 1, 3, 5]) },
    { id: 'colorful4', name: 'Colorful Palette 4', colors: accents([6, 5, 4, 3, 2, 1]) }
  ].concat([1, 2, 3, 4, 5, 6].map(function (n) { return { id: 'mono' + n, name: 'Monochromatic Accent ' + n, colors: shades(n) }; }));

  C.styles = [
    { id: 1, name: 'Style 1' },
    { id: 2, name: 'Style 2', noGrid: true, labels: true },
    { id: 3, name: 'Style 3', gradient: true },
    { id: 4, name: 'Style 4', bg: 'tint' },
    { id: 5, name: 'Style 5', bg: 'dark' },
    { id: 6, name: 'Style 6', bg: 'dark', gradient: true },
    { id: 7, name: 'Style 7', outline: true },
    { id: 8, name: 'Style 8', rounded: true, noGrid: true }
  ];

  C.types = [
    ['column-clustered', 'Column', 'Clustered Column', { kind: 'column', grouping: 'clustered' }],
    ['column-stacked', 'Column', 'Stacked Column', { kind: 'column', grouping: 'stacked' }],
    ['column-percent', 'Column', '100% Stacked Column', { kind: 'column', grouping: 'percent' }],
    ['line', 'Line', 'Line', { kind: 'line', grouping: 'clustered', markers: false }],
    ['line-markers', 'Line', 'Line with Markers', { kind: 'line', grouping: 'clustered', markers: true }],
    ['line-stacked', 'Line', 'Stacked Line', { kind: 'line', grouping: 'stacked', markers: false }],
    ['line-smooth', 'Line', 'Smooth Line', { kind: 'line', grouping: 'clustered', smooth: true, markers: false }],
    ['pie', 'Pie', 'Pie', { kind: 'pie' }],
    ['doughnut', 'Pie', 'Doughnut', { kind: 'doughnut' }],
    ['bar-clustered', 'Bar', 'Clustered Bar', { kind: 'bar', grouping: 'clustered' }],
    ['bar-stacked', 'Bar', 'Stacked Bar', { kind: 'bar', grouping: 'stacked' }],
    ['bar-percent', 'Bar', '100% Stacked Bar', { kind: 'bar', grouping: 'percent' }],
    ['area', 'Area', 'Area', { kind: 'area', grouping: 'clustered' }],
    ['area-stacked', 'Area', 'Stacked Area', { kind: 'area', grouping: 'stacked' }],
    ['area-percent', 'Area', '100% Stacked Area', { kind: 'area', grouping: 'percent' }],
    ['scatter', 'X Y (Scatter)', 'Scatter', { kind: 'scatter' }],
    ['scatter-lines', 'X Y (Scatter)', 'Scatter with Lines', { kind: 'scatter', lines: true }],
    ['bubble', 'X Y (Scatter)', 'Bubble', { kind: 'bubble' }],
    ['stock', 'Stock', 'High-Low-Close', { kind: 'stock' }],
    ['radar', 'Radar', 'Radar', { kind: 'radar' }],
    ['radar-filled', 'Radar', 'Filled Radar', { kind: 'radar', filled: true }],
    ['combo', 'Combo', 'Clustered Column - Line', { kind: 'combo' }],
    ['waterfall', 'Waterfall', 'Waterfall', { kind: 'waterfall' }],
    ['funnel', 'Funnel', 'Funnel', { kind: 'funnel' }]
  ].map(function (t) { return { id: t[0], category: t[1], name: t[2], props: t[3] }; });

  C.defaultChart = function (kind) {
    var type = C.types.filter(function (t) { return t.id === kind; })[0];
    var props = type ? type.props : { kind: kind || 'column' };
    kind = props.kind;
    var chart = {
      kind: kind, grouping: 'clustered',
      title: { show: true, text: 'Chart Title' },
      legend: { show: true, pos: 'b' },
      cats: ['Category 1', 'Category 2', 'Category 3', 'Category 4'],
      series: [{ name: 'Series 1', vals: [4.3, 2.5, 3.5, 4.5] }, { name: 'Series 2', vals: [2.4, 4.4, 1.8, 2.8] }, { name: 'Series 3', vals: [2, 2, 3, 5] }],
      axes: { cat: { show: true }, val: { show: true, grid: true } },
      labels: { show: false, value: true },
      style: 1, palette: 'colorful1'
    };
    if (kind === 'pie' || kind === 'doughnut') {
      chart.title.text = 'Sales';
      chart.cats = ['1st Qtr', '2nd Qtr', '3rd Qtr', '4th Qtr'];
      chart.series = [{ name: 'Sales', vals: [8.2, 3.2, 1.4, 1.2] }];
    } else if (kind === 'scatter' || kind === 'bubble') {
      chart.cats = ['', '', '', ''];
      chart.series = [{ name: 'Y-Values', x: [0.7, 1.8, 2.6, 3.4], vals: [2.7, 3.2, 0.8, 2.2] }];
      if (kind === 'bubble') chart.series[0].size = [10, 4, 8, 6];
    } else if (kind === 'stock') {
      chart.cats = ['Jan', 'Feb', 'Mar', 'Apr', 'May'];
      chart.series = [{ name: 'High', vals: [55, 57, 62, 59, 66] }, { name: 'Low', vals: [41, 44, 49, 46, 51] }, { name: 'Close', vals: [48, 54, 52, 55, 63] }];
    } else if (kind === 'waterfall') {
      chart.cats = ['Start', 'Sales', 'Services', 'Costs', 'Tax', 'Total'];
      chart.series = [{ name: 'Amount', vals: [100, 60, 25, -45, -20, 120] }];
      chart.totals = [0, 5];
      chart.legend.show = false;
    } else if (kind === 'funnel') {
      chart.cats = ['Leads', 'Qualified', 'Proposals', 'Negotiations', 'Closed'];
      chart.series = [{ name: 'Count', vals: [500, 360, 240, 150, 90] }];
      chart.legend.show = false;
    } else if (kind === 'combo') {
      chart.series[2] = { name: 'Series 3', kind: 'line', vals: [3, 4.6, 3.8, 5.2] };
    }
    if (type) Object.assign(chart, U.clone(props));
    return chart;
  };

  function themeOf(ctx) { return (ctx && ctx.theme) || SW.model.currentTheme(); }
  C.seriesColorValue = function (chart, i) {
    var ser = chart.series && chart.series[i];
    if (ser && ser.color) return ser.color;
    return paletteColor(chart, i);
  };
  function paletteColor(chart, i) {
    var pal = C.palettes.filter(function (p) { return p.id === chart.palette; })[0] || C.palettes[0];
    var base = pal.colors[i % pal.colors.length], round = Math.floor(i / pal.colors.length);
    return round ? Object.assign({}, base, { lumMod: Math.max(0.3, (base.lumMod || 1) - 0.25 * round) }) : base;
  }
  C.seriesColor = function (chart, i, theme) { return SW.color.css(C.seriesColorValue(chart, i), theme); };

  /* ------------------------------------------------------------------ helpers */
  function n2(n) { return Math.round(n * 100) / 100; }
  function esc(s) { return U.esc(String(s == null ? '' : s)); }
  function num(v) { v = +v; return isFinite(v) ? v : 0; }
  function formatValue(v, fmt) {
    if (fmt && fmt !== 'General') {
      var decimals = (/\.(0+)/.exec(fmt) || [])[1];
      var d = decimals ? decimals.length : 0;
      if (fmt.indexOf('%') >= 0) return (v * 100).toFixed(d) + '%';
      var s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: fmt.indexOf(',') >= 0 });
      return (v < 0 ? '-' : '') + (fmt.indexOf('$') >= 0 ? '$' : '') + s;
    }
    var a = Math.abs(v);
    if (a >= 1e9) return n2(v / 1e9) + 'B';
    if (a >= 1e6) return n2(v / 1e6) + 'M';
    if (a >= 1e4) return n2(v / 1e3) + 'K';
    return String(n2(v));
  }
  function scaleFor(values, axis, includeZero) {
    var lo = Math.min.apply(null, values.concat(includeZero ? [0] : []));
    var hi = Math.max.apply(null, values.concat(includeZero ? [0] : []));
    if (!isFinite(lo)) { lo = 0; hi = 1; }
    if (lo === hi) hi = lo + 1;
    var raw = (hi - lo) / 5, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    var step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
    var min = Math.floor(lo / step) * step, max = Math.ceil(hi * 1.0001 / step) * step;
    if (lo >= 0 && min < 0) min = 0;
    if (axis && axis.min != null && isFinite(axis.min) && axis.min !== '') min = +axis.min;
    if (axis && axis.max != null && isFinite(axis.max) && axis.max !== '') max = +axis.max;
    if (max <= min) max = min + step;
    var ticks = [];
    for (var v = min; v <= max + step * 1e-6 && ticks.length < 60; v += step) ticks.push(+v.toFixed(10));
    return { min: min, max: max, ticks: ticks };
  }
  function linePath(points, smooth) {
    if (!points.length) return '';
    var d = 'M' + n2(points[0][0]) + ' ' + n2(points[0][1]);
    for (var i = 1; i < points.length; i++) {
      if (!smooth) { d += 'L' + n2(points[i][0]) + ' ' + n2(points[i][1]); continue; }
      var p0 = points[i - 2] || points[i - 1], p1 = points[i - 1], p2 = points[i], p3 = points[i + 1] || p2;
      d += 'C' + n2(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + n2(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
        n2(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + n2(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + n2(p2[0]) + ' ' + n2(p2[1]);
    }
    return d;
  }

  /* ------------------------------------------------------------------ renderer */
  var gradientId = 0;
  C.render = function (model, w, h, ctx) {
    var chart = model || C.defaultChart();
    var theme = themeOf(ctx);
    var W = Math.max(40, w || 480), H = Math.max(30, h || 320);
    var style = C.styles.filter(function (s) { return s.id === chart.style; })[0] || C.styles[0];
    var dark = style.bg === 'dark';
    function color(v) { return SW.color.css(v, theme); }
    var text = color(dark ? { scheme: 'lt1' } : { scheme: 'tx1', lumMod: 0.75, lumOff: 0.25 });
    var gridColor = color(dark ? { scheme: 'lt1', alpha: 0.22 } : { scheme: 'tx1', alpha: 0.14 });
    var axisColor = color(dark ? { scheme: 'lt1', alpha: 0.5 } : { scheme: 'tx1', alpha: 0.3 });
    var separator = color(dark ? { scheme: 'dk1', lumMod: 0.75, lumOff: 0.25 } : { scheme: 'bg1' });
    var font = SW.model.cssFont('+mn', theme).replace(/"/g, "'");
    var fs = U.clamp(Math.min(W, H * 1.6) / 48, 8, 18);
    var cats = chart.cats || [], series = chart.series || [];
    var kind = chart.kind || 'column';
    var pie = kind === 'pie' || kind === 'doughnut';
    var labels = chart.labels && chart.labels.show || style.labels;
    var axes = chart.axes || {}, valAxis = axes.val || {}, catAxis = axes.cat || {};
    var defs = [], out = [], fills = {};

    function fillOf(value) {
      var css = color(value);
      if (!style.gradient) return css;
      if (!fills[css]) {
        var id = 'swcg' + (++gradientId);
        defs.push('<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + css + '"/><stop offset="1" stop-color="' + css + '" stop-opacity="0.55"/></linearGradient>');
        fills[css] = 'url(#' + id + ')';
      }
      return fills[css];
    }
    function serFill(i) { return fillOf(C.seriesColorValue(chart, i)); }
    function pointColor(j) { var s = series[0] || {}; return (s.colors && s.colors[j]) || paletteColor(chart, j); }
    function label(x, y, str, opts) {
      opts = opts || {};
      out.push('<text x="' + n2(x) + '" y="' + n2(y) + '" text-anchor="' + (opts.anchor || 'middle') + '"' + (opts.size ? ' font-size="' + n2(opts.size) + '"' : '') +
        (opts.fill ? ' fill="' + opts.fill + '"' : '') + (opts.bold ? ' font-weight="bold"' : '') + (opts.rotate ? ' transform="rotate(' + opts.rotate + ' ' + n2(x) + ' ' + n2(y) + ')"' : '') + '>' + esc(str) + '</text>');
    }
    function rect(x, y, rw, rh, fill, s, c) {
      out.push('<rect data-s="' + s + '" data-c="' + c + '" x="' + n2(x) + '" y="' + n2(y) + '" width="' + n2(Math.max(0, rw)) + '" height="' + n2(Math.max(0, rh)) + '" fill="' + fill + '"' +
        (style.rounded ? ' rx="' + n2(Math.min(rw, rh) / 4) + '"' : '') + (style.outline ? ' stroke="' + text + '" stroke-width="1"' : '') + '/>');
    }
    function clip(str, width, size) {
      str = String(str);
      var max = Math.max(1, Math.floor(width / ((size || fs) * 0.52)));
      return str.length > max ? str.slice(0, Math.max(1, max - 1)) + '…' : str;
    }

    if (style.bg) out.push('<rect width="' + W + '" height="' + H + '" fill="' + color(dark ? { scheme: 'dk1', lumMod: 0.75, lumOff: 0.25 } : { scheme: 'accent1', lumMod: 0.1, lumOff: 0.9 }) + '"/>');

    var left = 6, right = W - 6, top = 6, bottom = H - 6;
    if (chart.title && chart.title.show && chart.title.text) {
      label(W / 2, top + fs * 1.5, clip(chart.title.text, W, fs * 1.45), { size: fs * 1.45 });
      top += fs * 2.5;
    }

    /* legend */
    if (chart.legend && chart.legend.show) {
      var items = [];
      if (pie || kind === 'funnel') cats.forEach(function (c, i) { items.push({ name: c, fill: color(pointColor(i)) }); });
      else if (kind === 'waterfall') items = [{ name: 'Increase', fill: color(paletteColor(chart, 0)) }, { name: 'Decrease', fill: color(paletteColor(chart, 1)) }, { name: 'Total', fill: color(paletteColor(chart, 2)) }];
      else series.forEach(function (s, i) { items.push({ name: s.name, fill: color(C.seriesColorValue(chart, i)) }); });
      var pos = chart.legend.pos || 'b', sw = fs * 0.75;
      var widths = items.map(function (it) { return sw + 6 + String(it.name).length * fs * 0.52 + fs * 1.2; });
      var swatch = function (it, x, y) {
        out.push('<rect x="' + n2(x) + '" y="' + n2(y - sw + 1) + '" width="' + n2(sw) + '" height="' + n2(sw) + '" fill="' + it.fill + '"/>');
      };
      if (pos === 't' || pos === 'b') {
        var rows = [[]], used = 0;
        items.forEach(function (it, i) {
          if (used + widths[i] > W - 12 && rows[rows.length - 1].length) { rows.push([]); used = 0; }
          rows[rows.length - 1].push(i); used += widths[i];
        });
        var rowH = fs * 1.5, y = pos === 't' ? top + fs : bottom - (rows.length - 1) * rowH - 3;
        rows.forEach(function (row) {
          var x = (W - row.reduce(function (a, i) { return a + widths[i]; }, 0)) / 2;
          row.forEach(function (i) { swatch(items[i], x, y); label(x + sw + 5, y, items[i].name, { anchor: 'start' }); x += widths[i]; });
          y += rowH;
        });
        if (pos === 't') top += rows.length * rowH + 4; else bottom -= rows.length * rowH + 4;
      } else if (items.length) {
        var lw = Math.min(W * 0.35, Math.max.apply(null, widths));
        var lx = pos === 'l' ? left : right - lw, ly = (top + bottom) / 2 - items.length * fs * 0.75 + fs;
        items.forEach(function (it, i) { swatch(it, lx, ly + i * fs * 1.6); label(lx + sw + 5, ly + i * fs * 1.6, clip(it.name, lw - sw - 6), { anchor: 'start' }); });
        if (pos === 'l') left += lw; else right -= lw;
      }
    }

    if (pie) drawPie();
    else if (kind === 'radar') drawRadar();
    else if (kind === 'funnel') drawFunnel();
    else drawCartesian();

    function drawPie() {
      var vals = ((series[0] || {}).vals || []).map(function (v) { return Math.max(0, num(v)); });
      var total = vals.reduce(function (a, b) { return a + b; }, 0);
      var r = Math.max(2, Math.min(right - left, bottom - top) / 2 - 4), cx = (left + right) / 2, cy = (top + bottom) / 2;
      var hole = kind === 'doughnut' ? r * 0.55 : 0, a = -Math.PI / 2;
      function at(rad, ang) { return n2(cx + rad * Math.cos(ang)) + ' ' + n2(cy + rad * Math.sin(ang)); }
      if (!total) { out.push('<circle cx="' + n2(cx) + '" cy="' + n2(cy) + '" r="' + n2(r) + '" fill="none" stroke="' + gridColor + '"/>'); return; }
      vals.forEach(function (v, i) {
        if (!v) return;
        var sweep = Math.min(v / total * Math.PI * 2, Math.PI * 2 - 0.0001), b = a + sweep, big = sweep > Math.PI ? 1 : 0;
        var d = 'M' + at(r, a) + 'A' + n2(r) + ' ' + n2(r) + ' 0 ' + big + ' 1 ' + at(r, b) +
          (hole ? 'L' + at(hole, b) + 'A' + n2(hole) + ' ' + n2(hole) + ' 0 ' + big + ' 0 ' + at(hole, a) : 'L' + n2(cx) + ' ' + n2(cy)) + 'Z';
        out.push('<path data-s="0" data-c="' + i + '" d="' + d + '" fill="' + fillOf(pointColor(i)) + '" stroke="' + separator + '" stroke-width="1.5"/>');
        if (labels) {
          var l = chart.labels || {}, parts = [];
          if (l.cat) parts.push(cats[i]);
          if (l.value && !l.percent) parts.push(formatValue(v, valAxis.numFmt));
          if (l.percent || !parts.length) parts.push(Math.round(v / total * 100) + '%');
          var mid = a + sweep / 2, rr = hole ? (r + hole) / 2 : r * 0.66;
          label(cx + rr * Math.cos(mid), cy + rr * Math.sin(mid) + fs * 0.35, parts.join(', '), { fill: SW.color.contrastText(pointColor(i), theme), bold: true });
        }
        a = b;
      });
    }

    function drawRadar() {
      var n = Math.max(3, cats.length);
      var all = [].concat.apply([], series.map(function (s) { return (s.vals || []).map(num); }));
      var sc = scaleFor(all, valAxis, true);
      var R = Math.max(4, Math.min(right - left, bottom - top) / 2 - fs * 1.6), cx = (left + right) / 2, cy = (top + bottom) / 2;
      function pt(i, v) {
        var ang = -Math.PI / 2 + i * 2 * Math.PI / n, r = (v - sc.min) / (sc.max - sc.min) * R;
        return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)];
      }
      function poly(values) { return values.map(function (v, i) { return pt(i, v).map(n2).join(','); }).join(' '); }
      sc.ticks.forEach(function (t) {
        var ring = [];
        for (var i = 0; i < n; i++) ring.push(t);
        out.push('<polygon points="' + poly(ring) + '" fill="none" stroke="' + gridColor + '"/>');
        label(cx - 4, pt(0, t)[1] + fs * 0.3, formatValue(t, valAxis.numFmt), { anchor: 'end', size: fs * 0.85 });
      });
      for (var i = 0; i < n; i++) {
        var end = pt(i, sc.max), lp = pt(i, sc.max + (sc.max - sc.min) * (fs * 1.2 / R));
        out.push('<line x1="' + n2(cx) + '" y1="' + n2(cy) + '" x2="' + n2(end[0]) + '" y2="' + n2(end[1]) + '" stroke="' + gridColor + '"/>');
        label(lp[0], lp[1] + fs * 0.35, cats[i] || '');
      }
      series.forEach(function (s, si) {
        var c = color(C.seriesColorValue(chart, si));
        var vals = [];
        for (var i = 0; i < n; i++) vals.push(num((s.vals || [])[i]));
        out.push('<polygon data-s="' + si + '" data-c="0" points="' + poly(vals) + '" fill="' + (chart.filled ? c : 'none') + '" fill-opacity="0.35" stroke="' + c + '" stroke-width="2.25"/>');
      });
    }

    function drawFunnel() {
      var vals = ((series[0] || {}).vals || []).map(function (v) { return Math.max(0, num(v)); });
      var max = Math.max.apply(null, vals.concat(1));
      var lw = Math.min((right - left) * 0.25, Math.max.apply(null, cats.map(function (c) { return String(c).length; }).concat(1)) * fs * 0.55 + 10);
      var band = (bottom - top) / Math.max(1, vals.length), cx = (left + lw + right) / 2;
      vals.forEach(function (v, i) {
        var bw = v / max * (right - left - lw - 10);
        label(left + lw - 4, top + band * i + band / 2 + fs * 0.35, clip(cats[i] || '', lw), { anchor: 'end' });
        rect(cx - bw / 2, top + band * i + band * 0.08, bw, band * 0.84, serFill(0), 0, i);
        label(cx, top + band * i + band / 2 + fs * 0.35, formatValue(v, valAxis.numFmt), { fill: SW.color.contrastText(C.seriesColorValue(chart, 0), theme) });
      });
    }

    function drawCartesian() {
      var xy = kind === 'scatter' || kind === 'bubble';
      var horizontal = kind === 'bar';
      var percent = chart.grouping === 'percent' && /^(column|bar|line|area)$/.test(kind);
      var stacked = percent || (chart.grouping === 'stacked' && /^(column|bar|line|area)$/.test(kind));
      var n = Math.max(1, cats.length);
      function val(s, i) { return num((s.vals || [])[i]); }
      var totals = [];
      for (var i = 0; i < n; i++) totals.push(series.reduce(function (a, s) { return a + Math.abs(val(s, i)); }, 0));
      function scaled(s, i) { return percent ? (totals[i] ? val(s, i) / totals[i] : 0) : val(s, i); }
      var domain = [];
      var falls = [];
      if (kind === 'waterfall') {
        var run = 0;
        (series[0] ? series[0].vals : []).forEach(function (v, i) {
          v = num(v);
          var total = (chart.totals || []).indexOf(i) >= 0;
          var from = total ? 0 : run, to = total ? v : run + v;
          run = to;
          falls.push({ from: from, to: to, v: v, type: total ? 2 : v < 0 ? 1 : 0 });
          domain.push(from, to);
        });
      } else if (stacked) {
        for (i = 0; i < n; i++) {
          var pos = 0, neg = 0;
          series.forEach(function (s) { var v = scaled(s, i); if (v >= 0) pos += v; else neg += v; });
          domain.push(pos, neg);
        }
      } else {
        series.forEach(function (s) { if (!s.axis2) domain = domain.concat((s.vals || []).map(num)); });
      }
      var sc = scaleFor(domain, valAxis, kind !== 'stock' && !xy);
      if (percent) { sc = { min: Math.min(0, sc.min), max: 1, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1] }; if (sc.min < 0) { sc.min = -1; sc.ticks = [-1, -0.5, 0, 0.5, 1]; } }
      var second = series.filter(function (s) { return s.axis2; });
      var sc2 = second.length ? scaleFor([].concat.apply([], second.map(function (s) { return (s.vals || []).map(num); })), null, true) : null;
      function tickText(t) { return percent ? Math.round(t * 100) + '%' : formatValue(t, valAxis.numFmt); }
      var showVal = valAxis.show !== false, showCat = catAxis.show !== false;
      var xs = null;
      if (xy) {
        var allX = [].concat.apply([], series.map(function (s) { return (s.x || (s.vals || []).map(function (_, j) { return j + 1; })).map(num); }));
        xs = scaleFor(allX, catAxis, true);
      }

      if (valAxis.title) { if (horizontal) { label((left + right) / 2, bottom - 3, valAxis.title); bottom -= fs * 1.6; } else { label(left + fs, (top + bottom) / 2, valAxis.title, { rotate: -90 }); left += fs * 1.7; } }
      if (catAxis.title) { if (horizontal) { label(left + fs, (top + bottom) / 2, catAxis.title, { rotate: -90 }); left += fs * 1.7; } else { label((left + right) / 2, bottom - 3, catAxis.title); bottom -= fs * 1.6; } }

      var valW = Math.max.apply(null, sc.ticks.map(function (t) { return tickText(t).length; })) * fs * 0.56 + 8;
      var catW = Math.min((right - left) * 0.3, Math.max.apply(null, cats.map(function (c) { return String(c).length; }).concat(1)) * fs * 0.54 + 8);
      var x0 = left + (horizontal ? (showCat ? catW : 4) : (showVal ? valW : 4));
      var x1 = right - (sc2 ? valW : fs * 0.6);
      var y0 = top + fs * 0.7;
      var y1 = bottom - ((horizontal ? showVal : showCat) ? fs * 1.7 : 4);
      var pw = Math.max(1, x1 - x0), ph = Math.max(1, y1 - y0);
      function V(v, s) {
        s = s || sc;
        var t = (U.clamp(v, s.min, s.max) - s.min) / (s.max - s.min);
        return horizontal ? x0 + t * pw : y1 - t * ph;
      }
      function line(ax, ay, bx, by, c) { out.push('<line x1="' + n2(ax) + '" y1="' + n2(ay) + '" x2="' + n2(bx) + '" y2="' + n2(by) + '" stroke="' + c + '"/>'); }
      sc.ticks.forEach(function (t) {
        var p = V(t);
        if (valAxis.grid !== false && !style.noGrid) { if (horizontal) line(p, y0, p, y1, gridColor); else line(x0, p, x1, p, gridColor); }
        if (showVal) { if (horizontal) label(p, y1 + fs * 1.4, tickText(t)); else label(x0 - 6, p + fs * 0.35, tickText(t), { anchor: 'end' }); }
      });
      if (sc2) sc2.ticks.forEach(function (t) { label(x1 + 6, V(t, sc2) + fs * 0.35, formatValue(t), { anchor: 'start' }); });
      var zero = V(Math.max(sc.min, Math.min(0, sc.max)));

      if (xy) {
        var X = function (v) { return x0 + (v - xs.min) / (xs.max - xs.min) * pw; };
        xs.ticks.forEach(function (t) {
          if (catAxis.grid) line(X(t), y0, X(t), y1, gridColor);
          if (showCat) label(X(t), y1 + fs * 1.4, formatValue(t));
        });
        line(x0, zero, x1, zero, axisColor);
        var maxSize = Math.max.apply(null, [].concat.apply([], series.map(function (s) { return (s.size || [1]).map(num); })).concat(1));
        series.forEach(function (s, si) {
          var c = color(C.seriesColorValue(chart, si));
          var pts = (s.vals || []).map(function (v, j) { return [X(num(s.x ? s.x[j] : j + 1)), V(num(v))]; });
          if (chart.lines) out.push('<path data-s="' + si + '" data-c="0" d="' + linePath(pts, chart.smooth) + '" fill="none" stroke="' + c + '" stroke-width="2.25"/>');
          pts.forEach(function (p, j) {
            var r = kind === 'bubble' ? Math.sqrt(Math.max(0, num(s.size ? s.size[j] : 1)) / maxSize) * Math.min(pw, ph) * 0.12 : fs * 0.38;
            out.push('<circle data-s="' + si + '" data-c="' + j + '" cx="' + n2(p[0]) + '" cy="' + n2(p[1]) + '" r="' + n2(r) + '" fill="' + serFill(si) + '"' + (kind === 'bubble' ? ' fill-opacity="0.75"' : '') + '/>');
            if (labels) label(p[0], p[1] - r - 3, formatValue(num(s.vals[j]), valAxis.numFmt));
          });
        });
        return;
      }

      var band = (horizontal ? ph : pw) / n;
      function centre(i) { return horizontal ? y1 - (i + 0.5) * band : x0 + (i + 0.5) * band; }
      if (catAxis.grid) for (i = 0; i <= n; i++) { if (horizontal) line(x0, y0 + i * band, x1, y0 + i * band, gridColor); else line(x0 + i * band, y0, x0 + i * band, y1, gridColor); }
      if (showCat) cats.forEach(function (c, j) {
        if (horizontal) label(x0 - 6, centre(j) + fs * 0.35, clip(c, catW), { anchor: 'end' });
        else label(centre(j), y1 + fs * 1.4, clip(c, band));
      });

      var bars = [], lines = [];
      series.forEach(function (s, si) {
        var k = kind === 'combo' ? (s.kind === 'line' ? 'line' : 'column') : kind;
        (k === 'column' || k === 'bar' ? bars : lines).push({ s: s, i: si });
      });

      if (kind === 'waterfall') {
        falls.forEach(function (f, j) {
          var a = V(f.from), b = V(f.to), bw = band * 0.65;
          rect(centre(j) - bw / 2, Math.min(a, b), bw, Math.abs(b - a), fillOf(paletteColor(chart, f.type)), 0, j);
          if (j < falls.length - 1) line(centre(j) + bw / 2, b, centre(j + 1) - bw / 2, b, axisColor);
          if (labels) label(centre(j), Math.min(a, b) - 4, formatValue(f.v, valAxis.numFmt));
        });
      } else if (kind === 'stock') {
        var o = series.length > 3 ? 1 : 0, high = series[o] || {}, low = series[o + 1] || {}, close = series[o + 2] || {};
        cats.forEach(function (_, j) {
          var cx = centre(j);
          out.push('<line data-s="0" data-c="' + j + '" x1="' + n2(cx) + '" x2="' + n2(cx) + '" y1="' + n2(V(val(high, j))) + '" y2="' + n2(V(val(low, j))) + '" stroke="' + text + '" stroke-width="1.5"/>');
          if (o) {
            var open = val(series[0], j), end = val(close, j);
            rect(cx - band * 0.15, Math.min(V(open), V(end)), band * 0.3, Math.abs(V(open) - V(end)), color(paletteColor(chart, end >= open ? 0 : 1)), 0, j);
          } else rect(cx, V(val(close, j)) - 2, band * 0.18, 4, color(paletteColor(chart, 2)), 2, j);
          if (labels) label(cx, V(val(high, j)) - 4, formatValue(val(close, j), valAxis.numFmt));
        });
      } else if (bars.length) {
        var count = stacked ? 1 : bars.length, gap = (chart.gapWidth == null ? 150 : chart.gapWidth) / 100;
        var bar = band / (count + gap);
        cats.forEach(function (_, j) {
          var up = 0, down = 0;
          bars.forEach(function (entry, k) {
            var v = scaled(entry.s, j), from = 0, to = v;
            if (stacked) { if (v >= 0) { from = up; up += v; to = up; } else { from = down; down += v; to = down; } }
            var slot = stacked ? 0 : (horizontal ? count - 1 - k : k);
            var off = centre(j) - bar * count / 2 + slot * bar;
            var a = from === 0 ? zero : V(from), b = V(to);
            if (horizontal) rect(Math.min(a, b), off, Math.abs(b - a), bar, serFill(entry.i), entry.i, j);
            else rect(off, Math.min(a, b), bar, Math.abs(b - a), serFill(entry.i), entry.i, j);
            if (labels) {
              var str = formatValue(val(entry.s, j), valAxis.numFmt);
              var inside = stacked ? { fill: SW.color.contrastText(C.seriesColorValue(chart, entry.i), theme) } : {};
              if (horizontal) label(stacked ? (a + b) / 2 : b + 4, off + bar / 2 + fs * 0.35, str, Object.assign({ anchor: stacked ? 'middle' : 'start' }, inside));
              else label(off + bar / 2, stacked ? (a + b) / 2 + fs * 0.35 : Math.min(a, b) - 4, str, inside);
            }
          });
        });
      }
      if (kind !== 'waterfall' && kind !== 'stock') {
        var acc = [];
        lines.forEach(function (entry) {
          var c = color(C.seriesColorValue(chart, entry.i));
          var base = [], pts = [];
          for (var j = 0; j < n; j++) {
            var v = scaled(entry.s, j);
            base.push([centre(j), stacked ? V(acc[j] || 0) : zero]);
            if (stacked) { acc[j] = (acc[j] || 0) + v; v = acc[j]; }
            pts.push([centre(j), V(v, entry.s.axis2 ? sc2 : sc)]);
          }
          if (kind === 'area') {
            var back = base.slice().reverse().map(function (p) { return 'L' + n2(p[0]) + ' ' + n2(p[1]); }).join('');
            out.push('<path data-s="' + entry.i + '" data-c="0" d="' + linePath(pts, false) + back + 'Z" fill="' + serFill(entry.i) + '" fill-opacity="' + (stacked ? 1 : 0.7) + '"/>');
          } else {
            out.push('<path data-s="' + entry.i + '" data-c="0" d="' + linePath(pts, chart.smooth) + '" fill="none" stroke="' + c + '" stroke-width="' + n2(Math.max(1.5, fs / 4.5)) + '" stroke-linejoin="round" stroke-linecap="round"/>');
            if (chart.markers !== false) pts.forEach(function (p, j) { out.push('<circle data-s="' + entry.i + '" data-c="' + j + '" cx="' + n2(p[0]) + '" cy="' + n2(p[1]) + '" r="' + n2(fs * 0.3) + '" fill="' + c + '"/>'); });
          }
          if (labels) pts.forEach(function (p, j) { label(p[0], p[1] - 6, formatValue(val(entry.s, j), valAxis.numFmt)); });
        });
      }
      if (horizontal) line(zero, y0, zero, y1, axisColor); else line(x0, zero, x1, zero, axisColor);
    }

    var holder = document.createElement('div');
    holder.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" class="sw-chart-svg" width="' + n2(W) + '" height="' + n2(H) + '" viewBox="0 0 ' + n2(W) + ' ' + n2(H) + '" font-family="' + esc(font) + '" font-size="' + n2(fs) + '" fill="' + text + '" style="display:block;overflow:hidden">' +
      (defs.length ? '<defs>' + defs.join('') + '</defs>' : '') + out.join('') + '</svg>';
    return holder.firstChild;
  };

  C.groupNodesForAnim = function (svg, build) {
    var key = /cat/i.test(build) ? 'data-c' : 'data-s';
    var groups = {};
    Array.prototype.forEach.call(svg.querySelectorAll('[data-s]'), function (node) {
      var k = node.getAttribute(key);
      (groups[k] = groups[k] || []).push(node);
    });
    return Object.keys(groups).sort(function (a, b) { return a - b; }).map(function (k) { return groups[k]; });
  };

  SW.onReady(function () {
    SW.render.registerType('chart', function (el, ctx) { return C.render(el.chart, el.w, el.h, ctx); });
  }, 30);
})();
