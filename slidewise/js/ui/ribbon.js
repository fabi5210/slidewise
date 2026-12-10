/* js/ui/ribbon.js — OWNER: UI agent. Ribbon framework (SPEC §7): tabs, groups, controls, contextual tabs, collapse, overflow.
   Classic script (no modules). Attach to window.SW. See /SPEC.md.

   SW.ribbon.addTab({id,label,order,contextual?:{label,color,when},onShow,panelClass})
   SW.ribbon.addGroup(tabId, {id,label,order,launcher,controls,when})   — re-adding an existing group id MERGES its controls
        (controls sorted by `order`, default 50; a control with the same id replaces the old one). Callable any time.
   SW.ribbon.addControl(tabId, groupId, control)  — append one control to a group (creates the group if needed)
   SW.ribbon.showTab(id) / activeTab() / refresh() / collapse(bool) / isCollapsed() / tabs() / groups(tabId)
*/
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  var stub = SW.ribbon && SW.ribbon._stub ? SW.ribbon : null;
  var tabs = {}, groups = {};          // groups[tabId] = [groupDef]
  var active = 'home', collapsed = false, popupOpen = false, built = false;
  var root = null, tabsRow = null, panel = null, updaters = [], lastVisibleCtx = {};

  function fn(v) { return typeof v === 'function' ? v() : v; }
  function safe(f, d) { try { return f(); } catch (e) { console.error('[ribbon]', e); return d; } }
  function ic(name, size) { return SW.icons.resolve(name, size); }
  function hasCmd(c) { return !c || SW.cmd.has(c); }

  var Rb = SW.ribbon = {
    addTab: function (def) {
      if (!def || !def.id) return;
      tabs[def.id] = Object.assign(tabs[def.id] || {}, def);
      groups[def.id] = groups[def.id] || [];
      schedule(true);
    },
    addGroup: function (tabId, def) {
      if (!def) return;
      if (!def.id) def.id = 'g' + U.uid('');
      var list = groups[tabId] = groups[tabId] || [];
      var ex = list.filter(function (g) { return g.id === def.id; })[0];
      if (ex) {
        ['label', 'launcher', 'when', 'icon'].forEach(function (k) { if (def[k] !== undefined && (ex[k] === undefined || k !== 'label')) ex[k] = def[k]; });
        if (def.order != null && ex.order == null) ex.order = def.order;
        (def.controls || []).forEach(function (c) { mergeControl(ex, c); });
      } else {
        var g = Object.assign({}, def, { controls: [] });
        g._seq = list.length;
        (def.controls || []).forEach(function (c) { mergeControl(g, c); });
        list.push(g);
      }
      schedule(true);
    },
    addControl: function (tabId, groupId, ctl) { Rb.addGroup(tabId, { id: groupId, controls: [ctl] }); },
    removeGroup: function (tabId, groupId) { groups[tabId] = (groups[tabId] || []).filter(function (g) { return g.id !== groupId; }); schedule(true); },
    showTab: function (id) {
      if (id === 'file') { openBackstage(); return; }
      if (!tabs[id]) return;
      active = id; popupOpen = collapsed; schedule(true);
      if (tabs[id].onShow) safe(function () { tabs[id].onShow(); });
      SW.bus.emit('ribbon:tab', { id: id });
    },
    hideTab: function (id) { if (active === id) active = 'home'; schedule(true); },
    activeTab: function () { return active; },
    refresh: function () { scheduleRefresh(); },
    collapse: function (v) { collapsed = v == null ? !collapsed : !!v; popupOpen = false; SW.settings.set('ribbonCollapsed', collapsed); schedule(true); },
    isCollapsed: function () { return collapsed; },
    tabs: function () { return sortedTabs(); },
    groups: function (tabId) { return (groups[tabId] || []).slice(); },
    rebuild: function () { schedule(true); }
  };

  function mergeControl(g, c) {
    if (!c) return;
    if (c.order == null) c.order = 50;
    c._seq = g.controls.length + (g._mseq = (g._mseq || 0) + 1) * 0.0001;
    if (c.id) { var i = -1; g.controls.forEach(function (x, k) { if (x.id === c.id) i = k; }); if (i >= 0) { c._seq = g.controls[i]._seq; g.controls[i] = c; return; } }
    g.controls.push(c);
  }
  function sortCtls(list) { return list.slice().sort(function (a, b) { return (a.order - b.order) || (a._seq - b._seq); }); }
  function sortedTabs() { return Object.keys(tabs).map(function (k) { return tabs[k]; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); }
  function tabVisible(t) { if (!t.contextual) return true; return !!safe(function () { return t.contextual.when(); }, false); }
  function openBackstage() { if (SW.backstage && SW.backstage.open) SW.backstage.open(); }

  /* ------------------------------------------------------------------ fixed tabs */
  [['file', 'File', 0], ['home', 'Home', 10], ['insert', 'Insert', 20], ['draw', 'Draw', 30], ['design', 'Design', 40], ['transitions', 'Transitions', 50],
    ['animations', 'Animations', 60], ['slideshow', 'Slide Show', 70], ['review', 'Review', 80], ['view', 'View', 90], ['help', 'Help', 100]
  ].forEach(function (t) { Rb.addTab({ id: t[0], label: t[1], order: t[2] }); });
  function selTypes() { var s = SW.store && SW.store.state.deck ? SW.store.selectedElements() : []; return s; }
  function selHas(pred) { var s = selTypes(); return s.length > 0 && s.some(pred); }
  function isShapeLike(e) { return e.type === 'shape' || e.type === 'group' || e.type === 'ink' || (e.type === 'image' && false); }
  var CTX = [
    ['shapeformat', 'Shape Format', 'Shape Format', '#c43e1c', 200, function () { return selHas(function (e) { return e.type === 'shape' || e.type === 'group' || e.type === 'ink'; }); }],
    ['pictureformat', 'Picture Format', 'Picture Format', '#c43e1c', 210, function () { return selHas(function (e) { return e.type === 'image'; }); }],
    ['graphicsformat', 'Graphics Format', 'Graphics Format', '#c43e1c', 215, function () { return selHas(function (e) { return e.type === 'icon'; }); }],
    ['tabledesign', 'Table Design', 'Table Design', '#c43e1c', 220, function () { return selHas(function (e) { return e.type === 'table'; }); }],
    ['tablelayout', 'Layout', 'Table Layout', '#c43e1c', 221, function () { return selHas(function (e) { return e.type === 'table'; }); }],
    ['chartdesign', 'Chart Design', 'Chart Design', '#c43e1c', 230, function () { return selHas(function (e) { return e.type === 'chart'; }); }],
    ['chartformat', 'Format', 'Chart Format', '#c43e1c', 231, function () { return selHas(function (e) { return e.type === 'chart'; }); }],
    ['smartartdesign', 'SmartArt Design', 'SmartArt Design', '#c43e1c', 240, function () { return selHas(function (e) { return e.type === 'smartart'; }); }],
    ['smartartformat', 'Format', 'SmartArt Format', '#c43e1c', 241, function () { return selHas(function (e) { return e.type === 'smartart'; }); }],
    ['mediaformat', 'Video Format', 'Video Format', '#c43e1c', 250, function () { return selHas(function (e) { return e.type === 'video'; }); }],
    ['playback', 'Playback', 'Playback', '#c43e1c', 251, function () { return selHas(function (e) { return e.type === 'video' || e.type === 'audio'; }); }],
    ['equation', 'Equation', 'Equation', '#c43e1c', 260, function () { return selHas(function (e) { return e.type === 'equation'; }); }],
    ['inkformat', 'Ink Format', 'Ink Format', '#c43e1c', 265, function () { return false; }],
    ['slidemaster', 'Slide Master', 'Slide Master', '#c43e1c', 5, function () { return SW.store && SW.store.state.editing && SW.store.state.editing.kind !== 'slide'; }]
  ];
  void isShapeLike;
  CTX.forEach(function (c) { Rb.addTab({ id: c[0], label: c[1], order: c[4], contextual: { label: c[2], color: c[3], when: c[5] } }); });

  /* ------------------------------------------------------------------ build */
  var buildPending = false, refreshPending = false;
  function schedule(full) {
    if (!built) return;
    if (full) { if (buildPending) return; buildPending = true; requestAnimationFrame(function () { buildPending = false; render(); }); }
    else scheduleRefresh();
  }
  function scheduleRefresh() {
    if (!built || refreshPending) return; refreshPending = true;
    requestAnimationFrame(function () { refreshPending = false; refreshAll(); });
  }

  function render() {
    if (!root) return;
    renderTabs();
    renderPanel();
  }
  function ctxSignature() { return sortedTabs().filter(tabVisible).map(function (t) { return t.id; }).join(','); }

  function renderTabs() {
    tabsRow.textContent = '';
    var list = sortedTabs(), vis = list.filter(tabVisible);
    if (!tabs[active] || !tabVisible(tabs[active])) active = 'home';
    var ctxBand = null, ctxColor = null;
    vis.forEach(function (t) {
      var b = el('button', { type: 'button', class: 'sw-tab-btn' + (t.id === active && (!collapsed || popupOpen) ? ' active' : '') + (t.id === 'file' ? ' sw-tab-file' : '') + (t.contextual ? ' ctx' : ''), role: 'tab', 'aria-selected': t.id === active ? 'true' : 'false', 'data-tab': t.id, text: t.label });
      b.addEventListener('click', function () {
        if (t.id === 'file') { openBackstage(); return; }
        if (collapsed) { if (active === t.id && popupOpen) { popupOpen = false; } else { active = t.id; popupOpen = true; } render(); if (tabs[t.id].onShow) safe(function () { tabs[t.id].onShow(); }); return; }
        Rb.showTab(t.id);
      });
      b.addEventListener('dblclick', function () { if (t.id !== 'file') Rb.collapse(); });
      if (t.contextual) {
        if (!ctxBand || ctxColor !== t.contextual.label.split(' ')[0]) {
          ctxBand = el('div', { class: 'sw-ctx-band' }); ctxColor = t.contextual.label.split(' ')[0];
          tabsRow.appendChild(ctxBand);
        }
        b.style.setProperty('--ctx', t.contextual.color || 'var(--sw-accent)');
        b.title = t.contextual.label;
        ctxBand.appendChild(b);
      } else { ctxBand = null; tabsRow.appendChild(b); }
    });
    tabsRow.appendChild(el('span', { class: 'sw-spacer' }));
    // right side actions (only when the command exists)
    var right = el('div', { class: 'sw-tabs-right' });
    [['comment.pane', 'Comments', 'comment'], ['show.start', 'Present', 'present']].forEach(function (a) {
      var id = SW.cmd.has(a[0]) ? a[0] : (a[0] === 'comment.pane' && SW.cmd.has('comment.togglePane') ? 'comment.togglePane' : null);
      if (!id) return;
      right.appendChild(el('button', { type: 'button', class: 'sw-tabs-act' + (a[1] === 'Present' ? ' primary' : ''), title: a[1], onclick: function () { SW.cmd.run(id); } }, [ic(a[2], 16), el('span', { text: a[1] })]));
    });
    right.appendChild(el('button', { type: 'button', class: 'sw-tabs-act icon', title: collapsed ? 'Pin the ribbon (Ctrl+F1)' : 'Collapse the ribbon (Ctrl+F1)', 'aria-label': 'Toggle ribbon', onclick: function () { Rb.collapse(); } }, [ic(collapsed ? 'chevron-down' : 'chevron-up', 14)]));
    tabsRow.appendChild(right);
    lastVisibleCtx.sig = ctxSignature();
  }

  function renderPanel() {
    updaters = [];
    panel.textContent = '';
    root.classList.toggle('collapsed', collapsed);
    root.classList.toggle('popup', collapsed && popupOpen);
    if (collapsed && !popupOpen) { panel.hidden = true; return; }
    panel.hidden = false;
    var t = tabs[active]; if (!t) return;
    panel.setAttribute('data-tab', active);
    var list = (groups[active] || []).slice().sort(function (a, b) { return ((a.order == null ? 50 : a.order) - (b.order == null ? 50 : b.order)) || (a._seq - b._seq); });
    var gNodes = [];
    list.forEach(function (g) {
      if (g.when && !safe(function () { return g.when(); }, true)) return;
      var n = renderGroup(g);
      if (n) { panel.appendChild(n); gNodes.push({ g: g, node: n }); }
    });
    if (!gNodes.length) panel.appendChild(el('div', { class: 'sw-rb-empty', text: 'No commands on this tab yet.' }));
    refreshAll();
    fitGroups(gNodes);
  }

  /* collapse groups from the right into dropdown buttons when the panel overflows */
  function fitGroups(gNodes) {
    if (!gNodes.length) return;
    var i = gNodes.length - 1, guard = 0;
    while (panel.scrollWidth > panel.clientWidth + 1 && i >= 0 && guard++ < 60) {
      var it = gNodes[i];
      if (!it.collapsedNode) {
        var cn = collapsedGroup(it.g, it.node);
        it.node.replaceWith(cn); it.collapsedNode = cn;
      }
      i--;
    }
  }
  function collapsedGroup(g, fullNode) {
    var first = g.controls.filter(function (c) { return c.icon; })[0];
    var b = el('button', { type: 'button', class: 'sw-rb-btn large sw-rb-collapsed', title: g.label }, [ic(g.icon || (first && first.icon) || 'more', 32), el('span', { class: 'sw-rb-lbl' }, [g.label || '', ic('chevron-down', 10)])]);
    var wrap = el('div', { class: 'sw-rb-group collapsed', 'data-group': g.id }, [el('div', { class: 'sw-rb-gbody' }, [b]), el('div', { class: 'sw-rb-glabel' }, [el('span', { text: g.label || '' })])]);
    b.addEventListener('click', function () {
      SW.ui.menu(b, [{ custom: function (box) { box.classList.add('sw-rb-popgroup'); fullNode.classList.add('in-popup'); box.appendChild(fullNode); refreshAll(); } }], { className: 'sw-rb-popmenu' });
    });
    return wrap;
  }

  function renderGroup(g) {
    var body = el('div', { class: 'sw-rb-gbody' });
    var ctls = sortCtls(g.controls), smallRun = [];
    function flushSmall() {
      if (!smallRun.length) return;
      for (var i = 0; i < smallRun.length; i += 3) {
        var col = el('div', { class: 'sw-rb-col' });
        smallRun.slice(i, i + 3).forEach(function (c) { var n = renderControl(c, 'small'); if (n) col.appendChild(n); });
        body.appendChild(col);
      }
      smallRun = [];
    }
    ctls.forEach(function (c) {
      var sz = c.size || (c.type === 'gallery' || c.type === 'row' || c.type === 'col' || c.type === 'sep' || c.type === 'custom' ? null : 'large');
      if ((sz === 'small' || sz === 'icon') && c.type !== 'row' && c.type !== 'col') { smallRun.push(c); return; }
      flushSmall();
      var n = renderControl(c, sz); if (n) body.appendChild(n);
    });
    flushSmall();
    if (!body.children.length) return null;
    var label = el('div', { class: 'sw-rb-glabel' }, [el('span', { text: g.label || '' })]);
    if (g.launcher) {
      var lb = el('button', { type: 'button', class: 'sw-rb-launcher', title: (g.label || '') + ' settings', 'aria-label': (g.label || '') + ' settings' }, [ic('launcher', 10)]);
      lb.addEventListener('click', function () { if (typeof g.launcher === 'function') safe(g.launcher); else SW.cmd.run(g.launcher); });
      label.appendChild(lb);
      updaters.push(function () { lb.hidden = typeof g.launcher === 'string' && !SW.cmd.has(g.launcher); });
    }
    return el('div', { class: 'sw-rb-group', 'data-group': g.id, role: 'group', 'aria-label': g.label || '' }, [body, label]);
  }

  /* ------------------------------------------------------------------ controls */
  function tipOf(c) {
    var t = c.tooltip || c.label || '', sc = c.cmd && SW.cmd.shortcutLabel ? SW.cmd.shortcutLabel(c.cmd) : '';
    if (sc && t.indexOf('(') < 0) t += ' (' + sc + ')';
    var d = c.desc || (c.cmd && SW.cmd.get(c.cmd) && SW.cmd.get(c.cmd).desc) || '';
    return d ? t + '\n' + d : t;
  }
  function stdState(c, node, extra) {
    updaters.push(function () {
      var vis = c.visible ? !!safe(function () { return c.visible(); }, true) : true;
      if (c.cmd && c.type !== 'menu' && !SW.cmd.has(c.cmd)) vis = false;
      node.hidden = !vis;
      if (!vis) return;
      var dis = c.disabled ? !!safe(function () { return c.disabled(); }, false) : false;
      if (!dis && c.cmd && c.type !== 'menu' && c.type !== 'select' && c.type !== 'number' && c.type !== 'color' && !SW.cmd.isEnabled(c.cmd, fn(c.args))) dis = true;
      node.classList.toggle('disabled', dis);
      U.$$('button,input,select', node).forEach(function (b) { if (!b.classList.contains('sw-keep-enabled')) b.disabled = dis; });
      var act = c.active ? !!safe(function () { return c.active(); }, false) : (c.toggle && c.cmd ? SW.cmd.isActive(c.cmd, fn(c.args)) : false);
      node.classList.toggle('active', act);
      if (c.toggle || c.active) node.setAttribute('aria-pressed', act ? 'true' : 'false');
      if (extra) extra(dis);
    });
  }
  function labelNode(c, size, caret) {
    var lbl = fn(c.label);
    if (size === 'icon' || !lbl) return null;
    return el('span', { class: 'sw-rb-lbl' }, [lbl, caret ? ic('chevron-down', 10) : null]);
  }
  function iconNode(c, size) { return c.icon ? ic(fn(c.icon), size === 'large' ? 32 : 16) : (size === 'large' ? el('span', { class: 'sw-rb-noicon' }) : null); }
  function runCtl(c) { var a = fn(c.args); if (c.onClick) return safe(function () { c.onClick(a); }); if (c.cmd) SW.cmd.run(c.cmd, a); }
  function menuOf(c) { return function () { return fn(c.menu) || []; }; }
  function noSteal(n) { return SW.ui && SW.ui.noFocusSteal ? SW.ui.noFocusSteal(n) : n; }

  function renderControl(c, size) {
    var n = safe(function () { return (R[c.type] || R.button)(c, size || c.size || 'large'); }, null);
    if (n && c.width) n.style.width = typeof c.width === 'number' ? c.width + 'px' : c.width;
    if (n && c.id) n.setAttribute('data-ctl', c.id);
    return n;
  }
  var R = {};
  R.button = function (c, size) {
    var b = noSteal(el('button', { type: 'button', class: 'sw-rb-btn ' + size, title: tipOf(c), 'aria-label': fn(c.label) || c.tooltip || null }, [iconNode(c, size), labelNode(c, size)]));
    b.addEventListener('click', function () { runCtl(c); });
    stdState(c, b);
    return b;
  };
  R.split = function (c, size) {
    var main = el('button', { type: 'button', class: 'sw-rb-split-main', title: tipOf(c), 'aria-label': fn(c.label) || null }, [iconNode(c, size), size === 'large' ? null : labelNode(c, size)]);
    var arrow = el('button', { type: 'button', class: 'sw-rb-split-arrow', title: (fn(c.label) || '') + ' options', 'aria-label': (fn(c.label) || '') + ' options', 'aria-haspopup': 'menu' }, size === 'large' ? [labelNode(c, size, true) || ic('chevron-down', 10)] : [ic('chevron-down', 10)]);
    var w = noSteal(el('div', { class: 'sw-rb-split ' + size }, [main, arrow]));
    main.addEventListener('click', function () { runCtl(c); });
    arrow.addEventListener('click', function () { SW.ui.menu(arrow.closest('.sw-rb-split'), menuOf(c), { minWidth: 160 }); });
    stdState(c, w, function () { arrow.disabled = false; arrow.classList.add('sw-keep-enabled'); });
    return w;
  };
  R.menu = function (c, size) {
    var b = noSteal(el('button', { type: 'button', class: 'sw-rb-btn sw-rb-menu ' + size, title: tipOf(c), 'aria-haspopup': 'menu', 'aria-label': fn(c.label) || null }, [iconNode(c, size), size === 'icon' ? ic('chevron-down', 8) : labelNode(c, size, true)]));
    b.addEventListener('click', function () { SW.ui.menu(b, menuOf(c), { minWidth: c.menuWidth || 160 }); });
    stdState(c, b);
    return b;
  };
  R.sep = function () { return el('div', { class: 'sw-rb-sep' }); };
  R.row = function (c) {
    var r = el('div', { class: 'sw-rb-row' });
    sortCtls((c.controls || []).map(function (x) { if (x.order == null) x.order = 50; if (x._seq == null) x._seq = 0; return x; })).forEach(function (x) { var n = renderControl(x, x.size || (x.type === 'select' || x.type === 'number' ? null : 'icon')); if (n) r.appendChild(n); });
    if (c.visible) updaters.push(function () { r.hidden = !safe(c.visible, true); });
    return r;
  };
  R.col = function (c) {
    var r = el('div', { class: 'sw-rb-col' });
    (c.controls || []).forEach(function (x) { var n = renderControl(x, x.type === 'row' ? null : (x.size || 'small')); if (n) r.appendChild(n); });
    if (c.visible) updaters.push(function () { r.hidden = !safe(c.visible, true); });
    return r;
  };
  R.custom = function (c) {
    var box = el('div', { class: 'sw-rb-custom' });
    var cleanup = safe(function () { return c.render(box); });
    void cleanup;
    if (c.visible) updaters.push(function () { box.hidden = !safe(c.visible, true); });
    return box;
  };
  R.check = function (c) {
    var inp = el('input', { type: 'checkbox' });
    var l = noSteal(el('label', { class: 'sw-rb-check', title: tipOf(c) }, [inp, el('span', { text: fn(c.label) || '' })]));
    inp.addEventListener('change', function () { if (c.cmd) SW.cmd.run(c.cmd, inp.checked); else if (c.onChange) c.onChange(inp.checked); });
    stdState(c, l, function () { var v = c.get ? safe(c.get, false) : (c.cmd ? SW.cmd.isActive(c.cmd) : false); inp.checked = !!v; });
    return l;
  };
  R.color = function (c, size) {
    var bar = el('span', { class: 'sw-rb-colorbar' });
    var main = el('button', { type: 'button', class: 'sw-rb-split-main', title: tipOf(c), 'aria-label': fn(c.label) || null }, [el('span', { class: 'sw-rb-coloric' }, [ic(fn(c.icon) || 'font-color', size === 'large' ? 32 : 16), bar]), size === 'small' ? labelNode(c, size) : null]);
    var arrow = el('button', { type: 'button', class: 'sw-rb-split-arrow', title: (fn(c.label) || 'Color') + ' options', 'aria-haspopup': 'menu' }, [size === 'large' ? labelNode(c, size, true) : ic('chevron-down', 10)]);
    var w = noSteal(el('div', { class: 'sw-rb-split sw-rb-color ' + (size === 'large' ? 'large' : size === 'small' ? 'small' : 'icon') }, [main, arrow]));
    var last = null;
    function cur() { var v = c.get ? safe(c.get, null) : null; return v === undefined ? last : v; }
    main.addEventListener('click', function () { var v = cur(); SW.cmd.run(c.cmd, v == null ? null : U.clone(v)); });
    arrow.addEventListener('click', function () {
      SW.ui.colorPicker({ anchor: w, value: cur(), automatic: c.automatic, none: c.none, more: c.more !== false, recent: c.recent !== false, extra: fn(c.extra),
        onPick: function (v) { last = v; if (c.set) c.set(v); SW.cmd.run(c.cmd, v); scheduleRefresh(); } });
    });
    stdState(c, w, function () {
      var v = cur(); bar.style.background = v == null ? 'transparent' : SW.color.css(v, SW.model.currentTheme()); bar.classList.toggle('none', v == null);
    });
    return w;
  };
  R.select = function (c) {
    var inp = el('input', { type: 'text', class: 'sw-rb-sel-inp', spellcheck: 'false', 'aria-label': fn(c.label) || c.tooltip || c.id || 'value', readonly: c.editable === false ? true : null });
    var arrow = el('button', { type: 'button', class: 'sw-rb-sel-arrow', tabindex: '-1', 'aria-label': 'Open list' }, [ic('chevron-down', 10)]);
    var box = el('div', { class: 'sw-rb-select', title: tipOf(c) }, [inp, arrow]);
    box.style.width = (c.width || 110) + 'px';
    function opts() { return (fn(c.options) || []).map(function (o) { return typeof o === 'object' ? o : { v: o, l: String(o) }; }); }
    function display(v) { var o = opts().filter(function (x) { return String(x.v) === String(v); })[0]; return o ? (o.l != null ? o.l : String(o.v)) : (v == null ? '' : String(v)); }
    function commit(raw) {
      var o = opts().filter(function (x) { return String(x.l).toLowerCase() === String(raw).toLowerCase() || String(x.v) === String(raw); })[0];
      var v = o ? o.v : raw;
      if (!o && c.editable === false) { refresh(); return; }
      if (!o && c.numeric) { v = parseFloat(String(raw).replace(',', '.')); if (isNaN(v)) { refresh(); return; } }
      if (c.cmd) SW.cmd.run(c.cmd, v); else if (c.onChange) c.onChange(v);
      scheduleRefresh();
    }
    function open() {
      var cv = c.get ? safe(c.get) : null;
      var items = opts().map(function (o) {
        return { label: o.l != null ? o.l : String(o.v), checked: String(o.v) === String(cv), onClick: function () { commit(o.v); },
          className: c.fontPreview ? 'sw-font-item' : null, header: o.header };
      });
      var m = SW.ui.menu(box, items, { minWidth: Math.max(box.offsetWidth, c.menuWidth || 0), maxHeight: 420, className: c.fontPreview ? 'sw-font-menu' : '' });
      if (m && c.fontPreview) U.$$('.sw-mi-label', m.el).forEach(function (n) { n.style.fontFamily = SW.model.cssFont(n.textContent); });
      if (m) { var s = m.el.querySelector('.sw-mi.checked'); if (s) s.scrollIntoView({ block: 'center' }); }
    }
    arrow.addEventListener('mousedown', function (e) { e.preventDefault(); });
    arrow.addEventListener('click', open);
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); commit(inp.value); returnFocus(); }
      else if (e.key === 'Escape') { refresh(); returnFocus(); }
      else if (e.key === 'ArrowDown' && e.altKey) { e.preventDefault(); open(); }
      e.stopPropagation();
    });
    inp.addEventListener('focus', function () { setTimeout(function () { inp.select(); }, 0); });
    if (c.editable === false) inp.addEventListener('click', open);
    function refresh() {
      if (document.activeElement === inp) return;
      var v = c.get ? safe(c.get) : null;
      inp.value = v == null ? '' : display(v);
      if (c.fontPreview) inp.style.fontFamily = v ? SW.model.cssFont(String(v)) : '';
    }
    stdState(c, box, function () { refresh(); });
    return box;
  };
  function returnFocus() { try { document.activeElement && document.activeElement.blur(); } catch (e) { /* ignore */ } if (SW.text && SW.text.restoreFocus) SW.text.restoreFocus(); }
  R.number = function (c) {
    var inp = el('input', { type: 'text', class: 'sw-rb-num-inp', spellcheck: 'false', inputmode: 'decimal', 'aria-label': fn(c.label) || c.tooltip || 'value' });
    var up = el('button', { type: 'button', class: 'sw-rb-num-b', tabindex: '-1', 'aria-label': 'Increase' }, [ic('chevron-up', 8)]);
    var dn = el('button', { type: 'button', class: 'sw-rb-num-b', tabindex: '-1', 'aria-label': 'Decrease' }, [ic('chevron-down', 8)]);
    var lbl = c.label && c.showLabel !== false ? el('span', { class: 'sw-rb-num-lbl' }, [c.icon ? ic(c.icon, 16) : null, el('span', { text: fn(c.label) })]) : null;
    var box = noSteal(el('div', { class: 'sw-rb-number', title: tipOf(c) }, [lbl, el('div', { class: 'sw-rb-num-box' }, [inp, el('div', { class: 'sw-rb-num-bs' }, [up, dn])])]));
    if (c.width) inp.style.width = c.width + 'px';
    var unit = c.unit || '';
    function fmt(v) { if (v == null || v === '' || (typeof v === 'number' && isNaN(v))) return ''; var d = c.decimals != null ? c.decimals : 2; return U.round(v, d) + (unit ? (unit === '"' || unit === '%' || unit === '°' ? unit : ' ' + unit) : ''); }
    function get() { var v = c.get ? safe(c.get) : null; return v; }
    function set(v) { if (c.min != null) v = Math.max(c.min, v); if (c.max != null) v = Math.min(c.max, v); SW.cmd.run(c.cmd, v); scheduleRefresh(); }
    function parse(s) { if (c.parse) return c.parse(s); var m = /-?\d*\.?\d+/.exec(String(s)); return m ? parseFloat(m[0]) : NaN; }
    up.addEventListener('click', function () { var v = get(); set(U.round((v == null ? 0 : +v) + (c.step || 1), 4)); });
    dn.addEventListener('click', function () { var v = get(); set(U.round((v == null ? 0 : +v) - (c.step || 1), 4)); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); var v = parse(inp.value); if (!isNaN(v)) set(v); inp.blur(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); up.click(); } else if (e.key === 'ArrowDown') { e.preventDefault(); dn.click(); }
      else if (e.key === 'Escape') inp.blur();
      e.stopPropagation();
    });
    inp.addEventListener('change', function () { var v = parse(inp.value); if (!isNaN(v)) set(v); });
    stdState(c, box, function () { if (document.activeElement !== inp) { var v = get(); inp.value = c.format ? c.format(v) : fmt(v); } });
    return box;
  };
  R.gallery = function (c) {
    var rows = c.rows || 1, iw = c.itemW || 48, ih = c.itemH || 48, colsVis = c.columns || 6;
    var view = el('div', { class: 'sw-rb-gal-view', style: { gridTemplateColumns: 'repeat(' + colsVis + ', ' + iw + 'px)', gridAutoRows: ih + 'px', height: (ih * rows + 2 * (rows - 1) + 4) + 'px' } });
    var bUp = el('button', { type: 'button', class: 'sw-rb-gal-b', 'aria-label': 'Previous row' }, [ic('chevron-up', 10)]);
    var bDn = el('button', { type: 'button', class: 'sw-rb-gal-b', 'aria-label': 'Next row' }, [ic('chevron-down', 10)]);
    var bMore = el('button', { type: 'button', class: 'sw-rb-gal-b more', title: 'More', 'aria-label': 'More' }, [ic('more-gallery', 10)]);
    var w = noSteal(el('div', { class: 'sw-rb-gallery' + (c.size === 'large' ? ' with-label' : ''), title: c.title || '' }, [view, el('div', { class: 'sw-rb-gal-bs' }, [bUp, bDn, bMore])]));
    var offset = 0, total = 0;
    function items() { return (safe(function () { return fn(c.items); }, []) || []).filter(function (x) { return x && !x.header; }); }
    function pick(it) {
      if (it.onClick) safe(function () { it.onClick(it); });
      else if (it.cmd) SW.cmd.run(it.cmd, it.args);
      else if (c.cmd) SW.cmd.run(c.cmd, it.args !== undefined ? it.args : it.id);
      scheduleRefresh();
    }
    function paint() {
      var list = items(); total = list.length;
      var per = colsVis * rows, maxOff = Math.max(0, Math.ceil(total / colsVis) - rows);
      offset = U.clamp(offset, 0, maxOff);
      view.textContent = '';
      list.slice(offset * colsVis, offset * colsVis + per).forEach(function (it) {
        var cell = SW.ui.galleryCell(it, iw, ih);
        cell.addEventListener('click', function () { pick(it); });
        if (c.onHover) { cell.addEventListener('mouseenter', function () { safe(function () { c.onHover(it); }); }); cell.addEventListener('mouseleave', function () { safe(function () { c.onHover(null); }); }); }
        view.appendChild(cell);
      });
      bUp.disabled = offset <= 0; bDn.disabled = offset >= maxOff;
    }
    bUp.addEventListener('click', function () { offset--; paint(); });
    bDn.addEventListener('click', function () { offset++; paint(); });
    bMore.addEventListener('click', function () {
      var all = safe(function () { return fn(c.items); }, []) || [];
      var mi = [{ gallery: { items: all, columns: c.menuColumns || Math.max(colsVis, Math.min(10, colsVis + 2)), itemW: iw, itemH: ih, title: c.title, onPick: function (it) { pick(it); } } }];
      var more = fn(c.more); if (more && more.length) mi = mi.concat([{ separator: true }], more);
      SW.ui.menu(w, mi, { className: 'sw-rb-galmenu', maxHeight: 520 });
    });
    stdState(c, w, function () { paint(); bMore.disabled = false; });
    return w;
  };

  var CTL_SEL = '.sw-rb-btn,.sw-rb-split,.sw-rb-select,.sw-rb-number,.sw-rb-gallery,.sw-rb-check,.sw-rb-custom';
  function refreshAll() {
    updaters.forEach(function (u) { safe(u); });
    if (!panel) return;
    U.$$('.sw-rb-group:not(.collapsed)', panel).forEach(function (g) {
      g.hidden = false;
      var any = U.$$(CTL_SEL, g).some(function (n) { var h = n.closest('[hidden]'); return !h || h === g; });
      g.hidden = !any;
    });
  }

  /* ------------------------------------------------------------------ events */
  function onContext() {
    if (!built) return;
    var sig = ctxSignature();
    if (sig !== lastVisibleCtx.sig) { schedule(true); return; }
    scheduleRefresh();
  }
  ['selection:change', 'deck:change', 'format:state', 'state:change', 'edit:target', 'slide:change', 'deck:loaded', 'view:change', 'settings:change'].forEach(function (ev) { SW.bus.on(ev, onContext); });

  SW.cmd.register('ui.ribbon.collapse', { label: 'Collapse the Ribbon', shortcut: 'Mod+F1', global: true, icon: 'collapse-ribbon', run: function () { Rb.collapse(); }, isActive: function () { return collapsed; } });

  SW.onReady(function () {
    root = document.getElementById('sw-ribbon'); if (!root) return;
    root.classList.add('sw-ribbon');
    tabsRow = el('div', { class: 'sw-tabs-row', role: 'tablist' });
    panel = el('div', { class: 'sw-rb-panel', role: 'toolbar' });
    root.appendChild(tabsRow); root.appendChild(panel);
    collapsed = !!SW.settings.get('ribbonCollapsed', false);
    // collapsed-mode popup closes when clicking elsewhere
    document.addEventListener('pointerdown', function (e) {
      if (!collapsed || !popupOpen) return;
      if (root.contains(e.target) || (e.target.closest && e.target.closest('.sw-menu,.sw-dlg'))) return;
      popupOpen = false; render();
    }, true);
    window.addEventListener('resize', U.debounce(function () { schedule(true); }, 120));
    built = true;
    // replay calls queued by the widgets.js stub
    if (stub) stub._queue.forEach(function (q) { safe(function () { Rb[q[0]].apply(null, q[1]); }); });
    render();
  }, 65);
  SW.onReady(function () { schedule(true); }, 95);   // after late registrations
  SW.bus.on('ready', function () { schedule(true); });
})();
(function () {
  var I = window.SW.icons;
  if (!I.has('launcher')) I.register('launcher', '<path d="M5 5h9M5 5v14M19 19H10M19 19V10M10 14l9 5" stroke-width="2"/>');
  if (!I.has('more-gallery')) I.register('more-gallery', '<path d="M5 6h14" stroke-width="2"/><path d="M7 11l5 6 5-6z" fill="currentColor" stroke="none"/>');
})();
