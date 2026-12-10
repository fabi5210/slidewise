/* js/editor/smartart-ui.js — OWNER: G agent. SmartArt chooser, in-place and text-pane editing, ribbon tabs. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, S = SW.smartart;
  var focusId = null;      // node the Create Graphic commands act on
  var paneApi = null;

  function current() { return SW.objects.selected('smartart'); }
  function enabled() { return !!current(); }
  function reg(id, label, run, extra) { SW.cmd.register(id, Object.assign({ label: label, run: run, isEnabled: enabled }, extra)); }
  function change(label, fn, opts) { SW.objects.change('smartart', label, function (el) { fn(el.smartart, el); }, opts); }
  function entryIn(sa, id) {
    var flat = S.flatten(sa.nodes);
    return flat.filter(function (e) { return e.node.id === id; })[0] || flat[flat.length - 1] || null;
  }

  /* ------------------------------------------------------------------ node operations */
  var ops = {
    addAfter: function (sa) {
      var e = entryIn(sa, focusId), node = S.node('');
      if (!e) sa.nodes.push(node); else e.list.splice(e.index + 1, 0, node);
      focusId = node.id;
    },
    addChild: function (sa) {
      var e = entryIn(sa, focusId), node = S.node('');
      if (!e) sa.nodes.push(node); else e.node.children.push(node);
      focusId = node.id;
    },
    remove: function (sa) {
      var flat = S.flatten(sa.nodes), e = entryIn(sa, focusId);
      if (!e || flat.length <= 1) return;
      var pos = flat.map(function (x) { return x.node; }).indexOf(e.node);
      e.list.splice.apply(e.list, [e.index, 1].concat(e.node.children));
      var next = flat[Math.max(0, pos - 1)];
      focusId = next.node === e.node ? (sa.nodes[0] && sa.nodes[0].id) : next.node.id;
    },
    demote: function (sa) {
      var e = entryIn(sa, focusId);
      if (!e || e.index === 0) return;
      e.list.splice(e.index, 1);
      e.list[e.index - 1].children.push(e.node);
    },
    promote: function (sa) {
      var e = entryIn(sa, focusId);
      if (!e || !e.parent) return;
      var parent = entryIn(sa, e.parent.id);
      e.list.splice(e.index, 1);
      parent.list.splice(parent.index + 1, 0, e.node);
    },
    moveUp: function (sa) { move(sa, -1); },
    moveDown: function (sa) { move(sa, 1); },
    reverse: function (sa) { sa.nodes.reverse(); }
  };
  function move(sa, dir) {
    var e = entryIn(sa, focusId);
    if (!e || e.index + dir < 0 || e.index + dir >= e.list.length) return;
    e.list.splice(e.index, 1);
    e.list.splice(e.index + dir, 0, e.node);
  }
  function runOp(name, label) {
    if (SW.text.isEditing()) SW.text.endEdit(true);
    change(label, ops[name]);
  }

  /* ------------------------------------------------------------------ text pane */
  function registerPane() {
    SW.ui.pane.register({
      id: 'smartartText', title: 'Type your text here', width: 300,
      render: function (host, api) {
        paneApi = api;
        paint(host);
        var offSel = SW.bus.on('selection:change', function () { paint(host); });
        var offDeck = SW.bus.on('deck:change', function (ev) { if (!ev || ev.label !== 'Type SmartArt text') paint(host); });
        return function () { paneApi = null; if (typeof offSel === 'function') offSel(); if (typeof offDeck === 'function') offDeck(); };
      }
    });
  }
  function paint(host) {
    host.textContent = '';
    var el = current();
    if (!el) { host.appendChild(U.el('p', { class: 'sw-sa-pane-hint', text: 'Select a SmartArt graphic to edit its text.' })); return; }
    var id = el.id, list = U.el('div', { class: 'sw-sa-pane' });
    var inputs = {};
    function act(op, nodeId) {
      focusId = nodeId;
      SW.store.mutate('Edit SmartArt', function () { var h = SW.store.find(id); if (h) ops[op](h.el.smartart); });
      paint(host);
      var target = host.querySelector('input[data-node="' + focusId + '"]');
      if (target) target.focus();
    }
    S.flatten(U.clone(el.smartart.nodes)).forEach(function (entry) {
      var input = U.el('input', { class: 'sw-input', 'data-node': entry.node.id, placeholder: '[Text]', 'aria-label': 'SmartArt item' });
      input.value = entry.node.text;
      inputs[entry.node.id] = input;
      input.addEventListener('focus', function () { focusId = entry.node.id; });
      input.addEventListener('input', function () {
        SW.store.mutate('Type SmartArt text', function () {
          var h = SW.store.find(id);
          if (h) entryIn(h.el.smartart, entry.node.id).node.text = input.value;
        }, { key: 'satext-' + entry.node.id });
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); act('addAfter', entry.node.id); }
        else if (e.key === 'Tab') { e.preventDefault(); act(e.shiftKey ? 'promote' : 'demote', entry.node.id); }
        else if (e.key === 'Backspace' && !input.value) { e.preventDefault(); act('remove', entry.node.id); }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          var all = U.$$('input', list), next = all[all.indexOf(input) + (e.key === 'ArrowUp' ? -1 : 1)];
          if (next) { e.preventDefault(); next.focus(); }
        }
        e.stopPropagation();
      });
      list.appendChild(U.el('div', { class: 'sw-sa-line', style: { paddingLeft: (entry.depth * 18) + 'px' } }, [U.el('span', { text: '•' }), input]));
    });
    host.appendChild(list);
    host.appendChild(U.el('p', { class: 'sw-sa-pane-hint', text: 'Enter adds a shape. Tab / Shift+Tab changes its level.' }));
  }

  /* ------------------------------------------------------------------ in-place editing */
  function editNode(elId, textDiv) {
    var h = SW.store.find(elId), nodeId = textDiv.getAttribute('data-node');
    if (!h) return false;
    focusId = nodeId;
    if (textDiv.getAttribute('data-children')) { SW.cmd.run('smartart.textPane', true); return true; }
    var node = entryIn(h.el.smartart, nodeId).node;
    var size = +textDiv.getAttribute('data-size') * 0.75;
    var level = { sz: size, color: textDiv.getAttribute('data-color'), algn: textDiv.getAttribute('data-align') };
    var lst = [];
    for (var i = 0; i < 9; i++) lst.push(level);
    var body = Object.assign(SW.model.textBodyFromString(node.text), { anchor: 'ctr', insets: [2, 1, 2, 1], autofit: 'none' });
    textDiv.style.opacity = 1;
    textDiv.textContent = '';
    textDiv.style.padding = '0';
    var deck = SW.store.deck();
    SW.text.beginEditIn(textDiv, body, function (next) {
      var value = SW.model.textOf(next);
      var hit = SW.store.find(elId);
      if (!hit || entryIn(hit.el.smartart, nodeId).node.text === value) return;
      SW.store.mutate('Edit SmartArt text', function () { var x = SW.store.find(elId); if (x) entryIn(x.el.smartart, nodeId).node.text = value; }, { key: 'sanode-' + nodeId });
    }, { deck: deck, container: h.container, theme: SW.model.themeOf(deck, h.container), mode: 'edit-live', editing: true },
    { el: { type: 'tablecell', w: textDiv.clientWidth, h: textDiv.clientHeight, text: { lst: lst } }, elId: elId, wrapper: SW.editor.elementNode(elId), selectAll: true });
    return true;
  }
  function onDouble(el, ev, pt) {
    var node = SW.editor.elementNode(el.id);
    if (!node) return false;
    var texts = U.$$('.sw-sa-text', node);
    var hit = pt && texts.filter(function (t) {
      var r = t.getBoundingClientRect();
      return pt.clientX >= r.left && pt.clientX <= r.right && pt.clientY >= r.top && pt.clientY <= r.bottom;
    })[0];
    if (hit) return editNode(el.id, hit);
    SW.cmd.run('smartart.textPane', true);
    return true;
  }

  /* ------------------------------------------------------------------ chooser */
  function thumb(layoutId, w, h, theme) {
    var model = S.create(layoutId);
    return S.render({ w: w, h: h, smartart: model }, { theme: theme, mode: 'view' });
  }
  function framed(layoutId, w, h, theme) {
    var d = U.el('div', { class: 'sw-sa-thumb', style: { width: w + 'px', height: h + 'px' } });
    d.appendChild(thumb(layoutId, w, h, theme));
    return d;
  }
  function chooser() {
    var theme = SW.model.currentTheme();
    var selected = 'basic-process', category = 'All';
    var side = U.el('div', { class: 'sw-chartdlg-cats' }), grid = U.el('div', { class: 'sw-sa-grid' }), name = U.el('div', { class: 'sw-chartdlg-name' });
    var cats = ['All'].concat(S.layouts.map(function (l) { return l.category; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
    function pick(id) {
      selected = id;
      U.$$('button', grid).forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-layout') === id); });
      name.textContent = S.layout(id).name;
    }
    function fill() {
      U.$$('button', side).forEach(function (b) { b.classList.toggle('active', b.textContent === category); });
      grid.textContent = '';
      S.layouts.filter(function (l) { return category === 'All' || l.category === category; }).forEach(function (l) {
        var b = U.el('button', { type: 'button', class: 'sw-chartdlg-type', title: l.name, 'aria-label': l.name, 'data-layout': l.id }, [framed(l.id, 100, 66, theme)]);
        b.addEventListener('click', function () { pick(l.id); });
        b.addEventListener('dblclick', function () { dialog.close(); insert(l.id); });
        grid.appendChild(b);
      });
      pick(selected);
    }
    cats.forEach(function (c) { side.appendChild(U.el('button', { type: 'button', text: c, onclick: function () { category = c; if (c !== 'All') selected = S.layouts.filter(function (l) { return l.category === c; })[0].id; fill(); } })); });
    var dialog = SW.ui.dialog({
      title: 'Choose a SmartArt Graphic', width: 660,
      body: U.el('div', { class: 'sw-chartdlg' }, [side, U.el('div', { class: 'sw-chartdlg-main' }, [grid, name])]),
      buttons: [{ label: 'OK', primary: true, onClick: function (close) { close(); insert(selected); } }, { label: 'Cancel', cancel: true }]
    });
    fill();
  }
  function insert(layoutId) {
    focusId = null;
    return SW.objectInsert('smartart', { w: 880, h: 440, smartart: S.create(layoutId) }, 'Insert SmartArt');
  }

  /* ------------------------------------------------------------------ conversions */
  function nodesFromText(tb) {
    var roots = [], stack = [];
    (tb.paras || []).forEach(function (p) {
      var text = (p.runs || []).map(function (r) { return r.t || ''; }).join('').trim();
      if (!text) return;
      var node = S.node(text), lvl = p.lvl || 0;
      while (stack.length && stack[stack.length - 1].lvl >= lvl) stack.pop();
      (stack.length ? stack[stack.length - 1].node.children : roots).push(node);
      stack.push({ lvl: lvl, node: node });
    });
    return roots;
  }
  function replaceElement(id, make, label) {
    var created;
    SW.store.mutate(label, function (deck) {
      var h = SW.store.find(id);
      if (!h) return;
      var list = h.container.elements, at = list.indexOf(h.el);
      if (at < 0) return;
      var g = SW.model.geom(deck, h.container, h.el);
      created = make(h.el, g);
      list.splice(at, 1, created);
    });
    if (created) SW.store.select([created.id]);
    return created;
  }
  function convertible() {
    if (!SW.store.deck()) return null;
    var id = SW.text.isEditing() ? SW.text.editingElementId() : null;
    var el = id ? (SW.store.find(id) || {}).el : SW.objects.selected('shape');
    return el && el.text && SW.model.textOf(el.text).trim() ? el : null;
  }
  function convertToSmartArt(layoutId) {
    var el = convertible();
    if (!el) return;
    var id = el.id;
    if (SW.text.isEditing()) SW.text.endEdit(true);
    var nodes = nodesFromText(SW.store.find(id).el.text);
    replaceElement(id, function (old, g) {
      var model = S.create(layoutId || 'basic-block-list');
      model.nodes = nodes;
      return SW.model.newElement('smartart', { x: g.x, y: g.y, w: g.w, h: g.h, smartart: model });
    }, 'Convert to SmartArt');
  }
  function convertToShapes() {
    var el = current();
    var theme = SW.model.currentTheme();
    replaceElement(el.id, function (old, g) {
      var items = S.items(old.smartart, g.w, g.h), sizes = S.fontSizes(items), children = [];
      items.forEach(function (it) {
        var paint = S.paint(it, old.smartart, theme);
        var text = null;
        if (it.text && it.node && it.node.text) {
          text = Object.assign(SW.model.textBodyFromString(it.node.text, { algn: it.align || 'ctr', sz: Math.round((sizes[it.node.childrenOf ? 'child' : 'main'] || 16) * 0.75), color: paint.text }), { anchor: 'ctr' });
        }
        var line = paint.strokeWidth ? { type: 'solid', color: paint.stroke, w: paint.strokeWidth * 0.75 } : { type: 'none' };
        var fill = paint.fill === 'none' ? { type: 'none' } : { type: 'solid', color: paint.fill };
        if (it.d) {
          var simple = it.geom && it.role !== 'line';
          var shape = SW.model.newElement('shape', { x: g.x + (simple ? it.x : 0), y: g.y + (simple ? it.y : 0), w: simple ? it.w : g.w, h: simple ? it.h : g.h, fill: fill, line: line });
          if (simple) shape.prst = it.geom;
          else shape.custGeom = { w: g.w, h: g.h, paths: [{ d: it.d, fill: it.role !== 'line' }] };
          delete shape.text;
          if (text && simple) shape.text = text;
          children.push(shape);
          if (simple || !text) return;
        }
        if (text) {
          var box = SW.model.newElement('textbox', { x: g.x + it.text.x, y: g.y + it.text.y, w: it.text.w, h: it.text.h });
          box.text = Object.assign(text, { autofit: 'none' });
          children.push(box);
        }
      });
      var x0 = Math.min.apply(null, children.map(function (c) { return c.x; })), y0 = Math.min.apply(null, children.map(function (c) { return c.y; }));
      var x1 = Math.max.apply(null, children.map(function (c) { return c.x + c.w; })), y1 = Math.max.apply(null, children.map(function (c) { return c.y + c.h; }));
      return SW.model.newElement('group', { x: x0, y: y0, w: x1 - x0, h: y1 - y0, children: children });
    }, 'Convert SmartArt to shapes');
  }
  function convertToText() {
    replaceElement(current().id, function (old, g) {
      var paras = S.flatten(old.smartart.nodes).map(function (e) {
        return { runs: e.node.text ? [{ t: e.node.text }] : [], lvl: Math.min(8, e.depth), bullet: { type: 'char', char: '•' }, marL: 27 + e.depth * 36, indent: -27 };
      });
      var box = SW.model.newElement('textbox', { x: g.x, y: g.y, w: g.w, h: g.h });
      box.text = { anchor: 't', wrap: true, autofit: 'none', paras: paras };
      return box;
    }, 'Convert SmartArt to text');
  }

  /* ------------------------------------------------------------------ commands + ribbon */
  function register() {
    SW.cmd.register('insert.smartart', {
      label: 'SmartArt', icon: 'obj-smartart',
      run: function (a) {
        var layout = typeof a === 'string' ? a : a && a.layout;
        if (layout) return insert(layout);
        chooser();
      }
    });
    reg('smartart.addShape', 'Add Shape', function () { runOp('addAfter', 'Add SmartArt shape'); });
    reg('smartart.addBullet', 'Add Bullet', function () { runOp('addChild', 'Add SmartArt bullet'); });
    reg('smartart.removeShape', 'Remove Shape', function () { runOp('remove', 'Remove SmartArt shape'); });
    reg('smartart.promote', 'Promote', function () { runOp('promote', 'Promote'); });
    reg('smartart.demote', 'Demote', function () { runOp('demote', 'Demote'); });
    reg('smartart.moveUp', 'Move Up', function () { runOp('moveUp', 'Move up'); });
    reg('smartart.moveDown', 'Move Down', function () { runOp('moveDown', 'Move down'); });
    reg('smartart.reverse', 'Right to Left', function () { runOp('reverse', 'Reverse SmartArt'); });
    reg('smartart.textPane', 'Text Pane', function (open) {
      if (open) SW.ui.pane.show('smartartText'); else SW.ui.pane.toggle('smartartText');
    });
    reg('smartart.edit', 'Edit SmartArt Text', function () { SW.ui.pane.show('smartartText'); });
    reg('smartart.layout', 'Change Layout', function (id) { change('SmartArt layout', function (sa) { sa.layout = id; }); });
    reg('smartart.colors', 'Change Colors', function (id) { change('SmartArt colors', function (sa) { sa.colors = id; delete sa.fill; }); });
    reg('smartart.style', 'SmartArt Style', function (id) { change('SmartArt style', function (sa) { sa.style = id; }); });
    reg('smartart.fill', 'Shape Fill', function (color) { change('SmartArt fill', function (sa) { if (color) sa.fill = color; else delete sa.fill; }); });
    reg('smartart.textColor', 'Text Fill', function (color) { change('SmartArt text color', function (sa) { if (color) sa.textColor = color; else delete sa.textColor; }); });
    reg('smartart.reset', 'Reset Graphic', function () { change('Reset SmartArt', function (sa) { sa.colors = 'accent1'; sa.style = 'simple'; delete sa.fill; delete sa.textColor; }); });
    reg('smartart.convertToShapes', 'Convert to Shapes', convertToShapes);
    reg('smartart.convertToText', 'Convert to Text', convertToText);
    SW.cmd.register('smartart.convert', { label: 'Convert to SmartArt', isEnabled: function () { return !!convertible(); }, run: function (layout) { convertToSmartArt(typeof layout === 'string' ? layout : null); } });

    SW.icons.register('obj-smartart', '<path d="M2 8h6v8H2zM16 8h6v8h-6zM9 12h6M12.5 9.5L15 12l-2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.5"/>');
    SW.icons.register('obj-add', '<path d="M12 4v16M4 12h16" fill="none" stroke="currentColor" stroke-width="2"/>');
    SW.icons.register('obj-up', '<path d="M12 20V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="1.8"/>');
    SW.icons.register('obj-down', '<path d="M12 4v15M6 13l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8"/>');
    SW.icons.register('obj-promote', '<path d="M20 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.8"/>');
    SW.icons.register('obj-demote', '<path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8"/>');
    SW.icons.register('obj-textpane', '<path d="M3 4h18v16H3zM7 9h10M7 13h10M7 17h6" fill="none" stroke="currentColor" stroke-width="1.5"/>');

    var R = SW.ribbon;
    R.addGroup('insert', { id: 'insert-illustrations', label: 'Illustrations', order: 45, controls: [
      { type: 'button', id: 'ins-smartart', label: 'SmartArt', cmd: 'insert.smartart', icon: 'obj-smartart', size: 'large', order: 20 }
    ] });
    function small(label, cmd, icon) { return { type: 'button', id: 'sa-' + cmd, label: label, cmd: cmd, icon: icon, size: 'small' }; }
    R.addGroup('smartartdesign', { id: 'sad-create', label: 'Create Graphic', order: 10, controls: [
      small('Add Shape', 'smartart.addShape', 'obj-add'), small('Add Bullet', 'smartart.addBullet', 'obj-add'), small('Text Pane', 'smartart.textPane', 'obj-textpane'),
      small('Promote', 'smartart.promote', 'obj-promote'), small('Demote', 'smartart.demote', 'obj-demote'), small('Remove Shape', 'smartart.removeShape', 'obj-reset'),
      small('Move Up', 'smartart.moveUp', 'obj-up'), small('Move Down', 'smartart.moveDown', 'obj-down'), small('Right to Left', 'smartart.reverse', 'obj-chart-switch')
    ] });
    R.addGroup('smartartdesign', { id: 'sad-layouts', label: 'Layouts', order: 20, controls: [
      { type: 'gallery', title: 'Layouts', columns: 4, rows: 1, itemW: 74, itemH: 50, items: function () {
        var el = current(), theme = SW.model.currentTheme();
        return S.layouts.map(function (l) {
          return { id: l.id, label: l.name, cmd: 'smartart.layout', args: l.id, active: !!el && S.layout(el.smartart.layout).id === l.id, node: function () { return framed(l.id, 66, 42, theme); } };
        });
      } }
    ] });
    R.addGroup('smartartdesign', { id: 'sad-styles', label: 'SmartArt Styles', order: 30, controls: [
      { type: 'menu', id: 'sa-colors', label: 'Change Colors', icon: 'obj-palette', size: 'large', menu: S.colors.map(function (c) { return { label: c.name, cmd: 'smartart.colors', args: c.id }; }) },
      { type: 'gallery', title: 'SmartArt Styles', columns: 5, rows: 1, itemW: 62, itemH: 46, items: function () {
        var el = current(), theme = SW.model.currentTheme();
        return S.styles.map(function (s) {
          return { id: s.id, label: s.name, cmd: 'smartart.style', args: s.id, active: !!el && el.smartart.style === s.id, node: function () {
            var model = S.create('basic-process');
            model.style = s.id; model.colors = (el && el.smartart.colors) || 'accent1';
            var d = U.el('div', { class: 'sw-sa-thumb', style: { width: '54px', height: '36px' } });
            d.appendChild(S.render({ w: 54, h: 36, smartart: model }, { theme: theme, mode: 'view' }));
            return d;
          } };
        });
      } }
    ] });
    R.addGroup('smartartdesign', { id: 'sad-reset', label: 'Reset', order: 40, controls: [
      { type: 'button', id: 'sa-reset', label: 'Reset Graphic', cmd: 'smartart.reset', icon: 'obj-reset', size: 'large' },
      { type: 'menu', id: 'sa-convert', label: 'Convert', icon: 'obj-smartart', size: 'large', menu: [{ label: 'Convert to Shapes', cmd: 'smartart.convertToShapes' }, { label: 'Convert to Text', cmd: 'smartart.convertToText' }] }
    ] });
    R.addGroup('smartartformat', { id: 'saf-styles', label: 'Shape Styles', order: 10, controls: [
      { type: 'color', id: 'sa-fill', label: 'Shape Fill', icon: 'obj-shading', cmd: 'smartart.fill', automatic: true, size: 'small', get: function () { var e = current(); return (e && e.smartart.fill) || { scheme: 'accent1' }; } },
      { type: 'color', id: 'sa-textcolor', label: 'Text Fill', icon: 'obj-palette', cmd: 'smartart.textColor', automatic: true, size: 'small', get: function () { var e = current(); return (e && e.smartart.textColor) || { scheme: 'lt1' }; } }
    ] });
    R.addGroup('smartartformat', { id: 'saf-size', label: 'Size', order: 90, controls: [
      { type: 'col', controls: [['Height', 'h', 'size.height'], ['Width', 'w', 'size.width']].map(function (v) {
        return { type: 'number', label: v[0], unit: 'px', min: 40, max: 5376, step: 1, cmd: v[2], get: function () { var e = current(); return e ? U.round(e[v[1]]) : 0; } };
      }) }
    ] });

    registerPane();
    SW.editor.registerDoubleClick('smartart', onDouble);
    SW.editor.registerContextMenu('smartart', function () {
      return [{ separator: true }, { label: 'Add Shape', cmd: 'smartart.addShape' }, { label: 'Show Text Pane', cmd: 'smartart.edit' },
        { label: 'Convert to Shapes', cmd: 'smartart.convertToShapes' }, { label: 'Convert to Text', cmd: 'smartart.convertToText' }];
    });
  }

  SW.onReady(register, 70);
})();
