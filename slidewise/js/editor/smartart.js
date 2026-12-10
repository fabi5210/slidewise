/* js/editor/smartart.js — OWNER: G agent. SmartArt layouts and renderer (theme coloured).
   Public API
     SW.smartart.layouts -> [{id,name,category}] ; SW.smartart.colors ; SW.smartart.styles
     SW.smartart.create(layoutId) -> smartart model
     SW.smartart.items(smartart, w, h) -> drawable items (shapes + text boxes) ; SW.smartart.paint(item, smartart, theme)
     SW.smartart.render(element, ctx) -> HTMLElement
     SW.smartart.flatten(nodes) -> [{node, depth, list, index, parent}] */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var S = SW.smartart = {};
  var PI = Math.PI;

  S.colors = [
    { id: 'accent1', name: 'Colored Fill - Accent 1' }, { id: 'colorful', name: 'Colorful - Accent Colors' }, { id: 'colorful2', name: 'Colorful Range - Accents 4 to 6' },
    { id: 'gradient', name: 'Gradient Range - Accent 1' }, { id: 'accent2', name: 'Colored Fill - Accent 2' }, { id: 'accent3', name: 'Colored Fill - Accent 3' },
    { id: 'accent4', name: 'Colored Fill - Accent 4' }, { id: 'accent5', name: 'Colored Fill - Accent 5' }, { id: 'accent6', name: 'Colored Fill - Accent 6' }, { id: 'dark', name: 'Dark 2 Fill' }
  ];
  S.styles = [
    { id: 'simple', name: 'Simple Fill' }, { id: 'outline', name: 'White Outline' }, { id: 'subtle', name: 'Subtle Effect' }, { id: 'intense', name: 'Intense Effect' }, { id: 'wire', name: 'Wireframe' }
  ];

  /* ------------------------------------------------------------------ geometry helpers */
  function poly(points) { return 'M' + points.map(function (p) { return U.round(p[0], 2) + ' ' + U.round(p[1], 2); }).join('L') + 'Z'; }
  function path(geom, x, y, w, h) {
    var k;
    switch (geom) {
      case 'ellipse': return 'M' + x + ' ' + (y + h / 2) + 'a' + w / 2 + ' ' + h / 2 + ' 0 1 0 ' + w + ' 0a' + w / 2 + ' ' + h / 2 + ' 0 1 0 ' + (-w) + ' 0Z';
      case 'roundRect': k = Math.min(w, h) * 0.14;
        return 'M' + (x + k) + ' ' + y + 'H' + (x + w - k) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + k) + 'V' + (y + h - k) + 'Q' + (x + w) + ' ' + (y + h) + ' ' + (x + w - k) + ' ' + (y + h) +
          'H' + (x + k) + 'Q' + x + ' ' + (y + h) + ' ' + x + ' ' + (y + h - k) + 'V' + (y + k) + 'Q' + x + ' ' + y + ' ' + (x + k) + ' ' + y + 'Z';
      case 'chevron': k = Math.min(w * 0.28, h / 2); return poly([[x, y], [x + w - k, y], [x + w, y + h / 2], [x + w - k, y + h], [x, y + h], [x + k, y + h / 2]]);
      case 'homePlate': k = Math.min(w * 0.28, h / 2); return poly([[x, y], [x + w - k, y], [x + w, y + h / 2], [x + w - k, y + h], [x, y + h]]);
      case 'rightArrow': return poly([[x, y + h * 0.22], [x + w * 0.55, y + h * 0.22], [x + w * 0.55, y], [x + w, y + h / 2], [x + w * 0.55, y + h], [x + w * 0.55, y + h * 0.78], [x, y + h * 0.78]]);
      case 'leftArrow': return poly([[x + w, y + h * 0.22], [x + w * 0.45, y + h * 0.22], [x + w * 0.45, y], [x, y + h / 2], [x + w * 0.45, y + h], [x + w * 0.45, y + h * 0.78], [x + w, y + h * 0.78]]);
      case 'downArrow': return poly([[x + w * 0.25, y], [x + w * 0.75, y], [x + w * 0.75, y + h * 0.45], [x + w, y + h * 0.45], [x + w / 2, y + h], [x, y + h * 0.45], [x + w * 0.25, y + h * 0.45]]);
      default: return poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
    }
  }
  /* item constructors. color = palette index; role: main | child | deco | line */
  function box(geom, x, y, w, h, node, o) {
    return Object.assign({ geom: geom, x: x, y: y, w: w, h: h, d: path(geom, x, y, w, h), node: node || null, color: 0, role: 'main', text: node ? { x: x, y: y, w: w, h: h } : null }, o);
  }
  function shape(d, o) { return Object.assign({ d: d, role: 'deco', color: 0, node: null, text: null }, o); }
  function label(x, y, w, h, node, o) { return Object.assign({ role: 'none', node: node, text: { x: x, y: y, w: w, h: h }, color: 0, bare: true }, o); }
  function link(points) { return { d: 'M' + points.map(function (p) { return U.round(p[0], 2) + ' ' + U.round(p[1], 2); }).join('L'), role: 'line', color: 0, node: null, text: null }; }
  function kids(node) { return (node && node.children) || []; }
  function childNode(node) { return { id: node.id, text: kids(node).map(function (k) { return '• ' + k.text; }).join('\n'), childrenOf: true }; }
  function withKids(node) {
    return kids(node).length ? { id: node.id, text: [node.text].concat(kids(node).map(function (k) { return '• ' + k.text; })).join('\n') } : node;
  }
  function polar(cx, cy, rx, ry, a) { return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; }
  /* curved arrow band along a circle from angle a to b */
  function arcArrow(cx, cy, r, a, b, t) {
    var head = Math.min((b - a) * 0.45, t * 1.4 / r), end = b - head;
    function p(rad, ang) { var q = polar(cx, cy, rad, rad, ang); return U.round(q[0], 2) + ' ' + U.round(q[1], 2); }
    return 'M' + p(r - t / 2, a) + 'A' + (r - t / 2) + ' ' + (r - t / 2) + ' 0 0 1 ' + p(r - t / 2, end) + 'L' + p(r - t, end) + 'L' + p(r, b) + 'L' + p(r + t, end) + 'L' + p(r + t / 2, end) +
      'A' + (r + t / 2) + ' ' + (r + t / 2) + ' 0 0 0 ' + p(r + t / 2, a) + 'Z';
  }

  /* ------------------------------------------------------------------ layouts: fn(nodes, W, H) -> items */
  function row(nodes, W, H, geom, gapRatio, heightRatio, extra) {
    var n = nodes.length, out = [], w = W / (n + (n - 1) * gapRatio), gap = w * gapRatio, h = Math.min(H, w * heightRatio);
    nodes.forEach(function (node, i) {
      var x = i * (w + gap), y = (H - h) / 2;
      out.push(box(geom, x, y, w, h, withKids(node), { color: i }));
      if (extra) extra(out, i, x, y, w, h, gap, n);
    });
    return out;
  }
  function blockList(nodes, W, H) {
    var n = nodes.length, cols = U.clamp(Math.round(Math.sqrt(n * W / H / 1.4)) || 1, 1, n), rows = Math.ceil(n / cols);
    var gap = Math.min(W, H) * 0.04, w = (W - gap * (cols - 1)) / cols, h = Math.min(w * 0.75, (H - gap * (rows - 1)) / rows);
    var top = (H - rows * h - (rows - 1) * gap) / 2;
    return nodes.map(function (node, i) {
      var r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols;
      var left = (W - inRow * w - (inRow - 1) * gap) / 2;
      return box('rect', left + (i % cols) * (w + gap), top + r * (h + gap), w, h, withKids(node), { color: i });
    });
  }
  function verticalBullets(nodes, W, H) {
    var out = [], units = nodes.reduce(function (a, n) { return a + 1 + (kids(n).length ? 0.4 + kids(n).length * 0.5 : 0.15); }, 0);
    var u = H / units, y = 0;
    nodes.forEach(function (node, i) {
      out.push(box('roundRect', 0, y, W, u * 0.92, node, { color: i, align: 'l' }));
      y += u;
      if (kids(node).length) {
        var h = u * (0.4 + kids(node).length * 0.5);
        out.push(label(W * 0.03, y, W * 0.94, h - u * 0.08, childNode(node), { align: 'l' }));
        y += h;
      } else y += u * 0.15;
    });
    return out;
  }
  function horizontalBullets(nodes, W, H) {
    var out = [], n = nodes.length, gap = W * 0.025, w = (W - gap * (n - 1)) / n;
    nodes.forEach(function (node, i) {
      var x = i * (w + gap);
      out.push(box('rect', x, H * 0.08, w, H * 0.22, node, { color: i }));
      out.push(box('rect', x, H * 0.3, w, H * 0.62, kids(node).length ? childNode(node) : null, { color: i, role: 'child', align: 'l' }));
    });
    return out;
  }
  function boxList(nodes, W, H) {
    var out = [], h = H / nodes.length;
    nodes.forEach(function (node, i) {
      out.push(box('rect', 0, i * h + h * 0.3, W, h * 0.62, kids(node).length ? childNode(node) : null, { color: i, role: 'child', align: 'l' }));
      out.push(box('roundRect', W * 0.05, i * h + h * 0.08, W * 0.65, h * 0.42, node, { color: i, align: 'l' }));
    });
    return out;
  }
  function stackedList(nodes, W, H) {
    var out = [], h = H / nodes.length, d = Math.min(h * 0.88, W * 0.22);
    nodes.forEach(function (node, i) {
      var y = i * h + (h - d) / 2;
      out.push(box('rect', d / 2, y + d * 0.1, W - d / 2, d * 0.8, null, { color: i, role: 'child' }));
      out.push(label(d * 1.1, y + d * 0.1, W - d * 1.15, d * 0.8, withKids(node), { align: 'l', onLight: true }));
      out.push(box('ellipse', 0, y, d, d, null, { color: i }));
    });
    return out;
  }
  function trapezoidList(nodes, W, H) {
    var n = nodes.length, gap = W * 0.015, w = (W - gap * (n - 1)) / n;
    return nodes.map(function (node, i) {
      var x = i * (w + gap), k = w * 0.12;
      return shape(poly([[x + k, 0], [x + w - k, 0], [x + w, H], [x, H]]), { color: i, role: 'main', node: withKids(node), text: { x: x + k * 0.6, y: 0, w: w - k * 1.2, h: H } });
    });
  }
  function pyramidList(nodes, W, H) {
    var out = [shape(poly([[W * 0.28, 0], [W * 0.56, H], [0, H]]), { role: 'child', color: 0 })], h = H / nodes.length;
    nodes.forEach(function (node, i) { out.push(box('roundRect', W * 0.28, i * h + h * 0.1, W * 0.72, h * 0.8, withKids(node), { color: i })); });
    return out;
  }
  function basicProcess(nodes, W, H) {
    return row(nodes, W, H, 'roundRect', 0.42, 0.7, function (out, i, x, y, w, h, gap, n) {
      if (i < n - 1) out.push(box('rightArrow', x + w + gap * 0.14, y + h / 2 - gap * 0.34, gap * 0.72, gap * 0.68, null, { role: 'deco', color: i }));
    });
  }
  function accentProcess(nodes, W, H) {
    var out = [], n = nodes.length, w = W / (n + (n - 1) * 0.3), step = w * 1.3;
    nodes.forEach(function (node, i) {
      var x = i * step;
      out.push(box('roundRect', x, H * 0.18, w * 0.85, H * 0.28, node, { color: i }));
      out.push(box('roundRect', x + w * 0.15, H * 0.38, w * 0.85, H * 0.44, kids(node).length ? childNode(node) : null, { color: i, role: 'child', align: 'l' }));
      if (i < n - 1) out.push(box('rightArrow', x + w * 0.9, H * 0.22, w * 0.34, H * 0.14, null, { role: 'deco', color: i }));
    });
    return out;
  }
  function chevronProcess(nodes, W, H, geom) {
    var n = nodes.length, w = W / (n - (n - 1) * 0.08), h = Math.min(H, w * 0.5);
    return nodes.map(function (node, i) {
      var shapeName = geom || 'chevron', x = i * w * 0.92, k = Math.min(w * 0.28, h / 2);
      var b = box(i === 0 && shapeName === 'chevron' ? 'homePlate' : shapeName, x, (H - h) / 2, w, h, withKids(node), { color: i });
      b.text = { x: x + (i ? k * 0.8 : 0), y: b.y, w: w - k * (i ? 1.6 : 0.8), h: h };
      return b;
    });
  }
  function verticalProcess(nodes, W, H) {
    var out = [], n = nodes.length, h = H / (n + (n - 1) * 0.45), gap = h * 0.45, w = Math.min(W, h * 5);
    nodes.forEach(function (node, i) {
      var y = i * (h + gap);
      out.push(box('roundRect', (W - w) / 2, y, w, h, withKids(node), { color: i }));
      if (i < n - 1) out.push(box('downArrow', W / 2 - gap * 0.45, y + h + gap * 0.1, gap * 0.9, gap * 0.8, null, { role: 'deco', color: i }));
    });
    return out;
  }
  function stepUp(nodes, W, H) {
    var n = nodes.length, w = W / n, h = H / (n + 1);
    var out = [];
    nodes.forEach(function (node, i) {
      var y = H - (i + 2) * h;
      out.push(box('rect', i * w, y + h, w * 0.96, h * 0.14, null, { color: i, role: 'deco' }));
      out.push(box('rect', i * w, y + h * 1.14, w * 0.96, H - y - h * 1.14, withKids(node), { color: i }));
    });
    return out;
  }
  function bending(nodes, W, H) {
    var n = nodes.length, cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * W / H)))), rows = Math.ceil(n / cols);
    var cw = W / cols, ch = H / rows, w = cw * 0.72, h = Math.min(ch * 0.68, w * 0.7), out = [];
    var at = nodes.map(function (_, i) {
      var r = Math.floor(i / cols), c = i % cols;
      if (r % 2) c = cols - 1 - c;
      return { x: c * cw + (cw - w) / 2, y: r * ch + (ch - h) / 2, r: r };
    });
    nodes.forEach(function (node, i) {
      var a = at[i], b = at[i + 1];
      out.push(box('roundRect', a.x, a.y, w, h, withKids(node), { color: i }));
      if (!b) return;
      if (b.r !== a.r) out.push(box('downArrow', a.x + w / 2 - ch * 0.1, a.y + h + 3, ch * 0.2, b.y - a.y - h - 6, null, { role: 'deco', color: i }));
      else out.push(box(b.x > a.x ? 'rightArrow' : 'leftArrow', Math.min(a.x, b.x) + w + 3, a.y + h / 2 - cw * 0.08, cw - w - 6, cw * 0.16, null, { role: 'deco', color: i }));
    });
    return out;
  }
  function timeline(nodes, W, H) {
    var n = nodes.length, step = W / n, d = Math.min(step * 0.22, H * 0.09);
    var out = [box('rightArrow', 0, H / 2 - H * 0.11, W, H * 0.22, null, { role: 'child' })];
    nodes.forEach(function (node, i) {
      var cx = step * (i + 0.45), up = i % 2 === 0;
      out.push(box('ellipse', cx - d / 2, H / 2 - d / 2, d, d, null, { color: i }));
      out.push(label(cx - step * 0.6, up ? H * 0.04 : H * 0.64, step * 1.2, H * 0.32, withKids(node), { anchor: up ? 'b' : 't' }));
    });
    return out;
  }
  function funnel(nodes, W, H) {
    var out = [], inputs = nodes.length > 1 ? nodes.slice(0, -1) : nodes, last = nodes.length > 1 ? nodes[nodes.length - 1] : null;
    var fw = Math.min(W * 0.7, H * 1.1), x = (W - fw) / 2;
    out.push(shape(poly([[x, H * 0.12], [x + fw, H * 0.12], [x + fw * 0.6, H * 0.72], [x + fw * 0.4, H * 0.72]]), { role: 'child' }));
    var d = Math.min(fw / Math.max(2.2, Math.ceil(inputs.length / 2) + 0.4), H * 0.28);
    inputs.forEach(function (node, i) {
      var perRow = Math.ceil(inputs.length / 2), r = Math.floor(i / perRow), inRow = r ? inputs.length - perRow : perRow;
      var cx = W / 2 + (i % perRow - (inRow - 1) / 2) * d * 1.02;
      out.push(box('ellipse', cx - d / 2, H * 0.1 + r * d * 0.82, d, d, node, { color: i }));
    });
    if (last) out.push(box('roundRect', W / 2 - fw * 0.3, H * 0.8, fw * 0.6, H * 0.2, withKids(last), { color: nodes.length - 1 }));
    return out;
  }
  function arrowProcess(nodes, W, H) {
    var out = [box('rightArrow', 0, H * 0.08, W, H * 0.84, null, { role: 'child' })];
    var n = nodes.length, w = W * 0.86 / n;
    nodes.forEach(function (node, i) { out.push(box('roundRect', i * w + w * 0.06, H * 0.31, w * 0.88, H * 0.38, withKids(node), { color: i })); });
    return out;
  }
  function cycle(nodes, W, H, geom, aspect) {
    var n = nodes.length, out = [], size = Math.min(W, H);
    var d = size * U.clamp(1.5 / (n + 1.2), 0.16, 0.34), r = (size - d) / 2, cx = W / 2, cy = H / 2;
    nodes.forEach(function (node, i) {
      var a = -PI / 2 + i * 2 * PI / n, p = polar(cx, cy, r, r, a), w = d * aspect, h = geom === 'ellipse' ? d : d * 0.7;
      if (n > 1) {
        var gap = Math.asin(Math.min(0.95, d * 0.62 / r)), from = a + gap, to = a + 2 * PI / n - gap;
        if (to > from + 0.08) out.push(shape(arcArrow(cx, cy, r, from, to, size * 0.035), { color: i }));
      }
      out.push(box(geom, p[0] - w / 2, p[1] - h / 2, w, h, withKids(node), { color: i }));
    });
    return out;
  }
  function radial(nodes, W, H) {
    var size = Math.min(W, H), cx = W / 2, cy = H / 2, others = nodes.slice(1), n = others.length;
    var d = size * U.clamp(1.4 / (n + 1.5), 0.18, 0.28), c = size * 0.32, rx = (Math.min(W, H * 1.5) - d) / 2, ry = (H - d) / 2, out = [];
    others.forEach(function (_, i) { out.push(link([[cx, cy], polar(cx, cy, rx, ry, -PI / 2 + i * 2 * PI / n)])); });
    if (nodes[0]) out.push(box('ellipse', cx - c / 2, cy - c / 2, c, c, nodes[0], { color: 0 }));
    others.forEach(function (node, i) {
      var p = polar(cx, cy, rx, ry, -PI / 2 + i * 2 * PI / n);
      out.push(box('ellipse', p[0] - d / 2, p[1] - d / 2, d, d, withKids(node), { color: i + 1 }));
    });
    return out;
  }
  function segmented(nodes, W, H) {
    var n = nodes.length, r = Math.min(W, H) / 2 - 2, cx = W / 2, cy = H / 2;
    return nodes.map(function (node, i) {
      var a = -PI / 2 + i * 2 * PI / n, b = a + (n === 1 ? 2 * PI - 0.001 : 2 * PI / n - 0.04), p = polar(cx, cy, r, r, a), q = polar(cx, cy, r, r, b);
      var m = polar(cx, cy, r * 0.62, r * 0.62, (a + b) / 2), tw = r * Math.min(0.8, 2.4 / n);
      return shape('M' + cx + ' ' + cy + 'L' + p[0] + ' ' + p[1] + 'A' + r + ' ' + r + ' 0 ' + (b - a > PI ? 1 : 0) + ' 1 ' + q[0] + ' ' + q[1] + 'Z',
        { role: 'main', color: i, node: node, text: { x: m[0] - tw / 2, y: m[1] - tw * 0.3, w: tw, h: tw * 0.6 } });
    });
  }
  /* tree layout; horizontal=true grows left→right */
  function tree(nodes, W, H, horizontal) {
    var leaves = 0, depth = 0, placed = [];
    (function measure(list, level, parent) {
      list.forEach(function (node) {
        depth = Math.max(depth, level + 1);
        var item = { node: node, level: level, parent: parent, kids: [] };
        if (parent) parent.kids.push(item);
        placed.push(item);
        if (kids(node).length) {
          measure(kids(node), level + 1, item);
          item.pos = (item.kids[0].pos + item.kids[item.kids.length - 1].pos) / 2;
        } else item.pos = leaves++;
      });
    })(nodes, 0, null);
    var across = horizontal ? H : W, along = horizontal ? W : H;
    var slot = across / Math.max(1, leaves), level = along / Math.max(1, depth);
    var a = Math.min(slot * 0.88, horizontal ? level * 0.5 : level * 2), b = level * 0.66;
    var out = [], links = [];
    placed.forEach(function (it) {
      var c = (it.pos + 0.5) * slot, start = it.level * level + (level - b) / 2;
      it.rect = horizontal ? { x: start, y: c - Math.min(a, b * 0.7) / 2, w: b, h: Math.min(a, b * 0.7) } : { x: c - a / 2, y: start, w: a, h: Math.min(b, a * 0.62) };
      out.push(box('rect', it.rect.x, it.rect.y, it.rect.w, it.rect.h, it.node, { color: it.level }));
      if (!it.parent) return;
      var p = it.parent.rect, r = it.rect;
      if (horizontal) {
        var mx = (p.x + p.w + r.x) / 2;
        links.push(link([[p.x + p.w, p.y + p.h / 2], [mx, p.y + p.h / 2], [mx, r.y + r.h / 2], [r.x, r.y + r.h / 2]]));
      } else {
        var my = (p.y + p.h + r.y) / 2;
        links.push(link([[p.x + p.w / 2, p.y + p.h], [p.x + p.w / 2, my], [r.x + r.w / 2, my], [r.x + r.w / 2, r.y]]));
      }
    });
    return links.concat(out);
  }
  function tableHierarchy(nodes, W, H) {
    var out = [];
    function depthOf(list) { return list.length ? 1 + Math.max.apply(null, list.map(function (n) { return depthOf(kids(n)); })) : 0; }
    function weight(n) { return kids(n).length ? kids(n).reduce(function (a, k) { return a + weight(k); }, 0) : 1; }
    var h = H / Math.max(1, depthOf(nodes));
    (function place(list, x, w, level) {
      var total = list.reduce(function (a, n) { return a + weight(n); }, 0);
      list.forEach(function (node) {
        var nw = w * weight(node) / total;
        out.push(box('rect', x + 2, level * h + 2, nw - 4, h - 4, node, { color: level }));
        if (kids(node).length) place(kids(node), x, nw, level + 1);
        x += nw;
      });
    })(nodes, 0, W, 0);
    return out;
  }
  function venn(nodes, W, H) {
    var n = nodes.length, size = Math.min(W, H), d = size * (n < 3 ? 0.72 : n < 5 ? 0.56 : 0.44), r = n === 1 ? 0 : Math.min(d * 0.38 + (n > 4 ? d * 0.2 : 0), (size - d) / 2 + d * 0.1);
    return nodes.map(function (node, i) {
      var a = (n === 2 ? PI : -PI / 2) + i * 2 * PI / n, p = polar(W / 2, H / 2, n === 2 ? d * 0.32 : r, r, a);
      var t = polar(p[0], p[1], d * 0.14, d * 0.14, n === 1 ? 0 : a);
      var b = box('ellipse', p[0] - d / 2, p[1] - d / 2, d, d, withKids(node), { color: i, alpha: 0.65 });
      b.text = { x: t[0] - d * 0.3, y: t[1] - d * 0.2, w: d * 0.6, h: d * 0.4 };
      return b;
    });
  }
  function linearVenn(nodes, W, H) {
    var n = nodes.length, d = Math.min(H, W / (n - (n - 1) * 0.2));
    var left = (W - d * (n - (n - 1) * 0.2)) / 2;
    return nodes.map(function (node, i) {
      var b = box('ellipse', left + i * d * 0.8, (H - d) / 2, d, d, withKids(node), { color: i, alpha: 0.7 });
      b.text = { x: b.x + d * 0.18, y: b.y + d * 0.25, w: d * 0.64, h: d * 0.5 };
      return b;
    });
  }
  function target(nodes, W, H) {
    var n = nodes.length, size = Math.min(H, W * 0.6), cx = size / 2, out = [], h = H / n;
    /* the first item is the outermost ring so the leader lines never cross */
    for (var i = n - 1; i >= 0; i--) {
      var d = size * (i + 1) / n;
      out.push(box('ellipse', cx - d / 2, H / 2 - d / 2, d, d, null, { color: n - 1 - i, role: (n - 1 - i) % 2 ? 'deco' : 'main' }));
    }
    nodes.forEach(function (node, j) {
      out.push(link([[cx, H / 2 - size * (n - j - 0.5) / (2 * n)], [size + W * 0.02, j * h + h / 2]]));
      out.push(label(size + W * 0.03, j * h, W - size - W * 0.03, h, withKids(node), { align: 'l' }));
    });
    return out;
  }
  function opposing(nodes, W, H) {
    var n = nodes.length, h = H / n;
    return nodes.map(function (node, i) {
      var right = i % 2 === 0;
      var b = box(right ? 'rightArrow' : 'leftArrow', right ? W * 0.2 : 0, i * h + h * 0.04, W * 0.8, h * 0.92, withKids(node), { color: i });
      b.text = { x: b.x + b.w * (right ? 0.02 : 0.3), y: b.y + b.h * 0.22, w: b.w * 0.68, h: b.h * 0.56 };
      return b;
    });
  }
  function equationLayout(nodes, W, H) {
    var n = nodes.length, d = Math.min(H, W / (n + (n - 1) * 0.6)), out = [], x = (W - d * (n + (n - 1) * 0.6)) / 2;
    nodes.forEach(function (node, i) {
      out.push(box('ellipse', x, (H - d) / 2, d, d, withKids(node), { color: i }));
      x += d;
      if (i < n - 1) {
        var s = d * 0.38, sx = x + d * 0.11, sy = H / 2 - s / 2, t = s * 0.24;
        var d2 = i === n - 2
          ? path('rect', sx, sy + s * 0.18, s, t) + path('rect', sx, sy + s * 0.58, s, t)
          : path('rect', sx, sy + (s - t) / 2, s, t) + path('rect', sx + (s - t) / 2, sy, t, (s - t) / 2) + path('rect', sx + (s - t) / 2, sy + (s + t) / 2, t, (s - t) / 2);
        out.push(shape(d2, { color: i }));
        x += d * 0.6;
      }
    });
    return out;
  }
  function matrix(nodes, W, H, titled) {
    var gap = Math.min(W, H) * 0.025, w = (W - gap) / 2, rows = Math.max(1, Math.ceil((nodes.length - (titled ? 1 : 0)) / 2)), h = (H - gap * (rows - 1)) / rows, out = [];
    var cells = titled ? nodes.slice(1) : nodes;
    cells.forEach(function (node, i) {
      var b = box('roundRect', (i % 2) * (w + gap), Math.floor(i / 2) * (h + gap), w, h, withKids(node), { color: i });
      if (titled) b.text = { x: b.x, y: b.y + (i < 2 ? 0 : h * 0.3), w: w, h: h * 0.7 };
      out.push(b);
    });
    if (titled && nodes[0]) out.push(box('roundRect', W * 0.34, H / 2 - H * 0.14, W * 0.32, H * 0.28, nodes[0], { color: 0, role: 'child' }));
    return out;
  }
  function pyramid(nodes, W, H, inverted) {
    var n = nodes.length, base = Math.min(W, H * 1.5), h = H / n;
    return nodes.map(function (node, i) {
      var level = inverted ? n - i - 1 : i;
      var top = base * level / n, bottom = base * (level + 1) / n;
      if (inverted) { var t = top; top = bottom; bottom = t; }
      var y = i * h, mid = (top + bottom) / 2, tw = Math.max(mid * 0.85, base * 0.22);
      return shape(poly([[W / 2 - top / 2, y], [W / 2 + top / 2, y], [W / 2 + bottom / 2, y + h - 3], [W / 2 - bottom / 2, y + h - 3]]),
        { role: 'main', color: i, node: withKids(node), text: { x: W / 2 - tw / 2, y: y + (i === 0 && !inverted ? h * 0.25 : 0), w: tw, h: h * (i === 0 && !inverted ? 0.75 : 1) } });
    });
  }

  var L = [
    ['basic-block-list', 'Basic Block List', 'List', blockList, 5],
    ['vertical-bullet-list', 'Vertical Bullet List', 'List', verticalBullets, 3],
    ['horizontal-bullet-list', 'Horizontal Bullet List', 'List', horizontalBullets, 3],
    ['vertical-box-list', 'Vertical Box List', 'List', boxList, 3],
    ['stacked-list', 'Vertical Circle List', 'List', stackedList, 3],
    ['trapezoid-list', 'Trapezoid List', 'List', trapezoidList, 3],
    ['pyramid-list', 'Pyramid List', 'List', pyramidList, 3],
    ['basic-process', 'Basic Process', 'Process', basicProcess, 3],
    ['accent-process', 'Accent Process', 'Process', accentProcess, 3],
    ['chevron-process', 'Basic Chevron Process', 'Process', function (n, w, h) { return chevronProcess(n, w, h); }, 3],
    ['block-process', 'Pentagon Process', 'Process', function (n, w, h) { return chevronProcess(n, w, h, 'homePlate'); }, 3],
    ['vertical-process', 'Vertical Process', 'Process', verticalProcess, 3],
    ['step-up-process', 'Step Up Process', 'Process', stepUp, 3],
    ['bending-process', 'Basic Bending Process', 'Process', bending, 5],
    ['timeline', 'Basic Timeline', 'Process', timeline, 4],
    ['funnel', 'Funnel', 'Process', funnel, 4],
    ['continuous-process', 'Continuous Block Process', 'Process', arrowProcess, 3],
    ['basic-cycle', 'Basic Cycle', 'Cycle', function (n, w, h) { return cycle(n, w, h, 'ellipse', 1); }, 5],
    ['block-cycle', 'Block Cycle', 'Cycle', function (n, w, h) { return cycle(n, w, h, 'roundRect', 1.2); }, 5],
    ['radial-cycle', 'Basic Radial', 'Cycle', radial, 5],
    ['segmented-cycle', 'Segmented Cycle', 'Cycle', segmented, 3],
    ['org-chart', 'Organization Chart', 'Hierarchy', function (n, w, h) { return tree(n, w, h, false); }, 'tree'],
    ['horizontal-hierarchy', 'Horizontal Hierarchy', 'Hierarchy', function (n, w, h) { return tree(n, w, h, true); }, 'tree'],
    ['table-hierarchy', 'Table Hierarchy', 'Hierarchy', tableHierarchy, 'tree'],
    ['basic-venn', 'Basic Venn', 'Relationship', venn, 3],
    ['linear-venn', 'Linear Venn', 'Relationship', linearVenn, 4],
    ['target', 'Basic Target', 'Relationship', target, 3],
    ['opposing-arrows', 'Opposing Arrows', 'Relationship', opposing, 2],
    ['equation-process', 'Equation', 'Relationship', equationLayout, 3],
    ['basic-matrix', 'Basic Matrix', 'Matrix', function (n, w, h) { return matrix(n, w, h, false); }, 4],
    ['titled-matrix', 'Titled Matrix', 'Matrix', function (n, w, h) { return matrix(n, w, h, true); }, 5],
    ['basic-pyramid', 'Basic Pyramid', 'Pyramid', function (n, w, h) { return pyramid(n, w, h, false); }, 3],
    ['inverted-pyramid', 'Inverted Pyramid', 'Pyramid', function (n, w, h) { return pyramid(n, w, h, true); }, 3]
  ];
  S.layouts = L.map(function (l) { return { id: l[0], name: l[1], category: l[2], draw: l[3], count: l[4] }; });
  var ALIAS = { process: 'basic-process', list: 'basic-block-list', cycle: 'basic-cycle', hierarchy: 'org-chart' };
  S.layout = function (id) {
    id = ALIAS[id] || id;
    return S.layouts.filter(function (l) { return l.id === id; })[0] || S.layouts[7];
  };
  S.node = function (text, children) { return { id: U.uid('node'), text: text || '', children: children || [] }; };
  S.create = function (layoutId) {
    var l = S.layout(layoutId), nodes = [];
    if (l.count === 'tree') nodes = [S.node('', [S.node(''), S.node(''), S.node('')])];
    else for (var i = 0; i < l.count; i++) nodes.push(S.node(''));
    return { layout: l.id, nodes: nodes, colors: 'accent1', style: 'simple' };
  };
  S.flatten = function (nodes) {
    var out = [];
    (function walk(list, depth, parent) {
      list.forEach(function (node, index) {
        out.push({ node: node, depth: depth, list: list, index: index, parent: parent });
        walk(node.children || (node.children = []), depth + 1, node);
      });
    })(nodes, 0, null);
    return out;
  };

  /* ------------------------------------------------------------------ painting */
  function colorValue(sa, i) {
    var c = sa.colors || 'accent1';
    if (c === 'colorful') return { scheme: 'accent' + (i % 6 + 1) };
    if (c === 'colorful2') return { scheme: 'accent' + (4 + i % 3) };
    if (c === 'gradient') { var t = Math.min(0.55, (i % 6) * 0.11); return { scheme: 'accent1', lumMod: 1 - t, lumOff: t }; }
    if (c === 'dark') return { scheme: 'dk2' };
    return { scheme: c };
  }
  function lighter(value) { return { scheme: value.scheme, lumMod: 0.2, lumOff: 0.8 }; }
  /* -> {fill, stroke, strokeWidth, text, shadow, gradient} css values for an item */
  S.paint = function (item, sa, theme) {
    function css(v) { return SW.color.css(v, theme); }
    var base = sa.fill || colorValue(sa, item.color), style = sa.style || 'simple';
    var onSlide = sa.textColor || { scheme: 'tx1' };
    var p = { fill: 'none', stroke: 'none', strokeWidth: 0, text: css(onSlide), shadow: false, gradient: false };
    if (item.role === 'line') { p.stroke = css(base.scheme ? { scheme: base.scheme, lumMod: 0.75 } : base); p.strokeWidth = 2; return p; }
    if (item.role === 'none') { if (item.onLight) p.text = css(sa.textColor || { scheme: 'dk1' }); return p; }
    var soft = item.role === 'child' || item.role === 'deco';
    var fill = soft ? (base.scheme ? lighter(base) : base) : base;
    if (item.role === 'deco') fill = base.scheme ? { scheme: base.scheme, lumMod: 0.4, lumOff: 0.6 } : base;
    p.fill = css(fill);
    p.text = css(sa.textColor || (soft ? { scheme: 'dk1' } : SW.color.contrastText(fill, theme)));
    if (style === 'outline') { p.stroke = css({ scheme: 'lt1' }); p.strokeWidth = 3; }
    if (style === 'subtle' && !soft) { p.fill = css(base.scheme ? lighter(base) : base); p.stroke = css(base); p.strokeWidth = 1.5; p.text = css(sa.textColor || { scheme: 'dk1' }); }
    if (style === 'intense') { p.gradient = true; p.shadow = true; }
    if (style === 'wire') { p.fill = css({ scheme: 'bg1' }); p.stroke = css(base); p.strokeWidth = 2; p.text = css(onSlide); }
    return p;
  };
  S.items = function (sa, w, h) {
    var nodes = sa.nodes && sa.nodes.length ? sa.nodes : [{ id: 'empty', text: '', children: [] }];
    return S.layout(sa.layout).draw(nodes, Math.max(10, w), Math.max(10, h));
  };
  function fits(text, size, w, h) {
    var lines = 0;
    String(text).split('\n').forEach(function (line) {
      var words = line.split(/\s+/), used = 0;
      lines++;
      words.forEach(function (word) {
        var len = word.length * size * 0.52;
        if (len > w) lines += 100;
        if (used && used + size * 0.26 + len > w) { lines++; used = len; } else used += (used ? size * 0.26 : 0) + len;
      });
    });
    return lines * size * 1.15 <= h;
  }
  /* one font size (px) per role so sibling boxes match, like PowerPoint */
  S.fontSizes = function (items) {
    var sizes = {};
    items.forEach(function (it) {
      if (!it.text || !it.node) return;
      var key = it.node.childrenOf ? 'child' : 'main';
      var str = it.node.text || '[Text]', size = Math.min(48, Math.max(8, it.text.h * 0.6));
      while (size > 8 && !fits(str, size, it.text.w - 10, it.text.h - 6)) size -= 1;
      sizes[key] = Math.min(sizes[key] || 99, size);
    });
    return sizes;
  };

  var uid = 0;
  S.render = function (el, ctx) {
    var sa = el.smartart || S.create('basic-process'), theme = (ctx && ctx.theme) || SW.model.currentTheme();
    var w = el.w, h = el.h, items = S.items(sa, w, h), sizes = S.fontSizes(items);
    var root = U.el('div', { class: 'sw-smartart' });
    root.style.cssText = 'position:absolute;inset:0;';
    var defs = '', body = '';
    items.forEach(function (it) {
      if (!it.d) return;
      var p = S.paint(it, sa, theme), fill = p.fill;
      if (p.gradient && fill !== 'none') {
        var id = 'swsa' + (++uid);
        defs += '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + fill + '" stop-opacity="0.75"/><stop offset="1" stop-color="' + fill + '"/></linearGradient>';
        fill = 'url(#' + id + ')';
      }
      body += '<path d="' + it.d + '" fill="' + fill + '"' + (it.alpha && p.fill !== 'none' ? ' fill-opacity="' + it.alpha + '"' : '') +
        (p.strokeWidth ? ' stroke="' + p.stroke + '" stroke-width="' + p.strokeWidth + '"' : '') + (p.shadow && it.role === 'main' ? ' style="filter:drop-shadow(0 3px 3px rgba(0,0,0,.35))"' : '') + '/>';
    });
    var holder = document.createElement('div');
    holder.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" style="position:absolute;left:0;top:0;overflow:visible">' + (defs ? '<defs>' + defs + '</defs>' : '') + body + '</svg>';
    root.appendChild(holder.firstChild);
    var font = SW.model.cssFont('+mn', theme);
    items.forEach(function (it) {
      if (!it.text || !it.node) return;
      var empty = !it.node.text;
      if (empty && (it.node.childrenOf || !ctx || ctx.mode !== 'edit')) return;
      var p = S.paint(it, sa, theme), r = it.text, size = sizes[it.node.childrenOf ? 'child' : 'main'] || 16;
      var d = U.el('div', { class: 'sw-sa-text', text: it.node.text || '[Text]' });
      d.setAttribute('data-node', it.node.id);
      if (it.node.childrenOf) d.setAttribute('data-children', '1');
      d.setAttribute('data-size', size);
      d.setAttribute('data-color', p.text);
      d.setAttribute('data-align', it.align || 'ctr');
      d.style.cssText = 'position:absolute;display:flex;flex-direction:column;box-sizing:border-box;overflow:hidden;white-space:pre-wrap;overflow-wrap:break-word;line-height:1.12;padding:2px 5px;' +
        'left:' + r.x + 'px;top:' + r.y + 'px;width:' + r.w + 'px;height:' + r.h + 'px;font-size:' + size + 'px;color:' + p.text + ';text-align:' + (it.align === 'l' ? 'left' : 'center') +
        ';justify-content:' + (it.anchor === 't' ? 'flex-start' : it.anchor === 'b' ? 'flex-end' : 'center') + (empty ? ';opacity:.6' : '');
      d.style.fontFamily = font;
      root.appendChild(d);
    });
    return root;
  };

  SW.onReady(function () { SW.render.registerType('smartart', S.render); }, 30);
})();
