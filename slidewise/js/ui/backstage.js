/* js/ui/backstage.js — OWNER: UI agent. File tab (backstage view): Home, New, Open, Info, Save, Save As, Print, Export, Close, Options.
   Classic script (no modules). Attach to window.SW. See /SPEC.md.

   SW.backstage.open(pageId?) / close() / isOpen()
   SW.backstage.registerPage({id, label, icon, order, render(container, api) | cmd, separatorBefore})   — other modules may add/replace pages
   Optional integrations (used when present): SW.templates.list() -> [{id,name,thumb?:Node|url, description}] + SW.templates.create(id) ;
   SW.io.recentFiles() -> [{name, date, open()}] */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  var pages = {}, isOpen = false, cur = null, host = null;
  function ic(n, s) { return SW.icons.resolve(n, s || 18); }
  function has(c) { return SW.cmd.has(c); }
  function run(c, a) { close(); setTimeout(function () { SW.cmd.run(c, a); }, 0); }

  var B = SW.backstage = {
    open: function (id) { openBs(id); },
    close: function () { close(); },
    isOpen: function () { return isOpen; },
    registerPage: function (p) { if (p && p.id) pages[p.id] = Object.assign(pages[p.id] || {}, p); if (isOpen) renderNav(); },
    refresh: function () { if (isOpen) show(cur); }
  };

  function sorted() { return Object.keys(pages).map(function (k) { return pages[k]; }).filter(function (p) { return !p.cmd || has(p.cmd) || p.render; }).filter(function (p) { return !p.visible || p.visible(); }).sort(function (a, b) { return a.order - b.order; }); }
  function openBs(id) {
    host = document.getElementById('sw-backstage'); if (!host) return;
    if (SW.text && SW.text.isEditing && SW.text.isEditing()) SW.text.endEdit(true);
    SW.ui.closeMenus && SW.ui.closeMenus();
    isOpen = true; host.hidden = false; host.classList.add('sw-bs');
    renderNav();
    show(id || 'home');
    SW.bus.emit('backstage', { open: true });
  }
  function close() {
    if (!isOpen) return;
    isOpen = false; if (host) { host.hidden = true; host.textContent = ''; }
    SW.bus.emit('backstage', { open: false });
  }
  var nav = null, main = null;
  function renderNav() {
    host.textContent = '';
    nav = el('nav', { class: 'sw-bs-nav', 'aria-label': 'File' });
    main = el('div', { class: 'sw-bs-main', role: 'main' });
    nav.appendChild(el('button', { class: 'sw-bs-back', type: 'button', 'aria-label': 'Back', title: 'Back (Esc)', onclick: close }, [ic('back', 18), el('span', { text: 'Back' })]));
    sorted().forEach(function (p) {
      if (p.separatorBefore) nav.appendChild(el('div', { class: 'sw-bs-navsep' }));
      var b = el('button', { class: 'sw-bs-item', type: 'button', 'data-page': p.id }, [ic(p.icon || 'file', 18), el('span', { text: p.label })]);
      b.addEventListener('click', function () { if (p.render) show(p.id); else run(p.cmd, p.args); });
      nav.appendChild(b);
    });
    host.appendChild(nav); host.appendChild(main);
  }
  function show(id) {
    var p = pages[id] && pages[id].render ? pages[id] : pages.home;
    cur = p.id;
    U.$$('.sw-bs-item', nav).forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-page') === cur); });
    main.textContent = '';
    try { p.render(main, { close: close, show: show, run: run }); } catch (e) { console.error('[backstage ' + id + ']', e); main.appendChild(el('div', { text: 'This page failed to load.' })); }
  }
  document.addEventListener('keydown', function (e) { if (isOpen && e.key === 'Escape' && !document.querySelector('.sw-dlg')) { e.preventDefault(); e.stopPropagation(); close(); } }, true);

  /* ------------------------------------------------------------------ page helpers */
  function big(icon, title, sub, onClick) { return el('button', { class: 'sw-bs-big', type: 'button', onclick: onClick }, [ic(icon, 32), el('div', null, [el('b', { text: title }), sub ? el('span', { class: 'sw-bs-sub', text: sub }) : null])]); }
  function blankThumb() { return el('div', { class: 'sw-bs-thumb' }, [el('div', { style: { font: '300 15px var(--sw-font)', color: '#444' }, text: 'Blank Presentation' })]); }
  function templates() { try { return SW.templates && typeof SW.templates.list === 'function' ? SW.templates.list() || [] : []; } catch (e) { return []; } }
  function newCards(limit) {
    var cards = el('div', { class: 'sw-bs-cards' });
    if (has('file.new')) cards.appendChild(el('button', { class: 'sw-bs-card', type: 'button', onclick: function () { run('file.new'); } }, [blankThumb(), el('div', { class: 'sw-bs-cap', text: 'Blank Presentation' })]));
    templates().filter(function (t) { return !(has('file.new') && /^blank/i.test(t.id + ' ' + t.name) && /blank/i.test(t.name)); }).slice(0, limit || 99).forEach(function (t) {
      var th = el('div', { class: 'sw-bs-thumb' });
      try {
        var n = typeof t.thumb === 'function' ? t.thumb(196) : t.thumb;
        if (n && n.nodeType) th.appendChild(n); else if (typeof n === 'string') th.style.background = 'url("' + n + '") center/cover';
        else th.appendChild(el('div', { style: { font: '600 14px var(--sw-font)' }, text: t.name }));
      } catch (e) { th.textContent = t.name; }
      cards.appendChild(el('button', { class: 'sw-bs-card', type: 'button', title: t.description || t.name, onclick: function () { close(); setTimeout(function () { SW.templates.create(t.id); }, 0); } }, [th, el('div', { class: 'sw-bs-cap', text: t.name })]));
    });
    if (!cards.children.length) cards.appendChild(el('div', { class: 'sw-bs-sub', text: 'No templates available.' }));
    return cards;
  }
  function recentList() {
    var list = el('div', { class: 'sw-bs-list' }), items = [];
    try { items = SW.io && typeof SW.io.recentFiles === 'function' ? SW.io.recentFiles() || [] : []; } catch (e) { items = []; }
    if (!items.length) { list.appendChild(el('div', { class: 'sw-bs-sub', style: { padding: '8px 12px', color: 'var(--sw-text-dim)' }, text: 'Presentations you open will appear here.' })); return list; }
    items.forEach(function (f) {
      list.appendChild(el('button', { class: 'sw-bs-row', type: 'button', onclick: function () { close(); setTimeout(function () { try { f.open(); } catch (e) { console.error(e); } }, 0); } }, [ic('file-pptx', 24), el('div', null, [el('div', { text: f.name }), el('div', { class: 'sw-bs-sub', text: f.date ? new Date(f.date).toLocaleString() : '' })])]));
    });
    return list;
  }

  /* ------------------------------------------------------------------ pages */
  B.registerPage({ id: 'home', label: 'Home', icon: 'home', order: 10, render: function (m) {
    var hour = new Date().getHours(), name = SW.settings.get('userName');
    m.appendChild(el('h1', { text: (hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening') + (name ? ', ' + name.split(' ')[0] : '') }));
    m.appendChild(el('h2', { text: 'New' })); m.appendChild(newCards(5));
    m.appendChild(el('h2', { text: 'Recent' })); m.appendChild(recentList());
  } });
  B.registerPage({ id: 'new', label: 'New', icon: 'new', order: 20, render: function (m) {
    m.appendChild(el('h1', { text: 'New' })); m.appendChild(newCards());
  } });
  B.registerPage({ id: 'open', label: 'Open', icon: 'open', order: 30, render: function (m) {
    m.appendChild(el('h1', { text: 'Open' }));
    if (has('file.open')) m.appendChild(big('folder', 'Browse', 'Open a .pptx or .swp file from this device', function () { run('file.open'); }));
    if (has('io.restore')) m.appendChild(big('recent', 'Recover Unsaved Presentation', 'Restore the last auto-saved session', function () { run('io.restore'); }));
    m.appendChild(el('h2', { text: 'Recent' })); m.appendChild(recentList());
  } });
  B.registerPage({ id: 'info', label: 'Info', icon: 'info', order: 40, separatorBefore: true, render: function (m) {
    var deck = SW.store.deck(), meta = (deck && deck.meta) || {};
    m.appendChild(el('h1', { text: 'Info' }));
    var cols = el('div', { class: 'sw-bs-cols' });
    var props = el('div', { class: 'sw-bs-props' });
    function field(label, key, multiline) {
      var inp = multiline ? el('textarea', { class: 'sw-input', rows: 2 }) : el('input', { class: 'sw-input', type: 'text' });
      inp.value = meta[key] || '';
      inp.placeholder = 'Add a ' + label.toLowerCase();
      inp.addEventListener('change', function () { var v = inp.value; SW.store.mutate('Edit properties', function (d) { d.meta = d.meta || {}; d.meta[key] = v; }); });
      props.appendChild(el('label', { text: label })); props.appendChild(inp);
    }
    field('Title', 'title'); field('Subject', 'subject'); field('Author', 'author'); field('Keywords', 'keywords'); field('Comments', 'comments', true);
    var stats = el('div', { class: 'sw-bs-props' });
    function stat(l, v) { stats.appendChild(el('span', { text: l, style: { color: 'var(--sw-text-dim)' } })); stats.appendChild(el('span', { text: v })); }
    if (deck) {
      var words = 0; if (SW.text && SW.text.forEachRun) SW.text.forEachRun(function (r) { if (r.t) words += (r.t.match(/\S+/g) || []).length; });
      stat('Slides', String(deck.slides.length)); stat('Hidden slides', String(deck.slides.filter(function (s) { return s.hidden; }).length)); stat('Words', String(words));
      stat('Slide size', (SW.model.SIZES[deck.size.preset] ? SW.model.SIZES[deck.size.preset].label : 'Custom') + ' — ' + SW.ui.units.format(deck.size.w) + ' × ' + SW.ui.units.format(deck.size.h));
      stat('Created', meta.created ? new Date(meta.created).toLocaleString() : '—'); stat('Last modified', meta.modified ? new Date(meta.modified).toLocaleString() : '—');
    }
    cols.appendChild(el('div', null, [el('h2', { text: 'Properties' }), props]));
    cols.appendChild(el('div', null, [el('h2', { text: 'Statistics' }), stats]));
    m.appendChild(cols);
    var tools = el('div', { style: { marginTop: '24px' } });
    if (has('a11y.check')) tools.appendChild(big('accessibility', 'Check for Issues', 'Inspect the presentation for accessibility issues', function () { run('a11y.check'); }));
    if (has('file.properties')) tools.appendChild(big('settings', 'Advanced Properties', 'More document properties', function () { run('file.properties'); }));
    if (tools.children.length) m.appendChild(tools);
  } });
  B.registerPage({ id: 'save', label: 'Save', icon: 'save', order: 50, cmd: 'file.save' });
  B.registerPage({ id: 'saveas', label: 'Save As', icon: 'save-as', order: 60, render: function (m) {
    m.appendChild(el('h1', { text: 'Save As' }));
    var any = false;
    [['file.saveAs', 'save-as', 'Save As PowerPoint Presentation (.pptx)', 'Compatible with PowerPoint, Keynote and Google Slides', { format: 'pptx' }],
      ['file.saveNative', 'save', 'Save As Slidewise Presentation (.swp)', 'Full-fidelity native format', null],
      ['file.saveAs', 'file-code', 'Save As Slidewise Presentation (.swp)', 'Full-fidelity native format', { format: 'swp' }]].forEach(function (x, i) {
      if (!has(x[0]) || (i === 2 && has('file.saveNative'))) return;
      any = true; m.appendChild(big(x[1], x[2], x[3], function () { run(x[0], x[4]); }));
    });
    if (!any) m.appendChild(el('div', { class: 'sw-bs-sub', text: 'Saving is not available.' }));
  }, visible: function () { return has('file.saveAs') || has('file.saveNative'); } });
  B.registerPage({ id: 'print', label: 'Print', icon: 'print', order: 70, cmd: 'file.print' });
  B.registerPage({ id: 'export', label: 'Export', icon: 'export', order: 80, render: function (m) {
    m.appendChild(el('h1', { text: 'Export' }));
    var opts = [['file.exportPdf', 'pdf', 'Create PDF', 'Preserve layout, formatting and fonts'], ['file.exportPptx', 'file-pptx', 'PowerPoint Presentation (.pptx)', 'Open in PowerPoint and other apps'],
      ['file.exportPng', 'file-image', 'Export slides as images (PNG)', 'Every slide as a separate picture'], ['file.exportJpg', 'file-image', 'Export slides as JPEG images', 'Smaller pictures for the web'],
      ['file.exportImage', 'file-image', 'Export current slide as picture', 'PNG of the current slide'], ['file.exportHtml', 'file-code', 'Export as web page (.html)', 'A self-contained slideshow'],
      ['file.exportOutline', 'file', 'Export outline (.txt)', 'Slide titles and text'], ['file.exportVideo', 'video', 'Create a Video', 'Record the slideshow as video'], ['file.exportGif', 'file-image', 'Create an Animated GIF', 'Loop through your slides']];
    var any = false;
    opts.forEach(function (o) { if (!has(o[0])) return; any = true; m.appendChild(big(o[1], o[2], o[3], function () { run(o[0]); })); });
    if (!any) m.appendChild(el('div', { class: 'sw-bs-sub', text: 'No export formats available.' }));
  } });
  B.registerPage({ id: 'share', label: 'Share', icon: 'share', order: 85, cmd: 'file.share' });
  B.registerPage({ id: 'close', label: 'Close', icon: 'close', order: 90, cmd: 'file.close' });
  B.registerPage({ id: 'options', label: 'Options', icon: 'settings', order: 100, separatorBefore: true, cmd: 'ui.options' });

  SW.cmd.register('ui.backstage', { label: 'File', icon: 'file', shortcut: 'Alt+f', global: true, run: function (id) { if (isOpen) close(); else openBs(typeof id === 'string' ? id : null); } });
  SW.bus.on('deck:loaded', function () { if (isOpen) close(); });
})();
