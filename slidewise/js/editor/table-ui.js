/* js/editor/table-ui.js — OWNER: M agent. Table editing: cell text, Tab navigation, cell selection,
   border resize, commands, Insert ▸ Table, Table Design and Layout tabs. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, T = SW.table;
  var cellSel = null;   // {id, r0, c0, r1, c1}  (r0,c0 = anchor)
  var editing = null;   // {id, r, c, session}

  function current() { return SW.objects.selected('table'); }
  function isEditingCell() { return !!(editing && SW.text.session && SW.text.session() === editing.session); }
  /* the cells commands act on: edited cell, else cell selection, else the whole table */
  function range(el) {
    if (!el) return null;
    var t = el.table, r;
    if (isEditingCell() && editing.id === el.id) r = { r0: editing.r, r1: editing.r, c0: editing.c, c1: editing.c };
    else if (cellSel && cellSel.id === el.id) r = cellSel;
    else return { r0: 0, c0: 0, r1: t.rows.length - 1, c1: t.cols.length - 1, whole: true };
    var clamped = {
      r0: U.clamp(r.r0, 0, t.rows.length - 1), r1: U.clamp(r.r1, 0, t.rows.length - 1),
      c0: U.clamp(r.c0, 0, t.cols.length - 1), c1: U.clamp(r.c1, 0, t.cols.length - 1)
    };
    return T.expandRange(t, clamped);
  }
  function endEditing() { if (SW.text.isEditing()) SW.text.endEdit(true); editing = null; }
  function change(label, fn, opts) {
    var el = current();
    if (!el || el.locked) return;
    var area = range(el);
    endEditing();
    SW.store.mutate(label, function () {
      var h = SW.store.find(el.id);
      if (!h) return;
      fn(h.el, area);
      T.sync(h.el);
    }, opts);
  }
  function eachCell(el, area, fn) {
    for (var r = area.r0; r <= area.r1; r++) for (var c = area.c0; c <= area.c1; c++) fn(el.table.rows[r].cells[c], r, c);
  }

  /* ------------------------------------------------------------------ cell selection painting */
  function paintSelection() {
    var el = current();
    if (cellSel && (!el || el.id !== cellSel.id)) cellSel = null;
    U.$$('#sw-stage-wrap .sw-tcell-sel').forEach(function (n) { n.classList.remove('sw-tcell-sel'); });
    if (!cellSel) return;
    var node = SW.editor.elementNode(cellSel.id), area = range(el);
    if (!node) return;
    U.$$('.sw-tcell', node).forEach(function (n) {
      var r = +n.getAttribute('data-r'), c = +n.getAttribute('data-c');
      if (r >= area.r0 && r <= area.r1 && c >= area.c0 && c <= area.c1) n.classList.add('sw-tcell-sel');
    });
  }
  function selectCells(id, a) {
    cellSel = Object.assign({ id: id }, a);
    paintSelection();
    SW.bus.emit('format:state');
  }

  /* ------------------------------------------------------------------ cell text editing */
  function editCell(id, r, c, opts) {
    opts = opts || {};
    endEditing();
    var h = SW.store.find(id);
    if (!h || h.el.locked) return false;
    var o = T.originOf(h.el.table, r, c);
    r = o.r; c = o.c;
    if (SW.store.state.selection.join() !== id) SW.store.select([id]);
    SW.editor.rerender();
    var node = SW.editor.elementNode(id);
    var cellNode = node && node.querySelector('.sw-tcell[data-r="' + r + '"][data-c="' + c + '"]');
    if (!cellNode) return false;
    cellSel = null;
    var deck = SW.store.deck(), theme = SW.model.themeOf(deck, h.container);
    var info = T.cellContext(h.el, r, c, theme);
    var key = U.uid('cell');
    var session = SW.text.beginEditIn(cellNode, info.body, function (body, how) {
      var grid = cellNode.parentNode;
      var heights = grid && grid.isConnected ? getComputedStyle(grid).gridTemplateRows.split(' ').map(parseFloat) : null;
      var hit = SW.store.find(id);
      if (!hit || !hit.el.table.rows[r] || !hit.el.table.rows[r].cells[c]) return;
      var before = hit.el.table.rows[r].cells[c].text;
      var grown = heights && heights.some(function (v, i) { return hit.el.table.rows[i] && Math.abs(v - hit.el.table.rows[i].h) > 0.5; });
      if (!grown && JSON.stringify(before.paras) === JSON.stringify(body.paras)) return;
      SW.store.mutate('Edit table cell', function () {
        var x = SW.store.find(id);
        if (!x) return;
        x.el.table.rows[r].cells[c].text = Object.assign({}, x.el.table.rows[r].cells[c].text, { paras: body.paras });
        if (heights) heights.forEach(function (v, i) { if (x.el.table.rows[i] && v > 0) x.el.table.rows[i].h = U.round(v, 2); });
        T.sync(x.el);
      }, { key: (how && how.key) || key });
    }, { deck: deck, container: h.container, theme: theme, mode: 'edit-live', editing: true },
    { el: info.pseudo, elId: id, wrapper: node, selectAll: opts.selectAll, point: opts.point });
    editing = { id: id, r: r, c: c, session: session };
    SW.bus.emit('format:state');
    return true;
  }
  T.editCell = editCell;
  T.selectCells = selectCells;
  T.cellRange = function () { return range(current()); };

  /* Tab / Shift+Tab: next or previous cell; Tab in the last cell adds a row */
  function moveCell(dir) {
    var id = editing.id, h = SW.store.find(id);
    if (!h) return;
    var t = h.el.table, nCols = t.cols.length, index = editing.r * nCols + editing.c;
    endEditing();
    t = SW.store.find(id).el.table;
    do { index += dir; } while (index >= 0 && index < t.rows.length * nCols && isCovered(t, Math.floor(index / nCols), index % nCols));
    if (index < 0) index = 0;
    if (index >= t.rows.length * nCols) {
      SW.store.mutate('Insert row', function () { var x = SW.store.find(id).el; T.insertRow(x.table, x.table.rows.length); T.sync(x); });
    }
    editCell(id, Math.floor(index / nCols), index % nCols, { selectAll: true });
  }
  function isCovered(t, r, c) { var cell = t.rows[r].cells[c]; return !!(cell.hMerge || cell.vMerge); }

  /* ------------------------------------------------------------------ pointer: select cells, resize borders */
  function cellAt(id, x, y) {
    var node = SW.editor.elementNode(id);
    if (!node) return null;
    var hit = document.elementsFromPoint(x, y).filter(function (n) { return n.classList.contains('sw-tcell') && node.contains(n); })[0];
    return hit ? { r: +hit.getAttribute('data-r'), c: +hit.getAttribute('data-c'), node: hit } : null;
  }
  function track(onMove, onUp) {
    function move(e) { onMove(e); }
    function up(e) {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (onUp) onUp(e);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }
  function resizeBorder(id, axis, index, ev) {
    var h = SW.store.find(id), t = h.el.table, scale = SW.editor.scale();
    var start = axis === 'col' ? t.cols[index] : t.rows[index].h, from = axis === 'col' ? ev.clientX : ev.clientY;
    var key = U.uid('tresize');
    endEditing();
    track(function (e) {
      var delta = ((axis === 'col' ? e.clientX : e.clientY) - from) / scale;
      SW.store.mutate(axis === 'col' ? 'Resize column' : 'Resize row', function () {
        var el = SW.store.find(id).el;
        if (axis === 'col') el.table.cols[index] = Math.max(20, start + delta);
        else el.table.rows[index].h = Math.max(16, start + delta);
        T.sync(el);
      }, { key: key });
    }, function () { SW.store.endCoalesce(); });
  }
  function onDown(ev, pt) {
    if (SW.store.state.tool || ev.button !== 0 || ev.metaKey || ev.ctrlKey) return false;
    var chain = SW.editor.hitTest(pt.x, pt.y);
    var el = chain && chain[0];
    if (!el || el.type !== 'table' || el.locked || el.rot) return false;
    var cell = cellAt(el.id, ev.clientX, ev.clientY);
    if (!cell) return false;
    var node = SW.editor.elementNode(el.id), outer = node.getBoundingClientRect(), box = cell.node.getBoundingClientRect();
    /* the outer frame moves the table */
    if (ev.clientX - outer.left < 6 || outer.right - ev.clientX < 6 || ev.clientY - outer.top < 6 || outer.bottom - ev.clientY < 6) { endEditing(); return false; }
    ev.preventDefault();
    var span = T.originOf(el.table, cell.r, cell.c);
    if (box.right - ev.clientX < 5) { SW.store.select([el.id]); resizeBorder(el.id, 'col', cell.c + span.cs - 1, ev); return true; }
    if (ev.clientX - box.left < 5 && cell.c > 0) { SW.store.select([el.id]); resizeBorder(el.id, 'col', cell.c - 1, ev); return true; }
    if (box.bottom - ev.clientY < 5) { SW.store.select([el.id]); resizeBorder(el.id, 'row', cell.r + span.rs - 1, ev); return true; }
    if (ev.shiftKey && SW.store.state.selection.indexOf(el.id) >= 0) {
      var anchor = isEditingCell() && editing.id === el.id ? { r: editing.r, c: editing.c } : cellSel ? { r: cellSel.r0, c: cellSel.c0 } : cell;
      endEditing();
      selectCells(el.id, { r0: anchor.r, c0: anchor.c, r1: cell.r, c1: cell.c });
      return true;
    }
    endEditing();
    SW.focusArea = 'stage';
    SW.store.select([el.id]);
    cellSel = null;
    paintSelection();
    var dragged = false;
    track(function (e) {
      var over = cellAt(el.id, e.clientX, e.clientY);
      if (!over || (!dragged && over.r === cell.r && over.c === cell.c)) return;
      dragged = true;
      selectCells(el.id, { r0: cell.r, c0: cell.c, r1: over.r, c1: over.c });
    }, function (e) {
      if (!dragged) editCell(el.id, cell.r, cell.c, { point: { x: e.clientX, y: e.clientY, clientX: e.clientX, clientY: e.clientY } });
    });
    return true;
  }

  document.addEventListener('keydown', function (ev) {
    if (isEditingCell()) {
      if (ev.key === 'Tab') { ev.preventDefault(); ev.stopPropagation(); moveCell(ev.shiftKey ? -1 : 1); }
      return;
    }
    if (!cellSel || !current() || SW.text.isEditing()) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
    if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault(); ev.stopPropagation();
      var area = range(current());
      var keep = U.clone(cellSel);
      change('Clear cells', function (el) { eachCell(el, area, function (cell) { cell.text = { paras: [{ runs: [] }] }; }); });
      cellSel = keep;
    } else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cellSel = null; paintSelection(); }
  }, true);

  /* ------------------------------------------------------------------ dialogs */
  function numberField(label, value, min, max) {
    var input = U.el('input', { type: 'number', min: min, max: max, value: value, class: 'sw-input' });
    return { input: input, row: U.el('label', { class: 'sw-obj-field' }, [U.el('span', { text: label }), input]) };
  }
  function insertDialog() {
    var cols = numberField('Number of columns', 5, 1, 75), rows = numberField('Number of rows', 2, 1, 75);
    SW.ui.dialog({
      title: 'Insert Table', width: 320, body: U.el('div', {}, [cols.row, rows.row]),
      buttons: [{ label: 'OK', primary: true, onClick: function (close) { close(); insert(+rows.input.value, +cols.input.value); } }, { label: 'Cancel', cancel: true }]
    });
  }
  function insert(rows, cols) {
    var table = T.create(rows, cols);
    return SW.objectInsert('table', { w: 800, h: table.rows.length * 40, table: table }, 'Insert table');
  }

  /* ------------------------------------------------------------------ commands */
  function enabled() { return !!current(); }
  function reg(id, label, run, extra) { SW.cmd.register(id, Object.assign({ label: label, run: run, isEnabled: enabled }, extra)); }
  function registerCommands() {
    SW.cmd.register('insert.table', {
      label: 'Table', icon: 'obj-table',
      run: function (a) { if (a && a.rows && a.cols) return insert(a.rows, a.cols); insertDialog(); }
    });
    reg('table.style', 'Table Style', function (id) { change('Table style', function (el) { el.table.style = id; }); });
    reg('table.flag', 'Table Style Option', function (flag) {
      change('Table style option', function (el) { el.table.flags = Object.assign({}, el.table.flags); el.table.flags[flag] = !el.table.flags[flag]; });
    }, { isActive: function (flag) { var e = current(); return !!(e && e.table.flags && e.table.flags[flag]); } });
    reg('table.clearStyle', 'Clear Table', function () {
      change('Clear table style', function (el) {
        el.table.style = SW.tableStyles.list()[0].id;
        eachCell(el, { r0: 0, c0: 0, r1: el.table.rows.length - 1, c1: el.table.cols.length - 1 }, function (cell) { delete cell.fill; delete cell.borders; });
      });
    });
    reg('table.shading', 'Shading', function (color) {
      change('Cell shading', function (el, a) {
        eachCell(el, a, function (cell) { cell.fill = color ? { type: 'solid', color: color } : { type: 'none' }; });
      });
    });
    reg('table.borders', 'Borders', function (mode) {
      change('Cell borders', function (el, a) {
        var on = { type: 'solid', color: { scheme: 'tx1' }, w: 1 }, off = { type: 'none' };
        eachCell(el, a, function (cell, r, c) {
          if (mode === 'all' || mode === 'none') { var v = mode === 'all' ? on : off; cell.borders = { l: v, r: v, t: v, b: v }; return; }
          var b = Object.assign({}, cell.borders);
          var outer = { l: c === a.c0, r: c === a.c1, t: r === a.r0, b: r === a.r1 };
          ['l', 'r', 't', 'b'].forEach(function (s) {
            if ((mode === 'outside' && outer[s]) || (mode === 'inside' && !outer[s]) || mode === s && outer[s]) b[s] = on;
          });
          cell.borders = b;
        });
      });
    });
    reg('table.insertRowAbove', 'Insert Above', function () { change('Insert row', function (el, a) { T.insertRow(el.table, a.whole ? 0 : a.r0); }); });
    reg('table.insertRowBelow', 'Insert Below', function () { change('Insert row', function (el, a) { T.insertRow(el.table, a.r1 + 1); }); });
    reg('table.insertColLeft', 'Insert Left', function () { change('Insert column', function (el, a) { T.insertCol(el.table, a.whole ? 0 : a.c0); }); });
    reg('table.insertColRight', 'Insert Right', function () { change('Insert column', function (el, a) { T.insertCol(el.table, a.c1 + 1); }); });
    SW.cmd.register('table.addRow', { label: 'Insert Row Below', isEnabled: enabled, run: function () { SW.cmd.run('table.insertRowBelow'); } });
    SW.cmd.register('table.addColumn', { label: 'Insert Column Right', isEnabled: enabled, run: function () { SW.cmd.run('table.insertColRight'); } });
    function removeTable() { endEditing(); SW.cmd.run('edit.delete'); }
    reg('table.deleteTable', 'Delete Table', removeTable);
    reg('table.deleteRow', 'Delete Rows', function () {
      var el = current(), a = range(el);
      if (a.r1 - a.r0 + 1 >= el.table.rows.length) return removeTable();
      change('Delete rows', function (x) { T.deleteRows(x.table, a.r0, a.r1); });
      cellSel = null;
    });
    reg('table.deleteColumn', 'Delete Columns', function () {
      var el = current(), a = range(el);
      if (a.c1 - a.c0 + 1 >= el.table.cols.length) return removeTable();
      change('Delete columns', function (x) { T.deleteCols(x.table, a.c0, a.c1); });
      cellSel = null;
    });
    reg('table.merge', 'Merge Cells', function () { change('Merge cells', function (el, a) { T.merge(el.table, a); }); cellSel = null; }, {
      isEnabled: function () { var a = range(current()); return !!a && (a.r1 > a.r0 || a.c1 > a.c0); }
    });
    reg('table.split', 'Split Cells', function () { change('Split cell', function (el, a) { T.split(el.table, a.r0, a.c0); }); cellSel = null; });
    reg('table.distributeRows', 'Distribute Rows', function () {
      change('Distribute rows', function (el, a) {
        var rows = el.table.rows.slice(a.r0, a.r1 + 1), avg = rows.reduce(function (s, r) { return s + r.h; }, 0) / rows.length;
        rows.forEach(function (r) { r.h = avg; });
      });
    });
    reg('table.distributeColumns', 'Distribute Columns', function () {
      change('Distribute columns', function (el, a) {
        var cols = el.table.cols.slice(a.c0, a.c1 + 1), avg = cols.reduce(function (s, v) { return s + v; }, 0) / cols.length;
        for (var i = a.c0; i <= a.c1; i++) el.table.cols[i] = avg;
      });
    });
    reg('table.rowHeight', 'Row Height', function (v) { change('Row height', function (el, a) { for (var i = a.r0; i <= a.r1; i++) el.table.rows[i].h = U.clamp(+v || 40, 16, 2000); }); });
    reg('table.colWidth', 'Column Width', function (v) { change('Column width', function (el, a) { for (var i = a.c0; i <= a.c1; i++) el.table.cols[i] = U.clamp(+v || 100, 20, 4000); }); });
    reg('table.alignText', 'Align Text', function (algn) {
      change('Align cell text', function (el, a) {
        eachCell(el, a, function (cell) { cell.text.paras.forEach(function (p) { p.algn = algn; }); });
      });
    });
    reg('table.anchor', 'Align Vertically', function (anchor) { change('Align cell text', function (el, a) { eachCell(el, a, function (cell) { cell.anchor = anchor; }); }); });
    reg('table.margins', 'Cell Margins', function (m) { change('Cell margins', function (el, a) { eachCell(el, a, function (cell) { cell.margins = m.slice(); }); }); });
    reg('table.selectAllCells', 'Select Table Cells', function () {
      var el = current();
      endEditing();
      selectCells(el.id, { r0: 0, c0: 0, r1: el.table.rows.length - 1, c1: el.table.cols.length - 1 });
    });
  }

  /* ------------------------------------------------------------------ ribbon */
  function registerIcons() {
    var grid = '<path d="M3 4h18v16H3zM3 9h18M3 14h18M9 4v16M15 4v16" fill="none" stroke="currentColor" stroke-width="1.5"/>';
    SW.icons.register('obj-table', grid);
    function line(d) { return '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="1.7"/>'; }
    SW.icons.register('obj-row-above', line('M3 12h18v8H3zM12 12v8M12 2v7M8.5 5.5h7'));
    SW.icons.register('obj-row-below', line('M3 4h18v8H3zM12 4v8M12 15v7M8.5 18.5h7'));
    SW.icons.register('obj-col-left', line('M12 3h8v18h-8zM12 12h8M2 12h7M5.5 8.5v7'));
    SW.icons.register('obj-col-right', line('M4 3h8v18H4zM4 12h8M15 12h7M18.5 8.5v7'));
    SW.icons.register('obj-delete', line('M3 4h18v16H3zM8 8l8 8M16 8l-8 8'));
    SW.icons.register('obj-merge', line('M3 5h18v14H3zM3 12h6M7 9l3 3-3 3M21 12h-6M17 9l-3 3 3 3'));
    SW.icons.register('obj-split', line('M3 5h18v14H3zM12 5v14M9 9l-3 3 3 3M15 9l3 3-3 3'));
    SW.icons.register('obj-dist-rows', line('M4 4h16M4 12h16M4 20h16'));
    SW.icons.register('obj-dist-cols', line('M4 4v16M12 4v16M20 4v16'));
    SW.icons.register('obj-top', line('M4 4h16M8 9h8M8 13h8'));
    SW.icons.register('obj-middle', line('M4 12h16M8 6h8M8 18h8'));
    SW.icons.register('obj-bottom', line('M4 20h16M8 11h8M8 15h8'));
    SW.icons.register('obj-left', line('M4 5h16M4 10h10M4 15h16M4 20h10'));
    SW.icons.register('obj-center', line('M4 5h16M7 10h10M4 15h16M7 20h10'));
    SW.icons.register('obj-right', line('M4 5h16M10 10h10M4 15h16M10 20h10'));
    SW.icons.register('obj-shading', line('M5 12l7-8 7 8-7 6zM3 22h18'));
    SW.icons.register('obj-borders', line('M3 3h18v18H3zM12 3v18M3 12h18'));
  }
  function btn(label, cmd, icon, extra) { return Object.assign({ type: 'button', id: 'tbl-' + label.toLowerCase().replace(/\W+/g, '-'), label: label, cmd: cmd, icon: icon, size: 'small' }, extra); }
  function flag(label, key) { return { type: 'check', id: 'tbl-flag-' + key, label: label, cmd: 'table.flag', args: key, get: function () { return SW.cmd.isActive('table.flag', key); } }; }
  function sizeControl(label, cmd, pick) {
    return { type: 'number', label: label, cmd: cmd, unit: 'px', min: 16, max: 4000, step: 4, get: function () { var e = current(); return e ? U.round(pick(e.table, range(e))) : 0; } };
  }
  function registerRibbon() {
    var R = SW.ribbon;
    R.addGroup('insert', { id: 'insert-tables', label: 'Tables', order: 20, controls: [
      { type: 'menu', id: 'ins-table', label: 'Table', icon: 'obj-table', size: 'large', menu: function () {
        return [
          { custom: function (box) { SW.ui.gridPicker({ container: box, rows: 8, cols: 10, onDone: function () { document.body.click(); }, onPick: function (r, c) { SW.cmd.run('insert.table', { rows: r, cols: c }); } }); } },
          { separator: true },
          { label: 'Insert Table…', icon: 'obj-table', cmd: 'insert.table' }
        ];
      } }
    ] });
    R.addGroup('tabledesign', { id: 'td-options', label: 'Table Style Options', order: 10, controls: [
      { type: 'col', controls: [flag('Header Row', 'firstRow'), flag('Total Row', 'lastRow'), flag('Banded Rows', 'bandRow')] },
      { type: 'col', controls: [flag('First Column', 'firstCol'), flag('Last Column', 'lastCol'), flag('Banded Columns', 'bandCol')] }
    ] });
    R.addGroup('tabledesign', { id: 'td-styles', label: 'Table Styles', order: 20, controls: [
      { type: 'gallery', title: 'Table Styles', columns: 7, rows: 1, itemW: 62, itemH: 48, items: function () {
        var cur = current();
        return SW.tableStyles.list().map(function (s) {
          return { id: s.id, label: s.name, cmd: 'table.style', args: s.id, active: !!cur && cur.table.style === s.id,
            node: function () { return SW.tableStyles.thumb(s.id, { w: 54, h: 40, theme: SW.model.currentTheme() }); } };
        });
      }, more: [{ label: 'Clear Table', cmd: 'table.clearStyle' }] },
      { type: 'col', controls: [
        { type: 'color', id: 'tbl-shading', label: 'Shading', icon: 'obj-shading', cmd: 'table.shading', none: 'No Fill', size: 'small', get: function () { return { scheme: 'accent1' }; } },
        { type: 'menu', id: 'tbl-borders', label: 'Borders', icon: 'obj-borders', size: 'small', menu: [
          ['No Border', 'none'], ['All Borders', 'all'], ['Outside Borders', 'outside'], ['Inside Borders', 'inside'], ['Top Border', 't'], ['Bottom Border', 'b'], ['Left Border', 'l'], ['Right Border', 'r']
        ].map(function (x) { return { label: x[0], cmd: 'table.borders', args: x[1] }; }) }
      ] }
    ] });
    R.addGroup('tablelayout', { id: 'tl-delete', label: 'Delete', order: 10, controls: [
      { type: 'menu', id: 'tbl-delete', label: 'Delete', icon: 'obj-delete', size: 'large', menu: [
        { label: 'Delete Columns', cmd: 'table.deleteColumn' }, { label: 'Delete Rows', cmd: 'table.deleteRow' }, { label: 'Delete Table', cmd: 'table.deleteTable' }
      ] }
    ] });
    R.addGroup('tablelayout', { id: 'tl-rowscols', label: 'Rows & Columns', order: 20, controls: [
      btn('Insert Above', 'table.insertRowAbove', 'obj-row-above', { size: 'large' }),
      btn('Insert Below', 'table.insertRowBelow', 'obj-row-below'),
      btn('Insert Left', 'table.insertColLeft', 'obj-col-left'),
      btn('Insert Right', 'table.insertColRight', 'obj-col-right')
    ] });
    R.addGroup('tablelayout', { id: 'tl-merge', label: 'Merge', order: 30, controls: [
      btn('Merge Cells', 'table.merge', 'obj-merge', { size: 'large' }), btn('Split Cells', 'table.split', 'obj-split', { size: 'large' })
    ] });
    R.addGroup('tablelayout', { id: 'tl-size', label: 'Cell Size', order: 40, controls: [
      { type: 'col', controls: [
        sizeControl('Height', 'table.rowHeight', function (t, a) { return t.rows[a.r0].h; }),
        sizeControl('Width', 'table.colWidth', function (t, a) { return t.cols[a.c0]; })
      ] },
      { type: 'col', controls: [btn('Distribute Rows', 'table.distributeRows', 'obj-dist-rows'), btn('Distribute Columns', 'table.distributeColumns', 'obj-dist-cols')] }
    ] });
    function iconBtn(label, cmd, args, icon) { return { type: 'button', id: 'tbl-al-' + icon, label: label, tooltip: label, cmd: cmd, args: args, icon: icon, size: 'icon' }; }
    R.addGroup('tablelayout', { id: 'tl-align', label: 'Alignment', order: 50, controls: [
      { type: 'col', controls: [
        { type: 'row', controls: [iconBtn('Align Left', 'table.alignText', 'l', 'obj-left'), iconBtn('Center', 'table.alignText', 'ctr', 'obj-center'), iconBtn('Align Right', 'table.alignText', 'r', 'obj-right')] },
        { type: 'row', controls: [iconBtn('Align Top', 'table.anchor', 't', 'obj-top'), iconBtn('Center Vertically', 'table.anchor', 'ctr', 'obj-middle'), iconBtn('Align Bottom', 'table.anchor', 'b', 'obj-bottom')] }
      ] },
      { type: 'menu', id: 'tbl-margins', label: 'Cell Margins', icon: 'obj-borders', size: 'large', menu: [
        ['Normal', [9.6, 4.8, 9.6, 4.8]], ['None', [0, 0, 0, 0]], ['Narrow', [4.8, 4.8, 4.8, 4.8]], ['Wide', [14.4, 14.4, 14.4, 14.4]]
      ].map(function (x) { return { label: x[0], cmd: 'table.margins', args: x[1] }; }) }
    ] });
  }

  SW.onReady(function () {
    registerIcons();
    registerCommands();
    registerRibbon();
    var E = SW.editor;
    E.addDownHandler(onDown, 40);
    E.onRender(paintSelection);
    SW.bus.on('selection:change', paintSelection);
    E.registerDoubleClick('table', function (el, ev, pt) {
      if (isEditingCell()) return true;
      var cell = pt && cellAt(el.id, pt.clientX, pt.clientY);
      return editCell(el.id, cell ? cell.r : 0, cell ? cell.c : 0, { point: pt });
    });
    E.registerContextMenu('table', function () {
      return [{ separator: true },
        { label: 'Insert', submenu: [
          { label: 'Insert Columns to the Left', cmd: 'table.insertColLeft' }, { label: 'Insert Columns to the Right', cmd: 'table.insertColRight' },
          { label: 'Insert Rows Above', cmd: 'table.insertRowAbove' }, { label: 'Insert Rows Below', cmd: 'table.insertRowBelow' }] },
        { label: 'Delete', submenu: [{ label: 'Delete Columns', cmd: 'table.deleteColumn' }, { label: 'Delete Rows', cmd: 'table.deleteRow' }, { label: 'Delete Table', cmd: 'table.deleteTable' }] },
        { label: 'Select Table Cells', cmd: 'table.selectAllCells' },
        { label: 'Merge Cells', cmd: 'table.merge' }, { label: 'Split Cells', cmd: 'table.split' }];
    });
  }, 70);
})();
