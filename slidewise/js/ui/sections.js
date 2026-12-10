/* js/ui/sections.js — OWNER: P agent. Slide sections: add, rename, remove, reorder, collapse.
   Public: SW.sections.add/rename/remove/removeAll/move/moveTo/toggle/setCollapsed/menuItems/headerEl */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  function st() { return SW.store.state; }
  function deck() { return st().deck; }
  function byId(d, id) { return (d.sections || []).filter(function (s) { return s.id === id; })[0] || null; }
  function currentSectionId() { var s = SW.store.currentSlide(); return s ? s.sectionId || null : null; }

  /* start a new section at slide `slideId` (default: current); returns its id */
  function add(slideId, name) {
    var id = null;
    SW.store.mutate('Add Section', function (d) {
      var at = Math.max(0, SW.model.slideIndex(d, slideId || SW.slides.selectedIds()[0] || st().currentSlideId));
      var old = d.slides[at] ? d.slides[at].sectionId || null : null;
      var sec = SW.model.newSection(name || 'Untitled Section'); id = sec.id;
      if (!d.sections.length && at > 0) {
        var first = SW.model.newSection('Default Section'); d.sections.push(first);
        for (var i = 0; i < at; i++) d.slides[i].sectionId = first.id;
        old = null;
      }
      var pos = old ? d.sections.indexOf(byId(d, old)) + 1 : d.sections.length;
      d.sections.splice(pos, 0, sec);
      for (var j = at; j < d.slides.length && (d.slides[j].sectionId || null) === old; j++) d.slides[j].sectionId = sec.id;
    });
    return id;
  }
  function rename(id, name) {
    var sec = byId(deck(), id); if (!sec) return;
    function apply(v) { if (v == null || !String(v).trim()) return; SW.store.mutate('Rename Section', function (d) { var s = byId(d, id); if (s) s.name = String(v).trim(); }); }
    if (name != null) apply(name);
    else if (SW.ui && SW.ui.prompt) SW.ui.prompt('Section name:', sec.name, { title: 'Rename Section', okLabel: 'Rename' }).then(apply);
  }
  /* remove the section; its slides join the previous one (or the next when it was first). withSlides deletes them too */
  function remove(id, withSlides) {
    var d0 = deck(); if (!byId(d0, id)) return;
    var doomed = withSlides ? d0.slides.filter(function (s) { return s.sectionId === id; }).map(function (s) { return s.id; }) : [];
    SW.store.mutate('Remove Section', function (d) {
      var i = d.sections.indexOf(byId(d, id));
      var heir = d.sections[i - 1] || d.sections[i + 1] || null;
      d.sections.splice(i, 1);
      d.slides.forEach(function (s) { if (s.sectionId === id) s.sectionId = heir ? heir.id : null; });
      if (doomed.length) {
        var layoutId = d.slides[0].layoutId;
        d.slides = d.slides.filter(function (s) { return doomed.indexOf(s.id) < 0; });
        if (!d.slides.length) d.slides.push(SW.model.newSlide(d, layoutId));
      }
      SW.slides.normalizeSections(d);
    });
  }
  function removeAll() { SW.store.mutate('Remove All Sections', function (d) { d.sections = []; d.slides.forEach(function (s) { s.sectionId = null; }); }); }
  function moveTo(id, toIndex) {
    SW.store.mutate('Move Section', function (d) {
      var i = d.sections.indexOf(byId(d, id)); if (i < 0 || toIndex == null) return;
      var sec = d.sections.splice(i, 1)[0];
      d.sections.splice(U.clamp(toIndex > i ? toIndex - 1 : toIndex, 0, d.sections.length), 0, sec);
      SW.slides.normalizeSections(d);
    });
  }
  function move(id, dir) { var i = deck().sections.indexOf(byId(deck(), id)); if (i >= 0) moveTo(id, dir < 0 ? i - 1 : i + 2); }
  function setCollapsed(ids, v) { SW.store.mutate(v ? 'Collapse Section' : 'Expand Section', function (d) { d.sections.forEach(function (s) { if (!ids || ids.indexOf(s.id) >= 0) s.collapsed = v; }); }); }
  function toggle(id) { var s = byId(deck(), id); if (s) setCollapsed([id], !s.collapsed); }
  function selectSection(id) { var ids = deck().slides.filter(function (s) { return (s.sectionId || null) === id; }).map(function (s) { return s.id; }); if (ids.length) SW.slides.select(ids, { current: ids[0] }); }

  function headerEl(section, count) {
    if (!section) return el('div', { class: 'sw-sec-head none', 'data-sec': '' }, [el('span', { class: 'sw-sec-name', text: 'No Section' })]);
    return el('div', { class: 'sw-sec-head' + (section.collapsed ? ' collapsed' : ''), 'data-sec': section.id, title: section.name }, [
      el('button', { class: 'sw-sec-btn', type: 'button', 'aria-label': section.collapsed ? 'Expand section' : 'Collapse section', 'aria-expanded': String(!section.collapsed), text: section.collapsed ? '▸' : '▾', onclick: function (e) { e.stopPropagation(); toggle(section.id); } }),
      el('span', { class: 'sw-sec-name', text: section.name }),
      el('span', { class: 'sw-sec-count', text: '(' + count + ')' })]);
  }
  function items(id) {
    var i = id ? deck().sections.indexOf(byId(deck(), id)) : -1, n = (deck().sections || []).length;
    return [
      { label: 'Add Section', cmd: 'section.add', icon: 'p-section' },
      { label: 'Rename Section', onClick: function () { rename(id); }, disabled: !id },
      { label: 'Remove Section', onClick: function () { remove(id); }, disabled: !id },
      { label: 'Remove Section & Slides', onClick: function () { remove(id, true); }, disabled: !id },
      { label: 'Remove All Sections', cmd: 'section.removeAll', disabled: !n },
      { separator: true },
      { label: 'Move Section Up', onClick: function () { move(id, -1); }, disabled: i <= 0 },
      { label: 'Move Section Down', onClick: function () { move(id, 1); }, disabled: i < 0 || i >= n - 1 },
      { separator: true },
      { label: 'Collapse All', cmd: 'section.collapseAll', disabled: !n },
      { label: 'Expand All', cmd: 'section.expandAll', disabled: !n }
    ];
  }

  SW.sections = {
    add: add, rename: rename, remove: remove, removeAll: removeAll, move: move, moveTo: moveTo, toggle: toggle, setCollapsed: setCollapsed, headerEl: headerEl,
    menuItems: function () { return items(currentSectionId()); },
    headerClick: function (h, ev) { if (ev && ev.target.closest('.sw-sec-btn')) return; if (h.dataset.sec) selectSection(h.dataset.sec); },
    headerContext: function (ev, h) { if (SW.ui && SW.ui.contextMenu) SW.ui.contextMenu(ev.clientX, ev.clientY, items(h.dataset.sec || null)); }
  };

  SW.onReady(function () {
    var has = function () { return !!(deck() && deck().sections.length); };
    SW.cmd.register('section.add', { label: 'Add Section', icon: 'p-section', run: function (a) { var id = add(a && a.slideId); if (id && !(a && a.silent)) rename(id); return id; } });
    SW.cmd.register('section.rename', { label: 'Rename Section', isEnabled: function () { return !!currentSectionId(); }, run: function () { rename(currentSectionId()); } });
    SW.cmd.register('section.remove', { label: 'Remove Section', isEnabled: function () { return !!currentSectionId(); }, run: function () { remove(currentSectionId()); } });
    SW.cmd.register('section.removeAll', { label: 'Remove All Sections', isEnabled: has, run: removeAll });
    SW.cmd.register('section.collapseAll', { label: 'Collapse All Sections', isEnabled: has, run: function () { setCollapsed(null, true); } });
    SW.cmd.register('section.expandAll', { label: 'Expand All Sections', isEnabled: has, run: function () { setCollapsed(null, false); } });
  }, 70);
})();
