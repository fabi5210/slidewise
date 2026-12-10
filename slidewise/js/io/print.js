/* js/io/print.js — OWNER: F agent. Print layouts: slides, notes pages, handouts, outline. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, M = SW.model, IO = SW.io = SW.io || {};
  var root = null, style = null;

  function cleanup() {
    if (root) { root.remove(); root = null; }
    if (style) { style.remove(); style = null; }
    document.documentElement.classList.remove('sw-print-active');
  }
  function slideBox(deck, slide, width, frame) {
    var scale = width / deck.size.w;
    var node = SW.render.slide(deck, slide, { mode: 'print', prompts: false });
    node.style.transform = 'scale(' + scale + ')';
    node.style.transformOrigin = 'top left';
    var box = U.el('div', { class: 'sw-print-slide-box', style: { width: width + 'px', height: deck.size.h * scale + 'px' } }, [node]);
    if (frame) box.style.outline = '1px solid #777';
    return box;
  }
  function parseRange(text, count) {
    var out = [];
    String(text || '').split(',').forEach(function (part) {
      var m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
      if (!m) return;
      for (var i = +m[1]; i <= Math.min(count, +(m[2] || m[1])); i++) if (i >= 1 && out.indexOf(i - 1) < 0) out.push(i - 1);
    });
    return out;
  }
  /* options: {layout:'slides'|'notes'|'handouts'|'outline', perPage, range:'all'|'current'|'1-3,5', color:'color'|'gray'|'bw', hidden, frame, numbers} */
  function build(options) {
    var o = Object.assign({ layout: 'slides', perPage: 6, range: 'all', color: 'color', hidden: true, frame: false, numbers: false }, options);
    var deck = SW.store.deck();
    var slides = o.range === 'current' ? [SW.store.currentSlide()] :
      o.range === 'all' ? deck.slides.filter(function (s) { return o.hidden || !s.hidden; }) :
        parseRange(o.range, deck.slides.length).map(function (i) { return deck.slides[i]; });
    slides = slides.filter(Boolean);
    var node = U.el('div', { class: 'sw-print-root' });
    function page(w, h) {
      var p = U.el('div', { class: 'sw-print-page', 'data-color': o.color, style: { width: w + 'px', height: h + 'px' } });
      node.append(p);
      return p;
    }
    function number(slide) { return M.slideIndex(deck, slide.id) + 1; }
    var paper = { w: 816, h: 1056 }, pageCss;
    if (o.layout === 'slides') {
      pageCss = deck.size.w + 'px ' + deck.size.h + 'px';
      slides.forEach(function (s) {
        var p = page(deck.size.w, deck.size.h - 1);
        p.append(slideBox(deck, s, deck.size.w, o.frame));
        if (o.numbers) p.append(U.el('div', { class: 'sw-print-footer', text: String(number(s)), style: { position: 'absolute', right: '8px', bottom: '0' } }));
      });
    } else {
      pageCss = paper.w + 'px ' + paper.h + 'px';
      var inner = paper.w - 96, ratio = deck.size.h / deck.size.w;
      if (o.layout === 'notes') slides.forEach(function (s) {
        var p = page(paper.w, paper.h - 1);
        p.style.padding = '48px';
        p.append(slideBox(deck, s, inner, true), U.el('div', { class: 'sw-print-notes', text: M.textOf(s.notes) }),
          U.el('div', { class: 'sw-print-footer', text: String(number(s)), style: { position: 'absolute', right: '48px', bottom: '24px' } }));
      });
      else if (o.layout === 'handouts') {
        var per = [1, 2, 3, 4, 6, 9].indexOf(+o.perPage) >= 0 ? +o.perPage : 6;
        var cols = per <= 3 ? 1 : per === 9 ? 3 : 2, rows = Math.ceil(per / cols);
        var cell = (inner - (cols - 1) * 24) / cols;
        if (per === 3) cell = inner * .48;
        var width = Math.min(cell, (paper.h - 150 - (rows - 1) * 24) / rows / ratio);
        for (var i = 0; i < slides.length; i += per) {
          var p = page(paper.w, paper.h - 1);
          p.style.padding = '48px';
          var grid = U.el('div', { class: 'sw-print-grid', style: { gridTemplateColumns: per === 3 ? width + 'px 1fr' : 'repeat(' + cols + ',' + width + 'px)', justifyContent: 'center', gap: '24px' } });
          slides.slice(i, i + per).forEach(function (s) {
            grid.append(slideBox(deck, s, width, true));
            if (per === 3) grid.append(U.el('div', { style: { background: 'repeating-linear-gradient(transparent 0 27px,#999 27px 28px)', height: width * ratio + 'px' } }));
          });
          p.append(grid, U.el('div', { class: 'sw-print-footer', text: String(i / per + 1), style: { position: 'absolute', right: '48px', bottom: '24px' } }));
        }
      } else {
        var flow = U.el('div', { style: { padding: '0', font: '14px/1.45 system-ui,sans-serif' } });
        node.append(flow);
        slides.forEach(function (s) {
          flow.append(U.el('h3', { text: number(s) + '.  ' + (M.slideTitle(s) || ''), style: { margin: '14px 0 4px' } }));
          s.elements.forEach(function (el) {
            if (!el.text || el.placeholder && /title/i.test(el.placeholder.type)) return;
            (el.text.paras || []).forEach(function (para) {
              var text = (para.runs || []).map(function (r) { return r.t || ''; }).join('');
              if (text.trim()) flow.append(U.el('div', { text: text, style: { marginLeft: 28 + (para.lvl || 0) * 22 + 'px' } }));
            });
          });
        });
      }
    }
    return { node: node, pageCss: pageCss, margin: o.layout === 'outline' ? '48px' : '0', count: slides.length };
  }
  IO.buildPrint = function (options) {
    cleanup();
    if (IO.commitEditing) IO.commitEditing();
    var result = build(options);
    root = result.node;
    style = U.el('style', { text: '@page{size:' + result.pageCss + ';margin:' + result.margin + '}' });
    document.head.append(style);
    document.body.append(root);
    document.documentElement.classList.add('sw-print-active');
    return root;
  };
  IO.print = async function (options) {
    IO.buildPrint(options);
    await Promise.all(Array.from(root.querySelectorAll('img'), function (img) { return img.decode ? img.decode().catch(function () {}) : null; }));
    window.print();
  };
  IO.endPrint = cleanup;

  function dialog() {
    var deck = SW.store.deck();
    function select(options) { return U.el('select', { class: 'sw-select' }, options.map(function (o) { return U.el('option', { value: o[0], text: o[1] }); })); }
    var layout = select([['slides', 'Full Page Slides'], ['notes', 'Notes Pages'], ['outline', 'Outline']].concat([1, 2, 3, 4, 6, 9].map(function (n) { return ['h' + n, 'Handouts (' + n + ' per page)']; })));
    var range = select([['all', 'Print All Slides'], ['current', 'Print Current Slide'], ['custom', 'Custom Range']]);
    var custom = U.el('input', { type: 'text', class: 'sw-input', placeholder: 'e.g. 1-3, 5' });
    var color = select([['color', 'Color'], ['gray', 'Grayscale'], ['bw', 'Pure Black and White']]);
    function check(label, on) { var i = U.el('input', { type: 'checkbox' }); i.checked = on; return { input: i, node: U.el('label', { class: 'sw-show-form-row', style: { justifyContent: 'flex-start' } }, [i, label]) }; }
    var frame = check('Frame Slides', false), hidden = check('Print Hidden Slides', true);
    custom.addEventListener('input', function () { range.value = 'custom'; });
    var body = U.el('div', { class: 'sw-show-form' }, [
      U.el('label', {}, ['Slides', range]), U.el('label', {}, ['Slide range (1–' + deck.slides.length + ')', custom]),
      U.el('label', {}, ['Layout', layout]), U.el('label', {}, ['Color', color]), frame.node, hidden.node,
      U.el('p', { text: 'To save as PDF, choose “Save as PDF” in the browser’s print window.' })
    ]);
    SW.ui.dialog({ title: 'Print', body: body, width: 440, buttons: [
      { label: 'Cancel', cancel: true },
      { label: 'Print', primary: true, onClick: function (close) {
        var h = /^h(\d)/.exec(layout.value);
        var options = { layout: h ? 'handouts' : layout.value, perPage: h ? +h[1] : undefined, range: range.value === 'custom' ? custom.value : range.value,
          color: color.value, frame: frame.input.checked, hidden: hidden.input.checked };
        if (range.value === 'custom' && !parseRange(custom.value, deck.slides.length).length) {
          SW.bus.emit('toast', { msg: 'Enter a valid slide range.', kind: 'error' });
          return false;
        }
        close();
        setTimeout(function () { IO.print(options); }, 50);
      } }
    ] });
  }
  SW.cmd.register('file.print', { label: 'Print', shortcut: 'Mod+p', global: true, run: dialog });
  window.addEventListener('afterprint', cleanup);
})();
