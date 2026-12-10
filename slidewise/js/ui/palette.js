/* js/ui/palette.js — OWNER: UI agent. Search / "Tell me" command palette (Alt+Q), keyboard shortcuts help, Options dialog,
   dark-mode toggle, About, Help tab.
   Classic script (no modules). Attach to window.SW. See /SPEC.md. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  var open = null;
  function ic(n, s) { return SW.icons.resolve(n, s || 16); }

  /* category of a command id -> label */
  var CATS = { edit: 'Edit', format: 'Font & Paragraph', text: 'Insert', insert: 'Insert', shape: 'Shape', arrange: 'Arrange', view: 'View', slide: 'Slides', section: 'Sections', design: 'Design', theme: 'Design', bg: 'Design', trans: 'Transitions', anim: 'Animations', show: 'Slide Show', file: 'File', io: 'File', table: 'Table', chart: 'Chart', picture: 'Picture', media: 'Media', review: 'Review', comment: 'Review', spell: 'Review', ui: 'App', app: 'App', wordart: 'WordArt', draw: 'Draw', ink: 'Draw', smartart: 'SmartArt', equation: 'Equation', icon: 'Icons', master: 'Slide Master', layout: 'Layout', select: 'Select', selpane: 'Selection', pane: 'Panes', size: 'Size', designer: 'Designer', template: 'Templates', slidesize: 'Design', status: 'Status', a11y: 'Review' };
  function catOf(id) { return CATS[id.split('.')[0]] || id.split('.')[0]; }
  function usable(c) { return c && c.label && typeof c.label === 'string' && !/^_/.test(c.id); }
  function score(q, label, id) {
    label = label.toLowerCase(); q = q.toLowerCase().trim(); if (!q) return 1;
    var i = label.indexOf(q);
    if (i === 0) return 100 - label.length * 0.1;
    if (i > 0) return (/\s/.test(label.charAt(i - 1)) ? 80 : 60) - label.length * 0.1;
    if (id.toLowerCase().indexOf(q) >= 0) return 40;
    // fuzzy subsequence
    var li = 0, hits = 0;
    for (var k = 0; k < q.length; k++) { var f = label.indexOf(q.charAt(k), li); if (f < 0) return 0; hits += f === li ? 2 : 1; li = f + 1; }
    return 10 + hits;
  }
  function highlight(label, q) {
    var i = label.toLowerCase().indexOf(q.toLowerCase().trim());
    if (!q.trim() || i < 0) return [document.createTextNode(label)];
    return [document.createTextNode(label.slice(0, i)), el('mark', { text: label.slice(i, i + q.trim().length) }), document.createTextNode(label.slice(i + q.trim().length))];
  }
  function recent() { return SW.settings.get('paletteRecent', []) || []; }
  function pushRecent(id) { var r = recent().filter(function (x) { return x !== id; }); r.unshift(id); SW.settings.set('paletteRecent', r.slice(0, 8)); }

  function openPalette() {
    if (open) { open.close(); return; }
    SW.ui.closeMenus && SW.ui.closeMenus();
    var inp = el('input', { type: 'text', placeholder: 'Tell me what you want to do', 'aria-label': 'Search commands', spellcheck: 'false' });
    var list = el('div', { class: 'sw-pal-list', role: 'listbox' });
    var box = el('div', { class: 'sw-pal', role: 'dialog', 'aria-label': 'Search' }, [el('div', { class: 'sw-pal-in' }, [ic('search', 18), inp, el('kbd', { text: 'Esc' })]), list]);
    var back = el('div', { style: { position: 'fixed', inset: '0', zIndex: 7990 } });
    var items = [], focus = 0, prevShort = SW.shortcutsEnabled;
    function close() { if (!open) return; back.remove(); box.remove(); open = null; SW.shortcutsEnabled = prevShort !== false; }
    function run(it) { close(); pushRecent(it.id); setTimeout(function () { SW.cmd.run(it.id); }, 0); }
    function render() {
      var q = inp.value;
      list.textContent = ''; items = [];
      var all = SW.cmd.list().filter(usable);
      var res;
      if (!q.trim()) {
        var rec = recent().map(function (id) { return SW.cmd.get(id); }).filter(usable);
        if (rec.length) { list.appendChild(el('div', { class: 'sw-pal-head', text: 'Recently used' })); res = rec; }
        else { list.appendChild(el('div', { class: 'sw-pal-head', text: 'Suggested actions' })); res = ['slide.new', 'text.textbox', 'insert.picture', 'insert.table', 'show.start', 'design.themes', 'edit.find', 'file.save', 'ui.shortcuts'].map(function (id) { return SW.cmd.get(id); }).filter(usable); }
      } else {
        res = all.map(function (c) { return { c: c, s: score(q, c.label, c.id) }; }).filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 40).map(function (x) { return x.c; });
        list.appendChild(el('div', { class: 'sw-pal-head', text: 'Actions' }));
      }
      if (!res.length) { list.appendChild(el('div', { class: 'sw-pal-empty', text: 'No commands match "' + q + '".' })); return; }
      res.forEach(function (c, i) {
        var en = SW.cmd.isEnabled(c.id);
        var row = el('div', { class: 'sw-pal-item' + (en ? '' : ' disabled'), role: 'option' }, [ic(c.icon || 'sparkles', 16), el('span', null, highlight(c.label, q)), el('span', { class: 'sw-pal-cat', text: catOf(c.id) }), el('span', { class: 'sw-pal-sc', text: SW.cmd.shortcutLabel(c.id) || '' })]);
        var it = { id: c.id, el: row, enabled: en };
        row.addEventListener('mousemove', function () { setFocus(items.indexOf(it)); });
        row.addEventListener('click', function () { if (it.enabled) run(it); });
        items.push(it); list.appendChild(row);
      });
      setFocus(0);
    }
    function setFocus(i) { if (!items.length) return; focus = (i + items.length) % items.length; items.forEach(function (it, k) { it.el.classList.toggle('focus', k === focus); }); items[focus].el.scrollIntoView({ block: 'nearest' }); }
    inp.addEventListener('input', render);
    inp.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); setFocus(focus + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setFocus(focus - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); var it = items[focus]; if (it && it.enabled) run(it); }
    });
    back.addEventListener('mousedown', close);
    SW.ui.overlayRoot().appendChild(back); SW.ui.overlayRoot().appendChild(box);
    SW.shortcutsEnabled = false;
    open = { close: close };
    render();
    setTimeout(function () { inp.focus(); }, 0);
  }

  /* ------------------------------------------------------------------ keyboard shortcuts */
  var EXTRA = [
    ['Start slide show from beginning', 'F5'], ['Start slide show from current slide', 'Shift+F5'], ['Next slide (in show)', 'N, →, Space, Enter'], ['Previous slide (in show)', 'P, ←, Backspace'],
    ['Black / white screen (in show)', 'B / W'], ['End slide show', 'Esc'], ['Move selected object', 'Arrow keys'], ['Nudge by 1 px', 'Ctrl+Arrow'], ['Select next object', 'Tab'], ['Edit text of selected shape', 'Enter or F2'], ['Stop editing text', 'Esc'],
    ['Increase / decrease list level', 'Tab / Shift+Tab'], ['Line break (same paragraph)', 'Shift+Enter'], ['Pan the slide', 'Space+drag'], ['Zoom', 'Ctrl+mouse wheel']
  ];
  function shortcutsDialog() {
    var filter = el('input', { class: 'sw-input sw-kbd-filter', type: 'text', placeholder: 'Filter shortcuts', autofocus: true });
    var tbl = el('table', { class: 'sw-kbd-table' });
    function paint() {
      var q = filter.value.toLowerCase(); tbl.textContent = '';
      var rows = SW.cmd.list().filter(function (c) { return c.shortcut && usable(c); }).map(function (c) { return [c.label, SW.cmd.shortcutLabel(c.id), catOf(c.id)]; });
      rows = rows.concat(EXTRA.map(function (x) { return [x[0], x[1], 'General']; }));
      rows.sort(function (a, b) { return a[2].localeCompare(b[2]) || a[0].localeCompare(b[0]); });
      var lastCat = null;
      rows.filter(function (r) { return !q || (r[0] + ' ' + r[1] + ' ' + r[2]).toLowerCase().indexOf(q) >= 0; }).forEach(function (r) {
        if (r[2] !== lastCat) { lastCat = r[2]; tbl.appendChild(el('tr', null, [el('td', { colspan: 2, style: { fontWeight: 600, paddingTop: '10px' }, text: r[2] })])); }
        tbl.appendChild(el('tr', null, [el('td', { text: r[0] }), el('td', null, r[1].split(/(?=, )|\s\/\s/).map(function (k) { return el('kbd', { text: k.replace(/^, /, '') }); }))]));
      });
    }
    filter.addEventListener('input', paint); paint();
    SW.ui.dialog({ title: 'Keyboard shortcuts', width: 560, height: 560, body: el('div', null, [filter, tbl]), buttons: [{ label: 'Close', primary: true, cancel: true }] });
  }

  /* ------------------------------------------------------------------ Options */
  function optionsDialog() {
    var F = SW.ui.field, s = SW.settings;
    var cats = [
      ['General', function () {
        return [el('h3', { text: 'Personalize your copy of Slidewise' }),
          F.row('User name', textField('userName')), F.row('Initials', textField('userInitials')),
          F.row('Office Theme', F.select({ options: [{ v: 'light', l: 'Colorful (light)' }, { v: 'dark', l: 'Black (dark)' }], value: s.get('theme'), onChange: function (v) { s.set('theme', v); } })),
          F.row('Open in view', F.select({ options: [{ v: 'normal', l: 'Normal' }, { v: 'outline', l: 'Outline' }, { v: 'sorter', l: 'Slide Sorter' }], value: s.get('defaultView'), onChange: function (v) { s.set('defaultView', v); } })),
          F.checkbox({ label: 'Show contextual tabs automatically when an object is inserted', checked: s.get('autoContextTab'), onChange: function (v) { s.set('autoContextTab', v); } })];
      }],
      ['Proofing', function () {
        var reps = el('table', { class: 'sw-kbd-table' });
        function paintReps() {
          reps.textContent = '';
          (s.get('replacements') || []).forEach(function (r, i) {
            reps.appendChild(el('tr', null, [el('td', { text: r.from }), el('td', { text: r.to }), el('td', null, [el('button', { class: 'sw-btn icon', type: 'button', title: 'Delete', onclick: function () { var l = s.get('replacements'); l.splice(i, 1); s.set('replacements', l); paintReps(); } }, [ic('x', 12)])])]));
          });
        }
        paintReps();
        var from = el('input', { class: 'sw-input', type: 'text', placeholder: 'Replace', style: { width: '90px' } }), to = el('input', { class: 'sw-input', type: 'text', placeholder: 'With', style: { width: '120px' } });
        return [el('h3', { text: 'AutoCorrect options' }),
          F.checkbox({ label: 'Capitalize first letter of sentences', checked: s.get('autoCapitalize'), onChange: function (v) { s.set('autoCapitalize', v); } }),
          F.checkbox({ label: 'Replace "straight quotes" with “smart quotes”', checked: s.get('smartQuotes'), onChange: function (v) { s.set('smartQuotes', v); } }),
          F.checkbox({ label: 'Replace text as you type', checked: s.get('replaceText'), onChange: function (v) { s.set('replaceText', v); } }),
          F.checkbox({ label: 'Check spelling as you type', checked: !(SW.store.deck() && SW.store.deck().settings && SW.store.deck().settings.spellcheck === false), onChange: function (v) { var d = SW.store.deck(); if (d) SW.store.mutate('Spelling option', function (dd) { dd.settings = dd.settings || {}; dd.settings.spellcheck = v; }); } }),
          el('div', { style: { display: 'flex', gap: '6px', margin: '10px 0 6px' } }, [from, to, el('button', { class: 'sw-btn', type: 'button', text: 'Add', onclick: function () { if (!from.value) return; var l = s.get('replacements') || []; l.push({ from: from.value, to: to.value }); s.set('replacements', l); from.value = to.value = ''; paintReps(); } })]),
          reps];
      }],
      ['Save', function () {
        return [el('h3', { text: 'Save presentations' }), F.row('AutoRecover every (minutes)', F.numberInput({ value: s.get('autosaveMinutes'), min: 1, max: 120, onChange: function (v) { s.set('autosaveMinutes', v); } }))];
      }],
      ['Advanced', function () {
        return [el('h3', { text: 'Display' }),
          F.row('Measurement units', F.select({ options: [{ v: 'in', l: 'Inches' }, { v: 'cm', l: 'Centimeters' }, { v: 'mm', l: 'Millimeters' }, { v: 'pt', l: 'Points' }], value: s.get('units'), onChange: function (v) { s.set('units', v); } })),
          F.row('Default grid spacing (px)', F.numberInput({ value: s.get('gridSize'), min: 2, max: 200, onChange: function (v) { s.set('gridSize', v); } })),
          el('div', { style: { marginTop: '16px' } }, [el('button', { class: 'sw-btn', type: 'button', text: 'Reset all options', onclick: function () { SW.ui.confirm('Reset all Slidewise options to their defaults?', { title: 'Options', okLabel: 'Reset' }).then(function (ok) { if (ok) { s.reset(); SW.ui.toast('Options reset.', 'success'); } }); } })])];
      }]
    ];
    function textField(key) { var i = el('input', { class: 'sw-input', type: 'text', value: s.get(key) || '' }); i.addEventListener('change', function () { s.set(key, i.value.trim()); }); return i; }
    var nav = el('div', { class: 'sw-opt-cats' }), body = el('div', { class: 'sw-opt-body' });
    function show(i) { U.$$('button', nav).forEach(function (b, k) { b.classList.toggle('active', k === i); }); body.textContent = ''; cats[i][1]().forEach(function (n) { body.appendChild(n); }); }
    cats.forEach(function (c, i) { nav.appendChild(el('button', { type: 'button', text: c[0], onclick: function () { show(i); } })); });
    show(0);
    SW.ui.dialog({ title: 'Slidewise Options', width: 640, body: el('div', { class: 'sw-opt-nav' }, [nav, body]), buttons: [{ label: 'OK', primary: true, cancel: true }] });
  }

  function about() {
    SW.ui.alert(el('div', null, [el('div', { style: { fontSize: '18px', fontWeight: 600, marginBottom: '6px' }, text: 'Slidewise ' + (SW.version || '') }), el('div', { text: 'A PowerPoint-style presentation editor that runs entirely in your browser — offline, no account, no uploads. Files open and save locally (.pptx and .swp).' })]), 'About Slidewise');
  }

  SW.cmd.register('ui.palette', { label: 'Search commands', icon: 'search', shortcut: ['Alt+q', 'Mod+Shift+p'], global: true, run: openPalette });
  SW.cmd.register('ui.shortcuts', { label: 'Keyboard Shortcuts', icon: 'keyboard', shortcut: 'Mod+/', global: true, run: shortcutsDialog });
  SW.cmd.register('ui.options', { label: 'Options', icon: 'settings', run: optionsDialog });
  SW.cmd.register('ui.theme', { label: 'Toggle Dark Mode', icon: 'moon', run: function () { SW.settings.set('theme', SW.settings.get('theme') === 'dark' ? 'light' : 'dark'); }, isActive: function () { return SW.settings.get('theme') === 'dark'; } });
  SW.cmd.register('app.about', { label: 'About Slidewise', icon: 'info', run: about });
  SW.cmd.register('ui.help', { label: 'Help', icon: 'help', shortcut: 'F1', global: true, run: shortcutsDialog });

  SW.ribbon.addGroup('help', { id: 'help-help', label: 'Help', order: 10, controls: [
    { type: 'button', id: 'ui-help', cmd: 'ui.help', icon: 'help', label: 'Help', size: 'large' },
    { type: 'button', id: 'ui-tellme', cmd: 'ui.palette', icon: 'search', label: 'Search Commands', size: 'large' },
    { type: 'button', id: 'ui-kbd', cmd: 'ui.shortcuts', icon: 'keyboard', label: 'Keyboard Shortcuts', size: 'large' }
  ] });
  SW.ribbon.addGroup('help', { id: 'help-app', label: 'Slidewise', order: 20, controls: [
    { type: 'button', id: 'ui-options', cmd: 'ui.options', icon: 'settings', label: 'Options', size: 'large' },
    { type: 'button', id: 'ui-dark', cmd: 'ui.theme', icon: 'moon', label: 'Dark Mode', size: 'large', toggle: true },
    { type: 'button', id: 'ui-about', cmd: 'app.about', icon: 'info', label: 'About', size: 'large' }
  ] });
  SW.palette = { open: openPalette, shortcuts: shortcutsDialog, options: optionsDialog };
})();
