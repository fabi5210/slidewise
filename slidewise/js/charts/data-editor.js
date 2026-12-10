/* js/charts/data-editor.js — OWNER: C agent. Spreadsheet-style chart data editor with live preview.
     SW.charts.editData(elementId)
     SW.charts.toSheet(chart) -> string[][]    SW.charts.fromSheet(chart, rows) -> chart  (first row = headers) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var C = SW.charts;

  function isXY(chart) { return chart.kind === 'scatter' || chart.kind === 'bubble'; }
  C.toSheet = function (chart) {
    var series = chart.series || [];
    var head = [isXY(chart) ? 'X-Values' : ''];
    series.forEach(function (s) { head.push(s.name); if (chart.kind === 'bubble') head.push('Size'); });
    var count = isXY(chart) ? Math.max.apply(null, series.map(function (s) { return (s.vals || []).length; }).concat(1)) : (chart.cats || []).length;
    var rows = [head];
    for (var i = 0; i < count; i++) {
      var row = [isXY(chart) ? str(series[0] && series[0].x ? series[0].x[i] : i + 1) : str(chart.cats[i])];
      series.forEach(function (s) { row.push(str(s.vals[i])); if (chart.kind === 'bubble') row.push(str(s.size ? s.size[i] : 1)); });
      rows.push(row);
    }
    return rows;
  };
  function str(v) { return v == null ? '' : String(v); }
  function toNumber(v) {
    var n = parseFloat(String(v).replace(/[$,\s]/g, ''));
    if (!isFinite(n)) return 0;
    return /%\s*$/.test(v) ? n / 100 : n;
  }
  C.fromSheet = function (chart, rows) {
    var out = U.clone(chart), step = chart.kind === 'bubble' ? 2 : 1;
    var body = rows.slice(1), head = rows[0] || [];
    var series = [];
    for (var c = 1, i = 0; c < head.length; c += step, i++) {
      var s = Object.assign({}, chart.series[i], { name: head[c] || 'Series ' + (i + 1), vals: body.map(function (r) { return toNumber(r[c]); }) });
      if (isXY(chart)) s.x = body.map(function (r) { return toNumber(r[0]); });
      if (chart.kind === 'bubble') s.size = body.map(function (r) { return toNumber(r[c + 1]); });
      if (chart.kind === 'combo' && !chart.series[i]) s.kind = 'column';
      series.push(s);
    }
    out.series = series;
    out.cats = body.map(function (r) { return r[0] || ''; });
    return out;
  };

  C.editData = function (id) {
    var hit = SW.store.find(id);
    if (!hit || !hit.el.chart) return;
    var chart = U.clone(hit.el.chart);
    var rows = C.toSheet(chart);
    var step = chart.kind === 'bubble' ? 2 : 1;
    var focus = { r: 1, c: 1 };
    var gridHost = U.el('div', { class: 'sw-sheet-wrap' }), preview = U.el('div', { class: 'sw-sheet-preview' });
    var inputs = [];

    function draft() { return C.fromSheet(chart, rows); }
    var paintPreview = U.debounce(function () {
      preview.textContent = '';
      preview.appendChild(C.render(draft(), 560, 240, { theme: SW.model.themeOf(SW.store.deck(), hit.container) }));
    }, 80);
    function colName(c) { return (c >= 26 ? String.fromCharCode(64 + Math.floor(c / 26)) : '') + String.fromCharCode(65 + c % 26); }
    function build() {
      var table = U.el('table', { class: 'sw-sheet' });
      var header = U.el('tr', {}, [U.el('th')]);
      rows[0].forEach(function (_, c) { header.appendChild(U.el('th', { text: colName(c) })); });
      table.appendChild(header);
      inputs = rows.map(function (row, r) {
        var tr = U.el('tr', {}, [U.el('th', { text: String(r + 1) })]);
        var line = row.map(function (value, c) {
          var input = U.el('input', { 'aria-label': colName(c) + (r + 1), spellcheck: 'false' });
          input.value = value;
          input.addEventListener('input', function () { rows[r][c] = input.value; paintPreview(); });
          input.addEventListener('focus', function () { focus = { r: r, c: c }; input.select(); });
          input.addEventListener('keydown', function (e) { navigate(e, r, c); });
          input.addEventListener('paste', function (e) { paste(e, r, c); });
          tr.appendChild(U.el('td', {}, [input]));
          return input;
        });
        table.appendChild(tr);
        return line;
      });
      gridHost.textContent = '';
      gridHost.appendChild(table);
      paintPreview();
    }
    function go(r, c) {
      r = U.clamp(r, 0, rows.length - 1); c = U.clamp(c, 0, rows[0].length - 1);
      inputs[r][c].focus();
    }
    function navigate(e, r, c) {
      var moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], Enter: [e.shiftKey ? -1 : 1, 0] };
      if (moves[e.key]) {
        e.preventDefault(); e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey && r === rows.length - 1) { addRow(rows.length); }
        go(r + moves[e.key][0], c + moves[e.key][1]);
      } else if (e.key === 'ArrowLeft' && e.target.selectionStart === 0 && e.target.selectionEnd === 0) { e.preventDefault(); go(r, c - 1); }
      else if (e.key === 'ArrowRight' && e.target.selectionStart === e.target.value.length) { e.preventDefault(); go(r, c + 1); }
    }
    /* tab- or comma-separated blocks pasted from a spreadsheet grow the grid as needed */
    function paste(e, r, c) {
      var data = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
      if (!/[\t\n]/.test(data)) return;
      e.preventDefault();
      data.replace(/\r/g, '').replace(/\n$/, '').split('\n').forEach(function (line, i) {
        line.split('\t').forEach(function (value, j) {
          while (rows.length <= r + i) addRow(rows.length);
          while (rows[0].length <= c + j) addSeries();
          rows[r + i][c + j] = value;
        });
      });
      build();
    }
    function addRow(at) {
      var row = rows[0].map(function (_, c) { return c === 0 ? (isXY(chart) ? String(at) : 'Category ' + at) : '0'; });
      rows.splice(Math.max(1, at), 0, row);
      build();
    }
    function addSeries() {
      var count = (rows[0].length - 1) / step + 1;
      rows.forEach(function (row, r) {
        row.push(r ? '0' : 'Series ' + count);
        if (step === 2) row.push(r ? '1' : 'Size');
      });
      build();
    }
    function removeRow() { if (rows.length > 2) { rows.splice(Math.max(1, focus.r), 1); build(); } }
    function removeSeries() {
      if (rows[0].length <= 1 + step) return;
      var i = Math.floor((Math.max(1, focus.c) - 1) / step), at = Math.min(i * step + 1, rows[0].length - step);
      rows.forEach(function (row) { row.splice(at, step); });
      chart.series.splice(i, 1);
      build();
    }
    function switchRowColumn() {
      if (isXY(chart)) return;
      rows = rows[0].map(function (_, c) { return rows.map(function (row) { return row[c]; }); });
      chart.series = [];
      focus = { r: 1, c: 1 };
      build();
    }
    function tool(label, fn) { return U.el('button', { type: 'button', class: 'sw-btn', text: label, onclick: fn }); }
    var tools = U.el('div', { class: 'sw-sheet-tools' }, [
      tool('Insert Row', function () { addRow(focus.r + 1); }), tool('Delete Row', removeRow),
      tool('Add Series', addSeries), tool('Delete Series', removeSeries),
      isXY(chart) ? null : tool('Switch Row/Column', switchRowColumn)
    ]);
    build();
    SW.ui.dialog({
      title: 'Chart Data', width: 620, className: 'sw-sheet-dialog',
      body: U.el('div', {}, [tools, gridHost, preview]),
      buttons: [
        { label: 'OK', primary: true, onClick: function (close) {
          var next = draft();
          SW.store.mutate('Edit chart data', function () { var h = SW.store.find(id); if (h) h.el.chart = next; });
          close();
        } },
        { label: 'Cancel', cancel: true }
      ]
    });
  };
})();
