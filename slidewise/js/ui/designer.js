/* js/ui/designer.js — OWNER: D agent. Designer pane: one-click layout ideas for the current slide, drawn with theme colours.
   Public: SW.designer.ideas() -> [{id,name}], SW.designer.apply(ideaId, slideId) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el, M = SW.model;
  function deck() { return SW.store.state.deck; }
  function findPh(s, types) { return s.elements.filter(function (e) { return e.placeholder && types.indexOf(e.placeholder.type) >= 0; })[0] || null; }

  function shape(x, y, w, h, color, extra) {
    var e = M.newElement('shape', { name: 'Design accent', x: x, y: y, w: w, h: h });
    e.fill = { type: 'solid', color: color }; e.line = { type: 'none' }; delete e.text;
    e.designerDecor = true;
    return Object.assign(e, extra || {});
  }
  /* undo whatever an earlier idea did to this slide */
  function strip(s) {
    s.elements = s.elements.filter(function (e) { return !e.designerDecor; });
    s.elements.forEach(function (e) {
      if (e.designerHidden) { e.hidden = false; delete e.designerHidden; }
      if (e.designerMoved) { if (e.designerMoved.x == null) { delete e.x; delete e.y; delete e.w; delete e.h; } else Object.assign(e, e.designerMoved); delete e.designerMoved; }
      if (e.designerText && e.text) {
        e.text.paras.forEach(function (p) { delete p.color; delete p.algn; (p.runs || []).forEach(function (r) { delete r.color; }); });
        delete e.text.anchor; delete e.designerText;
      }
    });
    if (s.designerBg) { s.background = null; delete s.designerBg; }
  }
  function place(d, s, e, x, y, w, h, o) {
    if (!e) return;
    o = o || {};
    if (!e.designerMoved) e.designerMoved = e.x != null ? { x: e.x, y: e.y, w: e.w, h: e.h } : {};
    e.x = x * d.size.w; e.y = y * d.size.h; e.w = w * d.size.w; e.h = h * d.size.h;
    if (e.text && (o.color || o.algn || o.anchor)) {
      e.designerText = true;
      e.text.paras.forEach(function (p) { if (o.color) { p.color = o.color; (p.runs || []).forEach(function (r) { r.color = o.color; }); } if (o.algn) p.algn = o.algn; });
      if (o.anchor) e.text.anchor = o.anchor;
    }
  }
  function decor(d, s, list) { s.elements = list.map(function (r) { return shape(r[0] * d.size.w, r[1] * d.size.h, r[2] * d.size.w, r[3] * d.size.h, r[4], r[5]); }).concat(s.elements); }
  var A1 = { scheme: 'accent1' }, A2 = { scheme: 'accent2' }, W = '#FFFFFF', SOFT = { scheme: 'accent1', lumMod: 0.2, lumOff: 0.8 };
  /* each idea: (deck, slide, parts{title, body, pic}) */
  var IDEAS = [
    { id: 'sidebar', name: 'Accent sidebar', run: function (d, s, p) {
      decor(d, s, [[0, 0, 0.34, 1, A1], [0.34, 0, 0.008, 1, A2]]);
      place(d, s, p.title, 0.03, 0.15, 0.28, 0.7, { color: W, anchor: 'ctr' });
      if (p.pic) { place(d, s, p.body, 0.4, 0.06, 0.55, 0.3, { anchor: 'ctr' }); place(d, s, p.pic, 0.4, 0.4, 0.55, 0.52); } else place(d, s, p.body, 0.4, 0.1, 0.55, 0.8, { anchor: 'ctr' });
    } },
    { id: 'band', name: 'Top band', run: function (d, s, p) {
      decor(d, s, [[0, 0, 1, 0.27, A1], [0, 0.27, 1, 0.012, A2]]);
      place(d, s, p.title, 0.07, 0.03, 0.86, 0.21, { color: W, anchor: 'ctr' });
      place(d, s, p.body, 0.07, 0.34, p.pic ? 0.42 : 0.86, 0.57); place(d, s, p.pic, 0.53, 0.34, 0.4, 0.57);
    } },
    { id: 'bold', name: 'Bold colour', run: function (d, s, p) {
      s.background = { type: 'gradient', kind: 'linear', angle: 35, stops: [{ pos: 0, color: A1 }, { pos: 1, color: { scheme: 'accent1', lumMod: 0.5 } }] }; s.designerBg = true;
      decor(d, s, [[0.07, 0.31, 0.12, 0.012, W]]);
      place(d, s, p.title, 0.06, 0.07, 0.86, 0.22, { color: W, anchor: 'b' });
      place(d, s, p.body, 0.06, 0.37, p.pic ? 0.44 : 0.86, 0.54, { color: W }); place(d, s, p.pic, 0.54, 0.37, 0.4, 0.54);
    } },
    { id: 'split', name: 'Split panel', run: function (d, s, p) {
      decor(d, s, [[0.54, 0, 0.46, 1, SOFT]]);
      place(d, s, p.title, 0.05, 0.1, 0.44, 0.25, { anchor: 'b' });
      if (p.pic) { place(d, s, p.pic, 0.54, 0, 0.46, 1); place(d, s, p.body, 0.05, 0.4, 0.44, 0.5); }
      else { place(d, s, p.title, 0.05, 0.25, 0.44, 0.5, { anchor: 'ctr' }); place(d, s, p.body, 0.58, 0.1, 0.38, 0.8, { anchor: 'ctr' }); }
    } },
    { id: 'centered', name: 'Centered', run: function (d, s, p) {
      decor(d, s, [[0.44, 0.33, 0.12, 0.012, A1]]);
      place(d, s, p.title, 0.1, 0.07, 0.8, 0.23, { algn: 'ctr', anchor: 'b' });
      place(d, s, p.body, 0.15, 0.4, 0.7, p.pic ? 0.2 : 0.5, { algn: 'ctr' }); place(d, s, p.pic, 0.3, 0.62, 0.4, 0.34);
    } },
    { id: 'cards', name: 'Cards', needs: function (p) { var n = lines(p.body).length; return n >= 2 && n <= 4; }, run: function (d, s, p) {
      var items = lines(p.body), gap = 0.025, w = (0.88 - gap * (items.length - 1)) / items.length;
      place(d, s, p.title, 0.06, 0.06, 0.88, 0.2, { algn: 'ctr', anchor: 'ctr' });
      p.body.hidden = true; p.body.designerHidden = true;
      items.forEach(function (t, i) {
        var card = shape((0.06 + i * (w + gap)) * d.size.w, 0.34 * d.size.h, w * d.size.w, 0.5 * d.size.h, { scheme: 'accent' + (i % 6 + 1) }, { prst: 'roundRect', name: 'Card ' + (i + 1) });
        card.text = { anchor: 'ctr', wrap: true, autofit: 'norm', paras: [{ algn: 'ctr', runs: [{ t: t, color: W, sz: 24 }] }] };
        s.elements.push(card);
      });
    } }
  ];
  function lines(body) { return body && body.text ? M.textOf(body.text).split('\n').filter(function (t) { return t.trim(); }) : []; }
  function parts(s) {
    return { title: findPh(s, ['title', 'ctrTitle']), body: findPh(s, ['body', 'obj', 'subTitle']),
      pic: s.elements.filter(function (e) { return e.type === 'image' && !e.designerDecor; })[0] || null };
  }
  function build(d, s, idea) { strip(s); idea.run(d, s, parts(s)); }
  function available() {
    var s = SW.store.currentSlide(); if (!s) return [];
    var c = U.clone(s); strip(c); var p = parts(c);
    if (!p.title && !p.body && !p.pic) return [];
    return IDEAS.filter(function (i) { return !i.needs || i.needs(p); });
  }
  function apply(ideaId, slideId) {
    var idea = IDEAS.filter(function (i) { return i.id === ideaId; })[0]; if (!idea) return;
    SW.store.mutate('Design Idea', function (d) { var s = M.findSlide(d, slideId || SW.store.state.currentSlideId); if (s) build(d, s, idea); });
  }
  function pane(box) {
    function draw() {
      box.textContent = ''; box.classList.add('sw-designer');
      var s = SW.store.currentSlide(), list = available();
      if (!list.length) { box.appendChild(el('div', { class: 'sw-pane-empty', text: 'Add a title, some text or a picture to this slide to see design ideas.' })); return; }
      list.forEach(function (idea) {
        var d = deck(), c = U.clone(s), node = null;
        try { build(d, c, idea); node = SW.views.slideNode(c, 264); } catch (e) { console.error('[designer]', e); }
        box.appendChild(el('button', { type: 'button', class: 'sw-idea', title: idea.name, onclick: function () { apply(idea.id); } }, [node, el('span', { text: idea.name })]));
      });
      box.appendChild(el('button', { type: 'button', class: 'sw-btn', text: 'Remove design', onclick: function () { SW.store.mutate('Remove Design', function (d) { var t = M.findSlide(d, SW.store.state.currentSlideId); if (t) strip(t); }); } }));
    }
    var later = U.debounce(draw, 200);
    draw();
    var offs = [SW.bus.on('deck:change', later), SW.bus.on('slide:change', draw)];
    return function () { offs.forEach(function (f) { f(); }); };
  }
  SW.designer = { ideas: function () { return available().map(function (i) { return { id: i.id, name: i.name }; }); }, apply: apply };
  SW.onReady(function () {
    if (SW.ui && SW.ui.pane) SW.ui.pane.register({ id: 'designer', title: 'Designer', render: pane });
    SW.cmd.register('designer.pane', { label: 'Designer', icon: 'd-designer', run: function () { SW.ui.pane.toggle('designer'); }, isActive: function () { return SW.ui.pane.current() === 'designer'; } });
    if (!SW.ribbon) return;
    var ctl = { type: 'button', label: 'Designer', icon: 'd-designer', size: 'large', cmd: 'designer.pane', toggle: true };
    SW.ribbon.addGroup('design', { id: 'designer', label: 'Designer', order: 40, controls: [Object.assign({ id: 'd-designer' }, ctl)] });
    SW.ribbon.addGroup('home', { id: 'designer', label: 'Designer', order: 90, controls: [Object.assign({ id: 'd-designer-home' }, ctl)] });
  }, 75);
  if (SW.icons) SW.icons.register('d-designer', '<rect x="3.500" y="5" width="13" height="14" rx="1"/><path d="M6 9h8M6 13h5M19 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>');
})();
