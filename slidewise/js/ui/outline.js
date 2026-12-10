/* js/ui/outline.js — OWNER: P agent. Outline view: slide titles and body text, editable; Tab/Shift+Tab change list level.
   Public: SW.outline.insertFromText(text, {after}) -> [ids], SW.outline.parse(text), SW.outline.render() */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  var host, listEl, previewEl, pending = false;
  function st() { return SW.store.state; }
  function active() { return st().view === 'outline'; }
  var TITLE = ['title', 'ctrTitle'], BODY = ['body', 'obj', 'subTitle'];
  function find(slide, types) { return (slide.elements || []).filter(function (e) { return e.placeholder && types.indexOf(e.placeholder.type) >= 0; })[0] || null; }
  function bodyText(slide) {
    return (slide.elements || []).filter(function (e) { return e.placeholder && BODY.indexOf(e.placeholder.type) >= 0 && e.text; })
      .map(function (e) { return e.text.paras.map(function (p) { var t = SW.model.textOf({ paras: [p] }); return t ? new Array((p.lvl || 0) + 1).join('\t') + t : ''; }).join('\n'); })
      .filter(function (t) { return t.trim(); }).join('\n');
  }
  /* rewrite paragraphs of `tb` from lines, keeping formatting of paragraphs that did not change */
  function writeLines(tb, lines) {
    var old = tb.paras || [];
    tb.paras = lines.map(function (l, i) {
      var lvl = Math.min(8, /^\t*/.exec(l)[0].length), t = l.replace(/^\t+/, ''), o = old[i];
      if (o && SW.model.textOf({ paras: [o] }) === t) { var same = U.clone(o); same.lvl = lvl; return same; }
      var base = U.clone(o || old[old.length - 1] || {}), fmt = base.runs && base.runs[0] ? U.clone(base.runs[0]) : {};
      delete fmt.br; delete fmt.field; delete fmt.link;
      fmt.t = t; base.runs = t ? [fmt] : []; base.lvl = lvl;
      return base;
    });
    if (!tb.paras.length) tb.paras = [{ runs: [] }];
  }
  function setText(slideId, which, value) {
    SW.store.mutate('Edit Outline', function (d) {
      var s = SW.model.findSlide(d, slideId); if (!s) return;
      var e = find(s, which === 'title' ? TITLE : BODY);
      if (!e) {
        if (!value) return;
        var type = which === 'title' ? 'title' : 'body';
        e = { id: U.uid('e'), type: 'shape', name: type, prst: 'rect', placeholder: { type: type, idx: which === 'title' ? 0 : 1 }, text: { paras: [{ runs: [] }] } };
        s.elements.push(e);
      }
      e.text = e.text || { paras: [{ runs: [] }] };
      if (which === 'title') writeLines(e.text, [value]);
      else {
        writeLines(e.text, value.split('\n'));
        (s.elements || []).forEach(function (o) { if (o !== e && o.placeholder && BODY.indexOf(o.placeholder.type) >= 0 && o.text && SW.model.textOf(o.text).trim()) o.text = { paras: [{ runs: [] }] }; });
      }
    }, { key: 'outline-' + which + slideId });
  }

  /* outline text -> [{title, body:[lines with leading tabs]}] */
  function parse(text) {
    var out = [], cur = null, md = /^\s*#\s/m.test(text);
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      if (!raw.trim()) return;
      var isTitle = md ? /^#{1,2}\s/.test(raw) : !/^[\t ]|^[-*•]\s/.test(raw);
      if (isTitle || !cur) { cur = { title: raw.replace(/^\s*#+\s*/, '').replace(/^[-*•]\s+/, '').trim(), body: [] }; out.push(cur); return; }
      var ind = /^[\t ]*/.exec(raw)[0].replace(/ {2,4}/g, '\t').replace(/ /g, '').length;
      if (!md) ind = Math.max(0, ind - (/^[\t ]/.test(raw) ? 1 : 0));
      cur.body.push(new Array(Math.min(8, ind) + 1).join('\t') + raw.trim().replace(/^[-*•#]+\s*/, ''));
    });
    return out;
  }
  function insertFromText(text, o) {
    o = o || {};
    var items = parse(text), ids = [];
    if (!items.length) return ids;
    SW.store.mutate('Slides from Outline', function (d) {
      var i = o.after ? SW.model.slideIndex(d, o.after) : d.slides.length - 1;
      var prev = d.slides[i], master = prev ? SW.model.masterOfSlide(d, prev) : d.masters[0];
      var lay = master.layouts.filter(function (l) { return l.type === 'obj'; })[0] || master.layouts[0];
      items.forEach(function (it, k) {
        var s = SW.model.newSlide(d, lay.id);
        s.sectionId = prev ? prev.sectionId || null : null;
        var t = find(s, TITLE), b = find(s, BODY);
        if (t) writeLines(t.text, [it.title]);
        if (b && it.body.length) writeLines(b.text, it.body);
        d.slides.splice(i + 1 + k, 0, s); ids.push(s.id);
      });
    });
    if (ids.length) SW.slides.select([ids[0]]);
    return ids;
  }

  function autosize(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
  function row(s, n) {
    var title = el('input', { class: 'sw-ol-title', value: SW.model.slideTitle(s), placeholder: 'Slide title', 'aria-label': 'Title of slide ' + n, 'data-id': s.id });
    var body = el('textarea', { class: 'sw-ol-body', rows: '1', 'aria-label': 'Text of slide ' + n, 'data-id': s.id });
    body.value = bodyText(s);
    function focus() { if (st().currentSlideId !== s.id) { SW.store.setCurrentSlide(s.id); } mark(); }
    title.addEventListener('focus', focus); body.addEventListener('focus', focus);
    title.addEventListener('input', function () { setText(s.id, 'title', title.value); });
    body.addEventListener('input', function () { autosize(body); setText(s.id, 'body', body.value); });
    title.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) { body.focus(); return; }
      var id = SW.slides.add(null, s.id); render();
      var nx = listEl.querySelector('.sw-ol-title[data-id="' + id + '"]'); if (nx) nx.focus();
    });
    body.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') {
        e.preventDefault();
        var v = body.value, a = body.selectionStart, ls = v.lastIndexOf('\n', a - 1) + 1;
        if (!e.shiftKey) { body.value = v.slice(0, ls) + '\t' + v.slice(ls); body.setSelectionRange(a + 1, a + 1); }
        else if (v.charAt(ls) === '\t') { body.value = v.slice(0, ls) + v.slice(ls + 1); body.setSelectionRange(Math.max(ls, a - 1), Math.max(ls, a - 1)); }
        setText(s.id, 'body', body.value);
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        var id = SW.slides.add(null, s.id); render();
        var nx = listEl.querySelector('.sw-ol-title[data-id="' + id + '"]'); if (nx) nx.focus();
      }
    });
    return el('div', { class: 'sw-ol-slide', 'data-id': s.id }, [
      el('button', { class: 'sw-ol-num', type: 'button', title: 'Select slide (double-click to open)', text: String(n), onclick: function () { SW.slides.select([s.id]); mark(); }, ondblclick: function () { SW.views.set('normal'); },
        oncontextmenu: function (e) { e.preventDefault(); SW.slides.ui.showContextMenu(e.clientX, e.clientY, s.id); } }),
      el('div', { class: 'sw-ol-text' }, [title, body])]);
  }
  function preview() {
    var s = SW.store.currentSlide(); if (!previewEl || !s || !active()) return;
    previewEl.textContent = '';
    previewEl.appendChild(SW.views.slideNode(s, Math.max(160, previewEl.clientWidth - 40)));
  }
  function mark() {
    if (!listEl) return;
    Array.prototype.forEach.call(listEl.children, function (n) { n.classList.toggle('current', n.dataset.id === st().currentSlideId); });
    preview();
  }
  function render() {
    pending = false;
    if (!host || !active() || !st().deck) return;
    var top = listEl.scrollTop;
    listEl.textContent = '';
    st().deck.slides.forEach(function (s, i) { listEl.appendChild(row(s, i + 1)); });
    Array.prototype.forEach.call(listEl.querySelectorAll('textarea'), autosize);
    listEl.scrollTop = top;
    mark();
  }

  SW.outline = { render: render, parse: parse, insertFromText: insertFromText };
  SW.onReady(function () {
    host = document.getElementById('sw-view-outline'); if (!host) return;
    listEl = el('div', { class: 'sw-ol-list' }); previewEl = el('div', { class: 'sw-ol-preview' });
    host.appendChild(el('div', { class: 'sw-ol' }, [listEl, previewEl]));
    SW.bus.on('view:change', function () { if (active()) render(); });
    SW.bus.on('deck:change', function (p) {
      if (!active() || pending) return;
      if (p && p.key && p.key.indexOf('outline-') === 0) { preview(); return; }   // typing: keep the fields
      pending = true; requestAnimationFrame(render);
    });
  }, 70);
})();
