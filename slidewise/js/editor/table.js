/* js/editor/table.js — OWNER: M agent. Table model operations, renderer, and shared object insertion.
   Public API
     SW.table.create(rows, cols, {w,h}) -> table model
     SW.table.insertRow/insertCol(t, index), deleteRows/deleteCols(t, from, to), merge(t, range), split(t, r, c)
     SW.table.expandRange(t, range) -> range that never cuts a merged cell in half; range = {r0,c0,r1,c1}
     SW.table.cellContext(el, r, c, theme) -> {body, pseudo, style}   (text + style defaults of one cell)
     SW.objectInsert(type, props, label) -> element   (replaces an empty content placeholder, like PowerPoint)
     SW.objects.selected(type|[types]) ; SW.objects.change(types, label, fn(el), opts) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var T = SW.table = {};

  /* ------------------------------------------------------------------ shared object helpers */
  /* which empty placeholder types can an object of this kind fill */
  var ACCEPTS = {
    table: ['obj', 'tbl'], chart: ['obj', 'chart'], smartart: ['obj', 'dgm'],
    image: ['pic', 'obj'], video: ['media', 'obj'], icon: ['obj']
  };
  function emptyPlaceholder(el) {
    return el.type === 'shape' && !!el.placeholder && SW.render.isEmptyText(el.text);
  }
  function findTarget(type) {
    var container = SW.store.container(), accepts = ACCEPTS[type];
    if (!accepts || !container || SW.model.kindOf(container) !== 'slide') return null;
    var open = (container.elements || []).filter(function (el) {
      return emptyPlaceholder(el) && accepts.indexOf(el.placeholder.type) >= 0 && !el.locked;
    });
    var selected = open.filter(function (el) { return SW.store.state.selection.indexOf(el.id) >= 0; })[0];
    if (selected) return selected;
    for (var i = 0; i < accepts.length; i++) {
      var match = open.filter(function (el) { return el.placeholder.type === accepts[i]; })[0];
      if (match) return match;
    }
    return null;
  }
  /* props without explicit x/y are centred on the slide */
  SW.objectInsert = function (type, props, label) {
    if (SW.text && SW.text.isEditing && SW.text.isEditing()) SW.text.endEdit(true);
    var deck = SW.store.deck(), target = findTarget(type);
    var el = SW.model.newElement(type, props);
    if (props.x == null) el.x = (deck.size.w - el.w) / 2;
    if (props.y == null) el.y = (deck.size.h - el.h) / 2;
    var targetId = target && target.id;
    if (target) {
      var g = SW.model.geom(deck, SW.store.container(), target);
      if (type === 'image' || type === 'video' || type === 'icon') {
        var k = Math.min(g.w / el.w, g.h / el.h);
        el.w *= k; el.h *= k;
        el.x = g.x + (g.w - el.w) / 2; el.y = g.y + (g.h - el.h) / 2;
      } else if (type === 'table') {
        el.x = g.x; el.y = g.y;
        var rowH = Math.min(40, g.h / el.table.rows.length);
        el.table.cols = el.table.cols.map(function () { return g.w / el.table.cols.length; });
        el.table.rows.forEach(function (r) { r.h = rowH; });
        el.w = g.w; el.h = rowH * el.table.rows.length;
      } else {
        el.x = g.x; el.y = g.y; el.w = g.w; el.h = g.h;
      }
    }
    SW.store.mutate(label || 'Insert ' + type, function () {
      var list = SW.store.container().elements;
      var at = targetId ? list.map(function (e) { return e.id; }).indexOf(targetId) : -1;
      if (at >= 0) {
        list.splice(at, 1, el);
        var slide = SW.store.container();
        if (slide.anims) slide.anims = slide.anims.filter(function (a) { return a.target !== targetId; });
      } else list.push(el);
    });
    SW.store.select([el.id]);
    return el;
  };

  SW.objects = {
    selected: function (types) {
      types = [].concat(types);
      if (!SW.store.deck()) return null;
      return SW.store.selectedElements().filter(function (e) { return types.indexOf(e.type) >= 0; })[0] || null;
    },
    change: function (types, label, fn, opts) {
      types = [].concat(types);
      var ids = SW.store.selectedElements().filter(function (e) { return types.indexOf(e.type) >= 0 && !e.locked; }).map(function (e) { return e.id; });
      if (!ids.length) return;
      SW.store.mutate(label, function (deck) {
        ids.forEach(function (id) { var h = SW.store.find(id); if (h) fn(h.el, deck, h.container); });
      }, opts);
    }
  };

  /* ------------------------------------------------------------------ model */
  function blankCell(ref) {
    var para = { runs: [] };
    var refPara = ref && ref.text && ref.text.paras && ref.text.paras[0];
    if (refPara) ['algn', 'sz', 'font'].forEach(function (k) { if (refPara[k] !== undefined) para[k] = refPara[k]; });
    var cell = { text: { paras: [para] } };
    if (ref) ['fill', 'anchor', 'margins', 'borders'].forEach(function (k) { if (ref[k] !== undefined) cell[k] = U.clone(ref[k]); });
    return cell;
  }
  T.create = function (rows, cols, size) {
    rows = U.clamp(Math.round(+rows) || 3, 1, 75);
    cols = U.clamp(Math.round(+cols) || 3, 1, 75);
    size = size || { w: 800, h: rows * 40 };
    var table = { cols: [], rows: [], style: SW.tableStyles.DEFAULT, flags: { firstRow: true, bandRow: true } };
    for (var c = 0; c < cols; c++) table.cols.push(size.w / cols);
    for (var r = 0; r < rows; r++) {
      var cells = [];
      for (c = 0; c < cols; c++) cells.push(blankCell());
      table.rows.push({ h: size.h / rows, cells: cells });
    }
    return table;
  };
  T.sync = function (el) {
    el.w = el.table.cols.reduce(function (a, b) { return a + b; }, 0);
    el.h = el.table.rows.reduce(function (a, b) { return a + b.h; }, 0);
  };

  /* merged areas as [{r,c,rs,cs}] ; structural edits rewrite these then re-apply the cell flags */
  function regions(t) {
    var out = [];
    t.rows.forEach(function (row, r) {
      row.cells.forEach(function (cell, c) {
        if (!cell.hMerge && !cell.vMerge && (cell.colSpan > 1 || cell.rowSpan > 1)) out.push({ r: r, c: c, rs: cell.rowSpan || 1, cs: cell.colSpan || 1 });
      });
    });
    return out;
  }
  function applyRegions(t, list) {
    t.rows.forEach(function (row) {
      row.cells.forEach(function (cell) { delete cell.hMerge; delete cell.vMerge; delete cell.colSpan; delete cell.rowSpan; });
    });
    list.forEach(function (m) {
      if (m.rs < 2 && m.cs < 2) return;
      for (var r = m.r; r < m.r + m.rs; r++) {
        for (var c = m.c; c < m.c + m.cs; c++) {
          var cell = t.rows[r] && t.rows[r].cells[c];
          if (!cell) continue;
          if (c === m.c && m.cs > 1) cell.colSpan = m.cs;
          if (r === m.r && m.rs > 1) cell.rowSpan = m.rs;
          if (c > m.c) cell.hMerge = true;
          if (r > m.r) cell.vMerge = true;
        }
      }
    });
  }
  T.originOf = function (t, r, c) {
    var m = regions(t).filter(function (x) { return r >= x.r && r < x.r + x.rs && c >= x.c && c < x.c + x.cs; })[0];
    return m ? { r: m.r, c: m.c, rs: m.rs, cs: m.cs } : { r: r, c: c, rs: 1, cs: 1 };
  };
  T.expandRange = function (t, range) {
    var out = {
      r0: Math.min(range.r0, range.r1), r1: Math.max(range.r0, range.r1),
      c0: Math.min(range.c0, range.c1), c1: Math.max(range.c0, range.c1)
    };
    var list = regions(t), grew = true;
    while (grew) {
      grew = false;
      list.forEach(function (m) {
        var r1 = m.r + m.rs - 1, c1 = m.c + m.cs - 1;
        if (m.r > out.r1 || r1 < out.r0 || m.c > out.c1 || c1 < out.c0) return;
        if (m.r < out.r0 || r1 > out.r1 || m.c < out.c0 || c1 > out.c1) {
          out.r0 = Math.min(out.r0, m.r); out.r1 = Math.max(out.r1, r1);
          out.c0 = Math.min(out.c0, m.c); out.c1 = Math.max(out.c1, c1);
          grew = true;
        }
      });
    }
    return out;
  };
  T.insertRow = function (t, at) {
    var list = regions(t);
    at = U.clamp(at, 0, t.rows.length);
    var ref = t.rows[Math.min(Math.max(at - 1, 0), t.rows.length - 1)];
    t.rows.splice(at, 0, { h: ref.h, cells: ref.cells.map(blankCell) });
    list.forEach(function (m) { if (m.r >= at) m.r++; else if (m.r + m.rs > at) m.rs++; });
    applyRegions(t, list);
  };
  T.insertCol = function (t, at) {
    var list = regions(t);
    at = U.clamp(at, 0, t.cols.length);
    var refIndex = Math.min(Math.max(at - 1, 0), t.cols.length - 1);
    t.cols.splice(at, 0, t.cols[refIndex]);
    t.rows.forEach(function (row) { row.cells.splice(at, 0, blankCell(row.cells[refIndex])); });
    list.forEach(function (m) { if (m.c >= at) m.c++; else if (m.c + m.cs > at) m.cs++; });
    applyRegions(t, list);
  };
  function cutSpan(start, span, from, count) {
    var end = start + span, to = from + count;
    var overlap = Math.max(0, Math.min(end, to) - Math.max(start, from));
    return { start: start < from ? start : Math.max(from, start - count), span: span - overlap };
  }
  T.deleteRows = function (t, from, to) {
    var count = to - from + 1;
    if (count >= t.rows.length) return false;
    var list = regions(t);
    list.forEach(function (m) { var s = cutSpan(m.r, m.rs, from, count); m.r = s.start; m.rs = s.span; });
    t.rows.splice(from, count);
    applyRegions(t, list.filter(function (m) { return m.rs > 0; }));
    return true;
  };
  T.deleteCols = function (t, from, to) {
    var count = to - from + 1;
    if (count >= t.cols.length) return false;
    var list = regions(t);
    list.forEach(function (m) { var s = cutSpan(m.c, m.cs, from, count); m.c = s.start; m.cs = s.span; });
    t.cols.splice(from, count);
    t.rows.forEach(function (row) { row.cells.splice(from, count); });
    applyRegions(t, list.filter(function (m) { return m.cs > 0; }));
    return true;
  };
  T.merge = function (t, range) {
    var a = T.expandRange(t, range);
    if (a.r0 === a.r1 && a.c0 === a.c1) return false;
    var paras = [], origin = t.rows[a.r0].cells[a.c0];
    for (var r = a.r0; r <= a.r1; r++) {
      for (var c = a.c0; c <= a.c1; c++) {
        var cell = t.rows[r].cells[c];
        if (SW.model.textOf(cell.text)) paras = paras.concat(cell.text.paras);
        if (cell !== origin) cell.text = { paras: [{ runs: [] }] };
      }
    }
    if (paras.length) origin.text = Object.assign({}, origin.text, { paras: paras });
    var list = regions(t).filter(function (m) { return !(m.r >= a.r0 && m.r <= a.r1 && m.c >= a.c0 && m.c <= a.c1); });
    list.push({ r: a.r0, c: a.c0, rs: a.r1 - a.r0 + 1, cs: a.c1 - a.c0 + 1 });
    applyRegions(t, list);
    return true;
  };
  /* merged cell -> unmerge; plain cell -> split into two columns */
  T.split = function (t, r, c) {
    var o = T.originOf(t, r, c), list = regions(t);
    if (o.rs > 1 || o.cs > 1) {
      applyRegions(t, list.filter(function (m) { return !(m.r === o.r && m.c === o.c); }));
      return;
    }
    var half = t.cols[c] / 2;
    T.insertCol(t, c + 1);
    t.cols[c] = half; t.cols[c + 1] = half;
    list = regions(t);
    t.rows.forEach(function (_, i) {
      if (i === r) return;
      var cur = T.originOf(t, i, c);
      if (cur.r !== i) return;
      var existing = list.filter(function (m) { return m.r === cur.r && m.c === cur.c; })[0];
      if (existing) { if (existing.c + existing.cs === c + 1) existing.cs++; }
      else list.push({ r: i, c: c, rs: 1, cs: 2 });
    });
    applyRegions(t, list);
  };

  /* ------------------------------------------------------------------ rendering */
  T.cellContext = function (el, r, c, theme) {
    var t = el.table, cell = t.rows[r].cells[c];
    var style = SW.tableStyles.resolveCellStyle(t.style || SW.tableStyles.DEFAULT, t.flags || {}, r, c, t.rows.length, t.cols.length, theme);
    var level = { color: style.textColor, b: style.bold, sz: 18 };
    var body = Object.assign({}, cell.text || { paras: [{ runs: [] }] }, {
      anchor: cell.anchor || 't', insets: cell.margins || [9.6, 4.8, 9.6, 4.8], autofit: 'none'
    });
    var lst = [];
    for (var i = 0; i < 9; i++) lst.push(level);
    return { body: body, style: style, pseudo: { type: 'tablecell', w: t.cols[c], h: t.rows[r].h, text: { lst: lst } } };
  };
  function borderCss(line, theme) {
    if (!line) return null;
    if (line.type === 'none') return 'none';
    var dash = /dot/i.test(line.dash || '') && !/dash/i.test(line.dash) ? 'dotted' : /dash/i.test(line.dash || '') ? 'dashed' : 'solid';
    var color = /^(#|rgb)/.test(line.color) ? line.color : SW.color.css(line.color || { scheme: 'tx1' }, theme);
    return U.round((line.w || 1) * 96 / 72, 2) + 'px ' + dash + ' ' + color;
  }
  function renderTable(el, ctx) {
    var t = el.table, root = U.el('div', { class: 'sw-table' });
    if (!t || !t.rows.length || !t.cols.length) return root;
    var theme = ctx.theme;
    root.style.cssText = 'position:absolute;left:0;top:0;display:grid;width:' + el.w + 'px;';
    var total = t.cols.reduce(function (a, b) { return a + b; }, 0) || 1, sx = el.w / total;
    var totalH = t.rows.reduce(function (a, b) { return a + b.h; }, 0) || 1, sy = el.h / totalH;
    root.style.gridTemplateColumns = t.cols.map(function (w) { return U.round(w * sx, 3) + 'px'; }).join(' ');
    root.style.gridTemplateRows = t.rows.map(function (r) { return 'minmax(' + U.round(r.h * sy, 3) + 'px, auto)'; }).join(' ');
    function styleAt(r, c) { return T.cellContext(el, r, c, theme).style; }
    function edge(r, c, side) {
      var cell = t.rows[r].cells[c];
      if (cell.borders && cell.borders[side]) return borderCss(cell.borders[side], theme);
      return null;
    }
    t.rows.forEach(function (row, r) {
      row.cells.forEach(function (cell, c) {
        if (cell.hMerge || cell.vMerge || c >= t.cols.length) return;
        var cs = Math.min(cell.colSpan || 1, t.cols.length - c), rs = Math.min(cell.rowSpan || 1, t.rows.length - r);
        var info = T.cellContext(el, r, c, theme), st = info.style;
        var d = U.el('div', { class: 'sw-tcell' });
        d.setAttribute('data-r', r); d.setAttribute('data-c', c);
        d.style.cssText = 'position:relative;display:flex;flex-direction:column;box-sizing:border-box;min-width:0;' +
          'grid-column:' + (c + 1) + ' / span ' + cs + ';grid-row:' + (r + 1) + ' / span ' + rs + ';';
        if (cell.fill) {
          if (cell.fill.type !== 'none') d.style.background = SW.render.fillCss(cell.fill, ctx, t.cols[c], row.h).background;
        } else if (st.fill) d.style.background = st.fill;
        /* each cell paints its top and left edge; the last column / row also paint right / bottom */
        var top = edge(r, c, 't') || (r > 0 ? edge(r - 1, c, 'b') : null) || borderCss(st.borders.t || (r > 0 ? styleAt(r - 1, c).borders.b : null), theme);
        var left = edge(r, c, 'l') || (c > 0 ? edge(r, c - 1, 'r') : null) || borderCss(st.borders.l || (c > 0 ? styleAt(r, c - 1).borders.r : null), theme);
        if (top) d.style.borderTop = top;
        if (left) d.style.borderLeft = left;
        if (c + cs === t.cols.length) { var right = edge(r, c, 'r') || borderCss(st.borders.r, theme); if (right) d.style.borderRight = right; }
        if (r + rs === t.rows.length) { var bottom = edge(r, c, 'b') || borderCss(st.borders.b, theme); if (bottom) d.style.borderBottom = bottom; }
        var text = SW.text.render(info.body, Object.assign({}, ctx, { prompts: false }), info.pseudo);
        text.style.height = 'auto';
        text.style.flex = '1 0 auto';
        d.appendChild(text);
        root.appendChild(d);
      });
    });
    return root;
  }
  SW.onReady(function () { SW.render.registerType('table', renderTable); }, 30);
})();
