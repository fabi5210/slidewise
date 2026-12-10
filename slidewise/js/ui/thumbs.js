/* js/ui/thumbs.js — OWNER: P agent. Left slide thumbnail panel (#sw-thumbs): sections, selection, drag reorder, context menu.
   In Slide Master view the panel is drawn by SW.masterView.renderThumbs. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  var host, list, pending = false, drag;
  function st() { return SW.store.state; }
  function deck() { return st().deck; }

  function item(s, n, w) {
    var ui = SW.slides.ui;
    return el('div', { class: 'sw-thumb' + (s.hidden ? ' hidden-slide' : ''), 'data-id': s.id, role: 'option', 'aria-label': 'Slide ' + n + (SW.model.slideTitle(s) ? ': ' + SW.model.slideTitle(s) : '') }, [
      el('div', { class: 'sw-thumb-side' }, [el('span', { class: 'sw-thumb-num', text: String(n) }), ui.hasMotion(s) ? el('span', { class: 'sw-thumb-star', title: 'Has transitions or animations', text: '★' }) : null,
        s.comments && s.comments.length ? el('span', { class: 'sw-thumb-cm', title: s.comments.length + ' comment(s)', text: '💬' }) : null]),
      ui.makeThumb(s.id, w)]);
  }
  function render() {
    pending = false;
    if (!host || !deck()) return;
    if (st().view === 'master') { if (SW.masterView) SW.masterView.renderThumbs(host); list = null; return; }
    if (drag && drag.isDragging()) return;
    if (!list || list.parentNode !== host) { host.textContent = ''; build(); }
    var top = host.scrollTop, w = Math.max(60, (host.clientWidth || 200) - 46), n = 0, frag = document.createDocumentFragment();
    var secs = (deck().sections || []).length;
    SW.slides.groups().forEach(function (g) {
      if (secs && (g.section || g.slides.length) && SW.sections) frag.appendChild(SW.sections.headerEl(g.section, g.slides.length));
      g.slides.forEach(function (s) { n++; if (!(g.section && g.section.collapsed)) frag.appendChild(item(s, n, w)); });
    });
    list.textContent = ''; list.appendChild(frag);
    host.scrollTop = top;
    mark(false);
  }
  function mark(scroll) {
    if (!list) return;
    var sel = SW.slides.selectedIds(), cur = st().currentSlideId;
    Array.prototype.forEach.call(list.querySelectorAll('.sw-thumb'), function (n) {
      var on = sel.indexOf(n.dataset.id) >= 0;
      n.classList.toggle('selected', on); n.classList.toggle('current', n.dataset.id === cur); n.setAttribute('aria-selected', on);
      if (scroll && n.dataset.id === cur) n.scrollIntoView({ block: 'nearest' });
    });
  }
  function schedule() { if (pending) return; pending = true; requestAnimationFrame(render); }

  function build() {
    list = el('div', { class: 'sw-thumb-list', tabindex: '0', role: 'listbox', 'aria-label': 'Slides', 'aria-multiselectable': 'true' });
    host.appendChild(list);
    drag = SW.slides.ui.attachList({
      host: list, scroller: host, itemSel: '.sw-thumb', headerSel: '.sw-sec-head',
      order: function () { return Array.prototype.map.call(list.querySelectorAll('.sw-thumb'), function (n) { return n.dataset.id; }); },
      idOf: function (n) { return n.dataset.id; },
      sectionOf: function (n) { return n.dataset.sec || null; },
      onHeaderClick: function (h, ev) { if (SW.sections) SW.sections.headerClick(h, ev); },
      onHeaderContext: function (ev, h) { if (SW.sections) SW.sections.headerContext(ev, h); },
      onHeaderDrag: function (id, to) { if (SW.sections) SW.sections.moveTo(id, to); }
    });
  }

  SW.onReady(function () {
    host = document.getElementById('sw-thumbs'); if (!host) return;
    ['deck:change', 'deck:loaded', 'view:change', 'edit:target', 'media:change'].forEach(function (e) { SW.bus.on(e, schedule); });
    SW.bus.on('slide:change', function () { mark(true); });
    SW.bus.on('state:change', function (p) { if (p.keys.indexOf('selectedSlides') >= 0) mark(true); });
    schedule();
  }, 70);
  SW.thumbs = { render: render, refresh: schedule };
})();
