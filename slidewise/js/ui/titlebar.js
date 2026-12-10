/* js/ui/titlebar.js — OWNER: UI agent. Title bar: app mark, Quick Access Toolbar, document name (rename), search / Tell me, account.
   Classic script (no modules). Attach to window.SW. See /SPEC.md.
   SW.titlebar.refresh() ; QAT items persisted in SW.settings 'qat' (array of command ids). */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  var root = null, qatBox = null, nameEl = null, stateEl = null;
  var DEFAULT_QAT = ['file.save', 'edit.undo', 'edit.redo', 'show.start'];
  var QAT_CHOICES = [['file.new', 'New'], ['file.open', 'Open'], ['file.save', 'Save'], ['file.print', 'Print'], ['edit.undo', 'Undo'], ['edit.redo', 'Redo'], ['show.start', 'Start From Beginning'], ['slide.new', 'New Slide'], ['text.textbox', 'Text Box'], ['insert.picture', 'Pictures'], ['format.painter', 'Format Painter'], ['spell.check', 'Spelling']];
  function ic(n, s) { return SW.icons.resolve(n, s || 16); }
  function qat() { var q = SW.settings.get('qat'); return Array.isArray(q) ? q : DEFAULT_QAT.slice(); }

  function build() {
    root = document.getElementById('sw-titlebar'); if (!root) return;
    root.textContent = '';
    var logo = el('div', { class: 'sw-tb-logo', 'aria-hidden': 'true', html: '<svg width="24" height="24" viewBox="0 0 32 32"><rect x="1" y="1" width="30" height="30" rx="7" fill="#fff" fill-opacity=".18"/><path d="M10 8h7.5a5.5 5.5 0 010 11H14v6h-4z" fill="#fff"/><path d="M14 11.5v4h3.4a2 2 0 000-4z" fill="#c43e1c"/></svg>' });
    qatBox = el('div', { class: 'sw-qat', role: 'toolbar', 'aria-label': 'Quick Access Toolbar' });
    var title = el('div', { class: 'sw-tb-title', title: 'Rename\nClick to rename your presentation.', role: 'button', tabindex: '0' });
    nameEl = el('span', { class: 'sw-tb-name' }); stateEl = el('span', { class: 'sw-tb-state' });
    title.appendChild(nameEl); title.appendChild(stateEl); title.appendChild(ic('chevron-down', 10));
    title.addEventListener('click', function () { rename(title); });
    title.addEventListener('keydown', function (e) { if (e.key === 'Enter') rename(title); });
    var center = el('div', { class: 'sw-tb-center' }, [el('button', { class: 'sw-tb-search', type: 'button', 'aria-label': 'Search', onclick: function () { SW.cmd.run('ui.palette'); } }, [ic('search', 15), el('span', { text: 'Search (commands, help)' }), el('span', { text: U.isMac ? '⌥Q' : 'Alt+Q' })])]);
    var right = el('div', { class: 'sw-tb-right' }, [
      el('button', { class: 'sw-tb-btn', type: 'button', title: 'Switch to ' + (SW.settings.get('theme') === 'dark' ? 'light' : 'dark') + ' mode', 'aria-label': 'Toggle dark mode', onclick: function () { SW.cmd.run('ui.theme'); } }, [ic(SW.settings.get('theme') === 'dark' ? 'sun' : 'moon', 16)]),
      el('button', { class: 'sw-tb-btn', type: 'button', title: 'Keyboard shortcuts', 'aria-label': 'Keyboard shortcuts', onclick: function () { SW.cmd.run('ui.shortcuts'); } }, [ic('keyboard', 16)]),
      el('button', { class: 'sw-tb-avatar', type: 'button', title: 'Account', text: initials(), onclick: function (e) { accountMenu(e.currentTarget); } })
    ]);
    root.appendChild(logo); root.appendChild(el('span', { class: 'sw-tb-app', text: 'Slidewise' })); root.appendChild(qatBox); root.appendChild(el('span', { class: 'sw-tb-sep' })); root.appendChild(title); root.appendChild(center); root.appendChild(right);
    renderQat(); refresh();
  }
  function initials() {
    var i = SW.settings.get('userInitials'); if (i) return i.slice(0, 2).toUpperCase();
    var n = SW.settings.get('userName') || ''; if (!n) return 'SW';
    return n.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase();
  }
  function renderQat() {
    if (!qatBox) return;
    qatBox.textContent = '';
    qat().forEach(function (id) {
      if (!SW.cmd.has(id)) return;
      var c = SW.cmd.get(id);
      var b = el('button', { class: 'sw-tb-btn', type: 'button', title: (c.label || id) + (SW.cmd.shortcutLabel(id) ? ' (' + SW.cmd.shortcutLabel(id) + ')' : ''), 'aria-label': c.label || id, 'data-cmd': id }, [ic(c.icon || { 'file.save': 'save', 'show.start': 'play', 'file.new': 'new', 'file.open': 'open', 'file.print': 'print', 'slide.new': 'new-slide' }[id] || 'more', 16)]);
      if (SW.ui && SW.ui.noFocusSteal) SW.ui.noFocusSteal(b);
      b.addEventListener('click', function () { SW.cmd.run(id); });
      qatBox.appendChild(b);
    });
    var more = el('button', { class: 'sw-tb-btn', type: 'button', title: 'Customize Quick Access Toolbar', 'aria-label': 'Customize Quick Access Toolbar' }, [ic('chevron-down', 12)]);
    more.addEventListener('click', function () {
      var q = qat();
      SW.ui.menu(more, [{ header: 'Customize Quick Access Toolbar' }].concat(QAT_CHOICES.filter(function (x) { return SW.cmd.has(x[0]); }).map(function (x) {
        return { label: x[1], checked: q.indexOf(x[0]) >= 0, keepOpen: true, onClick: function () { var cur = qat(), i = cur.indexOf(x[0]); if (i >= 0) cur.splice(i, 1); else cur.push(x[0]); SW.settings.set('qat', cur); renderQat(); } };
      })).concat([{ separator: true }, { label: 'Reset to default', onClick: function () { SW.settings.set('qat', DEFAULT_QAT.slice()); renderQat(); } }]));
    });
    qatBox.appendChild(more);
    updateQat();
  }
  function updateQat() {
    if (!qatBox) return;
    U.$$('[data-cmd]', qatBox).forEach(function (b) {
      var id = b.getAttribute('data-cmd'); b.disabled = !SW.cmd.isEnabled(id);
      if (id === 'edit.undo' && SW.store.undoLabel) b.setAttribute('data-tip-title', 'Undo ' + (SW.store.undoLabel() || '') + ' (' + SW.cmd.shortcutLabel(id) + ')');
      if (id === 'edit.redo' && SW.store.redoLabel) b.setAttribute('data-tip-title', 'Redo ' + (SW.store.redoLabel() || '') + ' (' + SW.cmd.shortcutLabel(id) + ')');
    });
  }
  function docName() { var st = SW.store.state; return (st.fileName || 'Presentation1').replace(/\.(pptx|swp|json)$/i, ''); }
  function refresh() {
    if (!nameEl) return;
    var st = SW.store.state;
    nameEl.textContent = docName();
    stateEl.textContent = st.saveStatus ? ' • ' + st.saveStatus : (st.dirty ? ' • Edited' : ' • Saved');
    document.title = docName() + ' - Slidewise';
    updateQat();
  }
  function rename(anchor) {
    var inp = el('input', { class: 'sw-tb-titleinput', type: 'text', value: docName(), 'aria-label': 'File name' });
    var done = false;
    function commit(ok) {
      if (done) return; done = true;
      var v = inp.value.trim();
      inp.replaceWith(anchor);
      if (ok && v && v !== docName()) {
        SW.store.setState({ fileName: v });
        if (SW.store.deck() && SW.store.deck().meta) SW.store.deck().meta.title = v;
        SW.bus.emit('file:renamed', { name: v });
      }
      refresh();
    }
    inp.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') commit(true); else if (e.key === 'Escape') commit(false); });
    inp.addEventListener('blur', function () { commit(true); });
    anchor.replaceWith(inp); inp.focus(); inp.select();
  }
  function accountMenu(anchor) {
    var n = SW.settings.get('userName') || 'Guest';
    SW.ui.menu(anchor, [{ header: n }, { label: 'Set your name…', icon: 'user', onClick: function () {
      SW.ui.prompt('Your name (used for comments and document properties):', SW.settings.get('userName') || '', { title: 'Account' }).then(function (v) {
        if (v == null) return; v = v.trim(); SW.settings.set({ userName: v, userInitials: v.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase() }); build();
      });
    } }, { label: SW.settings.get('theme') === 'dark' ? 'Light mode' : 'Dark mode', icon: SW.settings.get('theme') === 'dark' ? 'sun' : 'moon', cmd: 'ui.theme' }, { label: 'Options', icon: 'settings', cmd: 'ui.options' }], { align: 'right' });
  }
  SW.titlebar = { refresh: refresh, rebuild: build };
  ['deck:change', 'deck:loaded', 'state:change', 'file:saved', 'selection:change', 'format:state'].forEach(function (ev) { SW.bus.on(ev, U.debounce(refresh, 30)); });
  SW.bus.on('settings:change', function (p) { if (p && (p.key === 'theme' || p.key === 'qat' || p.key === '*')) build(); });
  SW.onReady(build, 66);
  SW.onReady(renderQat, 96);
})();
