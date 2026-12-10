/* js/editor/picture-ui.js — OWNER: M agent. Insert ▸ Pictures and the Picture Format tab. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, P = SW.picture;

  function current() { return SW.objects.selected('image'); }
  function enabled() { return !!current(); }
  function change(label, fn, opts) { SW.objects.change('image', label, fn, opts); }
  function reg(id, label, run, extra) { SW.cmd.register(id, Object.assign({ label: label, run: run, isEnabled: enabled }, extra)); }
  function setFx(patch, label) {
    change(label || 'Picture corrections', function (el) { el.imageFx = Object.assign({}, el.imageFx, patch); });
  }
  function setEffect(key, value) {
    change('Picture effects', function (el) {
      var fx = Object.assign({}, el.effects);
      if (value) fx[key] = U.clone(value); else delete fx[key];
      el.effects = fx;
    });
  }

  function register() {
    SW.cmd.register('insert.picture', {
      label: 'Pictures', icon: 'obj-picture',
      run: function (a) {
        if (a && a.file) return P.insert(a.file);
        return U.pickFiles('image/*', true).then(function (files) {
          return Array.prototype.slice.call(files).reduce(function (chain, f) { return chain.then(function () { return P.insert(f); }); }, Promise.resolve());
        });
      }
    });
    reg('picture.crop', 'Crop', function (a) {
      var el = current();
      if (a && typeof a === 'object') return change('Crop picture', function (x) { x.crop = Object.assign({}, a); });
      P.cropMode(P.cropping() === el.id ? null : el.id);
    }, { isActive: function () { return !!P.cropping(); } });
    reg('picture.cropShape', 'Crop to Shape', function (prst) { change('Crop to shape', function (x) { x.prst = prst; delete x.adj; }); });
    reg('picture.cropAspect', 'Crop to Aspect Ratio', function (ratio) { change('Crop picture', function (x) { P.cropToAspect(x, ratio); }); });
    reg('picture.correction', 'Picture Corrections', function (patch) { setFx(patch); });
    reg('picture.recolor', 'Recolor', function (rc) { setFx({ recolor: rc, grayscale: false, sepia: false }, 'Recolor picture'); });
    reg('picture.artistic', 'Artistic Effects', function (id) { setFx({ artistic: id }, 'Artistic effect'); });
    reg('picture.transparency', 'Transparency', function (v) { setFx({ transparency: v }, 'Picture transparency'); });
    reg('picture.reset', 'Reset Picture', function () {
      change('Reset picture', function (x) { x.imageFx = null; x.crop = null; x.prst = 'rect'; x.line = { type: 'none' }; x.effects = null; delete x.pictureStyle; });
    });
    reg('picture.style', 'Picture Style', function (id) { change('Picture style', function (x) { P.applyStyle(x, id); }); });
    reg('picture.border', 'Picture Border', function (color) {
      change('Picture border', function (x) { x.line = color ? Object.assign({ w: 3 }, x.line, { type: 'solid', color: color }) : { type: 'none' }; });
    });
    reg('picture.borderWeight', 'Border Weight', function (w) {
      change('Picture border', function (x) { x.line = Object.assign({ color: { scheme: 'tx1' } }, x.line, { type: 'solid', w: w }); });
    });
    reg('picture.effect', 'Picture Effects', function (a) { setEffect(a.key, a.value); });
    reg('picture.change', 'Change Picture', function (a) {
      var id = current().id;
      var pick = a && a.file ? Promise.resolve([a.file]) : U.pickFiles('image/*', false);
      return pick.then(function (files) {
        if (!files[0]) return;
        return SW.media.add(files[0]).then(function (src) {
          SW.store.mutate('Change picture', function () { var h = SW.store.find(id); if (h) { h.el.src = src; h.el.crop = null; } });
        });
      });
    });
    reg('picture.altText', 'Alt Text', function () {
      var el = current(), id = el.id;
      var input = U.el('textarea', { class: 'sw-input sw-obj-textarea', rows: 4 });
      input.value = el.alt || '';
      SW.ui.dialog({
        title: 'Alt Text', width: 380, body: U.el('div', {}, [U.el('p', { text: 'Describe this picture for someone who cannot see it.' }), input]),
        buttons: [{ label: 'OK', primary: true, onClick: function (close) {
          SW.store.mutate('Edit alt text', function () { var h = SW.store.find(id); if (h) h.el.alt = input.value; });
          close();
        } }, { label: 'Cancel', cancel: true }]
      });
    });

    SW.icons.register('obj-picture', '<path d="M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="16" cy="9" r="1.8" fill="currentColor"/>');
    SW.icons.register('obj-crop', '<path d="M6 2v16h16M2 6h16v16" fill="none" stroke="currentColor" stroke-width="1.7"/>');
    SW.icons.register('obj-sun', '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" stroke="currentColor" stroke-width="1.7"/>');
    SW.icons.register('obj-palette', '<path d="M12 3a9 9 0 100 18c2 0 2-2 1-3s0-3 2-3h3a3 3 0 003-3c0-5-4-9-9-9z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="8" cy="10" r="1.3" fill="currentColor"/><circle cx="13" cy="8" r="1.3" fill="currentColor"/>');
    SW.icons.register('obj-brush', '<path d="M20 3l1 1-9 10-3-3zM8 12l4 4c-2 5-6 5-9 4 3-2 1-7 5-8z" fill="none" stroke="currentColor" stroke-width="1.6"/>');
    SW.icons.register('obj-reset', '<path d="M5 12a7 7 0 107-7H6M9 2L5 5l4 3" fill="none" stroke="currentColor" stroke-width="1.7"/>');
    SW.icons.register('obj-effects', '<path d="M8 8h13v13H8z" fill="currentColor" opacity=".3"/><path d="M3 3h13v13H3z" fill="none" stroke="currentColor" stroke-width="1.6"/>');

    var R = SW.ribbon;
    R.addGroup('insert', { id: 'insert-images', label: 'Images', order: 30, controls: [
      { type: 'button', id: 'ins-picture', label: 'Pictures', cmd: 'insert.picture', icon: 'obj-picture', size: 'large' }
    ] });

    function fxItem(label, patch) { return { label: label, cmd: 'picture.correction', args: patch }; }
    var corrections = [{ header: 'Brightness / Contrast' }].concat(
      [-0.4, -0.2, 0, 0.2, 0.4].map(function (v) { return fxItem('Brightness ' + (v > 0 ? '+' : '') + v * 100 + '%', { brightness: v }); }),
      [{ separator: true }],
      [-0.4, -0.2, 0, 0.2, 0.4].map(function (v) { return fxItem('Contrast ' + (v > 0 ? '+' : '') + v * 100 + '%', { contrast: v }); }),
      [{ header: 'Sharpen / Soften' }, fxItem('Sharpen 50%', { sharpen: 0.5, blur: 0 }), fxItem('No Change', { sharpen: 0, blur: 0 }), fxItem('Soften', { sharpen: 0, blur: 2 })]
    );
    function recolor(label, rc) { return { label: label, cmd: 'picture.recolor', args: rc }; }
    var colorMenu = [{ header: 'Color Saturation' }].concat(
      [0, 0.5, 1, 1.5, 2].map(function (v) { return fxItem('Saturation ' + v * 100 + '%', { saturation: v }); }),
      [{ header: 'Recolor' }, recolor('No Recolor', null), recolor('Grayscale', { kind: 'grayscale' }), recolor('Sepia', { kind: 'sepia' })],
      [1, 2, 3, 4, 5, 6].map(function (n) { return recolor('Accent ' + n + ' Duotone', { kind: 'duotone', color: { scheme: 'accent' + n } }); })
    );
    var artistic = [['None', null], ['Pencil Grayscale', 'pencilGrayscale'], ['Pencil Sketch', 'pencilSketch'], ['Photocopy', 'photocopy'], ['Line Drawing', 'lineDrawing'], ['Blur', 'blur'], ['Glass', 'glass'],
      ['Paint Strokes', 'paintStrokes'], ['Watercolor Sponge', 'watercolor'], ['Chalk Sketch', 'chalk'], ['Cement', 'cement'], ['Glow Diffused', 'glow'], ['Marker', 'marker']]
      .map(function (x) { return { label: x[0], cmd: 'picture.artistic', args: x[1] }; });

    R.addGroup('pictureformat', { id: 'pf-adjust', label: 'Adjust', order: 10, controls: [
      { type: 'menu', id: 'pf-corrections', label: 'Corrections', icon: 'obj-sun', size: 'large', menu: corrections },
      { type: 'menu', id: 'pf-color', label: 'Color', icon: 'obj-palette', size: 'large', menu: colorMenu },
      { type: 'menu', id: 'pf-artistic', label: 'Artistic Effects', icon: 'obj-brush', size: 'large', menu: artistic },
      { type: 'menu', id: 'pf-transparency', label: 'Transparency', icon: 'obj-effects', size: 'small', menu: [0, 0.15, 0.3, 0.5, 0.65, 0.8].map(function (v) { return { label: Math.round(v * 100) + '%', cmd: 'picture.transparency', args: v }; }) },
      { type: 'button', id: 'pf-change', label: 'Change Picture', cmd: 'picture.change', icon: 'obj-picture', size: 'small' },
      { type: 'button', id: 'pf-reset', label: 'Reset Picture', cmd: 'picture.reset', icon: 'obj-reset', size: 'small' }
    ] });

    function effectMenu(label, key, options) {
      return { label: label, submenu: [{ label: 'No ' + label, cmd: 'picture.effect', args: { key: key, value: null } }].concat(options.map(function (o) { return { label: o[0], cmd: 'picture.effect', args: { key: key, value: o[1] } }; })) };
    }
    function shadow(angle, dist, blur) { return { type: 'outer', color: '#000000', alpha: 0.4, angle: angle, dist: dist, blur: blur }; }
    R.addGroup('pictureformat', { id: 'pf-styles', label: 'Picture Styles', order: 20, launcher: 'pane.format', controls: [
      { type: 'gallery', title: 'Picture Styles', columns: 6, rows: 1, itemW: 52, itemH: 46, items: function () {
        var cur = current();
        return P.styles.map(function (s) {
          return { id: s.id, label: s.name, cmd: 'picture.style', args: s.id, active: !!cur && cur.pictureStyle === s.id, node: function () { return stylePreview(s); } };
        });
      } },
      { type: 'col', controls: [
        { type: 'color', id: 'pf-border', label: 'Picture Border', icon: 'obj-brush', cmd: 'picture.border', none: 'No Outline', size: 'small', get: function () { var e = current(); return (e && e.line && e.line.color) || { scheme: 'accent1' }; } },
        { type: 'menu', id: 'pf-weight', label: 'Weight', icon: 'obj-borders', size: 'small', menu: [0.5, 1, 1.5, 2.25, 3, 4.5, 6, 10].map(function (w) { return { label: w + ' pt', cmd: 'picture.borderWeight', args: w }; }) },
        { type: 'menu', id: 'pf-effects', label: 'Picture Effects', icon: 'obj-effects', size: 'small', menu: [
          effectMenu('Shadow', 'shadow', [['Bottom Right', shadow(45, 5, 10)], ['Bottom', shadow(90, 5, 10)], ['Center', shadow(0, 0, 18)], ['Top Left', shadow(225, 5, 10)]]),
          effectMenu('Reflection', 'reflection', [['Tight', { blur: 0.5, dist: 0, size: 0.35, startAlpha: 0.5, endAlpha: 0 }], ['Half', { blur: 0.5, dist: 2, size: 0.55, startAlpha: 0.5, endAlpha: 0 }]]),
          effectMenu('Glow', 'glow', [1, 2, 3, 4, 5, 6].map(function (n) { return ['Accent ' + n, { color: { scheme: 'accent' + n, alpha: 0.6 }, radius: 11 }]; })),
          effectMenu('Soft Edges', 'softEdge', [['2.5 Point', 2.5], ['5 Point', 5], ['10 Point', 10], ['25 Point', 25]])
        ] }
      ] }
    ] });
    R.addGroup('pictureformat', { id: 'pf-access', label: 'Accessibility', order: 30, controls: [
      { type: 'button', id: 'pf-alt', label: 'Alt Text', cmd: 'picture.altText', icon: 'obj-picture', size: 'large' }
    ] });
    var shapes = [['Rectangle', 'rect'], ['Rounded Rectangle', 'roundRect'], ['Oval', 'ellipse'], ['Triangle', 'triangle'], ['Diamond', 'diamond'], ['Pentagon', 'pentagon'], ['Hexagon', 'hexagon'], ['5-Point Star', 'star5'], ['Heart', 'heart'], ['Cloud', 'cloud'], ['Right Arrow', 'rightArrow']];
    R.addGroup('pictureformat', { id: 'pf-size', label: 'Size', order: 90, controls: [
      { type: 'split', id: 'pf-crop', label: 'Crop', icon: 'obj-crop', size: 'large', cmd: 'picture.crop', menu: [
        { label: 'Crop', cmd: 'picture.crop' },
        { label: 'Crop to Shape', submenu: shapes.map(function (s) { return { label: s[0], cmd: 'picture.cropShape', args: s[1] }; }) },
        { label: 'Aspect Ratio', submenu: [['1:1', 1], ['4:3', 4 / 3], ['3:2', 1.5], ['16:9', 16 / 9], ['3:4', 0.75], ['2:3', 2 / 3]].map(function (r) { return { label: r[0], cmd: 'picture.cropAspect', args: r[1] }; }) }
      ] },
      { type: 'col', controls: [['Height', 'h', 'size.height'], ['Width', 'w', 'size.width']].map(function (v) {
        return { type: 'number', label: v[0], unit: 'px', min: 1, max: 5376, step: 1, cmd: v[2], get: function () { var e = current(); return e ? U.round(SW.editor.geomOf(e)[v[1]]) : 0; } };
      }) }
    ] });

    SW.editor.registerContextMenu('image', function () {
      return [{ separator: true }, { label: 'Crop', cmd: 'picture.crop' }, { label: 'Change Picture…', cmd: 'picture.change' }, { label: 'Reset Picture', cmd: 'picture.reset' }, { label: 'Edit Alt Text…', cmd: 'picture.altText' }];
    });
  }
  function stylePreview(s) {
    var p = s.props, d = U.el('div', { class: 'sw-picstyle' });
    d.style.borderRadius = p.prst === 'ellipse' ? '50%' : p.prst === 'roundRect' ? '7px' : '0';
    if (p.prst === 'snip2DiagRect') d.style.clipPath = 'polygon(0 0,80% 0,100% 20%,100% 100%,20% 100%,0 80%)';
    if (p.line) d.style.border = Math.max(1, Math.min(5, p.line.w / 2.5)) + 'px solid ' + SW.color.css(p.line.color, SW.model.currentTheme());
    var e = p.effects || {};
    if (e.shadow) d.style.boxShadow = '2px 3px 5px rgba(0,0,0,.45)';
    if (e.softEdge) d.style.filter = 'blur(1px)';
    if (e.glow) d.style.boxShadow = '0 0 7px ' + SW.color.css(e.glow.color, SW.model.currentTheme());
    if (e.reflection) d.style.webkitBoxReflect = 'below 1px linear-gradient(transparent 55%, rgba(0,0,0,.35))';
    if (p.rot) d.style.transform = 'rotate(4deg)';
    return d;
  }

  SW.onReady(register, 70);
})();
