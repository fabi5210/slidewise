/* js/ui/master-view.js — OWNER: D agent. Slide Master view: edit masters and layouts; Slide Master ribbon tab.
   Public: SW.masterView.open(), close(), leave(), renderThumbs(host), select(kind,id), insertLayout(), duplicateLayout(), deleteLayout(),
     rename(name), insertPlaceholder(type), toggleTitle(), toggleFooters() */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el, M = SW.model;
  function st() { return SW.store.state; }
  function deck() { return st().deck; }
  function inMaster() { return st().view === 'master'; }
  function layoutNow() { return inMaster() && st().editing.kind === 'layout' ? SW.store.container() : null; }
  function masterNow() { var c = SW.store.container(); return c && c.layouts ? c : c && c.masterId ? M.findMaster(deck(), c.masterId) : deck().masters[0]; }
  function users(layoutId) { return deck().slides.filter(function (s) { return s.layoutId === layoutId; }).length; }

  function select(kind, id) { SW.store.setState({ selection: [], editing: { kind: kind, id: id } }); }
  function open() {
    if (SW.text && SW.text.isEditing && SW.text.isEditing()) SW.text.endEdit(true);
    var s = SW.store.currentSlide(), f = s && M.findLayout(deck(), s.layoutId);
    SW.store.setState({ view: 'master', selection: [], editing: f ? { kind: 'layout', id: f.layout.id } : { kind: 'master', id: deck().masters[0].id } });
    if (SW.ribbon && SW.ribbon.showTab) SW.ribbon.showTab('slidemaster');
  }
  function leave() { SW.store.setState({ selection: [], editing: { kind: 'slide', id: st().currentSlideId } }); }
  function close() {
    if (!inMaster()) return;
    if (SW.text && SW.text.isEditing && SW.text.isEditing()) SW.text.endEdit(true);
    leave();
    if (SW.views) SW.views.set('normal'); else SW.store.setState({ view: 'normal' });
    if (SW.ribbon && SW.ribbon.showTab) SW.ribbon.showTab('home');
  }

  function thumbNode(c, w) {
    var d = deck(), k = w / d.size.w;
    var frame = el('div', { class: 'sw-thumb-frame', style: { width: w + 'px', height: Math.round(d.size.h * k) + 'px' } });
    try {
      if (SW.render && SW.render.container) {
        var n = SW.render.container(d, c, { mode: 'thumb', prompts: true });
        n.style.position = 'absolute'; n.style.left = '0'; n.style.top = '0'; n.style.transformOrigin = '0 0'; n.style.transform = 'scale(' + k + ')';
        frame.appendChild(n);
      } else if (SW.slides) frame.innerHTML = SW.slides.ui.layoutPreviewSvg(c, d.size);
    } catch (e) { console.error('[master thumb]', e); }
    return frame;
  }
  function renderThumbs(host) {
    var top = host.scrollTop, w = Math.max(60, (host.clientWidth || 200) - 40), e = st().editing;
    host.textContent = '';
    var list = el('div', { class: 'sw-master-list', role: 'listbox', 'aria-label': 'Slide masters and layouts' });
    deck().masters.forEach(function (m) {
      function item(c, kind, width) {
        var title = kind === 'master' ? m.theme.name + ' Slide Master' : c.name + ' Layout: used by ' + users(c.id) + ' slide(s)';
        return el('button', { type: 'button', class: 'sw-master-item ' + kind + (e.id === c.id ? ' selected' : ''), title: title, 'aria-label': title, 'data-id': c.id,
          onclick: function () { select(kind, c.id); },
          oncontextmenu: function (ev) { ev.preventDefault(); select(kind, c.id); SW.ui.contextMenu(ev.clientX, ev.clientY, [{ label: 'Insert Layout', cmd: 'master.insertLayout' }, { label: 'Duplicate Layout', cmd: 'master.duplicateLayout' }, { label: 'Delete Layout', cmd: 'master.deleteLayout' }, { label: 'Rename…', cmd: 'master.rename' }]); } },
          [thumbNode(c, width)]);
      }
      list.appendChild(item(m, 'master', w));
      m.layouts.forEach(function (l) { list.appendChild(item(l, 'layout', w - 22)); });
    });
    host.appendChild(list);
    host.scrollTop = top;
    var sel = list.querySelector('.selected'); if (sel) sel.scrollIntoView({ block: 'nearest' });
  }

  function insertLayout() {
    var mid = masterNow().id, id = null;
    SW.store.mutate('Insert Layout', function (d) {
      var m = M.findMaster(d, mid);
      var def = M.LAYOUT_DEFS.filter(function (x) { return x.type === 'titleOnly'; })[0];
      var l = M.newLayout(m.id, def, d.size);
      l.type = 'cust';
      var n = 1; while (m.layouts.some(function (x) { return x.name === n + '_Custom Layout'; })) n++;
      l.name = n + '_Custom Layout';
      l.elements.forEach(function (e) { delete e.x; delete e.y; delete e.w; delete e.h; });
      var cur = layoutNow(), at = cur ? m.layouts.map(function (x) { return x.id; }).indexOf(cur.id) + 1 : m.layouts.length;
      m.layouts.splice(at, 0, l); id = l.id;
    });
    if (id) select('layout', id);
  }
  function duplicateLayout() {
    var cur = layoutNow(); if (!cur) return;
    var src = cur.id, mid = cur.masterId, id = null;
    SW.store.mutate('Duplicate Layout', function (d) {
      var m = M.findMaster(d, mid), i = m.layouts.map(function (x) { return x.id; }).indexOf(src), c = U.clone(m.layouts[i]);
      c.id = id = U.uid('lay'); c.name = '1_' + c.name; c.type = 'cust';
      M.walk(c.elements, function (e) { e.id = U.uid('e'); });
      m.layouts.splice(i + 1, 0, c);
    });
    if (id) select('layout', id);
  }
  function deleteLayout() {
    var cur = layoutNow(); if (!cur) return;
    if (users(cur.id)) { SW.ui.toast('This layout is used by ' + users(cur.id) + ' slide(s) and cannot be deleted', 'warn'); return; }
    if (masterNow().layouts.length < 2) return;
    var id = cur.id, mid = cur.masterId;
    select('master', mid);
    SW.store.mutate('Delete Layout', function (d) { var m = M.findMaster(d, mid); m.layouts = m.layouts.filter(function (l) { return l.id !== id; }); });
  }
  function rename(name) {
    var c = SW.store.container(); if (!c) return;
    var id = c.id, isMaster = !!c.layouts;
    function apply(v) { if (!v || !v.trim()) return; SW.store.mutate('Rename', function (d) { var t = isMaster ? M.findMaster(d, id) : M.findLayout(d, id).layout; t.name = v.trim(); }); }
    if (typeof name === 'string') apply(name); else SW.ui.prompt(isMaster ? 'Master name:' : 'Layout name:', c.name, { title: 'Rename' }).then(apply);
  }
  function mutateLayout(label, fn) {
    var cur = layoutNow(); if (!cur) return;
    var id = cur.id;
    SW.store.mutate(label, function (d) { var f = M.findLayout(d, id); if (f) fn(f.layout, d); });
  }
  var PH_LABEL = { obj: 'Content', body: 'Text', pic: 'Picture', chart: 'Chart', tbl: 'Table', dgm: 'SmartArt', media: 'Media' };
  function insertPlaceholder(type) {
    type = type || 'obj';
    var id = null;
    mutateLayout('Insert Placeholder', function (l, d) {
      var idx = 10; l.elements.forEach(function (e) { if (e.placeholder && e.placeholder.idx >= idx) idx = e.placeholder.idx + 1; });
      var ph = M.makePlaceholder(type, idx, d.size.w * 0.3, d.size.h * 0.32, d.size.w * 0.4, d.size.h * 0.4);
      ph.name = PH_LABEL[type] + ' Placeholder';
      l.elements.push(ph); id = ph.id;
    });
    if (id) SW.store.select([id]);
  }
  function hasType(types) { var l = layoutNow(); return !!l && l.elements.some(function (e) { return e.placeholder && types.indexOf(e.placeholder.type) >= 0; }); }
  function toggleTitle() {
    mutateLayout('Title', function (l, d) {
      var on = l.elements.some(function (e) { return e.placeholder && /title/i.test(e.placeholder.type) && e.placeholder.type !== 'subTitle'; });
      if (on) l.elements = l.elements.filter(function (e) { return !(e.placeholder && (e.placeholder.type === 'title' || e.placeholder.type === 'ctrTitle')); });
      else { var ph = M.makePlaceholder('title', 0, 0, 0, 0, 0); delete ph.x; delete ph.y; delete ph.w; delete ph.h; l.elements.push(ph); }
    });
  }
  function toggleFooters() {
    mutateLayout('Footers', function (l) {
      var foot = ['dt', 'ftr', 'sldNum'];
      var on = l.elements.some(function (e) { return e.placeholder && foot.indexOf(e.placeholder.type) >= 0; });
      if (on) l.elements = l.elements.filter(function (e) { return !(e.placeholder && foot.indexOf(e.placeholder.type) >= 0); });
      else foot.forEach(function (t, i) { var ph = M.makePlaceholder(t, i + 2, 0, 0, 0, 0, t === 'sldNum' ? { text: { paras: [{ runs: [{ t: '‹#›', field: 'slidenum' }] }] } } : null); delete ph.x; delete ph.y; delete ph.w; delete ph.h; l.elements.push(ph); });
    });
  }

  SW.masterView = { open: open, close: close, leave: leave, select: select, renderThumbs: renderThumbs, insertLayout: insertLayout, duplicateLayout: duplicateLayout, deleteLayout: deleteLayout, rename: rename, insertPlaceholder: insertPlaceholder, toggleTitle: toggleTitle, toggleFooters: toggleFooters };

  SW.onReady(function () {
    var onLayout = function () { return !!layoutNow(); };
    function reg(id, label, run, o) { SW.cmd.register(id, Object.assign({ label: label, run: run }, o || {})); }
    reg('master.open', 'Slide Master', open, { icon: 'd-master' });
    reg('master.close', 'Close Master View', close, { icon: 'd-close', isEnabled: inMaster });
    reg('master.insertLayout', 'Insert Layout', insertLayout, { icon: 'd-addlayout', isEnabled: inMaster });
    reg('master.duplicateLayout', 'Duplicate Layout', duplicateLayout, { icon: 'p-duplicate', isEnabled: onLayout });
    reg('master.deleteLayout', 'Delete Layout', deleteLayout, { icon: 'delete', isEnabled: onLayout });
    reg('master.rename', 'Rename', rename, { icon: 'd-rename', isEnabled: inMaster });
    reg('master.placeholder', 'Insert Placeholder', insertPlaceholder, { isEnabled: onLayout });
    reg('master.title', 'Title', toggleTitle, { isEnabled: onLayout });
    reg('master.footers', 'Footers', toggleFooters, { isEnabled: onLayout });
    SW.bus.on('edit:target', function () { if (inMaster() && SW.thumbs) SW.thumbs.refresh(); });
    /* undo can remove the layout being edited: stay inside master view */
    SW.bus.on('deck:change', function () { if (inMaster() && st().editing.kind === 'slide') select('master', deck().masters[0].id); });
    if (!SW.ribbon) return;
    SW.ribbon.addGroup('slidemaster', { id: 'edit-master', label: 'Edit Master', order: 10, controls: [
      { type: 'button', id: 'd-insertlayout', label: 'Insert Layout', icon: 'd-addlayout', size: 'large', cmd: 'master.insertLayout' },
      { type: 'col', controls: [
        { type: 'button', id: 'd-duplayout', label: 'Duplicate', icon: 'p-duplicate', size: 'small', cmd: 'master.duplicateLayout' },
        { type: 'button', id: 'd-dellayout', label: 'Delete', icon: 'delete', size: 'small', cmd: 'master.deleteLayout' },
        { type: 'button', id: 'd-rename', label: 'Rename', icon: 'd-rename', size: 'small', cmd: 'master.rename' }] }] });
    SW.ribbon.addGroup('slidemaster', { id: 'master-layout', label: 'Master Layout', order: 20, controls: [
      { type: 'menu', id: 'd-insph', label: 'Insert Placeholder', icon: 'd-placeholder', size: 'large', menu: function () { return Object.keys(PH_LABEL).map(function (k) { return { label: PH_LABEL[k], cmd: 'master.placeholder', args: k }; }); } },
      { type: 'col', controls: [
        { type: 'check', id: 'd-title', label: 'Title', cmd: 'master.title', get: function () { return hasType(['title', 'ctrTitle']); } },
        { type: 'check', id: 'd-footers', label: 'Footers', cmd: 'master.footers', get: function () { return hasType(['dt', 'ftr', 'sldNum']); } }] }] });
    SW.ribbon.addGroup('slidemaster', { id: 'edit-theme', label: 'Edit Theme', order: 30, controls: [
      { type: 'menu', id: 'd-m-themes', label: 'Themes', icon: 'd-colors', size: 'large', menu: function () { return SW.design.themeDefs.map(function (t) { return { label: t.name, cmd: 'design.theme', args: t.id }; }); } },
      { type: 'menu', id: 'd-m-variants', label: 'Variants', icon: 'd-fonts', size: 'large', menu: function () { return SW.design.variantMenu(); } },
      { type: 'button', id: 'd-m-bg', label: 'Format Background', icon: 'd-bg', size: 'large', cmd: 'bg.format' },
      { type: 'menu', id: 'd-m-size', label: 'Slide Size', icon: 'd-size', size: 'large', menu: function () { return SW.slideSize.menu(); } }] });
    SW.ribbon.addGroup('slidemaster', { id: 'close-master', label: 'Close', order: 40, controls: [{ type: 'button', id: 'd-closemaster', label: 'Close Master', icon: 'd-close', size: 'large', cmd: 'master.close' }] });
  }, 75);

  if (SW.icons) {
    SW.icons.register('d-master', '<rect x="3" y="3" width="14" height="10" rx="1"/><rect x="9" y="15" width="12" height="6" rx="1"/><path d="M6 13v5h3M6 6h8"/>');
    SW.icons.register('d-close', '<rect x="3.500" y="4.500" width="17" height="15" rx="1"/><path d="M9 9l6 6M15 9l-6 6"/>');
    SW.icons.register('d-addlayout', '<rect x="3" y="4" width="14" height="11" rx="1"/><path d="M3 8h14M18 13v8M14 17h8"/>');
    SW.icons.register('d-rename', '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>');
    SW.icons.register('d-placeholder', '<rect x="4" y="5" width="16" height="14" stroke-dasharray="3 2"/><path d="M12 9v6M9 12h6"/>');
  }
})();
