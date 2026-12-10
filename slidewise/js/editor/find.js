/* js/editor/find.js — OWNER: X agent. Find (Ctrl+F), Replace (Ctrl+H), Replace Fonts. Searches slide text, table cells and notes.
   Classic script (no modules). Attach to window.SW. See /SPEC.md. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, M = SW.model, el = U.el;
  var T = SW.text;
  var dlg = null, opts = { matchCase: false, whole: false }, last = null;

  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function re(q) { return new RegExp((opts.whole ? '\\b' : '') + escRe(q) + (opts.whole ? '\\b' : ''), opts.matchCase ? 'g' : 'gi'); }
  /* all matches in deck order: [{slideId, elId, para, so, eo, kind}] */
  function matches(q) {
    var out = [], deck = SW.store.deck(); if (!deck || !q) return out;
    var rx = re(q);
    deck.slides.forEach(function (s) {
      M.walk(s.elements || [], function (e) {
        if (!e.text) return;
        e.text.paras.forEach(function (p, pi) {
          var t = T.paraText(p), m; rx.lastIndex = 0;
          while ((m = rx.exec(t))) { out.push({ slideId: s.id, elId: e.id, para: pi, so: m.index, eo: m.index + m[0].length, kind: 'shape' }); if (!m[0].length) rx.lastIndex++; }
        });
      });
    });
    return out;
  }
  function curPos() {
    var deck = SW.store.deck(), s = SW.store.currentSlide(); if (!s) return null;
    var si = M.slideIndex(deck, s.id);
    if (T.isEditing() && T.editingElementId()) { var r = T.getRange(); return { si: si, elId: T.editingElementId(), para: r ? r.ep : 0, o: r ? r.eo : 0 }; }
    return { si: si, elId: null, para: -1, o: -1 };
  }
  function order(m) {
    var deck = SW.store.deck(), si = M.slideIndex(deck, m.slideId), s = deck.slides[si], ei = 0;
    M.walk(s.elements, function (e) { if (e.id === m.elId) return false; ei++; });
    return [si, ei, m.para, m.so];
  }
  function cmp(a, b) { for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; }
  function findNext(q, back) {
    var all = matches(q); if (!all.length) return null;
    var p = curPos(), deck = SW.store.deck(), key;
    if (p && p.elId) { var s = deck.slides[p.si], ei = 0; M.walk(s.elements, function (e) { if (e.id === p.elId) return false; ei++; }); key = [p.si, ei, p.para, p.o]; }
    else key = p ? [p.si, -1, -1, -1] : [-1, -1, -1, -1];
    var list = all.map(function (m) { return { m: m, k: order(m) }; });
    if (!back) { for (var i = 0; i < list.length; i++) if (cmp(list[i].k, key) >= 0 && !(last && same(last, list[i].m) && cmp(list[i].k, key) === 0 && false)) { if (last && same(last, list[i].m)) continue; return list[i].m; } return list[0].m; }
    var kb = p && p.elId && T.getRange() ? key.slice(0, 3).concat([T.getRange().so]) : key;
    for (var j = list.length - 1; j >= 0; j--) if (cmp(list[j].k, kb) < 0) return list[j].m;
    return list[list.length - 1].m;
  }
  function same(a, b) { return a.slideId === b.slideId && a.elId === b.elId && a.para === b.para && a.so === b.so; }
  function show(m) {
    last = m;
    if (SW.store.state.view !== 'normal' && SW.cmd.has('view.normal')) SW.cmd.run('view.normal');
    if (T.isEditing() && T.editingElementId() !== m.elId) T.endEdit(true);
    if (SW.store.state.currentSlideId !== m.slideId) SW.store.setCurrentSlide(m.slideId);
    var go = function () {
      if (!T.isEditing() || T.editingElementId() !== m.elId) { SW.store.select([m.elId]); if (SW.editor && SW.editor.rerender) SW.editor.rerender(); T.beginEdit(m.elId, {}); }
      if (T.isEditing()) T.setRange({ sp: m.para, so: m.so, ep: m.para, eo: m.eo });
    };
    go();
  }
  function msg(t) { if (dlg && dlg.msgEl) dlg.msgEl.textContent = t || ''; }

  function openDialog(replace) {
    if (dlg && !dlg.isClosed()) { dlg.close(); }
    var F = SW.ui.field;
    var q = el('input', { class: 'sw-input', type: 'text', value: (T.isEditing() && T.selectedText()) || (last && last.q) || '', autofocus: true });
    var r = el('input', { class: 'sw-input', type: 'text', value: '' });
    var mc = F.checkbox({ label: 'Match case', checked: opts.matchCase, onChange: function (v) { opts.matchCase = v; } });
    var wh = F.checkbox({ label: 'Find whole words only', checked: opts.whole, onChange: function (v) { opts.whole = v; } });
    var msgEl = el('div', { class: 'sw-find-msg' });
    var rows = [el('div', { class: 'sw-find-row' }, [el('label', { text: 'Find what:' }), q])];
    var rRow = el('div', { class: 'sw-find-row' }, [el('label', { text: 'Replace with:' }), r]);
    rows.push(rRow); rRow.hidden = !replace;
    var body = el('div', { class: 'sw-find' }, rows.concat([mc, wh, msgEl]));
    function next(back) {
      if (!q.value) return false;
      var m = findNext(q.value, back);
      if (!m) { msg('PowerPoint couldn’t find "' + q.value + '".'); return false; }
      m.q = q.value; show(m); msg(''); return false;
    }
    function replaceOne() {
      if (!q.value) return false;
      var rng = T.isEditing() ? T.getRange() : null, sel = T.isEditing() ? T.selectedText() : '';
      var match = opts.matchCase ? sel === q.value : sel.toLowerCase() === q.value.toLowerCase();
      if (rng && match) { T.insertText(r.value); }
      return next(false);
    }
    function replaceAll() {
      if (!q.value) return false;
      if (T.isEditing()) T.endEdit(true);
      var rx = re(q.value), n = 0, rep = r.value;
      SW.store.mutate('Replace All', function (d) {
        T.forEachBody(d, function (tb) {
          tb.paras.forEach(function (p) {
            // replace within each run (matches spanning runs are replaced in the first run)
            var text = T.paraText(p); rx.lastIndex = 0; if (!rx.test(text)) return;
            p.runs.forEach(function (run) { if (run.br || run.field || !run.t) return; run.t = run.t.replace(rx, function () { n++; return rep; }); });
            var t2 = T.paraText(p); rx.lastIndex = 0;
            if (rx.test(t2)) { // spanning match fallback: collapse runs into first run look
              var look = Object.assign({}, p.runs.filter(function (x) { return !x.br; })[0] || {}); delete look.t;
              p.runs = [Object.assign(look, { t: t2.replace(rx, function () { n++; return rep; }) })];
            }
          });
        }, { notes: true });
      });
      msg(n ? 'PowerPoint replaced ' + n + ' occurrence' + (n === 1 ? '' : 's') + '.' : 'PowerPoint couldn’t find "' + q.value + '".');
      return false;
    }
    var buttons = [{ label: 'Find Next', primary: true, onClick: function () { return next(false); } }, { label: 'Find Previous', onClick: function () { return next(true); } }];
    if (replace) buttons.push({ label: 'Replace', onClick: replaceOne }, { label: 'Replace All', onClick: replaceAll });
    buttons.push({ label: 'Close', cancel: true });
    dlg = SW.ui.dialog({ title: replace ? 'Replace' : 'Find', width: 460, body: body, modal: false, buttons: buttons, onClose: function () { dlg = null; } });
    dlg.msgEl = msgEl;
    if (!replace) { var rb = el('button', { class: 'sw-btn', type: 'button', text: 'Replace…', onclick: function () { openDialog(true); } }); dlg.footer.insertBefore(rb, dlg.footer.firstChild); }
  }

  function replaceFonts() {
    var deck = SW.store.deck(); if (!deck) return;
    var used = {}, theme = M.currentTheme();
    T.forEachBody(deck, function (tb) { tb.paras.forEach(function (p) { if (p.font) used[M.fontName(p.font, theme)] = 1; p.runs.forEach(function (r) { if (r.font) used[M.fontName(r.font, theme)] = 1; }); }); });
    used[theme.fonts.major] = 1; used[theme.fonts.minor] = 1;
    var F = SW.ui.field;
    var from = F.select({ options: Object.keys(used).sort() });
    var to = F.select({ options: SW.textFormat.fonts() });
    to.set('Arial');
    SW.ui.dialog({ title: 'Replace Font', width: 380, body: el('div', null, [F.row('Replace:', from), F.row('With:', to)]), buttons: [
      { label: 'Replace', primary: true, onClick: function () {
        var a = from.get(), b = to.get(), n = 0;
        SW.store.mutate('Replace fonts', function (d) {
          function fix(o) { if (o.font && M.fontName(o.font, theme) === a) { o.font = b; n++; } }
          T.forEachBody(d, function (tb) { tb.paras.forEach(function (p) { fix(p); p.runs.forEach(fix); }); }, { notes: true });
          if (theme.fonts.major === a || theme.fonts.minor === a) d.slides.forEach(function (s) { M.walk(s.elements, function (e) { if (!e.text) return; e.text.paras.forEach(function (p) { p.runs.forEach(function (r) { var fn = M.fontName(r.font || (e.placeholder && /title/i.test(e.placeholder.type) ? '+mj' : '+mn'), theme); if (fn === a && !r.font) { r.font = b; n++; } }); }); }); });
        });
        SW.ui.toast(n ? 'Replaced ' + a + ' with ' + b + '.' : 'No text uses ' + a + '.', n ? 'success' : 'info');
      } }, { label: 'Close', cancel: true }] });
  }

  SW.cmd.register('edit.find', { label: 'Find', icon: 'search', shortcut: 'Mod+f', global: true, desc: 'Find text in your presentation.', run: function () { openDialog(false); }, isEnabled: function () { return !!SW.store.deck(); } });
  SW.cmd.register('edit.replace', { label: 'Replace', icon: 'swap', shortcut: 'Mod+h', global: true, desc: 'Search for text you want to change and replace it with something else.', run: function () { openDialog(true); }, isEnabled: function () { return !!SW.store.deck(); } });
  SW.cmd.register('edit.replaceFonts', { label: 'Replace Fonts…', icon: 'font', run: replaceFonts, isEnabled: function () { return !!SW.store.deck(); } });
  SW.cmd.register('edit.findNext', { label: 'Find Next', shortcut: 'Shift+F4', global: true, run: function () { if (last && last.q) { var m = findNext(last.q); if (m) { m.q = last.q; show(m); } } else openDialog(false); } });
  SW.find = { matches: matches, findNext: findNext, show: show };
})();
