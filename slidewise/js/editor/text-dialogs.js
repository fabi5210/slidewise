/* js/editor/text-dialogs.js — OWNER: X agent. Font, Paragraph, Bullets & Numbering, Columns, Hyperlink, Symbol, Date & Time,
   Slide Number, Header & Footer, Action dialogs.
   Classic script (no modules). Attach to window.SW. See /SPEC.md. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, M = SW.model, el = U.el;
  var T = SW.text;
  function UI() { return SW.ui; }
  function FS() { return SW.textFormat ? SW.textFormat.state() : T.getFormatState(); }
  function canFormat() { return SW.textFormat ? SW.textFormat.canFormat() : true; }
  function lbl(text, ctl) { return el('label', null, [el('span', { text: text }), ctl]); }

  /* ------------------------------------------------------------------ Font dialog */
  function fontDialog(args) {
    var s = FS(), F = UI().field;
    var patch = {};
    var fontSel = F.select({ options: [{ v: '', l: '(mixed)' }].concat(SW.textFormat.fonts().map(function (f) { return { v: f, l: f }; })), value: s.mixed.font ? '' : s.font, onChange: function (v) { if (v) patch.font = v; prev(); } });
    var style = F.select({ options: [{ v: 'r', l: 'Regular' }, { v: 'i', l: 'Italic' }, { v: 'b', l: 'Bold' }, { v: 'bi', l: 'Bold Italic' }], value: (s.bold ? 'b' : '') + (s.italic ? 'i' : '') || 'r', onChange: function (v) { patch.b = v.indexOf('b') >= 0; patch.i = v.indexOf('i') >= 0; prev(); } });
    var size = F.numberInput({ value: s.mixed.sz ? null : s.sz, min: 1, max: 4000, step: 1, decimals: 1, onChange: function (v) { patch.sz = v; prev(); } });
    var color = F.colorButton({ value: s.color, automatic: 'Automatic', onChange: function (c) { patch.color = c || { scheme: 'tx1' }; prev(); } });
    var ul = F.select({ options: [{ v: 'none', l: '(none)' }, { v: 'sng', l: 'Single' }, { v: 'dbl', l: 'Double' }, { v: 'heavy', l: 'Heavy' }, { v: 'dotted', l: 'Dotted' }, { v: 'dash', l: 'Dashed' }, { v: 'wavy', l: 'Wavy' }], value: s.uStyle || 'none', onChange: function (v) { patch.u = v; prev(); } });
    var fx = {};
    function cb(label, key, on, val) { return F.checkbox({ label: label, checked: on, onChange: function (v) { fx[key] = v; patch[key] = v ? val : undefined; if (key === 'sup' && v) { patch.sub = undefined; subC.set(false); } if (key === 'sub' && v) { patch.sup = undefined; supC.set(false); } if (key === 'caps') { if (v) { patch.caps = val; (val === 'all' ? smallC : allC).set(false); } } prev(); } }); }
    var strike = cb('Strikethrough', 's', s.strike, true);
    var dstrike = cb('Double Strikethrough', 's', false, 'dblStrike');
    var supC = cb('Superscript', 'sup', s.sup, true), subC = cb('Subscript', 'sub', s.sub, true);
    var smallC = cb('Small Caps', 'caps', s.caps === 'small', 'small'), allC = cb('All Caps', 'caps', s.caps === 'all', 'all');
    var offset = F.numberInput({ value: 0, min: -100, max: 100, unit: '%', onChange: function (v) { patch.baseline = v || undefined; prev(); } });
    var spcSel = F.select({ options: [{ v: 'n', l: 'Normal' }, { v: 'e', l: 'Expanded' }, { v: 'c', l: 'Condensed' }], value: !s.spc ? 'n' : s.spc > 0 ? 'e' : 'c', onChange: function () { updSpc(); } });
    var spcBy = F.numberInput({ value: Math.abs(s.spc || 0), min: 0, max: 1584, step: 0.1, decimals: 1, unit: 'pt', onChange: function () { updSpc(); } });
    function updSpc() { var k = spcSel.get(), v = spcBy.get() || 0; patch.spc = k === 'n' ? undefined : k === 'e' ? v : -v; prev(); }
    var preview = el('div', { class: 'sw-fontdlg-prev', text: T.isEditing() && T.selectedText() ? T.selectedText().slice(0, 40) : 'AaBbCcYyZz' });
    function prev() {
      var r = Object.assign({ font: s.font, sz: s.sz || 18, b: s.bold, i: s.italic, color: s.color }, patch);
      preview.style.cssText = T.runCss(Object.assign({}, r, { sz: Math.min(r.sz || 18, 36) }), { theme: M.currentTheme() }, 1);
      try { if (r.color && SW.color.luminance(r.color, M.currentTheme()) > 0.8) preview.style.background = '#595959'; } catch (e) { /* ignore */ }
    }
    var pFont = el('div', null, [
      el('div', { class: 'sw-fontdlg-grid' }, [lbl('Latin text font:', fontSel), lbl('Font style:', style), lbl('Size:', size)]),
      el('div', { class: 'sw-dlg-sect', text: 'All text' }),
      el('div', { class: 'sw-fontdlg-grid' }, [lbl('Font color', color), lbl('Underline style', ul), el('span')]),
      el('div', { class: 'sw-dlg-sect', text: 'Effects' }),
      el('div', { class: 'sw-fontdlg-fx' }, [strike, smallC, dstrike, allC, supC, el('span'), subC, el('span')]),
      F.row('Offset', offset), preview
    ]);
    var pSpc = el('div', null, [F.row('Spacing', spcSel), F.row('By', spcBy), F.checkbox({ label: 'Kerning for fonts', checked: true, onChange: function () { } })]);
    var tabs = el('div', { class: 'sw-tabs' }), t1 = el('button', { class: 'sw-tab', type: 'button', text: 'Font' }), t2 = el('button', { class: 'sw-tab', type: 'button', text: 'Character Spacing' });
    tabs.appendChild(t1); tabs.appendChild(t2);
    function show(i) { t1.classList.toggle('active', i === 0); t2.classList.toggle('active', i === 1); pFont.hidden = i !== 0; pSpc.hidden = i !== 1; }
    t1.onclick = function () { show(0); }; t2.onclick = function () { show(1); };
    show(args && args.tab === 'spacing' ? 1 : 0); prev();
    UI().dialog({ title: 'Font', width: 520, body: el('div', null, [tabs, pFont, pSpc]), buttons: [
      { label: 'OK', primary: true, onClick: function () { if (Object.keys(patch).length) { T.applyRun(patch, { label: 'Font' }); } setTimeout(T.restoreFocus, 0); } },
      { label: 'Cancel', cancel: true, onClick: function () { setTimeout(T.restoreFocus, 0); } }] });
  }

  /* ------------------------------------------------------------------ Paragraph dialog */
  function spcValue(s) { return s ? (s.pts != null ? s.pts : (s.pct || 0) / 100 * 12) : 0; }
  function paragraphDialog() {
    var s = FS(), F = UI().field, patch = {};
    var unitIn = function (px) { return U.round(px / 96, 2); };
    var algn = F.select({ options: [{ v: 'l', l: 'Left' }, { v: 'ctr', l: 'Centered' }, { v: 'r', l: 'Right' }, { v: 'just', l: 'Justified' }, { v: 'dist', l: 'Distributed' }], value: s.algn || 'l', onChange: function (v) { patch.algn = v; } });
    var before = F.numberInput({ value: unitIn(s.marL || 0), min: 0, max: 50, step: 0.1, decimals: 2, unit: '"', onChange: function (v) { patch.marL = v * 96 + (special.get() === 'hang' ? by.get() * 96 : 0); } });
    var special = F.select({ options: [{ v: 'none', l: '(none)' }, { v: 'first', l: 'First line' }, { v: 'hang', l: 'Hanging' }], value: !s.indent ? 'none' : s.indent > 0 ? 'first' : 'hang', onChange: function () { updIndent(); } });
    var by = F.numberInput({ value: unitIn(Math.abs(s.indent || 0)), min: 0, max: 50, step: 0.1, decimals: 2, unit: '"', onChange: function () { updIndent(); } });
    function updIndent() {
      var k = special.get(), v = (by.get() || 0) * 96, b = (before.get() || 0) * 96;
      if (k === 'none') { patch.indent = 0; patch.marL = b; } else if (k === 'first') { patch.indent = v; patch.marL = b; } else { patch.indent = -v; patch.marL = b + v; }
    }
    // "Before text" in PowerPoint = marL + indent for hanging; show marL - |indent|
    if (s.indent < 0) before.set(unitIn((s.marL || 0) + s.indent));
    var sb = F.numberInput({ value: spcValue(s.spcBef), min: 0, max: 1584, step: 6, unit: 'pt', onChange: function (v) { patch.spcBef = { pts: v }; } });
    var sa = F.numberInput({ value: spcValue(s.spcAft), min: 0, max: 1584, step: 6, unit: 'pt', onChange: function (v) { patch.spcAft = { pts: v }; } });
    var ln = s.lnSpc || { pct: 100 };
    var lnKind = F.select({ options: [{ v: 1, l: 'Single' }, { v: 1.5, l: '1.5 lines' }, { v: 2, l: 'Double' }, { v: 'exact', l: 'Exactly' }, { v: 'multi', l: 'Multiple' }], value: ln.pts != null ? 'exact' : [100, 150, 200].indexOf(ln.pct) >= 0 ? ln.pct / 100 : 'multi', onChange: function (v) { updLn(v); } });
    var at = F.numberInput({ value: ln.pts != null ? ln.pts : (ln.pct || 100) / 100, min: 0, max: 1584, step: 0.1, decimals: 2, onChange: function () { updLn(lnKind.get()); } });
    function updLn(v) {
      if (v === 'exact') patch.lnSpc = { pts: at.get() || 12 };
      else if (v === 'multi') patch.lnSpc = { pct: Math.round((at.get() || 1) * 100) };
      else { patch.lnSpc = { pct: Math.round(+v * 100) }; at.set(+v); }
    }
    // tab stops
    var tabs = (s.tabs || []).slice ? U.clone(T.isEditing() ? [] : []) : [];
    var tabBody = el('div');
    var tabPos = F.numberInput({ value: 1, min: 0, max: 50, step: 0.25, decimals: 2, unit: '"' });
    var tabAl = F.select({ options: [{ v: 'l', l: 'Left' }, { v: 'ctr', l: 'Center' }, { v: 'r', l: 'Right' }, { v: 'dec', l: 'Decimal' }], value: 'l' });
    var tabList = el('table', { class: 'sw-tabs-tbl' });
    function paintTabs() {
      tabList.textContent = '';
      tabs.forEach(function (t, i) { tabList.appendChild(el('tr', null, [el('td', { text: U.round(t.pos / 96, 2) + '"' }), el('td', { text: { l: 'Left', ctr: 'Center', r: 'Right', dec: 'Decimal' }[t.algn] }), el('td', null, [el('button', { class: 'sw-btn', type: 'button', text: 'Clear', onclick: function () { tabs.splice(i, 1); patch.tabs = tabs.slice(); paintTabs(); } })])])); });
    }
    tabBody.appendChild(el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, [tabPos, tabAl, el('button', { class: 'sw-btn', type: 'button', text: 'Set', onclick: function () { tabs.push({ pos: tabPos.get() * 96, algn: tabAl.get() }); tabs.sort(function (a, b) { return a.pos - b.pos; }); patch.tabs = tabs.slice(); paintTabs(); } })]));
    tabBody.appendChild(tabList);
    var p1 = el('div', null, [
      el('div', { class: 'sw-dlg-sect', text: 'General' }), F.row('Alignment', algn),
      el('div', { class: 'sw-dlg-sect', text: 'Indentation' }), F.row('Before text', before), F.row('Special', special), F.row('By', by),
      el('div', { class: 'sw-dlg-sect', text: 'Spacing' }), F.row('Before', sb), F.row('After', sa), F.row('Line Spacing', lnKind), F.row('At', at)
    ]);
    var p2 = el('div', null, [el('div', { class: 'sw-dlg-sect', text: 'Tab stops' }), tabBody]);
    var tb = el('div', { class: 'sw-tabs' }), b1 = el('button', { class: 'sw-tab active', type: 'button', text: 'Indents and Spacing' }), b2 = el('button', { class: 'sw-tab', type: 'button', text: 'Tabs' });
    tb.appendChild(b1); tb.appendChild(b2); p2.hidden = true;
    b1.onclick = function () { b1.classList.add('active'); b2.classList.remove('active'); p1.hidden = false; p2.hidden = true; };
    b2.onclick = function () { b2.classList.add('active'); b1.classList.remove('active'); p1.hidden = true; p2.hidden = false; };
    UI().dialog({ title: 'Paragraph', width: 460, body: el('div', null, [tb, p1, p2]), buttons: [
      { label: 'OK', primary: true, onClick: function () { if (Object.keys(patch).length) T.applyPara(patch, { label: 'Paragraph' }); setTimeout(T.restoreFocus, 0); } },
      { label: 'Cancel', cancel: true, onClick: function () { setTimeout(T.restoreFocus, 0); } }] });
  }

  /* ------------------------------------------------------------------ Bullets & Numbering */
  function bulletsDialog(args) {
    var s = FS(), F = UI().field, cur = U.clone(s.bulletDef || { type: 'none' });
    var isNum = args && args.tab === 'num' ? true : cur.type === 'num';
    if (isNum && cur.type !== 'num') cur = { type: 'num', numType: 'arabicPeriod', startAt: 1 };
    if (!isNum && cur.type !== 'char') cur = { type: 'char', char: '•', font: 'Arial' };
    var grid = el('div', { class: 'sw-menu-gallery', style: { gridTemplateColumns: 'repeat(4, 80px)', padding: '0' } });
    var size = F.numberInput({ value: cur.size || 100, min: 25, max: 400, unit: '%', onChange: function (v) { cur.size = v === 100 ? undefined : v; } });
    var color = F.colorButton({ value: cur.color || null, automatic: 'Automatic', onChange: function (c) { cur.color = c || undefined; } });
    var start = F.numberInput({ value: cur.startAt || 1, min: 1, max: 32767, onChange: function (v) { cur.startAt = v; } });
    var startRow = F.row('Start at', start);
    function paint() {
      grid.textContent = '';
      var list = isNum ? SW.textFormat.NUMBERS : SW.textFormat.BULLETS;
      list.forEach(function (b) {
        var active = b.id === 'none' ? cur.type === 'none' : isNum ? cur.numType === b.id : cur.char === b.char;
        var cell = el('div', { class: 'sw-gal-item' + (active ? ' active' : ''), style: { width: '80px', height: '64px' }, title: b.label });
        var g = b.id === 'none' ? 'None' : isNum ? T.formatNumber(b.id, 1) + ' ' + T.formatNumber(b.id, 2) : b.char;
        cell.appendChild(el('span', { style: { fontSize: '20px', fontFamily: b.font ? M.cssFont(b.font) : 'inherit' }, text: g }));
        cell.onclick = function () { cur = b.id === 'none' ? { type: 'none' } : isNum ? Object.assign({}, cur, { type: 'num', numType: b.id }) : Object.assign({}, cur, { type: 'char', char: b.char, font: b.font }); delete cur.pic; paint(); };
        grid.appendChild(cell);
      });
      startRow.hidden = !isNum;
      tB.classList.toggle('active', !isNum); tN.classList.toggle('active', isNum);
    }
    var tabs = el('div', { class: 'sw-tabs' }), tB = el('button', { class: 'sw-tab', type: 'button', text: 'Bulleted' }), tN = el('button', { class: 'sw-tab', type: 'button', text: 'Numbered' });
    tabs.appendChild(tB); tabs.appendChild(tN);
    tB.onclick = function () { isNum = false; cur = { type: 'char', char: '•', font: 'Arial', size: cur.size, color: cur.color }; paint(); };
    tN.onclick = function () { isNum = true; cur = { type: 'num', numType: 'arabicPeriod', startAt: 1, size: cur.size, color: cur.color }; paint(); };
    var custom = el('button', { class: 'sw-btn', type: 'button', text: 'Customize…', onclick: function () { symbolDialog({ onPick: function (ch, font) { isNum = false; cur = Object.assign({}, cur, { type: 'char', char: ch, font: font || 'Arial' }); paint(); } }); } });
    var pic = el('button', { class: 'sw-btn', type: 'button', text: 'Picture…', onclick: function () { U.pickFiles('image/*').then(function (f) { if (!f.length) return; SW.media.add(f[0]).then(function (ref) { isNum = false; cur = Object.assign({}, cur, { type: 'char', char: '•', pic: ref }); paint(); }); }); } });
    paint();
    UI().dialog({ title: 'Bullets and Numbering', width: 430, body: el('div', null, [tabs, grid, F.row('Size', size), F.row('Color', color), startRow, el('div', { style: { display: 'flex', gap: '8px', marginTop: '8px' } }, [pic, custom])]), buttons: [
      { label: 'OK', primary: true, onClick: function () { SW.cmd.run(isNum ? 'format.numbering' : 'format.bullets', cur.type === 'none' ? { type: 'none' } : cur); setTimeout(T.restoreFocus, 0); } },
      { label: 'Cancel', cancel: true }] });
  }

  /* ------------------------------------------------------------------ Columns */
  function columnsDialog() {
    var s = FS(), F = UI().field, n = s.cols || 1, gap = 0.1;
    var num = F.numberInput({ value: n, min: 1, max: 16, onChange: function (v) { n = v; } });
    var sp = F.numberInput({ value: gap, min: 0, max: 20, step: 0.05, decimals: 2, unit: '"', onChange: function (v) { gap = v; } });
    UI().dialog({ title: 'Columns', width: 320, body: el('div', null, [F.row('Number', num), F.row('Spacing', sp)]), buttons: [
      { label: 'OK', primary: true, onClick: function () { SW.cmd.run('format.columns', { cols: n > 1 ? n : undefined, gap: n > 1 ? gap * 96 : undefined }); } }, { label: 'Cancel', cancel: true }] });
  }

  /* ------------------------------------------------------------------ Hyperlink */
  function currentLink() {
    var s = FS(); if (s.link) return s.link;
    var sel = SW.store.selectedElements(); if (!T.isEditing() && sel.length === 1 && sel[0].link) return sel[0].link;
    return null;
  }
  function linkDialog() {
    var cur = currentLink() || {}, kind = cur.slide || cur.action ? 'place' : cur.url && /^mailto:/.test(cur.url) ? 'mail' : 'web';
    var editing = T.isEditing(), selText = editing ? T.selectedText() : '';
    var textInp = el('input', { class: 'sw-input', type: 'text', value: selText || '', disabled: editing && selText ? null : (editing ? null : true), placeholder: editing ? '' : '<<Selection in Document>>' });
    var url = el('input', { class: 'sw-input', type: 'text', value: cur.url && !/^mailto:/.test(cur.url) ? cur.url : '', placeholder: 'https://' });
    var mail = el('input', { class: 'sw-input', type: 'text', value: cur.url && /^mailto:/.test(cur.url) ? cur.url.replace(/^mailto:/, '').split('?')[0] : '', placeholder: 'name@example.com' });
    var subj = el('input', { class: 'sw-input', type: 'text', value: '' });
    var tip = el('input', { class: 'sw-input', type: 'text', value: cur.tooltip || '', placeholder: 'ScreenTip text' });
    var deck = SW.store.deck();
    var place = el('select', { class: 'sw-select', size: 10 });
    [['action:first', 'First Slide'], ['action:last', 'Last Slide'], ['action:next', 'Next Slide'], ['action:prev', 'Previous Slide']].forEach(function (o) { place.appendChild(el('option', { value: o[0], text: o[1] })); });
    var og = el('optgroup', { label: 'Slide Titles' });
    deck.slides.forEach(function (s, i) { og.appendChild(el('option', { value: 'slide:' + s.id, text: (i + 1) + '. ' + (M.slideTitle(s) || 'Slide ' + (i + 1)) })); });
    place.appendChild(og);
    if (cur.slide) place.value = 'slide:' + cur.slide; else if (cur.action) place.value = 'action:' + cur.action;
    var panes = { web: el('div', { class: 'sw-link-main' }, [el('label', { text: 'Address:' }), url]), place: el('div', { class: 'sw-link-main' }, [el('label', { text: 'Select a place in this document:' }), place]), mail: el('div', { class: 'sw-link-main' }, [el('label', { text: 'E-mail address:' }), mail, el('label', { text: 'Subject:' }), subj]) };
    var kinds = el('div', { class: 'sw-link-kinds' }), btns = {};
    [['web', 'Existing File or Web Page', 'link'], ['place', 'Place in This Document', 'slide'], ['mail', 'E-mail Address', 'mail']].forEach(function (k) {
      var b = el('button', { type: 'button', onclick: function () { kind = k[0]; sync(); } }, [SW.icons.el(k[2], 24), el('span', { text: k[1] })]);
      btns[k[0]] = b; kinds.appendChild(b);
    });
    var main = el('div', { class: 'sw-link-main' });
    function sync() { Object.keys(btns).forEach(function (k) { btns[k].classList.toggle('active', k === kind); panes[k].hidden = k !== kind; }); }
    Object.keys(panes).forEach(function (k) { main.appendChild(panes[k]); });
    sync();
    var body = el('div', null, [el('div', { class: 'sw-find-row' }, [el('label', { text: 'Text to display:' }), textInp]), el('div', { class: 'sw-link-dlg', style: { marginTop: '10px' } }, [kinds, main]), el('div', { class: 'sw-find-row', style: { marginTop: '8px' } }, [el('label', { text: 'ScreenTip:' }), tip])]);
    var buttons = [{ label: 'OK', primary: true, onClick: function () {
      var link = null;
      if (kind === 'web' && url.value.trim()) { var u = url.value.trim(); if (!/^[a-z]+:/i.test(u) && !/^#/.test(u)) u = 'https://' + u; link = { url: u }; }
      else if (kind === 'mail' && mail.value.trim()) link = { url: 'mailto:' + mail.value.trim() + (subj.value ? '?subject=' + encodeURIComponent(subj.value) : '') };
      else if (kind === 'place' && place.value) { var pv = place.value.split(':'); link = pv[0] === 'slide' ? { slide: pv[1] } : { action: pv[1] }; }
      if (!link) return;
      if (tip.value) link.tooltip = tip.value;
      applyLink(link, textInp.value);
    } }, { label: 'Cancel', cancel: true, onClick: function () { setTimeout(T.restoreFocus, 0); } }];
    if (currentLink()) buttons.splice(1, 0, { label: 'Remove Link', onClick: function () { applyLink(null); } });
    UI().dialog({ title: currentLink() ? 'Edit Hyperlink' : 'Insert Hyperlink', width: 560, body: body, buttons: buttons });
  }
  function applyLink(link, display) {
    if (T.isEditing()) {
      T.restoreFocus();
      var r = T.getRange();
      var sel = T.selectedText();
      if (link && r && r.sp === r.ep && r.so === r.eo) {
        var txt = display || link.url || (link.slide ? 'Slide' : link.action) || 'link';
        T.insertText(txt);
        var r2 = T.getRange(); T.setRange({ sp: r2.sp, so: r2.so - txt.length, ep: r2.ep, eo: r2.eo });
      } else if (link && display && display !== sel) { T.insertText(display); var r3 = T.getRange(); T.setRange({ sp: r3.sp, so: r3.so - display.length, ep: r3.ep, eo: r3.eo }); }
      T.applyRun({ link: link || undefined }, { label: link ? 'Insert hyperlink' : 'Remove hyperlink', noWord: false });
      return;
    }
    var ids = SW.store.state.selection.slice();
    if (!ids.length) {
      if (!link) return;
      var deck = SW.store.deck(), t = display || link.url || 'Link';
      var e = M.newElement('textbox', { x: deck.size.w / 2 - 150, y: deck.size.h / 2 - 25, w: 300, h: 40, text: { autofit: 'shape', paras: [{ runs: [{ t: t, link: link }] }] } });
      SW.store.mutate('Insert hyperlink', function () { SW.store.container().elements.push(e); });
      SW.store.select([e.id]); return;
    }
    SW.store.mutate(link ? 'Insert hyperlink' : 'Remove hyperlink', function () {
      ids.forEach(function (id) { var h = SW.store.find(id); if (!h) return; if (link) h.el.link = link; else delete h.el.link; });
    });
  }

  /* ------------------------------------------------------------------ Symbol */
  var SUBSETS = [['Latin-1 Supplement', 0xA1, 0xFF], ['Latin Extended-A', 0x100, 0x17F], ['Greek and Coptic', 0x391, 0x3C9], ['Cyrillic', 0x410, 0x44F], ['General Punctuation', 0x2010, 0x205E], ['Currency Symbols', 0x20A0, 0x20BF], ['Letterlike Symbols', 0x2100, 0x214F], ['Number Forms', 0x2150, 0x218B], ['Arrows', 0x2190, 0x21FF], ['Mathematical Operators', 0x2200, 0x22FF], ['Miscellaneous Technical', 0x2300, 0x23FF], ['Box Drawing', 0x2500, 0x257F], ['Geometric Shapes', 0x25A0, 0x25FF], ['Miscellaneous Symbols', 0x2600, 0x26FF], ['Dingbats', 0x2700, 0x27BF], ['Emoji', 0x1F600, 0x1F64F]];
  function symbolDialog(o) {
    o = o || {};
    var font = el('select', { class: 'sw-select' }); [['(normal text)', ''], ['Segoe UI Symbol', 'Segoe UI Symbol'], ['Arial', 'Arial'], ['Times New Roman', 'Times New Roman'], ['Wingdings-like (Segoe UI Emoji)', 'Segoe UI Emoji']].forEach(function (f) { font.appendChild(el('option', { value: f[1], text: f[0] })); });
    var sub = el('select', { class: 'sw-select' }); SUBSETS.forEach(function (s, i) { sub.appendChild(el('option', { value: i, text: s[0] })); });
    var grid = el('div', { class: 'sw-sym-grid' }), info = el('div', { class: 'sw-sym-info' }), chosen = null, recentBox = el('div', { class: 'sw-sym-recent' });
    function cell(ch) {
      var b = el('button', { type: 'button', class: 'sw-sym-cell', text: ch, title: 'U+' + ch.codePointAt(0).toString(16).toUpperCase() });
      b.style.fontFamily = font.value ? M.cssFont(font.value) : '';
      b.onclick = function () { U.$$('.sw-sym-cell.sel', grid.parentNode.parentNode).forEach(function (n) { n.classList.remove('sel'); }); b.classList.add('sel'); chosen = ch; info.textContent = 'Character code: ' + ch.codePointAt(0).toString(16).toUpperCase() + '  (Unicode hex)'; };
      b.ondblclick = function () { chosen = ch; insert(); dlg.close('ok'); };
      return b;
    }
    function paint() {
      grid.textContent = ''; var s = SUBSETS[+sub.value];
      for (var c = s[1]; c <= s[2]; c++) { var ch = String.fromCodePoint(c); if (/\p{C}/u.test(ch)) continue; grid.appendChild(cell(ch)); }
      recentBox.textContent = ''; (SW.settings.get('recentSymbols', []) || []).slice(0, 16).forEach(function (ch) { recentBox.appendChild(cell(ch)); });
    }
    font.onchange = paint; sub.onchange = paint; paint();
    function insert() {
      if (!chosen) return false;
      var rec = (SW.settings.get('recentSymbols', []) || []).filter(function (c) { return c !== chosen; }); rec.unshift(chosen); SW.settings.set('recentSymbols', rec.slice(0, 20));
      if (o.onPick) { o.onPick(chosen, font.value); return; }
      insertTextAnywhere(chosen, font.value ? { font: font.value } : null);
    }
    var dlg = UI().dialog({ title: 'Symbol', width: 540, body: el('div', null, [el('div', { class: 'sw-sym-top' }, [el('span', { text: 'Font:' }), font, el('span', { text: 'Subset:' }), sub]), grid, info, el('div', { class: 'sw-dlg-sect', text: 'Recently used symbols' }), recentBox]), buttons: [
      { label: 'Insert', primary: true, onClick: function () { return insert() === false ? false : undefined; } }, { label: 'Cancel', cancel: true, onClick: function () { setTimeout(T.restoreFocus, 0); } }] });
  }
  /* insert text into the editor, or into a new text box when not editing */
  function insertTextAnywhere(str, props) {
    if (T.isEditing()) {
      T.restoreFocus();
      T.insertText(str);
      if (props) { var r = T.getRange(); T.setRange({ sp: r.sp, so: r.so - str.length, ep: r.ep, eo: r.eo }); T.applyRun(props); var r2 = T.getRange(); T.setRange({ sp: r2.ep, so: r2.eo, ep: r2.ep, eo: r2.eo }); }
      return;
    }
    var sel = SW.store.selectedElements().filter(function (e) { return e.type === 'shape'; });
    if (sel.length === 1) {
      T.beginEdit(sel[0].id, { caretAtEnd: true });
      setTimeout(function () { insertTextAnywhere(str, props); }, 0);
      return;
    }
    var deck = SW.store.deck(), e = M.newElement('textbox', { x: deck.size.w / 2 - 100, y: deck.size.h / 2 - 25, w: 200, h: 40, text: { autofit: 'shape', wrap: false, paras: [{ runs: [Object.assign({ t: str }, props || {})] }] } });
    SW.store.mutate('Insert text', function () { SW.store.container().elements.push(e); });
    SW.store.select([e.id]);
  }
  T.insertTextAnywhere = insertTextAnywhere;

  /* ------------------------------------------------------------------ Date & Time */
  function dateDialog() {
    var now = new Date(), list = el('select', { class: 'sw-select sw-dt-list', size: 12 });
    var keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 'iso'];
    keys.forEach(function (k) { list.appendChild(el('option', { value: k, text: T.formatDate(now, k) })); });
    list.value = '1';
    var auto = UI().field.checkbox({ label: 'Update automatically', checked: false });
    UI().dialog({ title: 'Date and Time', width: 380, body: el('div', null, [el('div', { text: 'Available formats:', style: { marginBottom: '6px' } }), list, auto]), buttons: [
      { label: 'OK', primary: true, onClick: function () {
        var k = list.value;
        if (auto.get() && T.isEditing()) { insertField('datetime:' + k); return; }
        insertTextAnywhere(T.formatDate(new Date(), k));
      } }, { label: 'Cancel', cancel: true }] });
  }
  function insertField(field) {
    if (!T.isEditing()) {
      var sel = SW.store.selectedElements().filter(function (e) { return e.type === 'shape'; });
      if (sel.length === 1) { T.beginEdit(sel[0].id, {}); setTimeout(function () { insertField(field); }, 0); return; }
      var deck = SW.store.deck(), e = M.newElement('textbox', { x: deck.size.w / 2 - 60, y: deck.size.h / 2 - 20, w: 120, h: 40, text: { autofit: 'shape', wrap: false, paras: [{ runs: [{ field: field, t: T.fieldText(field, {}) }] }] } });
      SW.store.mutate('Insert field', function () { SW.store.container().elements.push(e); });
      SW.store.select([e.id]); return;
    }
    T.restoreFocus();
    // insert a placeholder char then convert that run to a field
    var marker = '⁣';
    T.insertText(marker);
    var s = T.session(), body = T.parse(s.host, s.baseBody);
    body.paras.forEach(function (p) {
      var out = [];
      p.runs.forEach(function (r) {
        if (r.br || r.t.indexOf(marker) < 0) { out.push(r); return; }
        var parts = r.t.split(marker);
        parts.forEach(function (pt, i) { if (pt) out.push(Object.assign({}, r, { t: pt })); if (i < parts.length - 1) { var f = Object.assign({}, r, { field: field, t: '' }); delete f.t; f.t = T.fieldText(field, { slideNumber: SW.store.currentSlide() ? M.slideNumber(SW.store.deck(), SW.store.currentSlide().id) : 1 }); out.push(f); } });
      });
      p.runs = out;
    });
    var id = s.elId, onCommit = s.onCommit;
    T.endEdit(false);
    if (onCommit) onCommit(body, { label: 'Insert field' });
    if (id) SW.store.select([id]);
  }
  T.insertField = insertField;

  /* ------------------------------------------------------------------ Header & Footer */
  function masterPh(deck, type) { var m = deck.masters[0]; return (m.elements || []).filter(function (e) { return e.placeholder && e.placeholder.type === type; })[0] || null; }
  function hfState(slide) {
    var o = { dt: null, ftr: null, sldNum: null };
    (slide.elements || []).forEach(function (e) { if (e.placeholder && o.hasOwnProperty(e.placeholder.type)) o[e.placeholder.type] = e; });
    return o;
  }
  function headerFooterDialog() {
    var deck = SW.store.deck(), slide = SW.store.currentSlide(); if (!deck || !slide) return;
    var F = UI().field, st = hfState(slide);
    var dtRun = st.dt && st.dt.text && st.dt.text.paras[0] && st.dt.text.paras[0].runs[0];
    var cDt = F.checkbox({ label: 'Date and time', checked: !!st.dt, onChange: upd });
    var auto = F.radio({ options: [{ v: 'auto', l: 'Update automatically' }, { v: 'fixed', l: 'Fixed' }], value: dtRun && !dtRun.field ? 'fixed' : 'auto', onChange: upd });
    var fmt = F.select({ options: [1, 2, 3, 4, 5, 8, 10, 12, 'iso'].map(function (k) { return { v: k, l: T.formatDate(new Date(), k) }; }), value: dtRun && dtRun.field ? (dtRun.field.split(':')[1] || 1) : 1 });
    var fixed = el('input', { class: 'sw-input', type: 'text', value: dtRun && !dtRun.field ? dtRun.t : T.formatDate(new Date(), 1) });
    var cNum = F.checkbox({ label: 'Slide number', checked: !!st.sldNum, onChange: upd });
    var cFtr = F.checkbox({ label: 'Footer', checked: !!st.ftr, onChange: upd });
    var ftrTxt = el('input', { class: 'sw-input', type: 'text', value: st.ftr ? M.textOf(st.ftr.text) : '', style: { width: '100%' } });
    var cTitle = F.checkbox({ label: "Don't show on title slide", checked: !!deck.hfNoTitle });
    var prev = el('div', { class: 'sw-hf-prev' }, [el('i', { style: { left: '6px', width: '34px' } }), el('i', { style: { left: '50px', width: '50px' } }), el('i', { style: { right: '6px', width: '24px' } })]);
    function upd() { var is = prev.querySelectorAll('i'); is[0].classList.toggle('on', cDt.get()); is[1].classList.toggle('on', cFtr.get()); is[2].classList.toggle('on', cNum.get()); }
    upd();
    var body = el('div', { class: 'sw-hf-wrap' }, [el('div', { class: 'sw-hf-opts' }, [
      el('div', { class: 'sw-dlg-sect', text: 'Include on slide' }), cDt, el('div', { class: 'sw-hf-sub' }, [auto, fmt, fixed]), cNum, cFtr, el('div', { class: 'sw-hf-sub' }, [ftrTxt]), cTitle
    ]), el('div', null, [el('div', { text: 'Preview' }), prev])]);
    function apply(all) {
      var o = { dt: cDt.get(), auto: auto.get() === 'auto', fmt: fmt.get(), fixed: fixed.value, num: cNum.get(), ftr: cFtr.get(), ftrText: ftrTxt.value, noTitle: cTitle.get() };
      SW.store.mutate('Header & Footer', function (d) {
        d.hfNoTitle = o.noTitle || undefined;
        var slides = all ? d.slides : [SW.store.currentSlide()];
        slides.forEach(function (s) {
          var lay = M.layoutOfSlide(d, s), isTitle = lay && lay.type === 'title';
          var show = !(o.noTitle && isTitle);
          setPh(d, s, 'dt', show && o.dt, o.auto ? [{ field: 'datetime:' + o.fmt, t: T.formatDate(new Date(), o.fmt) }] : [{ t: o.fixed }]);
          setPh(d, s, 'sldNum', show && o.num, [{ field: 'slidenum', t: '‹#›' }]);
          setPh(d, s, 'ftr', show && o.ftr, o.ftrText ? [{ t: o.ftrText }] : []);
        });
      });
    }
    UI().dialog({ title: 'Header and Footer', width: 520, body: body, buttons: [{ label: 'Apply', onClick: function () { apply(false); } }, { label: 'Apply to All', primary: true, onClick: function () { apply(true); } }, { label: 'Cancel', cancel: true }] });
  }
  function setPh(deck, slide, type, on, runs) {
    var i, idx = -1;
    for (i = 0; i < slide.elements.length; i++) if (slide.elements[i].placeholder && slide.elements[i].placeholder.type === type) { idx = i; break; }
    if (!on) { if (idx >= 0) slide.elements.splice(idx, 1); return; }
    var mp = masterPh(deck, type), lay = M.layoutOfSlide(deck, slide);
    var lp = lay && (lay.elements || []).filter(function (e) { return e.placeholder && e.placeholder.type === type; })[0];
    var src = lp || mp;
    var para = Object.assign({}, src && src.text && src.text.paras && src.text.paras[0] ? U.clone(src.text.paras[0]) : { algn: type === 'sldNum' ? 'r' : type === 'ftr' ? 'ctr' : 'l', sz: 12 });
    para.runs = runs;
    if (idx >= 0) { slide.elements[idx].text = Object.assign({}, slide.elements[idx].text, { paras: [para] }); return; }
    var g = src ? { x: src.x, y: src.y, w: src.w, h: src.h } : { x: 88, y: 667, w: 288, h: 38 };
    var e = { id: U.uid('e'), type: 'shape', name: { dt: 'Date Placeholder', ftr: 'Footer Placeholder', sldNum: 'Slide Number Placeholder' }[type], prst: 'rect', placeholder: { type: type, idx: { dt: 10, ftr: 11, sldNum: 12 }[type] }, x: g.x, y: g.y, w: g.w, h: g.h, rot: 0,
      text: { anchor: (src && src.text && src.text.anchor) || 'ctr', paras: [para] } };
    slide.elements.push(e);
  }
  T.setHeaderFooterPh = setPh;

  /* ------------------------------------------------------------------ Action settings (element links) */
  function actionDialog() {
    var sel = SW.store.selectedElements(); if (!sel.length) return;
    var cur = sel[0].link || {}, F = UI().field, deck = SW.store.deck();
    var kind = F.radio({ options: [{ v: 'none', l: 'None' }, { v: 'link', l: 'Hyperlink to:' }], value: cur.url || cur.slide || cur.action ? 'link' : 'none' });
    var opts = [{ v: 'action:next', l: 'Next Slide' }, { v: 'action:prev', l: 'Previous Slide' }, { v: 'action:first', l: 'First Slide' }, { v: 'action:last', l: 'Last Slide' }, { v: 'action:end', l: 'End Show' }, { v: 'url', l: 'URL…' }]
      .concat(deck.slides.map(function (s, i) { return { v: 'slide:' + s.id, l: 'Slide ' + (i + 1) + (M.slideTitle(s) ? ': ' + M.slideTitle(s) : '') }; }));
    var target = F.select({ options: opts, value: cur.slide ? 'slide:' + cur.slide : cur.action ? 'action:' + cur.action : cur.url ? 'url' : 'action:next' });
    var url = el('input', { class: 'sw-input', type: 'text', value: cur.url || '', placeholder: 'https://', style: { width: '100%' } });
    UI().dialog({ title: 'Action Settings', width: 400, body: el('div', null, [el('div', { class: 'sw-dlg-sect', text: 'Action on click' }), kind, F.row('Target', target), F.row('URL', url)]), buttons: [
      { label: 'OK', primary: true, onClick: function () {
        var link = null;
        if (kind.get() === 'link') { var v = target.get(); if (v === 'url') { if (url.value.trim()) link = { url: /^[a-z]+:/i.test(url.value.trim()) ? url.value.trim() : 'https://' + url.value.trim() }; } else { var p = v.split(':'); link = p[0] === 'slide' ? { slide: p[1] } : { action: p[1] }; } }
        var ids = sel.map(function (e) { return e.id; });
        SW.store.mutate('Action settings', function () { ids.forEach(function (id) { var h = SW.store.find(id); if (!h) return; if (link) h.el.link = link; else delete h.el.link; }); });
      } }, { label: 'Cancel', cancel: true }] });
  }

  /* ------------------------------------------------------------------ commands */
  var C = SW.cmd;
  C.register('format.fontDialog', { label: 'Font…', icon: 'font', shortcut: 'Mod+Shift+f', global: true, run: fontDialog, isEnabled: canFormat });
  C.register('format.paragraphDialog', { label: 'Paragraph…', icon: 'line-spacing', run: paragraphDialog, isEnabled: canFormat });
  C.register('format.bulletsDialog', { label: 'Bullets and Numbering…', icon: 'bullets', run: bulletsDialog, isEnabled: canFormat });
  C.register('format.columnsDialog', { label: 'Columns…', icon: 'columns', run: columnsDialog, isEnabled: canFormat });
  C.register('text.link', { label: 'Link', icon: 'link', shortcut: 'Mod+k', global: true, desc: 'Create a link in your document for quick access to webpages and files, or to another slide.', run: linkDialog, isEnabled: function () { return !!SW.store.container(); } });
  C.register('text.removeLink', { label: 'Remove Link', icon: 'link-break', run: function () { applyLink(null); }, isEnabled: function () { return !!currentLink(); } });
  C.register('text.openLink', { label: 'Open Link', icon: 'link', run: function () { var l = currentLink(); if (l && l.url) window.open(l.url, '_blank', 'noopener'); else if (l && l.slide) SW.store.setCurrentSlide(l.slide); }, isEnabled: function () { return !!currentLink(); } });
  C.register('text.symbol', { label: 'Symbol', icon: 'omega', desc: 'Add characters that aren\'t on your keyboard.', run: function () { symbolDialog(); }, isEnabled: function () { return !!SW.store.container(); } });
  C.register('text.datetime', { label: 'Date & Time', icon: 'datetime', desc: 'Insert the current date or time.', run: dateDialog, isEnabled: function () { return !!SW.store.container(); } });
  C.register('text.slidenum', { label: 'Slide Number', icon: 'slide-number', desc: 'Insert the slide number.', run: function () {
    if (T.isEditing() || SW.store.selectedElements().some(function (e) { return e.type === 'shape'; })) { insertField('slidenum'); return; }
    headerFooterDialog();
  }, isEnabled: function () { return !!SW.store.container(); } });
  C.register('text.headerFooter', { label: 'Header & Footer', icon: 'header-footer', desc: 'Add a footer, date, or slide number to your slides.', run: headerFooterDialog, isEnabled: function () { return !!SW.store.currentSlide(); } });
  C.register('text.action', { label: 'Action', icon: 'action', desc: 'Give the selected object an action to perform when you click it.', run: actionDialog, isEnabled: function () { return SW.store.selectedElements().length > 0 && !T.isEditing(); } });
  C.register('text.insert', { label: 'Insert text', run: function (s) { if (s) insertTextAnywhere(String(s)); } });
})();
