/* js/ui/statusbar.js — OWNER: P agent. Status bar: slide counter, language, accessibility, notes/comments, view buttons, zoom. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  var nodes = {};
  function st() { return SW.store.state; }
  var LANGS = [['en-US', 'English (United States)'], ['en-GB', 'English (United Kingdom)'], ['es-ES', 'Spanish (Spain)'], ['fr-FR', 'French (France)'], ['de-DE', 'German (Germany)'], ['it-IT', 'Italian (Italy)'], ['pt-BR', 'Portuguese (Brazil)']];
  var ZOOMS = [400, 300, 200, 150, 100, 75, 66, 50, 33];

  function pct() {
    if (st().view === 'sorter') return Math.round(SW.sorter.zoom() / 220 * 100);
    if (st().zoom !== 'fit') return Math.round(st().zoom * 100);
    return Math.round((SW.editor && SW.editor.scale ? SW.editor.scale() || 1 : 1) * 100);
  }
  function setZoom(p) {
    p = U.clamp(Math.round(p), 10, 400);
    if (st().view === 'sorter') SW.sorter.zoom(p / 100 * 220);
    else if (SW.editor && SW.editor.zoomTo) SW.editor.zoomTo(p / 100);
    else SW.store.setState({ zoom: p / 100 });
    update();
  }
  function fit() { if (st().view === 'sorter') SW.sorter.zoom(220); else if (SW.editor && SW.editor.zoomTo) SW.editor.zoomTo('fit'); else SW.store.setState({ zoom: 'fit' }); update(); }
  function zoomDialog() {
    var inp = el('input', { type: 'number', class: 'sw-input', min: '10', max: '400', value: String(pct()), 'aria-label': 'Zoom percent' });
    var body = el('div', { class: 'sw-zoomdlg' });
    var useFit = false;
    var radios = el('div', { class: 'sw-zoomdlg-list' });
    [['Fit', 'fit']].concat(ZOOMS.map(function (z) { return [z + '%', z]; })).forEach(function (z) {
      var r = el('input', { type: 'radio', name: 'sw-zoom', onchange: function () { useFit = z[1] === 'fit'; if (!useFit) inp.value = z[1]; } });
      r.checked = z[1] === 'fit' ? st().zoom === 'fit' : (st().zoom !== 'fit' && pct() === z[1]);
      radios.appendChild(el('label', {}, [r, ' ' + z[0]]));
    });
    inp.addEventListener('input', function () { useFit = false; });
    body.appendChild(radios); body.appendChild(el('label', { class: 'sw-zoomdlg-pct' }, ['Percent: ', inp]));
    SW.ui.dialog({ title: 'Zoom', body: body, width: 260, buttons: [{ label: 'OK', primary: true, onClick: function () { if (useFit) fit(); else setZoom(+inp.value || 100); } }, { label: 'Cancel', cancel: true }] });
  }

  function update() {
    if (!nodes.count || !st().deck) return;
    var d = st().deck, i = SW.model.slideIndex(d, st().currentSlideId);
    if (st().view === 'master') nodes.count.textContent = 'Slide Master';
    else {
      var s = SW.store.currentSlide(), sec = s && s.sectionId ? d.sections.filter(function (x) { return x.id === s.sectionId; })[0] : null;
      nodes.count.textContent = 'Slide ' + (i + 1) + ' of ' + d.slides.length + (sec ? '  ·  ' + sec.name : '');
    }
    var l = LANGS.filter(function (x) { return x[0] === d.settings.language; })[0];
    nodes.lang.textContent = l ? l[1] : d.settings.language;
    var p = pct();
    nodes.pct.textContent = p + '%'; if (document.activeElement !== nodes.slider) nodes.slider.value = p;
    nodes.notes.classList.toggle('active', !!st().showNotes);
    ['normal', 'sorter', 'reading'].forEach(function (v) { nodes['v-' + v].classList.toggle('active', st().view === v); });
  }
  var checkA11y = U.debounce(function () {
    if (!nodes.a11y || !SW.a11y) return;
    var n = SW.a11y.check().filter(function (x) { return x.level !== 'Tip'; }).length;
    nodes.a11y.textContent = 'Accessibility: ' + (n ? 'Investigate' : 'Good to go');
  }, 500);

  function btn(key, label, icon, title, fn) {
    var b = el('button', { class: 'sw-st-btn', type: 'button', title: title, 'aria-label': title, onclick: fn });
    if (icon && SW.icons) b.appendChild(SW.icons.el(icon, 15));
    if (label) b.appendChild(el('span', { text: label }));
    nodes[key] = b; return b;
  }
  function run(id) { return function () { SW.cmd.run(id); }; }

  SW.onReady(function () {
    SW.cmd.register('status.zoomDialog', { label: 'Zoom...', icon: 'p-zoom', run: zoomDialog });
    SW.cmd.register('status.fit', { label: 'Fit to Window', icon: 'p-fit', shortcut: 'Mod+Alt+o', run: fit });
    SW.cmd.register('status.language', { label: 'Proofing Language', run: function (a) { SW.store.mutate('Set Language', function (d) { d.settings.language = a; }); } });
    var host = document.getElementById('sw-statusbar'); if (!host) return;
    nodes.count = el('span', { class: 'sw-st-count' });
    nodes.lang = btn('lang', ' ', null, 'Proofing language', function () { SW.ui.menu(nodes.lang, LANGS.map(function (l) { return { label: l[1], cmd: 'status.language', args: l[0], checked: st().deck.settings.language === l[0] }; })); });
    nodes.lang = nodes.lang.querySelector('span');
    var langBtn = nodes.lang.parentNode;
    var a11yBtn = btn('a11yBtn', ' ', null, 'Check accessibility', run('a11y.check'));
    nodes.a11y = a11yBtn.querySelector('span');
    nodes.slider = el('input', { type: 'range', class: 'sw-st-slider', min: '10', max: '400', step: '1', 'aria-label': 'Zoom', oninput: function () { setZoom(+this.value); } });
    var pctBtn = btn('pctBtn', ' ', null, 'Zoom', zoomDialog); nodes.pct = pctBtn.querySelector('span'); pctBtn.classList.add('sw-st-pct');
    host.classList.add('sw-status');
    [nodes.count, langBtn, a11yBtn, el('span', { class: 'sw-st-spacer' }),
      btn('notes', 'Notes', 'p-view-notes', 'Show or hide notes', run('view.notes.toggle')),
      btn('comments', 'Comments', 'p-comment', 'Show or hide comments', run('comment.pane')),
      btn('v-normal', '', 'p-view-normal', 'Normal', run('view.normal')), btn('v-sorter', '', 'p-view-sorter', 'Slide Sorter', run('view.sorter')),
      btn('v-reading', '', 'p-view-reading', 'Reading View', run('view.reading')), btn('show', '', 'p-show', 'Slide Show (from current slide)', function () { if (SW.cmd.has('show.startCurrent')) SW.cmd.run('show.startCurrent'); else SW.views.set('reading'); }),
      btn('zout', '−', null, 'Zoom out', function () { setZoom(pct() - 10); }), nodes.slider, btn('zin', '+', null, 'Zoom in', function () { setZoom(pct() + 10); }), pctBtn,
      btn('fit', '', 'p-fit', 'Fit slide to current window', fit)].forEach(function (n) { host.appendChild(n); });
    ['deck:change', 'deck:loaded', 'slide:change', 'view:change', 'state:change', 'zoom:change', 'editor:scale'].forEach(function (e) { SW.bus.on(e, update); });
    SW.bus.on('deck:change', checkA11y);
    update(); checkA11y();
  }, 75);

  if (SW.icons) {
    SW.icons.register('p-show', '<path d="M3 4h18M5 4v10h14V4M12 14v3M8 21l4-4 4 4"/>');
    SW.icons.register('p-fit', '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><rect x="8" y="9" width="8" height="6"/>');
    SW.icons.register('p-zoom', '<circle cx="10" cy="10" r="6"/><path d="M14.500 14.500L20 20M7 10h6M10 7v6"/>');
  }
})();
