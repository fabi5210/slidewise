/* js/ui/sorter.js — OWNER: P agent. Slide Sorter view. Public: SW.sorter.render(), SW.sorter.zoom([px]) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  var host, scroller, list, drag, width = 220, pending = false;
  function st() { return SW.store.state; }
  function active() { return st().view === 'sorter'; }

  function item(s, n) {
    var ui = SW.slides.ui;
    return el('div', { class: 'sw-sort-item' + (s.hidden ? ' hidden-slide' : ''), 'data-id': s.id, role: 'option' }, [
      ui.makeThumb(s.id, width),
      el('div', { class: 'sw-sort-meta' }, [el('span', { class: 'sw-thumb-num', text: String(n) }), ui.hasMotion(s) ? el('span', { class: 'sw-thumb-star', text: '★' }) : null,
        s.transition && s.transition.after != null ? el('span', { class: 'sw-sort-time', text: U.formatTime(s.transition.after) }) : null])]);
  }
  function render() {
    pending = false;
    if (!host || !active() || !st().deck || (drag && drag.isDragging())) return;
    var top = scroller.scrollTop, n = 0, secs = st().deck.sections.length;
    list.textContent = '';
    SW.slides.groups().forEach(function (g) {
      if (secs && (g.section || g.slides.length) && SW.sections) list.appendChild(SW.sections.headerEl(g.section, g.slides.length));
      var grid = el('div', { class: 'sw-sort-grid' });
      g.slides.forEach(function (s) { n++; if (!(g.section && g.section.collapsed)) grid.appendChild(item(s, n)); });
      list.appendChild(grid);
    });
    scroller.scrollTop = top;
    mark();
  }
  function mark() {
    if (!list || !active()) return;
    var sel = SW.slides.selectedIds();
    Array.prototype.forEach.call(list.querySelectorAll('.sw-sort-item'), function (n) { n.classList.toggle('selected', sel.indexOf(n.dataset.id) >= 0); });
  }
  function schedule() { if (!active() || pending) return; pending = true; requestAnimationFrame(render); }

  SW.sorter = {
    render: render,
    zoom: function (px) { if (px != null) { width = U.clamp(Math.round(px), 100, 480); schedule(); } return width; }
  };
  SW.onReady(function () {
    host = document.getElementById('sw-view-sorter'); if (!host) return;
    list = el('div', { class: 'sw-sort-list', tabindex: '0', role: 'listbox', 'aria-label': 'Slide Sorter', 'aria-multiselectable': 'true' });
    scroller = el('div', { class: 'sw-sort-scroll' }, [list]);
    host.appendChild(scroller);
    drag = SW.slides.ui.attachList({
      host: list, scroller: scroller, grid: true, itemSel: '.sw-sort-item', headerSel: '.sw-sec-head',
      order: function () { return Array.prototype.map.call(list.querySelectorAll('.sw-sort-item'), function (n) { return n.dataset.id; }); },
      idOf: function (n) { return n.dataset.id; },
      sectionOf: function (n) { return n.dataset.sec || null; },
      columns: function () { return Math.floor(list.clientWidth / (width + 24)); },
      onDblClick: function (id) { SW.store.setCurrentSlide(id); SW.views.set('normal'); },
      onHeaderClick: function (h, ev) { SW.sections.headerClick(h, ev); },
      onHeaderContext: function (ev, h) { SW.sections.headerContext(ev, h); },
      onHeaderDrag: function (id, to) { SW.sections.moveTo(id, to); }
    });
    ['deck:change', 'view:change', 'media:change'].forEach(function (e) { SW.bus.on(e, schedule); });
    SW.bus.on('slide:change', mark);
    SW.bus.on('state:change', function (p) { if (p.keys.indexOf('selectedSlides') >= 0) mark(); });
  }, 70);
})();
