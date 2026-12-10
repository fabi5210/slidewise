/* js/ui/notes.js — OWNER: P agent. Speaker notes pane under the slide (#sw-notes). Public: SW.notes.set(slideId, text), toggle(), focus() */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  var host, ta, height = 76;
  function st() { return SW.store.state; }

  /* plain-text write; unchanged paragraphs keep their formatting */
  function set(slideId, text) {
    SW.store.mutate('Edit Notes', function (d) {
      var s = SW.model.findSlide(d, slideId); if (!s || SW.model.textOf(s.notes) === text) return;
      var old = (s.notes && s.notes.paras) || [];
      var next = SW.model.textBodyFromString(text);
      next.paras = next.paras.map(function (p, i) {
        var o = old[i];
        return o && SW.model.textOf({ paras: [o] }) === SW.model.textOf({ paras: [p] }) ? o : p;
      });
      s.notes = next;
    }, { key: 'notes-' + slideId });
  }
  function sync() {
    if (!ta || !st().deck) return;
    host.hidden = !st().showNotes || st().view === 'master';
    var s = SW.store.currentSlide(); if (!s) return;
    var v = SW.model.textOf(s.notes);
    if (ta.dataset.slide !== s.id || ta.value !== v) { ta.value = v; ta.dataset.slide = s.id; }
  }
  function toggle(v) {
    SW.store.setState({ showNotes: v == null ? !st().showNotes : v });
    sync();
    requestAnimationFrame(function () { if (SW.editor && SW.editor.layout) SW.editor.layout(); });
  }
  SW.notes = { set: set, toggle: toggle, focus: function () { toggle(true); if (ta) ta.focus(); } };

  SW.onReady(function () {
    SW.cmd.register('view.notes.toggle', { label: 'Notes', icon: 'p-view-notes', run: function () { toggle(); }, isActive: function () { return !!st().showNotes; } });
    host = document.getElementById('sw-notes'); if (!host) return;
    var grip = el('div', { class: 'sw-notes-grip', title: 'Drag to resize notes' });
    ta = el('textarea', { class: 'sw-notes-text', placeholder: 'Click to add notes', 'aria-label': 'Slide notes', spellcheck: 'true' });
    ta.style.height = height + 'px';
    ta.addEventListener('input', function () { set(ta.dataset.slide, ta.value); });
    ta.addEventListener('blur', function () { SW.store.endCoalesce(); });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Escape') ta.blur(); });
    grip.addEventListener('pointerdown', function (e) {
      e.preventDefault(); grip.setPointerCapture(e.pointerId);
      var y = e.clientY, h = ta.offsetHeight;
      function mv(ev) { height = U.clamp(h + y - ev.clientY, 28, window.innerHeight * 0.5); ta.style.height = height + 'px'; if (SW.editor && SW.editor.layout) SW.editor.layout(); }
      grip.addEventListener('pointermove', mv);
      grip.addEventListener('pointerup', function up() { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); });
    });
    host.appendChild(grip); host.appendChild(ta);
    ['deck:change', 'deck:loaded', 'slide:change', 'view:change'].forEach(function (e) { SW.bus.on(e, sync); });
    sync();
  }, 70);
})();
