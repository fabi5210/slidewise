/* js/charts/ui.js — OWNER: C agent. Insert Chart dialog, Chart Design and Chart Format tabs. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, C = SW.charts;

  function current() { return SW.objects.selected('chart'); }
  function enabled() { return !!current(); }
  function change(label, fn) { SW.objects.change('chart', label, function (el) { fn(el.chart); }); }
  function reg(id, label, run, extra) { SW.cmd.register(id, Object.assign({ label: label, run: run, isEnabled: enabled }, extra)); }

  function insert(typeId) {
    return SW.objectInsert('chart', { w: 800, h: 480, chart: C.defaultChart(typeId) }, 'Insert chart');
  }
  /* changes the type but keeps the user's data */
  function applyType(chart, typeId) {
    var type = C.types.filter(function (t) { return t.id === typeId; })[0];
    var props = type ? type.props : { kind: typeId };
    ['markers', 'smooth', 'lines', 'filled'].forEach(function (k) { delete chart[k]; });
    chart.grouping = 'clustered';
    Object.assign(chart, U.clone(props));
    if (chart.kind === 'combo' && chart.series.length > 1 && !chart.series.some(function (s) { return s.kind === 'line'; })) chart.series[chart.series.length - 1].kind = 'line';
    if (chart.kind === 'scatter' || chart.kind === 'bubble') {
      chart.series.forEach(function (s) {
        if (!s.x) s.x = s.vals.map(function (_, i) { return i + 1; });
        if (chart.kind === 'bubble' && !s.size) s.size = s.vals.map(function (v) { return Math.abs(v) || 1; });
      });
    }
  }

  function typeDialog(mode) {
    var el = mode === 'change' ? current() : null;
    var selected = el ? (C.types.filter(function (t) { return t.props.kind === el.chart.kind && (!t.props.grouping || t.props.grouping === el.chart.grouping); })[0] || C.types[0]).id : 'column-clustered';
    var category = C.types.filter(function (t) { return t.id === selected; })[0].category;
    var side = U.el('div', { class: 'sw-chartdlg-cats' }), grid = U.el('div', { class: 'sw-chartdlg-grid' });
    var preview = U.el('div', { class: 'sw-chartdlg-preview' }), name = U.el('div', { class: 'sw-chartdlg-name' });
    var theme = SW.model.currentTheme();
    function model(id) {
      if (!el) return C.defaultChart(id);
      var copy = U.clone(el.chart); applyType(copy, id); return copy;
    }
    function paint() {
      U.$$('button', side).forEach(function (b) { b.classList.toggle('active', b.textContent === category); });
      grid.textContent = '';
      C.types.filter(function (t) { return t.category === category; }).forEach(function (t) {
        var thumb = model(t.id);
        thumb.title = { show: false }; thumb.legend = { show: false };
        thumb.axes = { cat: { show: false }, val: { show: false, grid: false } };
        var b = U.el('button', { type: 'button', class: 'sw-chartdlg-type' + (t.id === selected ? ' active' : ''), title: t.name, 'aria-label': t.name, 'data-type': t.id }, [C.render(thumb, 74, 56, { theme: theme })]);
        b.addEventListener('click', function () { selected = t.id; paint(); });
        b.addEventListener('dblclick', function () { selected = t.id; accept(dialog.close); });
        grid.appendChild(b);
      });
      name.textContent = C.types.filter(function (t) { return t.id === selected; })[0].name;
      preview.textContent = '';
      preview.appendChild(C.render(model(selected), 460, 270, { theme: theme }));
    }
    C.types.map(function (t) { return t.category; }).filter(function (c, i, a) { return a.indexOf(c) === i; }).forEach(function (c) {
      side.appendChild(U.el('button', { type: 'button', text: c, onclick: function () { category = c; selected = C.types.filter(function (t) { return t.category === c; })[0].id; paint(); } }));
    });
    function accept(close) {
      close();
      if (el) change('Change chart type', function (chart) { applyType(chart, selected); });
      else { var added = insert(selected); C.editData(added.id); }
    }
    var dialog = SW.ui.dialog({
      title: el ? 'Change Chart Type' : 'Insert Chart', width: 660,
      body: U.el('div', { class: 'sw-chartdlg' }, [side, U.el('div', { class: 'sw-chartdlg-main' }, [grid, name, preview])]),
      buttons: [{ label: 'OK', primary: true, onClick: function (close) { accept(close); } }, { label: 'Cancel', cancel: true }]
    });
    paint();
  }

  function axisDialog() {
    var el = current(), axes = el.chart.axes || {};
    function field(label, value, type) {
      var input = U.el('input', { class: 'sw-input', type: type || 'text' });
      input.value = value == null ? '' : value;
      return { input: input, row: U.el('label', { class: 'sw-obj-field' }, [U.el('span', { text: label }), input]) };
    }
    var title = field('Chart title', el.chart.title && el.chart.title.text);
    var catTitle = field('Horizontal (category) axis title', axes.cat && axes.cat.title);
    var valTitle = field('Vertical (value) axis title', axes.val && axes.val.title);
    var min = field('Axis minimum (blank = auto)', axes.val && axes.val.min, 'number');
    var max = field('Axis maximum (blank = auto)', axes.val && axes.val.max, 'number');
    var fmt = U.el('select', { class: 'sw-input' }, [['', 'General'], ['#,##0', '1,234'], ['0.00', '1234.00'], ['$#,##0', '$1,234'], ['0%', 'Percent']].map(function (o) { return U.el('option', { value: o[0], text: o[1] }); }));
    fmt.value = (axes.val && axes.val.numFmt) || '';
    SW.ui.dialog({
      title: 'Chart Titles and Axis Options', width: 400,
      body: U.el('div', {}, [title.row, catTitle.row, valTitle.row, min.row, max.row, U.el('label', { class: 'sw-obj-field' }, [U.el('span', { text: 'Number format' }), fmt])]),
      buttons: [{ label: 'OK', primary: true, onClick: function (close) {
        change('Chart axis options', function (chart) {
          chart.title = { show: !!title.input.value && (chart.title ? chart.title.show || title.input.value !== chart.title.text : true), text: title.input.value };
          var a = chart.axes = Object.assign({ cat: {}, val: {} }, chart.axes);
          a.cat = Object.assign({}, a.cat, { title: catTitle.input.value });
          a.val = Object.assign({}, a.val, { title: valTitle.input.value, numFmt: fmt.value || undefined });
          [['min', min], ['max', max]].forEach(function (p) {
            if (p[1].input.value === '') delete a.val[p[0]]; else a.val[p[0]] = +p[1].input.value;
          });
        });
        close();
      } }, { label: 'Cancel', cancel: true }]
    });
  }

  var LAYOUTS = [
    { name: 'Title and bottom legend', title: true, legend: 'b', labels: false, grid: true },
    { name: 'Title, right legend', title: true, legend: 'r', labels: false, grid: true },
    { name: 'Title, data labels, top legend', title: true, legend: 't', labels: true, grid: false },
    { name: 'No title, bottom legend', title: false, legend: 'b', labels: false, grid: true },
    { name: 'Data labels only', title: false, legend: null, labels: true, grid: false },
    { name: 'Title only', title: true, legend: null, labels: false, grid: true }
  ];

  function setAxis(chart, which, patch) {
    var a = chart.axes = Object.assign({ cat: {}, val: {} }, chart.axes);
    a[which] = Object.assign({}, a[which], patch);
  }

  function register() {
    SW.cmd.register('insert.chart', {
      label: 'Chart', icon: 'obj-chart',
      run: function (a) {
        var type = typeof a === 'string' ? a : a && (a.type || a.kind);
        if (type) return insert(type === 'column' || type === 'bar' ? type + '-clustered' : type);
        typeDialog('insert');
      }
    });
    reg('chart.editData', 'Edit Data', function () { C.editData(current().id); });
    reg('chart.changeType', 'Change Chart Type', function () { typeDialog('change'); });
    reg('chart.kind', 'Change Chart Type', function (typeId) { change('Change chart type', function (chart) { applyType(chart, typeId); }); });
    reg('chart.switchRowColumn', 'Switch Row/Column', function () {
      change('Switch row/column', function (chart) {
        var cats = chart.cats, series = chart.series;
        chart.cats = series.map(function (s) { return s.name; });
        chart.series = cats.map(function (name, i) { return { name: name, vals: series.map(function (s) { return s.vals[i] || 0; }) }; });
      });
    }, { isEnabled: function () { var e = current(); return !!e && !/scatter|bubble/.test(e.chart.kind); } });
    reg('chart.title', 'Chart Title', function () { change('Chart title', function (c) { c.title = Object.assign({ text: 'Chart Title' }, c.title, { show: !(c.title && c.title.show) }); }); },
      { isActive: function () { var e = current(); return !!(e && e.chart.title && e.chart.title.show); } });
    reg('chart.legend', 'Legend', function (pos) { change('Chart legend', function (c) { c.legend = pos ? { show: true, pos: pos } : Object.assign({}, c.legend, { show: false }); }); });
    reg('chart.dataLabels', 'Data Labels', function (mode) {
      change('Data labels', function (c) {
        c.labels = mode === 'none' ? { show: false } : { show: true, value: mode === 'value', percent: mode === 'percent', cat: mode === 'category' };
        if (mode === 'none' && c.style === 2) c.style = 1;
      });
    });
    reg('chart.gridlines', 'Gridlines', function (which) {
      change('Gridlines', function (c) {
        var on = which === 'val' ? !(c.axes && c.axes.val && c.axes.val.grid !== false) : !(c.axes && c.axes.cat && c.axes.cat.grid);
        setAxis(c, which, { grid: on });
      });
    });
    reg('chart.axis', 'Axes', function (which) {
      change('Axes', function (c) { setAxis(c, which, { show: !!(c.axes && c.axes[which] && c.axes[which].show === false) }); });
    });
    reg('chart.axisOptions', 'Titles and Axis Options', axisDialog);
    reg('chart.colors', 'Change Colors', function (id) {
      change('Chart colors', function (c) { c.palette = id; c.series.forEach(function (s) { delete s.color; delete s.colors; }); });
    });
    reg('chart.style', 'Chart Style', function (id) { change('Chart style', function (c) { c.style = id; }); });
    reg('chart.layout', 'Quick Layout', function (i) {
      var l = LAYOUTS[i];
      change('Quick layout', function (c) {
        c.title = Object.assign({ text: 'Chart Title' }, c.title, { show: l.title });
        c.legend = { show: !!l.legend, pos: l.legend || 'b' };
        c.labels = { show: l.labels, value: true };
        setAxis(c, 'val', { grid: l.grid });
      });
    });
    reg('chart.seriesColor', 'Series Color', function (a) {
      change('Series color', function (c) { if (c.series[a.index]) { if (a.color) c.series[a.index].color = a.color; else delete c.series[a.index].color; } });
    });
    reg('chart.seriesType', 'Series Chart Type', function (a) {
      change('Series chart type', function (c) { c.kind = 'combo'; Object.assign(c.series[a.index], { kind: a.kind, axis2: !!a.axis2 }); });
    });
    reg('chart.gapWidth', 'Gap Width', function (v) { change('Gap width', function (c) { c.gapWidth = v; }); });

    SW.icons.register('obj-chart', '<path d="M3 3v18h18M7 18v-7h3v7M12 18V6h3v12M17 18v-9h3v9" fill="none" stroke="currentColor" stroke-width="1.5"/>');
    SW.icons.register('obj-chart-element', '<path d="M3 3v18h18M7 17v-5M11 17V9M17 4v8M13 8h8" fill="none" stroke="currentColor" stroke-width="1.6"/>');
    SW.icons.register('obj-chart-data', '<path d="M3 5h18v14H3zM3 10h18M3 14.5h18M10 5v14" fill="none" stroke="currentColor" stroke-width="1.5"/>');
    SW.icons.register('obj-chart-switch', '<path d="M4 9h13l-3-4M20 15H7l3 4" fill="none" stroke="currentColor" stroke-width="1.7"/>');

    var R = SW.ribbon;
    R.addGroup('insert', { id: 'insert-illustrations', label: 'Illustrations', order: 45, controls: [
      { type: 'button', id: 'ins-chart', label: 'Chart', cmd: 'insert.chart', icon: 'obj-chart', size: 'large', order: 30 }
    ] });

    function item(label, cmd, args) { return { label: label, cmd: cmd, args: args }; }
    var elements = [
      { label: 'Axes', submenu: [item('Primary Horizontal', 'chart.axis', 'cat'), item('Primary Vertical', 'chart.axis', 'val')] },
      item('Axis Titles…', 'chart.axisOptions'),
      item('Chart Title (show / hide)', 'chart.title'),
      { label: 'Data Labels', submenu: [item('None', 'chart.dataLabels', 'none'), item('Value', 'chart.dataLabels', 'value'), item('Percentage', 'chart.dataLabels', 'percent'), item('Category Name', 'chart.dataLabels', 'category')] },
      { label: 'Gridlines', submenu: [item('Primary Major Horizontal', 'chart.gridlines', 'val'), item('Primary Major Vertical', 'chart.gridlines', 'cat')] },
      { label: 'Legend', submenu: [item('None', 'chart.legend', null), item('Right', 'chart.legend', 'r'), item('Top', 'chart.legend', 't'), item('Left', 'chart.legend', 'l'), item('Bottom', 'chart.legend', 'b')] }
    ];
    R.addGroup('chartdesign', { id: 'cd-layouts', label: 'Chart Layouts', order: 10, controls: [
      { type: 'menu', id: 'cd-element', label: 'Add Chart Element', icon: 'obj-chart-element', size: 'large', menu: elements },
      { type: 'menu', id: 'cd-quick', label: 'Quick Layout', icon: 'obj-chart', size: 'large', menu: LAYOUTS.map(function (l, i) { return item(l.name, 'chart.layout', i); }) }
    ] });
    R.addGroup('chartdesign', { id: 'cd-styles', label: 'Chart Styles', order: 20, controls: [
      { type: 'menu', id: 'cd-colors', label: 'Change Colors', icon: 'obj-chart', size: 'large', menu: function () {
        var theme = SW.model.currentTheme();
        return C.palettes.map(function (p) {
          return { custom: function (box) {
            var row = U.el('button', { type: 'button', class: 'sw-palette-row', title: p.name, 'aria-label': p.name }, p.colors.map(function (c) { var s = U.el('i'); s.style.background = SW.color.css(c, theme); return s; }));
            row.addEventListener('click', function () { SW.cmd.run('chart.colors', p.id); document.body.click(); });
            box.appendChild(row);
          } };
        });
      } },
      { type: 'gallery', title: 'Chart Styles', columns: 6, rows: 1, itemW: 62, itemH: 46, items: function () {
        var el = current(), theme = SW.model.currentTheme();
        return C.styles.map(function (s) {
          return { id: 'style' + s.id, label: s.name, cmd: 'chart.style', args: s.id, active: !!el && el.chart.style === s.id, node: function () {
            var m = C.defaultChart('column');
            m.style = s.id; m.title.show = false; m.legend.show = false; m.axes = { cat: { show: false }, val: { show: false, grid: true } };
            if (el) m.palette = el.chart.palette;
            return C.render(m, 56, 40, { theme: theme });
          } };
        });
      } }
    ] });
    R.addGroup('chartdesign', { id: 'cd-data', label: 'Data', order: 30, controls: [
      { type: 'button', id: 'cd-switch', label: 'Switch Row/Column', cmd: 'chart.switchRowColumn', icon: 'obj-chart-switch', size: 'large' },
      { type: 'button', id: 'cd-edit', label: 'Edit Data', cmd: 'chart.editData', icon: 'obj-chart-data', size: 'large' }
    ] });
    R.addGroup('chartdesign', { id: 'cd-type', label: 'Type', order: 40, controls: [
      { type: 'button', id: 'cd-changetype', label: 'Change Chart Type', cmd: 'chart.changeType', icon: 'obj-chart', size: 'large' }
    ] });

    function seriesMenu(build) {
      return function () {
        var el = current();
        return el ? el.chart.series.map(function (s, i) { return { label: s.name || 'Series ' + (i + 1), submenu: build(i) }; }) : [];
      };
    }
    R.addGroup('chartformat', { id: 'cf-series', label: 'Series', order: 10, controls: [
      { type: 'menu', id: 'cf-fill', label: 'Series Fill', icon: 'obj-chart', size: 'large', menu: seriesMenu(function (i) {
        return [item('Automatic', 'chart.seriesColor', { index: i, color: null })].concat([1, 2, 3, 4, 5, 6].map(function (n) { return item('Accent ' + n, 'chart.seriesColor', { index: i, color: { scheme: 'accent' + n } }); }),
          [['Dark Red', '#C00000'], ['Red', '#FF0000'], ['Gold', '#FFC000'], ['Green', '#00B050'], ['Blue', '#0070C0'], ['Purple', '#7030A0'], ['Black', '#000000']].map(function (c) { return item(c[0], 'chart.seriesColor', { index: i, color: c[1] }); }));
      }) },
      { type: 'menu', id: 'cf-sertype', label: 'Series Chart Type', icon: 'obj-chart-element', size: 'large', menu: seriesMenu(function (i) {
        return [item('Clustered Column', 'chart.seriesType', { index: i, kind: 'column' }), item('Line', 'chart.seriesType', { index: i, kind: 'line' }), item('Line on Secondary Axis', 'chart.seriesType', { index: i, kind: 'line', axis2: true })];
      }) },
      { type: 'menu', id: 'cf-gap', label: 'Gap Width', icon: 'obj-chart', size: 'large', menu: [0, 50, 100, 150, 219, 300].map(function (v) { return item(v + '%', 'chart.gapWidth', v); }) },
      { type: 'button', id: 'cf-axis', label: 'Titles & Axis', cmd: 'chart.axisOptions', icon: 'obj-chart-element', size: 'large' }
    ] });
    R.addGroup('chartformat', { id: 'cf-size', label: 'Size', order: 90, controls: [
      { type: 'col', controls: [['Height', 'h', 'size.height'], ['Width', 'w', 'size.width']].map(function (v) {
        return { type: 'number', label: v[0], unit: 'px', min: 40, max: 5376, step: 1, cmd: v[2], get: function () { var e = current(); return e ? U.round(e[v[1]]) : 0; } };
      }) }
    ] });

    SW.editor.registerDoubleClick('chart', function (el) { C.editData(el.id); return true; });
    SW.editor.registerContextMenu('chart', function () {
      return [{ separator: true }, item('Edit Data…', 'chart.editData'), item('Change Chart Type…', 'chart.changeType'), item('Titles and Axis Options…', 'chart.axisOptions')];
    });
  }

  SW.onReady(register, 70);
})();
