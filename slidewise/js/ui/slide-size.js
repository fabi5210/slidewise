/* js/ui/slide-size.js — OWNER: D agent. Slide size. Public: SW.slideSize.set(w, h, preset, 'fit'|'max'), dialog(), menu() */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  function deck() { return SW.store.state.deck; }
  var PRESETS = [['16:9', 'Widescreen (16:9)'], ['4:3', 'Standard (4:3)'], ['16:10', 'Widescreen (16:10)'], ['letter', 'Letter Paper (8.5x11 in)'], ['a4', 'A4 Paper (210x297 mm)'], ['banner', 'Banner'], ['custom', 'Custom']];

  function scaleText(tb, k) {
    if (!tb) return;
    (tb.paras || []).forEach(function (p) {
      if (p.sz) p.sz = Math.round(p.sz * k * 10) / 10;
      (p.runs || []).forEach(function (r) { if (r.sz) r.sz = Math.round(r.sz * k * 10) / 10; });
    });
  }
  function scale(list, sx, sy, dx, dy, tk) {
    (list || []).forEach(function (e) {
      if (e.x != null) e.x = e.x * sx + dx;
      if (e.y != null) e.y = e.y * sy + dy;
      if (e.w != null) e.w *= sx;
      if (e.h != null) e.h *= sy;
      if (e.children) scale(e.children, sx, sy, dx, dy, tk);
      if (e.table) {
        e.table.cols = e.table.cols.map(function (c) { return c * sx; });
        e.table.rows.forEach(function (r) { r.h *= sy; r.cells.forEach(function (c) { scaleText(c.text, tk); }); });
      }
      scaleText(e.text, tk);
    });
  }
  function set(w, h, preset, mode) {
    w = U.clamp(+w || 0, 96, 5376); h = U.clamp(+h || 0, 96, 5376);
    SW.store.mutate('Slide Size', function (d) {
      var sx = w / d.size.w, sy = h / d.size.h, k = mode === 'max' ? Math.max(sx, sy) : Math.min(sx, sy);
      var tk = Math.abs(k - 1) < 0.01 ? 1 : k;
      var dx = (w - d.size.w * k) / 2, dy = (h - d.size.h * k) / 2;
      d.masters.forEach(function (m) {
        scale(m.elements, sx, sy, 0, 0, tk);
        m.layouts.forEach(function (l) { scale(l.elements, sx, sy, 0, 0, tk); });
        Object.keys(m.textStyles || {}).forEach(function (key) { m.textStyles[key].forEach(function (lv) { if (lv.sz) lv.sz = Math.round(lv.sz * tk * 10) / 10; }); });
      });
      d.slides.forEach(function (s) {
        scale(s.elements, k, k, dx, dy, tk);
        (s.comments || []).forEach(function (c) { if (c.x != null) { c.x = c.x * k + dx; c.y = c.y * k + dy; } });
      });
      d.guides = { h: [], v: [] };
      d.size = { w: w, h: h, preset: preset || 'custom', orientation: h > w ? 'portrait' : 'landscape' };
    });
    if (SW.editor && SW.editor.zoomTo) requestAnimationFrame(function () { SW.editor.zoomTo('fit'); });
  }
  function dialog() {
    var d = deck();
    var preset = el('select', { class: 'sw-input' }, PRESETS.map(function (p) { return el('option', { value: p[0], text: p[1] }); }));
    preset.value = d.size.preset || 'custom';
    function num(v) { return el('input', { class: 'sw-input', type: 'number', min: '1', max: '56', step: '0.001', value: String(U.round(v / 96, 3)) }); }
    var w = num(d.size.w), h = num(d.size.h);
    var orient = el('select', { class: 'sw-input' }, [el('option', { value: 'landscape', text: 'Landscape' }), el('option', { value: 'portrait', text: 'Portrait' })]);
    orient.value = d.size.h > d.size.w ? 'portrait' : 'landscape';
    var mode = el('select', { class: 'sw-input' }, [el('option', { value: 'fit', text: 'Ensure Fit (scale content down)' }), el('option', { value: 'max', text: 'Maximize (scale content up)' })]);
    function orientNow() { var a = +w.value, b = +h.value; if ((orient.value === 'portrait') !== (b > a)) { w.value = b; h.value = a; } }
    preset.addEventListener('change', function () { var s = SW.model.SIZES[preset.value]; if (s) { w.value = U.round(s.w / 96, 3); h.value = U.round(s.h / 96, 3); orientNow(); } });
    [w, h].forEach(function (i) { i.addEventListener('input', function () { preset.value = 'custom'; orient.value = +h.value > +w.value ? 'portrait' : 'landscape'; }); });
    orient.addEventListener('change', orientNow);
    function row(t, c) { return el('label', {}, [el('span', { text: t }), c]); }
    SW.ui.dialog({ title: 'Slide Size', width: 400, body: el('div', { class: 'sw-d-form' }, [row('Slides sized for', preset), row('Width (in)', w), row('Height (in)', h), row('Orientation', orient), row('Scale content', mode)]),
      buttons: [{ label: 'OK', primary: true, onClick: function () { set(+w.value * 96, +h.value * 96, preset.value, mode.value); } }, { label: 'Cancel', cancel: true }] });
  }
  function menu() {
    var cur = deck().size.preset;
    return [{ label: 'Standard (4:3)', cmd: 'slidesize.set', args: '4:3', checked: cur === '4:3' }, { label: 'Widescreen (16:9)', cmd: 'slidesize.set', args: '16:9', checked: cur === '16:9' }, { separator: true }, { label: 'Custom Slide Size…', cmd: 'slidesize.custom' }];
  }
  SW.slideSize = { set: set, dialog: dialog, menu: menu };
  SW.onReady(function () {
    SW.cmd.register('slidesize.set', { label: 'Slide Size', icon: 'd-size', run: function (p) { var s = SW.model.SIZES[p]; if (s) set(s.w, s.h, p, 'fit'); } });
    SW.cmd.register('slidesize.custom', { label: 'Custom Slide Size…', icon: 'd-size', run: dialog });
  }, 70);
})();
