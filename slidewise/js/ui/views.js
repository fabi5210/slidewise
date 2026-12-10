/* js/ui/views.js — OWNER: P agent. View switching (Normal, Outline, Sorter, Notes Page, Reading) and the Notes Page / Reading views.
   Public: SW.views.set(name), SW.views.current(), SW.views.slideNode(slide, width) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  var PANES = ['normal', 'outline', 'sorter', 'notes', 'reading'];
  var V = SW.views = {};
  function st() { return SW.store.state; }
  function deck() { return st().deck; }

  /* a slide rendered at `width` px wide, in a clipping frame */
  V.slideNode = function (slide, width) {
    var d = deck(), k = width / d.size.w;
    var frame = el('div', { class: 'sw-thumb-frame', style: { width: width + 'px', height: Math.round(d.size.h * k) + 'px' } });
    try {
      if (SW.render && SW.render.slide) {
        var n = SW.render.slide(d, slide, { mode: 'view' });
        n.style.position = 'absolute'; n.style.left = '0'; n.style.top = '0';
        n.style.transformOrigin = '0 0'; n.style.transform = 'scale(' + k + ')';
        frame.appendChild(n);
      }
    } catch (e) { console.error('[views]', e); }
    return frame;
  };

  V.current = function () { return st().view; };
  V.set = function (name) {
    if (st().view === 'master' && name !== 'master' && SW.masterView) SW.masterView.leave();
    if (SW.text && SW.text.isEditing && SW.text.isEditing()) SW.text.endEdit(true);
    SW.store.setState({ view: name, selection: [] });
    apply();
  };

  function apply() {
    var app = document.getElementById('sw-app'), v = st().view; if (!app) return;
    app.setAttribute('data-view', v);
    var shown = v === 'master' ? 'normal' : v;
    PANES.forEach(function (p) { var n = document.getElementById('sw-view-' + p); if (n) n.hidden = p !== shown; });
    if (shown === 'notes') renderNotesPage();
    if (shown === 'reading') renderReading();
    if (shown === 'normal') requestAnimationFrame(function () { if (SW.editor && SW.editor.rerender) SW.editor.rerender(); });
  }

  /* ---------------- notes page ---------------- */
  function renderNotesPage() {
    var host = document.getElementById('sw-view-notes'), s = SW.store.currentSlide();
    if (!host || !s || host.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA' && document.activeElement.dataset.slide === s.id) return;
    host.textContent = '';
    var ta = el('textarea', { class: 'sw-npage-text', placeholder: 'Click to add text', 'aria-label': 'Slide notes', 'data-slide': s.id });
    ta.value = SW.model.textOf(s.notes);
    ta.addEventListener('input', function () { if (SW.notes) SW.notes.set(s.id, ta.value); });
    ta.addEventListener('blur', function () { SW.store.endCoalesce(); });
    host.appendChild(el('div', { class: 'sw-npage-scroll' }, [el('div', { class: 'sw-npage' }, [
      el('div', { class: 'sw-npage-slide' }, [V.slideNode(s, 480)]), ta,
      el('div', { class: 'sw-npage-num', text: String(SW.model.slideIndex(deck(), s.id) + 1) })])]));
  }

  /* ---------------- reading view ---------------- */
  function step(dir) {
    var list = deck().slides, i = SW.model.slideIndex(deck(), st().currentSlideId);
    for (var j = i + dir; j >= 0 && j < list.length; j += dir) if (!list[j].hidden) { SW.store.setCurrentSlide(list[j].id); return; }
    if (dir > 0) V.set('normal');
  }
  function renderReading() {
    var host = document.getElementById('sw-view-reading'), s = SW.store.currentSlide(); if (!host || !s) return;
    host.textContent = ''; host.tabIndex = 0;
    var stage = el('div', { class: 'sw-read-stage', onclick: function () { step(1); } });
    var i = SW.model.slideIndex(deck(), s.id);
    function btn(label, title, fn) { return el('button', { class: 'sw-read-btn', type: 'button', title: title, onclick: fn, text: label }); }
    host.appendChild(stage);
    host.appendChild(el('div', { class: 'sw-read-bar' }, [btn('‹', 'Previous', function () { step(-1); }), el('span', { text: 'Slide ' + (i + 1) + ' of ' + deck().slides.length }), btn('›', 'Next', function () { step(1); }), btn('End Reading View', 'Back to Normal (Esc)', function () { V.set('normal'); })]));
    var w = stage.clientWidth || 960, h = stage.clientHeight || 540, d = deck();
    stage.appendChild(V.slideNode(s, Math.max(100, Math.floor(Math.min(w - 40, (h - 40) * d.size.w / d.size.h)))));
    host.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', function (e) {
    if (!deck() || st().view !== 'reading' || e.defaultPrevented) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].indexOf(e.key) >= 0) { e.preventDefault(); step(1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].indexOf(e.key) >= 0) { e.preventDefault(); step(-1); }
    else if (e.key === 'Escape') { e.preventDefault(); V.set('normal'); }
  });

  SW.onReady(function () {
    [['normal', 'Normal'], ['outline', 'Outline View'], ['sorter', 'Slide Sorter'], ['notes', 'Notes Page'], ['reading', 'Reading View']].forEach(function (v) {
      SW.cmd.register('view.' + v[0], { label: v[1], icon: 'p-view-' + v[0], run: function () { V.set(v[0]); }, isActive: function () { return st().view === v[0]; } });
    });
    SW.bus.on('view:change', apply);
    function refresh() { if (st().view === 'notes') renderNotesPage(); else if (st().view === 'reading') renderReading(); }
    SW.bus.on('slide:change', refresh);
    SW.bus.on('deck:change', refresh);
    window.addEventListener('resize', U.debounce(function () { if (st().view === 'reading') renderReading(); }, 150));
    apply();
  }, 70);

  if (SW.icons) {
    SW.icons.register('p-view-normal', '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M8 5v14M8 15h13"/>');
    SW.icons.register('p-view-outline', '<path d="M4 6h16M8 10h12M8 14h12M4 18h16"/>');
    SW.icons.register('p-view-sorter', '<rect x="3" y="5" width="7.5" height="6"/><rect x="13.500" y="5" width="7.500" height="6"/><rect x="3" y="13.500" width="7.500" height="6"/><rect x="13.500" y="13.500" width="7.500" height="6"/>');
    SW.icons.register('p-view-notes', '<rect x="5" y="3" width="14" height="18" rx="1"/><rect x="7.500" y="5.500" width="9" height="6"/><path d="M7.500 15h9M7.500 18h9"/>');
    SW.icons.register('p-view-reading', '<path d="M3 5h7a2 2 0 012 2v12a2 2 0 00-2-2H3zM21 5h-7a2 2 0 00-2 2v12a2 2 0 012-2h7z"/>');
  }
})();
