/* js/ui/widgets.js — OWNER: UI agent. SW.ui widgets: menu, contextMenu, dialog, colorPicker, gridPicker, toast, panes host
   Classic script (no modules). Attach to window.SW. See /SPEC.md.

   Loaded EARLY (right after store.js) so every other module may call these at load time:
     - SW.settings                (persisted prefs; get/set/all; bus 'settings:change')
     - SW.ribbon                  (queue stub until js/ui/ribbon.js loads and replays addTab/addGroup calls)
     - SW.ui.pane.register        (safe before the DOM host is ready)
   Public API (see SPEC §7):
     SW.ui.menu(anchor|{x,y}, items|fn, opts) -> {el, close, refresh}   items: MenuItem[] (see below). Toggles when re-opened on the same anchor.
        MenuItem: {label|()=>label, cmd, args|()=>args, onClick(item), icon, swatch:cssColor, shortcut, checked:bool|()=>bool, toggle:true (checked=SW.cmd.isActive),
                   disabled:bool|()=>bool, separator:true, header:'text', submenu:[..]|()=>[..], gallery:{items,columns,itemW,itemH,onPick,cmd}, custom:(container,api)=>void,
                   keepOpen:true, hidden:bool|()=>bool, className, title}
        opts: {align:'left'|'right', placement:'bottom'|'right'|'auto', onClose, minWidth, width, className, maxHeight}
     SW.ui.contextMenu(x, y, items)
     SW.ui.dialog({title, body:Node|string, buttons:[{label,primary,cancel,danger,onClick(close,ev)}], width, height, onClose, resizable, modal, className}) -> {el, body, footer, close, setTitle, button(label)}
     SW.ui.alert(msg, title) / confirm(msg, {title, okLabel, cancelLabel, danger}) / prompt(msg, defaultValue, {title, placeholder, multiline, validate}) -> Promise
     SW.ui.toast(msg, kind='info'|'success'|'warn'|'error', {duration, action:{label,onClick}})
     SW.ui.colorPicker({anchor, value, onPick(colorValue|null, info), none:'No Fill'|true, automatic:'Automatic'|true, theme, recent:true, extra:[MenuItem], onHover(color|null), title}) -> {close}
        null is passed for both "Automatic" and "No Fill"; info.kind in 'auto'|'none'|'theme'|'standard'|'recent'|'custom'.
     SW.ui.colorDialog({value, theme, alpha, onPick}) ("More Colors…"), SW.ui.colorSwatch(color, {size,theme}) -> Node, SW.ui.addRecentColor(c)
     SW.ui.gridPicker({anchor, rows, cols, onPick(rows, cols), label, container}) -> {close, el}   (container given -> renders inline and returns {el})
     SW.ui.pane.register({id,title,render(container,api)->cleanup?,onShow,onHide,width,dropdown:()=>MenuItem[],icon}) / show(id) / hide() / toggle(id) / current() / get(id) / list()
        api = {id, container, close(), setTitle(t), setDropdown(fn), refresh()}   (refresh re-runs render)
     SW.ui.tooltip.attach(el, {title, desc, key}) ; any element with title= / data-tip= / data-tip-title= / data-tip-key= gets a rich tooltip automatically.
     SW.ui.field.*  numberInput, slider, select, checkbox, radio, colorButton, row, section, gradientEditor, fillEditor, lineEditor, shadowEditor, glowEditor  (documented at their definitions)
     SW.ui.units    unit helpers honouring Options > Advanced > units: get(), label(), toDisplay(px), fromDisplay(str|num), format(px)
     SW.ui.pickFiles = SW.util.pickFiles
*/
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  var UI = SW.ui = SW.ui || {};
  UI.pickFiles = U.pickFiles;

  function overlayRoot() {
    var r = document.getElementById('sw-overlays');
    if (!r) { r = el('div', { id: 'sw-overlays' }); (document.body || document.documentElement).appendChild(r); }
    return r;
  }
  UI.overlayRoot = overlayRoot;
  function ic(name, size) { return SW.icons ? SW.icons.resolve(name, size || 16) : document.createElement('span'); }
  UI.icon = ic;
  function fn(v) { return typeof v === 'function' ? v() : v; }
  function curTheme() { try { return SW.model && SW.model.currentTheme ? SW.model.currentTheme() : null; } catch (e) { return null; } }
  function safe(f, ctx) { try { return f(); } catch (e) { console.error('[SW.ui]', e); return ctx; } }
  /* keep focus/selection in the document (important for the text editor) when pressing UI buttons */
  function noFocusSteal(node) { node.addEventListener('mousedown', function (e) { var t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return; e.preventDefault(); }); return node; }
  UI.noFocusSteal = noFocusSteal;

  /* =====================================================================
     SW.settings — persisted user preferences
     Keys: theme('light'|'dark'), userName, userInitials, defaultView, autoContextTab, smartQuotes, autoCapitalize, replaceText,
           replacements:[{from,to}], autosaveMinutes, units('in'|'cm'|'mm'|'pt'), showRulerDefault, gridSize(px), recentColors:[color], paneWidths:{}
     ===================================================================== */
  var SKEY = 'sw.settings';
  var DEFAULTS = {
    theme: 'light', userName: '', userInitials: '', defaultView: 'normal', autoContextTab: true,
    smartQuotes: true, autoCapitalize: true, replaceText: true, autoBullets: true,
    replacements: [
      { from: '(c)', to: '©' }, { from: '(r)', to: '®' }, { from: '(tm)', to: '™' }, { from: '...', to: '…' },
      { from: '-->', to: '→' }, { from: '<--', to: '←' }, { from: '==>', to: '⇒' }, { from: ':)', to: '☺' }, { from: ':(', to: '☹' },
      { from: '1/2', to: '½' }, { from: '1/4', to: '¼' }, { from: '3/4', to: '¾' }
    ],
    autosaveMinutes: 10, units: 'in', showRulerDefault: false, gridSize: 12, recentColors: [], paneWidths: {}
  };
  var store = {};
  try { var raw = window.localStorage && localStorage.getItem(SKEY); if (raw) store = JSON.parse(raw) || {}; } catch (e) { store = {}; }
  function persist() { try { localStorage.setItem(SKEY, JSON.stringify(store)); } catch (e) { /* private mode */ } }
  SW.settings = {
    defaults: DEFAULTS,
    get: function (key, def) {
      if (store[key] !== undefined) return store[key];
      if (def !== undefined) return def;
      return DEFAULTS[key] !== undefined ? U.clone(DEFAULTS[key]) : undefined;
    },
    set: function (key, value) {
      var patch = {};
      if (key && typeof key === 'object') patch = key; else patch[key] = value;
      Object.keys(patch).forEach(function (k) {
        if (JSON.stringify(store[k]) === JSON.stringify(patch[k])) return;
        store[k] = patch[k]; persist();
        SW.bus.emit('settings:change', { key: k, value: patch[k] });
      });
    },
    all: function () { var o = {}; Object.keys(DEFAULTS).forEach(function (k) { o[k] = SW.settings.get(k); }); Object.keys(store).forEach(function (k) { o[k] = store[k]; }); return o; },
    reset: function () { store = {}; persist(); SW.bus.emit('settings:change', { key: '*' }); }
  };
  /* theme: apply immediately (no flash) and on change */
  function applyTheme() { document.documentElement.setAttribute('data-theme', SW.settings.get('theme') === 'dark' ? 'dark' : 'light'); }
  applyTheme();
  SW.bus.on('settings:change', function (p) { if (p.key === 'theme' || p.key === '*') applyTheme(); });

  /* units (Options > Advanced). Internal geometry is px@96dpi. */
  var UNIT_PX = { in: 96, cm: 96 / 2.54, mm: 96 / 25.4, pt: 96 / 72, px: 1 };
  UI.units = {
    get: function () { return UNIT_PX[SW.settings.get('units')] ? SW.settings.get('units') : 'in'; },
    label: function () { var u = UI.units.get(); return u === 'in' ? '"' : ' ' + u; },
    toDisplay: function (px) { var u = UI.units.get(); return U.round(px / UNIT_PX[u], u === 'in' ? 2 : u === 'cm' ? 2 : 1); },
    /* parse "2.5", "2.5cm", '3"', "20 mm" -> px. Bare numbers use the current unit. */
    fromDisplay: function (v) {
      if (typeof v === 'number') return v * UNIT_PX[UI.units.get()];
      var m = /^\s*(-?[\d.]+)\s*(in|"|cm|mm|pt|px)?\s*$/i.exec(String(v)); if (!m) return NaN;
      var u = m[2] ? (m[2] === '"' ? 'in' : m[2].toLowerCase()) : UI.units.get();
      return parseFloat(m[1]) * UNIT_PX[u];
    },
    format: function (px) { var u = UI.units.get(); return UI.units.toDisplay(px) + (u === 'in' ? '"' : ' ' + u); },
    pxPer: UNIT_PX
  };

  /* =====================================================================
     SW.ribbon stub: other modules (loaded before js/ui/ribbon.js) may call addTab/addGroup at load time.
     ribbon.js replays the queue. Same trick for anything ribbon-related that returns nothing.
     ===================================================================== */
  if (!SW.ribbon) {
    var rq = [];
    SW.ribbon = {
      _stub: true, _queue: rq,
      addTab: function () { rq.push(['addTab', [].slice.call(arguments)]); },
      addGroup: function () { rq.push(['addGroup', [].slice.call(arguments)]); },
      addControl: function () { rq.push(['addControl', [].slice.call(arguments)]); },
      showTab: function () { rq.push(['showTab', [].slice.call(arguments)]); },
      hideTab: function () { rq.push(['hideTab', [].slice.call(arguments)]); },
      refresh: function () { }, activeTab: function () { return null; }
    };
  }

  /* =====================================================================
     Tooltips: rich tooltips from title / data-tip / data-tip-title / data-tip-key
     ===================================================================== */
  var tipEl = null, tipTimer = 0, tipTarget = null, lastTipHide = 0;
  function tipContent(t) {
    var title = t.getAttribute('data-tip-title'), key = t.getAttribute('data-tip-key'), desc = t.getAttribute('data-tip');
    if (!title && !desc) return null;
    var box = el('div', { class: 'sw-tip-in' });
    if (title) box.appendChild(el('div', { class: 'sw-tip-title' }, [title, key ? el('span', { class: 'sw-tip-key' }, ' (' + key + ')') : null]));
    if (desc) box.appendChild(el('div', { class: 'sw-tip-desc', text: desc }));
    return box;
  }
  function hideTip() {
    clearTimeout(tipTimer); tipTarget = null;
    if (tipEl) { tipEl.remove(); tipEl = null; lastTipHide = Date.now(); }
  }
  function showTip(t) {
    if (!t.isConnected) return;
    var c = tipContent(t); if (!c) return;
    hideTip(); tipTarget = t;
    tipEl = el('div', { class: 'sw-tip', role: 'tooltip' }, [c]);
    overlayRoot().appendChild(tipEl);
    var r = t.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var x = Math.min(Math.max(6, r.left + r.width / 2 - w / 2), vw - w - 6), y = r.bottom + 8;
    if (y + h > vh - 6) y = Math.max(6, r.top - h - 8);
    tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
  }
  function tipTargetOf(node) {
    if (!node || !node.closest) return null;
    var t = node.closest('[data-tip],[data-tip-title],[title]');
    if (!t || t.classList.contains('sw-notip')) return null;
    if (t.hasAttribute('title') && !t.hasAttribute('data-tip') && !t.hasAttribute('data-tip-title')) {
      var v = t.getAttribute('title'); if (!v) return null;
      // "Title\nDescription" convention
      var parts = v.split('\n');
      if (parts.length > 1) { t.setAttribute('data-tip-title', parts[0]); t.setAttribute('data-tip', parts.slice(1).join(' ')); } else t.setAttribute('data-tip-title', v);
      if (!t.getAttribute('aria-label') && !t.textContent.trim()) t.setAttribute('aria-label', parts[0]);
      t.removeAttribute('title');
    } else if (t.hasAttribute('title')) t.removeAttribute('title');
    return t;
  }
  document.addEventListener('mouseover', function (e) {
    var t = tipTargetOf(e.target);
    if (t === tipTarget) return;
    hideTip();
    if (!t) return;
    tipTarget = t;
    tipTimer = setTimeout(function () { showTip(t); }, Date.now() - lastTipHide < 400 ? 60 : 550);
  }, true);
  document.addEventListener('mouseout', function (e) {
    if (tipTarget && !(e.relatedTarget && tipTarget.contains(e.relatedTarget))) hideTip();
  }, true);
  ['mousedown', 'keydown', 'wheel', 'dragstart'].forEach(function (ev) { document.addEventListener(ev, hideTip, true); });
  window.addEventListener('blur', hideTip);
  UI.tooltip = {
    attach: function (node, o) {
      o = o || {};
      if (o.title) node.setAttribute('data-tip-title', o.title); if (o.desc) node.setAttribute('data-tip', o.desc); if (o.key) node.setAttribute('data-tip-key', o.key);
      return node;
    },
    hide: hideTip
  };

  /* =====================================================================
     Toasts
     ===================================================================== */
  var toastBox = null;
  UI.toast = function (msg, kind, opts) {
    opts = opts || {};
    if (!toastBox || !toastBox.isConnected) { toastBox = el('div', { class: 'sw-toasts', 'aria-live': 'polite' }); overlayRoot().appendChild(toastBox); }
    kind = kind || 'info';
    var t = el('div', { class: 'sw-toast sw-toast-' + kind, role: kind === 'error' ? 'alert' : 'status' });
    t.appendChild(ic({ info: 'info', success: 'check-circle', warn: 'warning', warning: 'warning', error: 'error' }[kind] || 'info', 16));
    t.appendChild(el('span', { class: 'sw-toast-msg', text: String(msg) }));
    var done = false;
    function close() { if (done) return; done = true; t.classList.add('out'); setTimeout(function () { t.remove(); }, 180); }
    if (opts.action) t.appendChild(el('button', { class: 'sw-toast-act', text: opts.action.label, onclick: function () { close(); try { opts.action.onClick && opts.action.onClick(); } catch (e) { console.error(e); } } }));
    t.appendChild(el('button', { class: 'sw-toast-x', 'aria-label': 'Dismiss', onclick: close }, [ic('x', 12)]));
    toastBox.appendChild(t);
    while (toastBox.children.length > 5) toastBox.firstChild.remove();
    var dur = opts.duration != null ? opts.duration : (kind === 'error' ? 6000 : 3200);
    if (dur > 0) setTimeout(close, dur);
    return { close: close };
  };
  SW.bus.on('toast', function (p) { if (p) UI.toast(p.msg, p.kind, p); });

  /* =====================================================================
     Positioning helper
     ===================================================================== */
  function rectOf(anchor) {
    if (!anchor) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    if (anchor.getBoundingClientRect) return anchor.getBoundingClientRect();
    if (anchor.left != null && anchor.right != null) return anchor;
    var x = anchor.x || 0, y = anchor.y || 0; return { left: x, top: y, right: x, bottom: y, width: 0, height: 0, point: true };
  }
  /* place absolutely-positioned (fixed) element near rect. placement 'bottom' (below, flip above) | 'right' (to the right, flip left) */
  function place(node, anchor, o) {
    o = o || {};
    var r = rectOf(anchor), vw = window.innerWidth, vh = window.innerHeight, M = 6;
    node.style.left = '0px'; node.style.top = '0px'; node.style.maxHeight = (o.maxHeight || vh - 2 * M) + 'px';
    var w = node.offsetWidth, h = node.offsetHeight, x, y;
    if (o.placement === 'right') {
      x = r.right - 3; if (x + w > vw - M) x = r.left - w + 3;
      y = r.top - 4; if (y + h > vh - M) y = vh - M - h;
    } else {
      x = o.align === 'right' ? r.right - w : r.left;
      y = r.point ? r.top : r.bottom + (o.gap == null ? 1 : o.gap);
      if (x + w > vw - M) x = r.point ? r.left - w : Math.max(M, r.right - w);
      if (y + h > vh - M) { if (r.top - h - 1 > M) y = r.top - h - (r.point ? 0 : 1); else y = Math.max(M, vh - M - h); }
    }
    node.style.left = Math.max(M, x) + 'px'; node.style.top = Math.max(M, y) + 'px';
  }
  UI.place = place;

  /* =====================================================================
     Menus
     ===================================================================== */
  var menuStack = [];            // all open menu instances (roots and submenus, in open order)
  var menuHooked = false;
  function hookMenus() {
    if (menuHooked) return; menuHooked = true;
    document.addEventListener('pointerdown', function (e) {
      if (!menuStack.length) return;
      var t = e.target;
      for (var i = 0; i < menuStack.length; i++) { var m = menuStack[i]; if (m.el.contains(t)) return; if (m.root && m.anchorEl && m.anchorEl.contains(t)) return; }
      closeAllMenus();
    }, true);
    document.addEventListener('keydown', menuKey, true);
    window.addEventListener('blur', function () { /* keep menus open when devtools etc. */ });
    window.addEventListener('resize', closeAllMenus);
    document.addEventListener('scroll', function (e) { if (menuStack.length && !(e.target && e.target.closest && e.target.closest('.sw-menu'))) closeAllMenus(); }, true);
  }
  function closeAllMenus() { while (menuStack.length) menuStack[menuStack.length - 1].close(); }
  UI.closeMenus = closeAllMenus;
  function topMenu() { return menuStack.length ? menuStack[menuStack.length - 1] : null; }

  function menuKey(e) {
    var m = topMenu(); if (!m) return;
    var inField = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT');
    var k = e.key;
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); m.close(); return; }
    if (inField && k !== 'Tab') { if (!(k === 'ArrowDown' && e.target.dataset.menuNav)) return; }
    var f = m.focusables;
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      var cur = m.focusIdx, c = f[cur], step = k === 'ArrowDown' ? 1 : -1, n = cur;
      if (c && c.cols) { n = cur + step * c.cols; if (n < 0 || n >= f.length || !f[n] || f[n].group !== c.group) { n = cur + step; } }
      else n = cur + step;
      m.focusMove(n, step);
    } else if (k === 'ArrowRight') {
      var c2 = f[m.focusIdx];
      if (c2 && c2.sub) { e.preventDefault(); e.stopPropagation(); m.openSub(c2, true); }
      else if (c2 && c2.cols) { e.preventDefault(); e.stopPropagation(); m.focusMove(m.focusIdx + 1, 1); }
    } else if (k === 'ArrowLeft') {
      var c3 = f[m.focusIdx];
      if (m.parent) { e.preventDefault(); e.stopPropagation(); m.close(); }
      else if (c3 && c3.cols) { e.preventDefault(); e.stopPropagation(); m.focusMove(m.focusIdx - 1, -1); }
    } else if (k === 'Home') { e.preventDefault(); e.stopPropagation(); m.focusMove(0, 1); }
    else if (k === 'End') { e.preventDefault(); e.stopPropagation(); m.focusMove(f.length - 1, -1); }
    else if (k === 'Enter' || k === ' ') {
      var c4 = f[m.focusIdx]; if (!c4) return;
      e.preventDefault(); e.stopPropagation(); m.activate(c4);
    } else if (k === 'Tab') { e.preventDefault(); e.stopPropagation(); m.focusMove(m.focusIdx + (e.shiftKey ? -1 : 1), e.shiftKey ? -1 : 1); }
  }

  /* Build + open a menu. */
  UI.menu = function (anchor, items, opts) {
    opts = opts || {};
    hookMenus();
    var anchorEl = anchor && anchor.getBoundingClientRect ? anchor : null;
    // toggle: re-clicking the anchor of an open root menu closes it
    if (anchorEl && !opts.parent) {
      for (var i = 0; i < menuStack.length; i++) if (menuStack[i].root && menuStack[i].anchorEl === anchorEl) { closeAllMenus(); return null; }
    }
    if (!opts.parent) closeAllMenus();
    var inst = { el: null, anchorEl: anchorEl, root: !opts.parent, parent: opts.parent || null, focusables: [], focusIdx: -1, sub: null, closed: false, opts: opts };
    var list = fn(items) || [];
    var root = overlayRoot();
    var m = el('div', { class: 'sw-menu ' + (opts.className || ''), role: 'menu', tabindex: '-1' });
    if (opts.minWidth) m.style.minWidth = opts.minWidth + 'px';
    if (opts.width) m.style.width = opts.width + 'px';
    inst.el = m;
    noFocusSteal(m);
    m.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    function build() {
      m.textContent = ''; inst.focusables = []; inst.focusIdx = -1;
      var cur = fn(items) || [], needSep = false, any = false;
      cur.forEach(function (it) {
        if (!it) return;
        if (it.hidden && fn(it.hidden)) return;
        if (it.separator) { if (any) needSep = true; return; }
        if (needSep) { m.appendChild(el('div', { class: 'sw-menu-sep', role: 'separator' })); needSep = false; }
        any = true;
        if (it.header) { m.appendChild(el('div', { class: 'sw-menu-header', text: it.header })); return; }
        if (it.gallery) { renderGallery(it); return; }
        if (it.custom) {
          var box = el('div', { class: 'sw-menu-custom ' + (it.className || '') });
          m.appendChild(box);
          safe(function () { it.custom(box, { close: closeAllMenus, menu: inst }); });
          return;
        }
        renderItem(it);
      });
      if (!any) m.appendChild(el('div', { class: 'sw-menu-empty', text: '(empty)' }));
    }
    function renderItem(it) {
      var label = fn(it.label), sub = it.submenu ? it.submenu : null;
      var dis = !!fn(it.disabled) || (it.cmd && !SW.cmd.isEnabled(it.cmd, fn(it.args)));
      var checked = it.checked !== undefined ? !!fn(it.checked) : (it.toggle && it.cmd ? SW.cmd.isActive(it.cmd, fn(it.args)) : false);
      var sc = it.shortcut || (it.cmd && SW.cmd.shortcutLabel ? SW.cmd.shortcutLabel(it.cmd) : '');
      var iconBox = el('span', { class: 'sw-mi-ic' });
      if (it.swatch !== undefined) iconBox.appendChild(el('span', { class: 'sw-mi-swatch' + (it.swatch === null ? ' none' : ''), style: it.swatch ? { background: it.swatch } : null }));
      else if (it.icon) iconBox.appendChild(ic(it.icon, 16));
      var row = el('div', { class: 'sw-mi' + (dis ? ' disabled' : '') + (checked ? ' checked' : '') + (it.className ? ' ' + it.className : ''), role: it.checked !== undefined || it.toggle ? 'menuitemcheckbox' : 'menuitem', 'aria-checked': checked ? 'true' : null, 'aria-disabled': dis ? 'true' : null, title: it.title || null }, [
        el('span', { class: 'sw-mi-check' }, checked ? [ic('check', 14)] : null),
        iconBox,
        el('span', { class: 'sw-mi-label', text: label == null ? '' : label }),
        sc ? el('span', { class: 'sw-mi-sc', text: sc }) : null,
        sub ? el('span', { class: 'sw-mi-arrow' }, [ic('chevron-right', 12)]) : null
      ]);
      var f = { el: row, item: it, sub: sub, disabled: dis };
      inst.focusables.push(f);
      row.addEventListener('mouseenter', function () {
        inst.focusSet(inst.focusables.indexOf(f), true);
        clearTimeout(inst.subTimer);
        if (sub && !dis) inst.subTimer = setTimeout(function () { inst.openSub(f); }, 120);
        else inst.subTimer = setTimeout(function () { inst.closeSub(); }, 200);
      });
      row.addEventListener('click', function (e) { e.stopPropagation(); inst.activate(f); });
      m.appendChild(row);
    }
    function renderGallery(it) {
      var g = it.gallery, gi = fn(g.items) || [], cols = g.columns || 6, iw = g.itemW || 40, ih = g.itemH || 40;
      if (g.title) m.appendChild(el('div', { class: 'sw-menu-header', text: g.title }));
      var box = el('div', { class: 'sw-menu-gallery', style: { gridTemplateColumns: 'repeat(' + cols + ', ' + iw + 'px)' } });
      var gid = {};
      gi.forEach(function (gitem) {
        if (gitem.header) { box.appendChild(el('div', { class: 'sw-gal-header', text: gitem.header })); return; }
        var cell = galleryCell(gitem, iw, ih);
        var f = { el: cell, item: gitem, gallery: g, cols: cols, group: gid };
        inst.focusables.push(f);
        cell.addEventListener('mouseenter', function () { inst.focusSet(inst.focusables.indexOf(f), true); });
        cell.addEventListener('click', function (e) { e.stopPropagation(); inst.activate(f); });
        box.appendChild(cell);
      });
      m.appendChild(box);
    }
    inst.focusSet = function (i, noScroll) {
      var f = inst.focusables;
      if (inst.focusIdx >= 0 && f[inst.focusIdx]) f[inst.focusIdx].el.classList.remove('focus');
      inst.focusIdx = i;
      if (f[i]) { f[i].el.classList.add('focus'); if (!noScroll && f[i].el.scrollIntoView) f[i].el.scrollIntoView({ block: 'nearest' }); }
    };
    inst.focusMove = function (n, step) {
      var f = inst.focusables, len = f.length; if (!len) return;
      for (var tries = 0; tries < len + 1; tries++) {
        if (n >= len) n = 0; if (n < 0) n = len - 1;
        if (!f[n].disabled) { inst.focusSet(n); return; }
        n += step || 1;
      }
    };
    inst.closeSub = function () { if (inst.sub) { inst.sub.close(); inst.sub = null; } };
    inst.openSub = function (f, focusFirst) {
      if (inst.sub && inst.sub.forItem === f) return;
      inst.closeSub();
      var s = UI.menu(f.el, f.sub, { parent: inst, placement: 'right', className: opts.className });
      if (s) { s.forItem = f; inst.sub = s; if (focusFirst) s.focusMove(0, 1); }
    };
    inst.activate = function (f) {
      if (f.disabled) return;
      if (f.sub) { inst.openSub(f, true); return; }
      var it = f.item, g = f.gallery;
      if (it.keepOpen) { runItem(it, g); inst.refresh(); return; }
      closeAllMenus();
      runItem(it, g);
    };
    function runItem(it, g) {
      var args = fn(it.args);
      if (typeof it.onClick === 'function') safe(function () { it.onClick(it); });
      else if (typeof it.run === 'function') safe(function () { it.run(it); });
      else if (it.cmd) SW.cmd.run(it.cmd, args);
      else if (g && typeof g.onPick === 'function') safe(function () { g.onPick(it); });
      if (g && g.cmd && !it.cmd && !it.onClick) SW.cmd.run(g.cmd, it.args !== undefined ? it.args : it.id);
    }
    inst.refresh = function () { var st = m.scrollTop; build(); m.scrollTop = st; };
    inst.close = function () {
      if (inst.closed) return; inst.closed = true;
      clearTimeout(inst.subTimer);
      inst.closeSub();
      var ix = menuStack.indexOf(inst); if (ix >= 0) menuStack.splice(ix, 1);
      if (inst.parent && inst.parent.sub === inst) inst.parent.sub = null;
      m.remove();
      if (anchorEl && anchorEl.classList) anchorEl.classList.remove('menu-open');
      if (opts.onClose) safe(function () { opts.onClose(); });
    };
    build();
    root.appendChild(m);
    menuStack.push(inst);
    if (anchorEl && inst.root && anchorEl.classList) anchorEl.classList.add('menu-open');
    place(m, anchor, { align: opts.align, placement: opts.placement || (opts.parent ? 'right' : 'bottom'), maxHeight: opts.maxHeight });
    if (opts.parent) { var pr = rectOf(anchor); }
    if (opts.focusFirst) inst.focusMove(0, 1);
    return inst;
  };
  UI.contextMenu = function (x, y, items, opts) { return UI.menu({ x: x, y: y }, items, Object.assign({ context: true, className: 'sw-ctx' }, opts || {})); };

  /* gallery cell content: node()|svg|html|label */
  function galleryCell(gitem, iw, ih) {
    var cell = el('div', { class: 'sw-gal-item' + (fn(gitem.active) ? ' active' : ''), title: gitem.label || gitem.title || null, role: 'option', style: { width: iw + 'px', height: ih + 'px' } });
    var content = null;
    try {
      if (typeof gitem.node === 'function') content = gitem.node();
      else if (gitem.node && gitem.node.nodeType) content = gitem.node.cloneNode(true);
    } catch (e) { console.error('[gallery node]', e); }
    if (content) cell.appendChild(content);
    else if (gitem.svg || gitem.html) cell.innerHTML = gitem.svg || gitem.html;
    else if (gitem.icon) cell.appendChild(ic(gitem.icon, Math.min(iw, ih) - 10));
    else cell.appendChild(el('span', { class: 'sw-gal-label', text: gitem.label || '' }));
    return cell;
  }
  UI.galleryCell = galleryCell;

  /* =====================================================================
     Dialogs
     ===================================================================== */
  var dlgStack = [], zDlg = 6000, shortcutsPrev = true;
  function focusables(root) {
    return U.$$('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])', root).filter(function (n) { return n.offsetParent !== null || n === document.activeElement; });
  }
  UI.dialog = function (o) {
    o = o || {};
    var root = overlayRoot(), prevFocus = document.activeElement, closed = false, result;
    closeAllMenus();
    var modal = o.modal !== false;
    var backdrop = modal ? el('div', { class: 'sw-dlg-backdrop', style: { zIndex: ++zDlg } }) : null;
    var dlg = el('div', { class: 'sw-dlg ' + (o.className || ''), role: 'dialog', 'aria-modal': modal ? 'true' : null, tabindex: '-1', style: { zIndex: ++zDlg, width: (o.width || 440) + 'px' } });
    if (o.height) dlg.style.height = o.height + 'px';
    var titleSpan = el('span', { class: 'sw-dlg-title-text', text: o.title || '' });
    var titleBar = el('div', { class: 'sw-dlg-title' }, [titleSpan, o.noClose ? null : el('button', { class: 'sw-dlg-x', 'aria-label': 'Close', title: 'Close', onclick: function () { cancel(); } }, [ic('x', 14)])]);
    var body = el('div', { class: 'sw-dlg-body' });
    if (typeof o.body === 'string') body.appendChild(el('div', { class: 'sw-dlg-text', text: o.body }));
    else if (o.body && o.body.nodeType) body.appendChild(o.body);
    var buttons = o.buttons || [{ label: 'Close', primary: true, cancel: true }];
    var footer = el('div', { class: 'sw-dlg-foot' });
    var btnEls = [];
    buttons.forEach(function (b) {
      var be = el('button', { class: 'sw-btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : ''), type: 'button', disabled: b.disabled ? true : null, text: b.label });
      be.addEventListener('click', function (ev) {
        var r = b.onClick ? safe(function () { return b.onClick(close, ev); }) : undefined;
        if (r && typeof r.then === 'function') { r.then(function (v) { if (v !== false) close(b.cancel ? 'cancel' : b.label); }); return; }
        if (r !== false) close(b.cancel ? 'cancel' : b.label);
      });
      b._el = be; btnEls.push(be); footer.appendChild(be);
    });
    if (o.footerLeft) footer.insertBefore(o.footerLeft, footer.firstChild);
    dlg.appendChild(titleBar); dlg.appendChild(body); if (buttons.length) dlg.appendChild(footer);
    if (backdrop) root.appendChild(backdrop);
    root.appendChild(dlg);
    var handle = null;
    if (o.resizable) { handle = el('div', { class: 'sw-dlg-resize' }); dlg.appendChild(handle); }
    if (dlgStack.length === 0 && modal) shortcutsPrev = SW.shortcutsEnabled;
    var entry = { dlg: dlg, modal: modal }; dlgStack.push(entry);
    if (modal) SW.shortcutsEnabled = false;

    function center() {
      var w = dlg.offsetWidth, h = dlg.offsetHeight;
      dlg.style.left = Math.max(8, (window.innerWidth - w) / 2) + 'px';
      dlg.style.top = Math.max(8, (window.innerHeight - h) / 3) + 'px';
    }
    center();
    var moved = false;
    function cancel() {
      var cb = buttons.filter(function (b) { return b.cancel; })[0];
      if (cb && cb.onClick) { var r = safe(function () { return cb.onClick(close, null); }); if (r === false) return; }
      close('cancel');
    }
    function close(res) {
      if (closed) return; closed = true; result = res;
      var i = dlgStack.indexOf(entry); if (i >= 0) dlgStack.splice(i, 1);
      dlg.remove(); if (backdrop) backdrop.remove();
      if (!dlgStack.some(function (d) { return d.modal; })) SW.shortcutsEnabled = shortcutsPrev !== false;
      window.removeEventListener('resize', onResize);
      if (o.onClose) safe(function () { o.onClose(res); });
      if (prevFocus && prevFocus.focus && prevFocus.isConnected) { try { prevFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }
    function onResize() { if (!moved) center(); else { var r = dlg.getBoundingClientRect(); dlg.style.left = Math.min(Math.max(0, r.left), window.innerWidth - 80) + 'px'; dlg.style.top = Math.min(Math.max(0, r.top), window.innerHeight - 40) + 'px'; } }
    window.addEventListener('resize', onResize);

    dlg.addEventListener('keydown', function (e) {
      if (dlgStack[dlgStack.length - 1] !== entry) return;
      if (e.key === 'Escape' && !e.defaultPrevented) {
        if (menuStack.length) return; // menu handles it
        if (o.noEsc) return;
        e.preventDefault(); e.stopPropagation(); cancel();
      } else if (e.key === 'Enter' && !e.defaultPrevented && !e.isComposing) {
        var t = e.target, tn = t.tagName;
        if (tn === 'TEXTAREA' || tn === 'BUTTON' || tn === 'SELECT' || t.isContentEditable || o.noEnter) return;
        var pb = buttons.filter(function (b) { return b.primary && !b.disabled; })[0];
        if (pb && !pb._el.disabled) { e.preventDefault(); pb._el.click(); }
      } else if (e.key === 'Tab') {
        var f = focusables(dlg); if (!f.length) { e.preventDefault(); return; }
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === dlg)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      e.stopPropagation(); // keep editor/global shortcuts out
    });
    dlg.addEventListener('mousedown', function () { if (dlgStack[dlgStack.length - 1] !== entry) { dlg.style.zIndex = ++zDlg; var ix = dlgStack.indexOf(entry); dlgStack.splice(ix, 1); dlgStack.push(entry); } });
    if (backdrop) backdrop.addEventListener('mousedown', function (e) { e.preventDefault(); dlg.classList.add('shake'); setTimeout(function () { dlg.classList.remove('shake'); }, 300); dlg.focus(); });

    // drag by title
    titleBar.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      var r = dlg.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      moved = true; titleBar.setPointerCapture && titleBar.setPointerCapture(e.pointerId);
      function mv(ev) { dlg.style.left = Math.min(Math.max(-r.width + 80, ev.clientX - dx), window.innerWidth - 80) + 'px'; dlg.style.top = Math.min(Math.max(0, ev.clientY - dy), window.innerHeight - 40) + 'px'; }
      function up() { titleBar.removeEventListener('pointermove', mv); titleBar.removeEventListener('pointerup', up); }
      titleBar.addEventListener('pointermove', mv); titleBar.addEventListener('pointerup', up);
    });
    if (handle) handle.addEventListener('pointerdown', function (e) {
      e.preventDefault(); handle.setPointerCapture(e.pointerId);
      var r = dlg.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
      function mv(ev) { dlg.style.width = Math.max(o.minWidth || 300, r.width + ev.clientX - sx) + 'px'; dlg.style.height = Math.max(o.minHeight || 180, r.height + ev.clientY - sy) + 'px'; }
      function up() { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); }
      handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up);
    });

    // initial focus
    setTimeout(function () {
      if (closed) return;
      var af = dlg.querySelector('[autofocus]') || (buttons.some(function (b) { return b.primary; }) && !dlg.querySelector('input:not([type=checkbox]):not([type=radio]),textarea,select') ? btnEls[buttons.indexOf(buttons.filter(function (b) { return b.primary; })[0])] : null) || focusables(body)[0] || dlg.querySelector('.sw-btn.primary') || dlg;
      try { af.focus(); if (af.select && af.tagName === 'INPUT' && af.type === 'text' && o.selectOnFocus !== false) af.select(); } catch (e) { /* ignore */ }
    }, 0);

    return {
      el: dlg, body: body, footer: footer, close: close, center: center,
      setTitle: function (t) { titleSpan.textContent = t; },
      button: function (label) { for (var i = 0; i < buttons.length; i++) if (buttons[i].label === label) return btnEls[i]; return null; },
      isClosed: function () { return closed; }
    };
  };

  function msgNode(msg) { return msg && msg.nodeType ? msg : el('div', { class: 'sw-dlg-text', text: String(msg == null ? '' : msg) }); }
  UI.alert = function (msg, title) {
    var opts = typeof title === 'object' && title ? title : { title: title };
    return new Promise(function (res) {
      UI.dialog({ title: opts.title || 'Slidewise', body: msgNode(msg), width: opts.width || 400, buttons: [{ label: opts.okLabel || 'OK', primary: true, cancel: true }], onClose: function () { res(); } });
    });
  };
  UI.confirm = function (msg, opts) {
    if (typeof opts === 'string') opts = { title: opts };
    opts = opts || {};
    return new Promise(function (res) {
      var ans = false;
      UI.dialog({
        title: opts.title || 'Slidewise', body: msgNode(msg), width: opts.width || 420,
        buttons: [{ label: opts.okLabel || 'OK', primary: true, danger: opts.danger, onClick: function () { ans = true; } }, { label: opts.cancelLabel || 'Cancel', cancel: true }],
        onClose: function () { res(ans); }
      });
    });
  };
  UI.prompt = function (msg, def, opts) {
    if (def && typeof def === 'object') { opts = def; def = opts.value; }
    opts = opts || {};
    return new Promise(function (res) {
      var inp = opts.multiline ? el('textarea', { class: 'sw-input', rows: 4 }) : el('input', { class: 'sw-input', type: 'text', placeholder: opts.placeholder || '' });
      inp.value = def == null ? '' : String(def);
      var err = el('div', { class: 'sw-dlg-err' });
      var body = el('div', null, [msgNode(msg), inp, err]);
      var ans = null;
      UI.dialog({
        title: opts.title || 'Slidewise', body: body, width: opts.width || 420,
        buttons: [{
          label: opts.okLabel || 'OK', primary: true, onClick: function () {
            var v = inp.value;
            if (opts.validate) { var m = opts.validate(v); if (m) { err.textContent = m; inp.focus(); return false; } }
            ans = v;
          }
        }, { label: opts.cancelLabel || 'Cancel', cancel: true }],
        onClose: function () { res(ans); }
      });
    });
  };

  /* =====================================================================
     Colours
     ===================================================================== */
  function cssOf(c, theme) { if (c == null) return 'transparent'; return SW.color.css(c, theme || curTheme()); }
  function sameColor(a, b, theme) {
    if (a == null || b == null) return a == b;
    if (JSON.stringify(a) === JSON.stringify(b)) return true;
    return cssOf(a, theme).toLowerCase() === cssOf(b, theme).toLowerCase();
  }
  /* set alpha (0..1) on any colour value, returns a new value */
  UI.colorWithAlpha = function (c, a) {
    if (c == null) c = '#000000';
    if (typeof c === 'object') { var o = Object.assign({}, c); if (a >= 1) delete o.alpha; else o.alpha = a; return o; }
    var p = SW.color.parse(c) || { r: 0, g: 0, b: 0, a: 1 };
    return a >= 1 ? SW.color.toHex(p) : 'rgba(' + Math.round(p.r) + ',' + Math.round(p.g) + ',' + Math.round(p.b) + ',' + U.round(a, 3) + ')';
  };
  UI.colorAlpha = function (c) { var o = c == null ? null : SW.color.resolve(c, curTheme()); return o ? (o.a == null ? 1 : o.a) : 1; };

  UI.colorSwatch = function (color, o) {
    o = o || {};
    var s = el('span', { class: 'sw-swatch' + (color == null || color === 'transparent' || color === 'none' ? ' none' : '') + (o.className ? ' ' + o.className : '') });
    if (o.size) { s.style.width = s.style.height = o.size + 'px'; }
    var inner = el('span', { class: 'sw-swatch-fill' }); inner.style.background = cssOf(color, o.theme); s.appendChild(inner);
    return s;
  };
  UI.addRecentColor = function (c) {
    if (c == null) return;
    var list = (SW.settings.get('recentColors') || []).filter(function (x) { return !sameColor(x, c); });
    list.unshift(c); SW.settings.set('recentColors', list.slice(0, 10));
  };
  var SCHEME_NAMES = { lt1: 'White, Background 1', dk1: 'Black, Text 1', lt2: 'Background 2', dk2: 'Text 2', accent1: 'Accent 1', accent2: 'Accent 2', accent3: 'Accent 3', accent4: 'Accent 4', accent5: 'Accent 5', accent6: 'Accent 6' };
  var VAR_NAMES = { lt1: ['Darker 5%', 'Darker 15%', 'Darker 25%', 'Darker 35%', 'Darker 50%'], dk1: ['Lighter 50%', 'Lighter 35%', 'Lighter 25%', 'Lighter 15%', 'Lighter 5%'] };
  var DEF_VAR = ['Lighter 80%', 'Lighter 60%', 'Lighter 40%', 'Darker 25%', 'Darker 50%'];
  function themeColorName(c, vi) { var base = SCHEME_NAMES[c.scheme] || c.scheme; return vi == null ? base : base + ', ' + (VAR_NAMES[c.scheme] || DEF_VAR)[vi]; }

  UI.colorPicker = function (o) {
    o = o || {};
    var theme = o.theme || curTheme(), pal = SW.color.palette(), chosen = false, instRef = null;
    function pick(v, kind) {
      chosen = true; closeAllMenus();
      if (kind === 'standard' || kind === 'custom') UI.addRecentColor(v);
      if (o.onHover) safe(function () { o.onHover(null); });
      if (o.onPick) safe(function () { o.onPick(v == null ? null : U.clone(v), { kind: kind }); });
    }
    function swatchBtn(c, kind, name) {
      var b = el('button', { type: 'button', class: 'sw-cp-sw' + (o.value !== undefined && o.value !== null && sameColor(o.value, c, theme) ? ' sel' : ''), title: name || SW.color.hex(c, theme).toUpperCase(), 'data-kind': kind });
      b.style.background = cssOf(c, theme);
      b.addEventListener('click', function (e) { e.stopPropagation(); pick(c, kind); });
      if (o.onHover) { b.addEventListener('mouseenter', function () { safe(function () { o.onHover(c); }); }); b.addEventListener('mouseleave', function () { safe(function () { o.onHover(null); }); }); }
      return b;
    }
    var items = [];
    if (o.automatic) items.push({ label: typeof o.automatic === 'string' ? o.automatic : 'Automatic', swatch: theme ? SW.color.css({ scheme: 'dk1' }, theme) : '#000', onClick: function () { pick(null, 'auto'); }, className: 'sw-cp-top' });
    if (o.none) items.push({ label: typeof o.none === 'string' ? o.none : 'No Fill', swatch: null, onClick: function () { pick(null, 'none'); }, className: 'sw-cp-top' });
    items.push({ header: 'Theme Colors' });
    items.push({
      custom: function (box) {
        box.classList.add('sw-cp-grid');
        var g = el('div', { class: 'sw-cp-themegrid' });
        pal.themeRow.forEach(function (c) { g.appendChild(swatchBtn(c, 'theme', themeColorName(c))); });
        pal.variants.forEach(function (row, ri) { row.forEach(function (c) { var b = swatchBtn(c, 'theme', themeColorName(c, ri)); b.classList.add('var'); g.appendChild(b); }); });
        box.appendChild(g);
      }
    });
    items.push({ header: 'Standard Colors' });
    items.push({ custom: function (box) { var g = el('div', { class: 'sw-cp-row' }); pal.standard.forEach(function (c) { g.appendChild(swatchBtn(c, 'standard', c)); }); box.appendChild(g); } });
    if (o.recent !== false) {
      var rec = SW.settings.get('recentColors') || [];
      if (rec.length) {
        items.push({ header: 'Recent Colors' });
        items.push({ custom: function (box) { var g = el('div', { class: 'sw-cp-row' }); rec.slice(0, 10).forEach(function (c) { g.appendChild(swatchBtn(c, 'recent')); }); box.appendChild(g); } });
      }
    }
    items.push({ separator: true });
    if (o.more !== false) items.push({
      label: 'More Colors…', icon: 'theme-colors', onClick: function () {
        UI.colorDialog({ value: o.value, theme: theme, alpha: o.alpha, onPick: function (c) { pick(c, 'custom'); } });
      }
    });
    if (window.EyeDropper && o.eyedropper !== false) items.push({
      label: 'Eyedropper', icon: 'eyedropper', onClick: function () {
        try { new window.EyeDropper().open().then(function (r) { pick(r.sRGBHex, 'custom'); }, function () { }); } catch (e) { /* ignore */ }
      }
    });
    if (o.extra) items = items.concat([{ separator: true }], o.extra);
    var inst = UI.menu(o.anchor || { x: 100, y: 100 }, items, { className: 'sw-cp-menu', onClose: function () { if (!chosen && o.onHover) safe(function () { o.onHover(null); }); if (o.onClose) o.onClose(chosen); } });
    instRef = inst;
    return { close: closeAllMenus, el: inst && inst.el };
  };

  /* "More Colors…" dialog: Standard honeycomb-ish grid + Custom (SV square, hue bar, RGB/HSL/hex, optional alpha, eyedropper) */
  UI.colorDialog = function (o) {
    o = o || {};
    var theme = o.theme || curTheme();
    var start = o.value != null ? SW.color.resolve(o.value, theme) : { r: 0, g: 0, b: 0, a: 1 };
    var rgb = { r: start.r, g: start.g, b: start.b }, a = start.a == null ? 1 : start.a;
    var hsv = rgbToHsv(rgb);
    function rgbToHsv(c) {
      var r = c.r / 255, g = c.g / 255, b = c.b / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
      if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
      return { h: h, s: mx ? d / mx : 0, v: mx };
    }
    function hsvToRgb(c) {
      var h = c.h / 60, s = c.s, v = c.v, i = Math.floor(h) % 6, f = h - Math.floor(h), p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s), r, g, b;
      switch (i) { case 0: r = v; g = t; b = p; break; case 1: r = q; g = v; b = p; break; case 2: r = p; g = v; b = t; break; case 3: r = p; g = q; b = v; break; case 4: r = t; g = p; b = v; break; default: r = v; g = p; b = q; }
      return { r: r * 255, g: g * 255, b: b * 255 };
    }
    var tabs = el('div', { class: 'sw-tabs' }), pStd = el('div', { class: 'sw-tabpane' }), pCus = el('div', { class: 'sw-tabpane' });
    var tStd = el('button', { class: 'sw-tab', type: 'button', text: 'Standard' }), tCus = el('button', { class: 'sw-tab active', type: 'button', text: 'Custom' });
    tabs.appendChild(tStd); tabs.appendChild(tCus);
    function showTab(i) { tStd.classList.toggle('active', i === 0); tCus.classList.toggle('active', i === 1); pStd.hidden = i !== 0; pCus.hidden = i !== 1; }
    tStd.onclick = function () { showTab(0); }; tCus.onclick = function () { showTab(1); }; pStd.hidden = true;

    // standard grid: 12 hues x 7 lightness + greys
    var sg = el('div', { class: 'sw-cd-std' });
    for (var li = 0; li < 7; li++) for (var hi = 0; hi < 12; hi++) {
      (function (hh, ll) {
        var c = SW.color.toHex(SW.color.hslToRgb({ h: hh / 12, s: 0.85, l: 0.15 + ll * 0.115 }));
        var b = el('button', { type: 'button', class: 'sw-cp-sw', title: c, onclick: function () { rgb = SW.color.parse(c); hsv = rgbToHsv(rgb); sync(); showTab(1); } }); b.style.background = c; sg.appendChild(b);
      })(hi, li);
    }
    for (var gi = 0; gi < 12; gi++) (function (gg) { var c = SW.color.toHex({ r: gg * 23.2, g: gg * 23.2, b: gg * 23.2 }); var b = el('button', { type: 'button', class: 'sw-cp-sw', title: c, onclick: function () { rgb = SW.color.parse(c); hsv = rgbToHsv(rgb); sync(); showTab(1); } }); b.style.background = c; sg.appendChild(b); })(gi);
    pStd.appendChild(sg);

    var sv = el('div', { class: 'sw-cd-sv' }, [el('div', { class: 'sw-cd-sv-w' }), el('div', { class: 'sw-cd-sv-b' })]), svThumb = el('div', { class: 'sw-cd-thumb' }); sv.appendChild(svThumb);
    var hue = el('div', { class: 'sw-cd-hue' }), hueThumb = el('div', { class: 'sw-cd-hthumb' }); hue.appendChild(hueThumb);
    function drag(node, cb) {
      node.addEventListener('pointerdown', function (e) { e.preventDefault(); node.setPointerCapture(e.pointerId); cb(e); function mv(ev) { cb(ev); } function up() { node.removeEventListener('pointermove', mv); node.removeEventListener('pointerup', up); } node.addEventListener('pointermove', mv); node.addEventListener('pointerup', up); });
    }
    drag(sv, function (e) { var r = sv.getBoundingClientRect(); hsv.s = U.clamp((e.clientX - r.left) / r.width, 0, 1); hsv.v = 1 - U.clamp((e.clientY - r.top) / r.height, 0, 1); rgb = hsvToRgb(hsv); sync(true); });
    drag(hue, function (e) { var r = hue.getBoundingClientRect(); hsv.h = U.clamp((e.clientY - r.top) / r.height, 0, 0.9999) * 360; rgb = hsvToRgb(hsv); sync(true); });
    function numField(label, max, get, set) {
      var inp = el('input', { class: 'sw-input sw-cd-num', type: 'number', min: 0, max: max, step: 1 });
      inp.addEventListener('change', function () { var v = U.clamp(parseFloat(inp.value) || 0, 0, max); set(v); sync(); });
      return { row: el('label', { class: 'sw-cd-f' }, [el('span', { text: label }), inp]), inp: inp, get: get };
    }
    var fR = numField('Red', 255, function () { return rgb.r; }, function (v) { rgb.r = v; hsv = rgbToHsv(rgb); });
    var fG = numField('Green', 255, function () { return rgb.g; }, function (v) { rgb.g = v; hsv = rgbToHsv(rgb); });
    var fB = numField('Blue', 255, function () { return rgb.b; }, function (v) { rgb.b = v; hsv = rgbToHsv(rgb); });
    function hslSet(k, max) { return function (v) { var h = SW.color.rgbToHsl(rgb); h[k] = v / max; rgb = SW.color.hslToRgb(h); hsv = rgbToHsv(rgb); }; }
    var fH = numField('Hue', 360, function () { return SW.color.rgbToHsl(rgb).h * 360; }, hslSet('h', 360));
    var fS = numField('Sat', 255, function () { return SW.color.rgbToHsl(rgb).s * 255; }, hslSet('s', 255));
    var fL = numField('Lum', 255, function () { return SW.color.rgbToHsl(rgb).l * 255; }, hslSet('l', 255));
    var hex = el('input', { class: 'sw-input', type: 'text', maxlength: 7, spellcheck: 'false', 'aria-label': 'Hex' });
    hex.addEventListener('change', function () { var p = SW.color.parse(hex.value.trim().charAt(0) === '#' ? hex.value.trim() : '#' + hex.value.trim()); if (p) { rgb = { r: p.r, g: p.g, b: p.b }; hsv = rgbToHsv(rgb); } sync(); });
    var prevNew = el('div', { class: 'sw-cd-prev-new' }), prevOld = el('div', { class: 'sw-cd-prev-old' });
    prevOld.style.background = cssOf(o.value, theme);
    var alphaRow = null, alphaInp = null;
    if (o.alpha) {
      alphaInp = el('input', { type: 'range', min: 0, max: 100, step: 1, value: Math.round((1 - a) * 100), class: 'sw-range' });
      alphaInp.addEventListener('input', function () { a = 1 - alphaInp.value / 100; sync(true); });
      alphaRow = el('label', { class: 'sw-cd-f wide' }, [el('span', { text: 'Transparency' }), alphaInp]);
    }
    var eye = window.EyeDropper ? el('button', { class: 'sw-btn', type: 'button', text: 'Eyedropper', onclick: function () { try { new window.EyeDropper().open().then(function (r) { var p = SW.color.parse(r.sRGBHex); rgb = { r: p.r, g: p.g, b: p.b }; hsv = rgbToHsv(rgb); sync(); }, function () { }); } catch (e) { /* ignore */ } } }) : null;
    function sync(fromDrag) {
      var h = SW.color.toHex(rgb);
      sv.style.background = 'hsl(' + hsv.h + ',100%,50%)';
      svThumb.style.left = hsv.s * 100 + '%'; svThumb.style.top = (1 - hsv.v) * 100 + '%'; hueThumb.style.top = hsv.h / 360 * 100 + '%';
      [fR, fG, fB, fH, fS, fL].forEach(function (f) { if (document.activeElement !== f.inp) f.inp.value = Math.round(f.get()); });
      if (document.activeElement !== hex) hex.value = h;
      prevNew.style.background = a < 1 ? UI.colorWithAlpha(h, a) : h;
    }
    var left = el('div', { class: 'sw-cd-left' }, [sv, hue]);
    var right = el('div', { class: 'sw-cd-right' }, [
      el('div', { class: 'sw-cd-prev' }, [el('div', { class: 'sw-cd-prevbox' }, [prevNew, prevOld]), el('div', { class: 'sw-cd-prevlbl' }, [el('span', { text: 'New' }), el('span', { text: 'Current' })])]),
      el('div', { class: 'sw-cd-fields' }, [fH.row, fR.row, fS.row, fG.row, fL.row, fB.row]),
      el('label', { class: 'sw-cd-f wide' }, [el('span', { text: 'Hex' }), hex]), alphaRow, eye
    ]);
    pCus.appendChild(el('div', { class: 'sw-cd-cols' }, [left, right]));
    var body = el('div', { class: 'sw-cd' }, [tabs, pStd, pCus]);
    sync();
    return UI.dialog({
      title: 'Colors', body: body, width: 460, className: 'sw-dlg-colors',
      buttons: [{ label: 'OK', primary: true, onClick: function () { var c = SW.color.toHex(rgb); if (a < 1) c = UI.colorWithAlpha(c, a); if (o.onPick) o.onPick(c); } }, { label: 'Cancel', cancel: true }]
    });
  };

  /* =====================================================================
     Grid picker (insert table size)
     ===================================================================== */
  UI.gridPickerNode = function (o, closeFn) {
    var R = o.rows || 8, C = o.cols || 10, label = el('div', { class: 'sw-gp-label', text: o.label || 'Insert Table' }), grid = el('div', { class: 'sw-gp-grid', style: { gridTemplateColumns: 'repeat(' + C + ', 18px)' } }), cells = [];
    for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) { var cell = el('div', { class: 'sw-gp-cell', 'data-r': r + 1, 'data-c': c + 1 }); cells.push(cell); grid.appendChild(cell); }
    function hl(rr, cc) {
      cells.forEach(function (n) { n.classList.toggle('on', +n.dataset.r <= rr && +n.dataset.c <= cc); });
      label.textContent = rr && cc ? cc + ' × ' + rr + (o.noun === false ? '' : ' ' + (o.noun || 'Table')) : (o.label || 'Insert Table');
    }
    grid.addEventListener('mousemove', function (e) { var t = e.target.closest('.sw-gp-cell'); if (t) hl(+t.dataset.r, +t.dataset.c); });
    grid.addEventListener('mouseleave', function () { hl(0, 0); });
    grid.addEventListener('click', function (e) { var t = e.target.closest('.sw-gp-cell'); if (!t) return; if (closeFn) closeFn(); if (o.onPick) safe(function () { o.onPick(+t.dataset.r, +t.dataset.c); }); });
    var box = el('div', { class: 'sw-gp' }, [label, grid]);
    return box;
  };
  UI.gridPicker = function (o) {
    o = o || {};
    if (o.container) { var n = UI.gridPickerNode(o, o.onDone); o.container.appendChild(n); return { el: n, close: function () { } }; }
    var inst = UI.menu(o.anchor || { x: 100, y: 100 }, [{ custom: function (box) { box.appendChild(UI.gridPickerNode(o, closeAllMenus)); } }].concat(o.extra || []), { className: 'sw-gp-menu' });
    return { el: inst && inst.el, close: closeAllMenus };
  };

  /* =====================================================================
     Side pane host (#sw-sidepane)
     ===================================================================== */
  var panes = {}, curPane = null, curCleanup = null, curApi = null, wantPane = null;
  function paneHost() { return document.getElementById('sw-sidepane'); }
  function paneWidth(def) { var w = (SW.settings.get('paneWidths') || {})[def.id]; return w || def.width || 320; }
  function showPane(id, opts) {
    var def = panes[id], host = paneHost();
    if (!def || !host) { wantPane = id; return false; }
    wantPane = null;
    if (curPane === id && !(opts && opts.rerender)) { host.hidden = false; return true; }
    hidePane(true);
    curPane = id;
    host.hidden = false; host.style.width = paneWidth(def) + 'px'; host.classList.add('sw-pane-host');
    host.setAttribute('data-pane', id);
    host.textContent = '';
    var titleEl = el('span', { class: 'sw-pane-title', text: fn(def.title) || id });
    var titleBtn = el('button', { class: 'sw-pane-titlebtn', type: 'button' }, [titleEl]);
    var head = el('div', { class: 'sw-pane-head' }, [titleBtn, el('span', { class: 'sw-spacer' }), el('button', { class: 'sw-pane-x', type: 'button', title: 'Close', 'aria-label': 'Close pane', onclick: function () { hidePane(); } }, [ic('x', 14)])]);
    var body = el('div', { class: 'sw-pane-body' });
    var grip = el('div', { class: 'sw-pane-grip', title: '' });
    host.appendChild(grip); host.appendChild(head); host.appendChild(body);
    grip.addEventListener('pointerdown', function (e) {
      e.preventDefault(); grip.setPointerCapture(e.pointerId);
      var sx = e.clientX, w0 = host.offsetWidth;
      function mv(ev) { host.style.width = U.clamp(w0 + (sx - ev.clientX), 220, Math.min(720, window.innerWidth - 300)) + 'px'; }
      function up() { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); var pw = Object.assign({}, SW.settings.get('paneWidths') || {}); pw[id] = host.offsetWidth; SW.settings.set('paneWidths', pw); }
      grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up);
    });
    var ddFn = def.dropdown || null;
    function setDd(f) { ddFn = f; titleBtn.classList.toggle('has-dd', !!f); if (f && !titleBtn.querySelector('.sw-pane-caret')) titleBtn.appendChild(ic('chevron-down', 12)); }
    titleBtn.addEventListener('click', function () { if (ddFn) UI.menu(titleBtn, ddFn); });
    var api = {
      id: id, container: body, header: head,
      close: function () { hidePane(); },
      setTitle: function (t) { titleEl.textContent = t; },
      setDropdown: setDd,
      refresh: function () { if (curPane === id) showPane(id, { rerender: true }); }
    };
    curApi = api; if (ddFn) setDd(ddFn);
    try {
      var r = def.render && def.render(body, api);
      curCleanup = typeof r === 'function' ? r : (r && typeof r.destroy === 'function' ? function () { r.destroy(); } : null);
    } catch (e) { console.error('[pane ' + id + ']', e); body.appendChild(el('div', { class: 'sw-pane-err', text: 'This pane failed to load: ' + e.message })); }
    if (def.onShow) safe(function () { def.onShow(body, api); });
    if (SW.store && SW.store.state.sidePane !== id) SW.store.setState({ sidePane: id });
    return true;
  }
  function hidePane(silent) {
    var host = paneHost(), id = curPane;
    if (id && panes[id] && panes[id].onHide) safe(function () { panes[id].onHide(); });
    if (curCleanup) { safe(curCleanup); curCleanup = null; }
    curPane = null; curApi = null;
    if (host && !silent) { host.hidden = true; host.textContent = ''; host.removeAttribute('data-pane'); }
    if (!silent && SW.store && SW.store.state.sidePane) SW.store.setState({ sidePane: null });
  }
  UI.pane = {
    register: function (def) {
      if (!def || !def.id) return; panes[def.id] = def;
      if (wantPane === def.id || (SW.store && SW.store.state.sidePane === def.id && curPane !== def.id && document.readyState !== 'loading')) showPane(def.id);
    },
    show: function (id, opts) { return showPane(id, opts); },
    hide: function () { hidePane(); },
    toggle: function (id) { if (curPane === id) hidePane(); else showPane(id); },
    current: function () { return curPane; },
    api: function () { return curApi; },
    get: function (id) { return panes[id] || null; },
    list: function () { return Object.keys(panes).map(function (k) { return panes[k]; }); },
    refresh: function () { if (curApi) curApi.refresh(); }
  };
  SW.bus.on('state:change', function (p) {
    if (!p || !p.keys || p.keys.indexOf('sidePane') < 0) return;
    var id = SW.store.state.sidePane;
    if (id && id !== curPane) showPane(id);
    else if (!id && curPane) hidePane(true), (function () { var h = paneHost(); if (h) { h.hidden = true; h.textContent = ''; } })();
  });
  SW.onReady(function () { var h = paneHost(); if (h && !curPane) h.hidden = true; var s = SW.store.state.sidePane || wantPane; if (s && panes[s]) showPane(s); }, 60);

  /* =====================================================================
     Form field helpers — SW.ui.field.*
     Every helper returns a Node with extra props: .get(), .set(v) and calls o.onChange(value) on user edits.
     ===================================================================== */
  var F = UI.field = {};
  /* row(label, control, {hint}) -> labelled row */
  F.row = function (label, control, o) {
    o = o || {};
    return el('div', { class: 'sw-field-row' + (o.className ? ' ' + o.className : '') }, [label != null ? el('label', { class: 'sw-field-lbl', text: label }) : null, el('div', { class: 'sw-field-ctl' }, [control]), o.hint ? el('div', { class: 'sw-field-hint', text: o.hint }) : null]);
  };
  /* section(title, children[], {collapsed, onToggle}) -> collapsible section (Format pane style) */
  F.section = function (title, children, o) {
    o = o || {};
    var body = el('div', { class: 'sw-sec-body' }, children || []);
    var head = el('button', { type: 'button', class: 'sw-sec-head' }, [ic('chevron-down', 12), el('span', { text: title })]);
    var sec = el('div', { class: 'sw-sec' + (o.collapsed ? ' collapsed' : '') }, [head, body]);
    head.addEventListener('click', function () { sec.classList.toggle('collapsed'); if (o.onToggle) o.onToggle(!sec.classList.contains('collapsed')); });
    sec.body = body;
    return sec;
  };
  /* numberInput({value, min, max, step, unit:'pt'|'%'|'°'|'"'|'px'|..., decimals, width, onChange(v), onInput(v), length:true (honours SW.ui.units; value in px)}) */
  F.numberInput = function (o) {
    o = o || {};
    var step = o.step || 1, dec = o.decimals != null ? o.decimals : (step < 1 ? 2 : 0), val = o.value;
    var inp = el('input', { class: 'sw-input sw-num-inp', type: 'text', inputmode: 'decimal', spellcheck: 'false', 'aria-label': o.label || null });
    var wrap = el('span', { class: 'sw-num' + (o.className ? ' ' + o.className : '') }, [inp]);
    if (o.width) wrap.style.width = o.width + 'px';
    function unit() { return o.length ? UI.units.label().trim() : (o.unit || ''); }
    function fmt(v) {
      if (v == null || v === '' || (typeof v === 'number' && isNaN(v))) return '';
      var n = o.length ? UI.units.toDisplay(v) : U.round(v, dec);
      var u = unit(); return n + (u ? (u === '"' || u === '%' || u === '°' ? u : ' ' + u) : '');
    }
    function parse(s) {
      if (o.length) { var px = UI.units.fromDisplay(String(s).replace(/\s+$/, '')); return isNaN(px) ? null : px; }
      var m = /-?\d*\.?\d+/.exec(String(s)); return m ? parseFloat(m[0]) : null;
    }
    function clampV(v) { if (o.min != null) v = Math.max(o.min, v); if (o.max != null) v = Math.min(o.max, v); return v; }
    function commit(v, input) {
      if (v == null) { inp.value = fmt(val); return; }
      v = clampV(v); val = v; inp.value = fmt(v);
      if (input && o.onInput) safe(function () { o.onInput(v); });
      if (o.onChange) safe(function () { o.onChange(v); });
    }
    function bump(d) { var cur = val == null ? (o.min != null ? o.min : 0) : val; var st = o.length ? UI.units.fromDisplay(step) : step; commit(U.round(cur + d * st, 6)); }
    var up = el('button', { type: 'button', class: 'sw-num-btn up', tabindex: '-1', 'aria-label': 'Increase' }, [ic('chevron-up', 10)]);
    var dn = el('button', { type: 'button', class: 'sw-num-btn dn', tabindex: '-1', 'aria-label': 'Decrease' }, [ic('chevron-down', 10)]);
    up.addEventListener('click', function () { bump(1); }); dn.addEventListener('click', function () { bump(-1); });
    wrap.appendChild(el('span', { class: 'sw-num-btns' }, [up, dn]));
    inp.addEventListener('change', function () { commit(parse(inp.value)); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); } else if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); commit(parse(inp.value)); }
    });
    inp.value = fmt(val);
    wrap.input = inp;
    wrap.get = function () { return val; };
    wrap.set = function (v) { val = v; if (document.activeElement !== inp) inp.value = fmt(v); };
    wrap.setDisabled = function (d) { inp.disabled = !!d; up.disabled = dn.disabled = !!d; wrap.classList.toggle('disabled', !!d); };
    if (o.disabled) wrap.setDisabled(true);
    return wrap;
  };
  /* slider({value, min=0, max=100, step=1, unit:'%', onInput(v), onChange(v), number:true}) -> range + numeric box */
  F.slider = function (o) {
    o = o || {};
    var min = o.min != null ? o.min : 0, max = o.max != null ? o.max : 100, step = o.step || 1;
    var r = el('input', { type: 'range', class: 'sw-range', min: min, max: max, step: step, value: o.value != null ? o.value : min });
    var num = o.number === false ? null : F.numberInput({ value: o.value, min: min, max: max, step: step, unit: o.unit, decimals: o.decimals, width: 72, onChange: function (v) { r.value = v; if (o.onChange) o.onChange(v); } });
    r.addEventListener('input', function () { var v = parseFloat(r.value); if (num) num.set(v); if (o.onInput) safe(function () { o.onInput(v); }); });
    r.addEventListener('change', function () { var v = parseFloat(r.value); if (o.onChange) safe(function () { o.onChange(v); }); });
    var w = el('span', { class: 'sw-slider' }, [r, num]);
    w.get = function () { return parseFloat(r.value); };
    w.set = function (v) { if (v == null) return; r.value = v; if (num) num.set(v); };
    return w;
  };
  /* select({options:[{v,l}]|[string], value, onChange(v), width}) */
  F.select = function (o) {
    o = o || {};
    var s = el('select', { class: 'sw-select', 'aria-label': o.label || null });
    function fill() {
      s.textContent = '';
      (fn(o.options) || []).forEach(function (op) {
        if (typeof op !== 'object') op = { v: op, l: String(op) };
        if (op.group) { var g = el('optgroup', { label: op.group }); (op.options || []).forEach(function (x) { g.appendChild(el('option', { value: String(x.v), text: x.l })); }); s.appendChild(g); return; }
        s.appendChild(el('option', { value: String(op.v), text: op.l != null ? op.l : String(op.v), disabled: op.disabled ? true : null }));
      });
    }
    fill();
    var map = {};
    function rawOf(str) { var opts = fn(o.options) || []; for (var i = 0; i < opts.length; i++) { var op = typeof opts[i] === 'object' ? opts[i] : { v: opts[i] }; if (String(op.v) === str) return op.v; } return str; }
    if (o.value != null) s.value = String(o.value);
    if (o.width) s.style.width = o.width + 'px';
    s.addEventListener('change', function () { if (o.onChange) safe(function () { o.onChange(rawOf(s.value)); }); });
    s.get = function () { return rawOf(s.value); };
    s.set = function (v) { s.value = v == null ? '' : String(v); };
    s.refill = function () { var v = s.value; fill(); s.value = v; };
    void map;
    return s;
  };
  /* checkbox({label, checked, onChange(bool)}) */
  F.checkbox = function (o) {
    o = o || {};
    var c = el('input', { type: 'checkbox', class: 'sw-check' }); c.checked = !!o.checked;
    var l = el('label', { class: 'sw-checkbox' }, [c, el('span', { text: o.label || '' })]);
    c.addEventListener('change', function () { if (o.onChange) safe(function () { o.onChange(c.checked); }); });
    l.input = c; l.get = function () { return c.checked; }; l.set = function (v) { c.checked = !!v; };
    return l;
  };
  /* radio({options:[{v,l}], value, onChange(v), name, inline}) */
  var radioN = 0;
  F.radio = function (o) {
    o = o || {};
    var name = o.name || ('swr' + (++radioN)), box = el('div', { class: 'sw-radios' + (o.inline ? ' inline' : ''), role: 'radiogroup' }), inputs = [];
    (o.options || []).forEach(function (op) {
      var r = el('input', { type: 'radio', name: name, value: String(op.v) }); r.checked = String(o.value) === String(op.v); r._v = op.v; inputs.push(r);
      r.addEventListener('change', function () { if (r.checked && o.onChange) safe(function () { o.onChange(op.v); }); });
      box.appendChild(el('label', { class: 'sw-radio' }, [r, el('span', { text: op.l })]));
    });
    box.get = function () { for (var i = 0; i < inputs.length; i++) if (inputs[i].checked) return inputs[i]._v; return null; };
    box.set = function (v) { inputs.forEach(function (r) { r.checked = String(r._v) === String(v); }); };
    return box;
  };
  /* colorButton({value, onChange(color|null), none:'No Fill'|bool, automatic, theme, alpha, label}) — swatch + dropdown */
  F.colorButton = function (o) {
    o = o || {};
    var val = o.value;
    var sw = el('span', { class: 'sw-cb-sw' });
    var b = el('button', { type: 'button', class: 'sw-colorbtn', 'aria-label': o.label || 'Color' }, [sw, ic('chevron-down', 10)]);
    function paint() { sw.style.background = val == null ? 'transparent' : cssOf(val, o.theme); sw.classList.toggle('none', val == null); }
    paint();
    b.addEventListener('click', function () {
      UI.colorPicker({ anchor: b, value: val, none: o.none, automatic: o.automatic, theme: o.theme, alpha: o.alpha, onPick: function (c) { val = c; paint(); if (o.onChange) o.onChange(c); } });
    });
    b.get = function () { return val; }; b.set = function (v) { val = v; paint(); };
    return b;
  };

  /* gradient stops editor: gradientEditor({fill, onChange(fill), theme}) */
  F.gradientEditor = function (o) {
    o = o || {};
    var g = U.clone(o.fill && o.fill.type === 'gradient' ? o.fill : { type: 'gradient', kind: 'linear', angle: 90, stops: [{ pos: 0, color: { scheme: 'accent1', lumMod: 0.2, lumOff: 0.8 } }, { pos: 1, color: { scheme: 'accent1' } }] });
    var sel = 0, box = el('div', { class: 'sw-grad' });
    function emit() { if (o.onChange) o.onChange(U.clone(g)); render(); }
    var bar = el('div', { class: 'sw-grad-bar' });
    function css() { return 'linear-gradient(90deg,' + g.stops.slice().sort(function (a, b) { return a.pos - b.pos; }).map(function (s) { return cssOf(s.color, o.theme) + ' ' + Math.round(s.pos * 100) + '%'; }).join(',') + ')'; }
    var kindSel = F.select({ options: [{ v: 'linear', l: 'Linear' }, { v: 'radial', l: 'Radial' }, { v: 'rect', l: 'Rectangular' }, { v: 'path', l: 'Path' }], value: g.kind, onChange: function (v) { g.kind = v; emit(); } });
    var angle = F.numberInput({ value: g.angle || 0, min: 0, max: 359, unit: '°', onChange: function (v) { g.angle = v; emit(); } });
    var stopColor = F.colorButton({ value: g.stops[0].color, theme: o.theme, onChange: function (c) { if (g.stops[sel]) { g.stops[sel].color = c || '#000000'; emit(); } } });
    var stopPos = F.numberInput({ value: 0, min: 0, max: 100, unit: '%', onChange: function (v) { if (g.stops[sel]) { g.stops[sel].pos = v / 100; emit(); } } });
    var addB = el('button', { type: 'button', class: 'sw-btn icon', title: 'Add gradient stop' }, [ic('plus', 14)]);
    var delB = el('button', { type: 'button', class: 'sw-btn icon', title: 'Remove gradient stop' }, [ic('minus', 14)]);
    addB.onclick = function () { var s = g.stops[sel] || g.stops[0]; var n = { pos: U.clamp(s.pos + 0.1, 0, 1), color: U.clone(s.color) }; g.stops.push(n); sel = g.stops.length - 1; emit(); };
    delB.onclick = function () { if (g.stops.length <= 2) return; g.stops.splice(sel, 1); sel = 0; emit(); };
    bar.addEventListener('pointerdown', function (e) {
      var r = bar.getBoundingClientRect(), p = U.clamp((e.clientX - r.left) / r.width, 0, 1), best = -1, bd = 1;
      g.stops.forEach(function (s, i) { var d = Math.abs(s.pos - p); if (d < bd) { bd = d; best = i; } });
      if (bd * r.width > 8) return; sel = best; render();
      bar.setPointerCapture(e.pointerId);
      function mv(ev) { g.stops[sel].pos = U.round(U.clamp((ev.clientX - r.left) / r.width, 0, 1), 3); render(); }
      function up() { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); emit(); }
      bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up);
    });
    function render() {
      bar.style.background = css(); bar.textContent = '';
      g.stops.forEach(function (s, i) { var t = el('span', { class: 'sw-grad-stop' + (i === sel ? ' sel' : '') }); t.style.left = s.pos * 100 + '%'; t.style.background = cssOf(s.color, o.theme); bar.appendChild(t); });
      var s0 = g.stops[sel]; if (s0) { stopColor.set(s0.color); stopPos.set(Math.round(s0.pos * 100)); }
      angle.parentNode && (angle.parentNode.parentNode.style.display = g.kind === 'linear' ? '' : 'none');
    }
    box.appendChild(F.row('Type', kindSel));
    box.appendChild(F.row('Angle', angle));
    box.appendChild(F.row('Gradient stops', el('div', { class: 'sw-grad-wrap' }, [bar, addB, delB])));
    box.appendChild(F.row('Color', stopColor));
    box.appendChild(F.row('Position', stopPos));
    render();
    box.get = function () { return U.clone(g); };
    return box;
  };
  /* fillEditor(fill, onChange(fill), {theme, allowNone=true, kinds:['none','solid','gradient','image','pattern']}) */
  var PATTERNS = ['pct5', 'pct10', 'pct20', 'pct25', 'pct30', 'pct40', 'pct50', 'pct60', 'pct70', 'pct75', 'pct80', 'pct90', 'horz', 'vert', 'ltHorz', 'ltVert', 'dkHorz', 'dkVert', 'narHorz', 'narVert', 'dashHorz', 'dashVert', 'cross', 'dnDiag', 'upDiag', 'ltDnDiag', 'ltUpDiag', 'dkDnDiag', 'dkUpDiag', 'wdDnDiag', 'wdUpDiag', 'dashDnDiag', 'dashUpDiag', 'diagCross', 'smCheck', 'lgCheck', 'smGrid', 'lgGrid', 'dotGrid', 'smConfetti', 'lgConfetti', 'horzBrick', 'diagBrick', 'solidDmnd', 'openDmnd', 'dotDmnd', 'plaid', 'sphere', 'weave', 'divot', 'shingle', 'wave', 'trellis', 'zigZag'];
  F.PATTERNS = PATTERNS;
  F.fillEditor = function (fill, onChange, o) {
    o = o || {};
    var cur = U.clone(fill) || { type: 'none' }, box = el('div', { class: 'sw-filled' }), detail = el('div', { class: 'sw-filled-detail' });
    var kinds = o.kinds || ['none', 'solid', 'gradient', 'image', 'pattern'];
    var LBL = { none: 'No fill', solid: 'Solid fill', gradient: 'Gradient fill', image: 'Picture or texture fill', pattern: 'Pattern fill' };
    function emit() { if (onChange) safe(function () { onChange(U.clone(cur)); }); }
    var rad = F.radio({ options: kinds.map(function (k) { return { v: k, l: LBL[k] }; }), value: cur.type, onChange: function (k) {
      var col = cur.color || (cur.stops && cur.stops[0] && cur.stops[0].color) || { scheme: 'accent1' };
      if (k === 'none') cur = { type: 'none' };
      else if (k === 'solid') cur = { type: 'solid', color: col };
      else if (k === 'gradient') cur = { type: 'gradient', kind: 'linear', angle: 90, stops: [{ pos: 0, color: SW.color.lighten(col, 0.6) }, { pos: 1, color: col }] };
      else if (k === 'pattern') cur = { type: 'pattern', pattern: 'pct50', fg: col, bg: { scheme: 'bg1' } };
      else if (k === 'image') cur = { type: 'image', src: cur.src || '', mode: 'stretch' };
      renderDetail(); if (k !== 'image') emit();
    } });
    function alphaSlider(get, set) {
      return F.row('Transparency', F.slider({ value: Math.round((1 - UI.colorAlpha(get())) * 100), min: 0, max: 100, unit: '%', onChange: function (v) { set(UI.colorWithAlpha(get(), 1 - v / 100)); emit(); } }));
    }
    function renderDetail() {
      detail.textContent = '';
      if (cur.type === 'solid') {
        detail.appendChild(F.row('Color', F.colorButton({ value: cur.color, theme: o.theme, onChange: function (c) { cur.color = c || '#000000'; emit(); renderDetail(); } })));
        detail.appendChild(alphaSlider(function () { return cur.color; }, function (c) { cur.color = c; }));
      } else if (cur.type === 'gradient') {
        detail.appendChild(F.gradientEditor({ fill: cur, theme: o.theme, onChange: function (g) { cur = g; emit(); } }));
      } else if (cur.type === 'pattern') {
        var grid = el('div', { class: 'sw-pat-grid' });
        PATTERNS.forEach(function (p) {
          var b = el('button', { type: 'button', class: 'sw-pat' + (cur.pattern === p ? ' sel' : ''), title: p });
          var R = SW.render && SW.render.fillCss;
          if (R) { try { var cs = R({ type: 'pattern', pattern: p, fg: '#333', bg: '#fff' }, null, 24, 24); Object.keys(cs).forEach(function (k) { b.style[k] = cs[k]; }); } catch (e) { b.textContent = p.slice(0, 2); } }
          b.onclick = function () { cur.pattern = p; emit(); renderDetail(); };
          grid.appendChild(b);
        });
        detail.appendChild(grid);
        detail.appendChild(F.row('Foreground', F.colorButton({ value: cur.fg, theme: o.theme, onChange: function (c) { cur.fg = c || '#000000'; emit(); renderDetail(); } })));
        detail.appendChild(F.row('Background', F.colorButton({ value: cur.bg, theme: o.theme, onChange: function (c) { cur.bg = c || '#ffffff'; emit(); renderDetail(); } })));
      } else if (cur.type === 'image') {
        var ins = el('button', { type: 'button', class: 'sw-btn', text: 'Insert…' });
        ins.onclick = function () {
          U.pickFiles('image/*').then(function (files) { if (!files.length) return; return SW.media.add(files[0]).then(function (ref) { cur.src = ref; emit(); renderDetail(); }); });
        };
        detail.appendChild(F.row('Picture source', ins));
        if (cur.src) { var th = el('div', { class: 'sw-filled-thumb' }); th.style.backgroundImage = 'url("' + SW.media.url(cur.src) + '")'; detail.appendChild(th); }
        detail.appendChild(F.checkbox({ label: 'Tile picture as texture', checked: cur.mode === 'tile', onChange: function (v) { cur.mode = v ? 'tile' : 'stretch'; if (cur.src) emit(); } }));
        detail.appendChild(F.row('Transparency', F.slider({ value: Math.round((cur.alpha == null ? 0 : 1 - cur.alpha) * 100), min: 0, max: 100, unit: '%', onChange: function (v) { cur.alpha = 1 - v / 100; if (cur.src) emit(); } })));
      }
    }
    box.appendChild(rad); box.appendChild(detail); renderDetail();
    box.get = function () { return U.clone(cur); };
    box.set = function (f) { cur = U.clone(f) || { type: 'none' }; rad.set(cur.type); renderDetail(); };
    return box;
  };
  /* lineEditor(line, onChange(line), {theme, arrows:true}) */
  var DASHES = [['solid', 'Solid'], ['sysDot', 'Round Dot'], ['sysDash', 'Square Dot'], ['dash', 'Dash'], ['dashDot', 'Dash Dot'], ['lgDash', 'Long Dash'], ['lgDashDot', 'Long Dash Dot'], ['lgDashDotDot', 'Long Dash Dot Dot']];
  F.DASHES = DASHES;
  F.lineEditor = function (line, onChange, o) {
    o = o || {};
    var cur = U.clone(line) || { type: 'none' }, box = el('div', { class: 'sw-lineed' }), detail = el('div');
    function emit() { if (onChange) safe(function () { onChange(U.clone(cur)); }); }
    var rad = F.radio({ options: [{ v: 'none', l: 'No line' }, { v: 'solid', l: 'Solid line' }, { v: 'gradient', l: 'Gradient line' }], value: cur.type || 'solid', onChange: function (k) {
      cur.type = k; if (k !== 'none') { cur.color = cur.color || { scheme: 'accent1' }; cur.w = cur.w || 1; }
      if (k === 'gradient' && !cur.stops) cur.stops = [{ pos: 0, color: SW.color.lighten(cur.color, 0.5) }, { pos: 1, color: cur.color }];
      renderDetail(); emit();
    } });
    function headSel(key, label) {
      var h = cur[key] || { type: 'none' };
      return F.row(label, F.select({ options: [{ v: 'none', l: 'None' }, { v: 'triangle', l: 'Arrow' }, { v: 'stealth', l: 'Stealth Arrow' }, { v: 'arrow', l: 'Open Arrow' }, { v: 'diamond', l: 'Diamond' }, { v: 'oval', l: 'Oval' }], value: h.type, onChange: function (v) { cur[key] = v === 'none' ? undefined : { type: v, w: (cur[key] && cur[key].w) || 'med', len: (cur[key] && cur[key].len) || 'med' }; if (!cur[key]) delete cur[key]; emit(); } }));
    }
    function renderDetail() {
      detail.textContent = '';
      if (cur.type === 'none') return;
      detail.appendChild(F.row('Color', F.colorButton({ value: cur.color, theme: o.theme, onChange: function (c) { cur.color = c || '#000000'; emit(); renderDetail(); } })));
      detail.appendChild(F.row('Transparency', F.slider({ value: Math.round((1 - UI.colorAlpha(cur.color)) * 100), min: 0, max: 100, unit: '%', onChange: function (v) { cur.color = UI.colorWithAlpha(cur.color, 1 - v / 100); emit(); } })));
      detail.appendChild(F.row('Width', F.numberInput({ value: cur.w == null ? 0.75 : cur.w, min: 0, max: 1584, step: 0.25, unit: 'pt', decimals: 2, onChange: function (v) { cur.w = v; emit(); } })));
      detail.appendChild(F.row('Compound type', F.select({ options: [{ v: 'sng', l: 'Single' }, { v: 'dbl', l: 'Double' }, { v: 'thickThin', l: 'Thick Thin' }, { v: 'thinThick', l: 'Thin Thick' }, { v: 'tri', l: 'Triple' }], value: cur.compound || 'sng', onChange: function (v) { cur.compound = v; emit(); } })));
      detail.appendChild(F.row('Dash type', F.select({ options: DASHES.map(function (d) { return { v: d[0], l: d[1] }; }), value: cur.dash || 'solid', onChange: function (v) { cur.dash = v; emit(); } })));
      detail.appendChild(F.row('Cap type', F.select({ options: [{ v: 'flat', l: 'Flat' }, { v: 'round', l: 'Round' }, { v: 'square', l: 'Square' }], value: cur.cap || 'flat', onChange: function (v) { cur.cap = v; emit(); } })));
      detail.appendChild(F.row('Join type', F.select({ options: [{ v: 'round', l: 'Round' }, { v: 'bevel', l: 'Bevel' }, { v: 'miter', l: 'Miter' }], value: cur.join || 'round', onChange: function (v) { cur.join = v; emit(); } })));
      if (o.arrows !== false) { detail.appendChild(headSel('head', 'Begin arrow type')); detail.appendChild(headSel('tail', 'End arrow type')); }
    }
    box.appendChild(rad); box.appendChild(detail); renderDetail();
    box.get = function () { return U.clone(cur); };
    box.set = function (l) { cur = U.clone(l) || { type: 'none' }; rad.set(cur.type); renderDetail(); };
    return box;
  };
  /* shadowEditor(shadow|null, onChange(shadow|null), {theme}) */
  F.shadowEditor = function (sh, onChange, o) {
    o = o || {};
    var cur = U.clone(sh) || null, box = el('div', { class: 'sw-fxed' });
    function emit() { if (onChange) safe(function () { onChange(U.clone(cur)); }); }
    function ensure() { if (!cur) cur = { type: 'outer', color: 'rgba(0,0,0,0.4)', blur: 4, dist: 3, angle: 45 }; }
    function num(label, key, min, max, unit, def) {
      return F.row(label, F.numberInput({ value: cur ? (cur[key] != null ? cur[key] : def) : def, min: min, max: max, unit: unit, step: key === 'scale' ? 1 : 1, onChange: function (v) { ensure(); cur[key] = key === 'scale' ? v / 100 : v; emit(); } }));
    }
    function render() {
      box.textContent = '';
      box.appendChild(F.checkbox({ label: 'Shadow', checked: !!cur, onChange: function (v) { if (v) ensure(); else cur = null; emit(); render(); } }));
      if (!cur) return;
      box.appendChild(F.row('Type', F.select({ options: [{ v: 'outer', l: 'Outer' }, { v: 'inner', l: 'Inner' }, { v: 'perspective', l: 'Perspective' }], value: cur.type, onChange: function (v) { cur.type = v; emit(); } })));
      box.appendChild(F.row('Color', F.colorButton({ value: cur.color, theme: o.theme, onChange: function (c) { cur.color = c || '#000000'; emit(); } })));
      box.appendChild(F.row('Transparency', F.slider({ value: Math.round((1 - UI.colorAlpha(cur.color)) * 100), unit: '%', onChange: function (v) { cur.color = UI.colorWithAlpha(cur.color, 1 - v / 100); emit(); } })));
      box.appendChild(num('Blur', 'blur', 0, 100, 'pt', 4));
      box.appendChild(num('Angle', 'angle', 0, 359, '°', 45));
      box.appendChild(num('Distance', 'dist', 0, 200, 'pt', 3));
    }
    render();
    box.get = function () { return U.clone(cur); };
    return box;
  };
  /* glowEditor(glow|null, onChange(glow|null), {theme}) */
  F.glowEditor = function (gl, onChange, o) {
    o = o || {};
    var cur = U.clone(gl) || null, box = el('div', { class: 'sw-fxed' });
    function emit() { if (onChange) safe(function () { onChange(U.clone(cur)); }); }
    function render() {
      box.textContent = '';
      box.appendChild(F.checkbox({ label: 'Glow', checked: !!cur, onChange: function (v) { cur = v ? { color: { scheme: 'accent1', alpha: 0.6 }, radius: 8 } : null; emit(); render(); } }));
      if (!cur) return;
      box.appendChild(F.row('Color', F.colorButton({ value: cur.color, theme: o.theme, onChange: function (c) { cur.color = c || '#000000'; emit(); } })));
      box.appendChild(F.row('Size', F.numberInput({ value: cur.radius, min: 0, max: 150, unit: 'pt', onChange: function (v) { cur.radius = v; emit(); } })));
      box.appendChild(F.row('Transparency', F.slider({ value: Math.round((1 - UI.colorAlpha(cur.color)) * 100), unit: '%', onChange: function (v) { cur.color = UI.colorWithAlpha(cur.color, 1 - v / 100); emit(); } })));
    }
    render();
    box.get = function () { return U.clone(cur); };
    return box;
  };
})();
