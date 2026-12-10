/* js/editor/picture.js — OWNER: M agent. Picture insertion, cropping and picture-style presets.
   (Pictures are drawn by the core renderer, which applies crop, imageFx, shape, border and effects.)
   Public API
     SW.picture.insert(file|blob|dataUrl) -> Promise<element>
     SW.picture.cropMode(id|null) ; SW.picture.cropping() -> id|null
     SW.picture.cropToAspect(el, ratio) ; SW.picture.styles -> [{id,name,apply}] ; SW.picture.applyStyle(el, id) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var P = SW.picture = {};
  var croppingId = null;

  P.insert = function (file) {
    return SW.media.add(file).then(function (src) {
      return U.loadImage(SW.media.url(src)).catch(function () { return null; }).then(function (img) {
        var iw = (img && (img.naturalWidth || img.width)) || 640, ih = (img && (img.naturalHeight || img.height)) || 360;
        var deck = SW.store.deck(), k = Math.min(deck.size.w * 0.8 / iw, deck.size.h * 0.8 / ih, 1);
        var name = file && file.name ? file.name.replace(/\.[^.]+$/, '') : '';
        return SW.objectInsert('image', { w: iw * k, h: ih * k, src: src, alt: name }, 'Insert picture');
      });
    });
  };

  /* ------------------------------------------------------------------ crop */
  P.cropping = function () { return croppingId; };
  P.cropMode = function (id) {
    croppingId = id || null;
    SW.editor.refreshOverlay();
    SW.bus.emit('format:state');
  };
  function clampCrop(c) {
    ['l', 't', 'r', 'b'].forEach(function (k) { c[k] = U.round(U.clamp(c[k] || 0, 0, 0.95), 5); });
    return c;
  }
  /* trim the longer side so the visible box has the given width/height ratio */
  P.cropToAspect = function (el, ratio) {
    var c = Object.assign({ l: 0, t: 0, r: 0, b: 0 }, el.crop);
    var fullW = el.w / (1 - c.l - c.r), fullH = el.h / (1 - c.t - c.b);
    var w = fullW, h = fullW / ratio;
    if (h > fullH) { h = fullH; w = fullH * ratio; }
    var cx = (1 - w / fullW) / 2, cy = (1 - h / fullH) / 2;
    var centreX = el.x + el.w / 2, centreY = el.y + el.h / 2;
    var scale = Math.min(el.w / w, el.h / h);
    el.crop = clampCrop({ l: cx, r: cx, t: cy, b: cy });
    el.w = w * scale; el.h = h * scale;
    el.x = centreX - el.w / 2; el.y = centreY - el.h / 2;
  };
  /* crop handles: dragging an edge hides part of the picture while the rest stays in place */
  function cropHandles(el) {
    if (el.id !== croppingId) return [];
    var spots = [[0, 0.5, 'l', 'ew-resize'], [1, 0.5, 'r', 'ew-resize'], [0.5, 0, 't', 'ns-resize'], [0.5, 1, 'b', 'ns-resize'],
      [0, 0, 'lt', 'nwse-resize'], [1, 0, 'rt', 'nesw-resize'], [0, 1, 'lb', 'nesw-resize'], [1, 1, 'rb', 'nwse-resize']];
    return spots.map(function (s) {
      var start = null;
      return {
        x: s[0] * el.w, y: s[1] * el.h, shape: 'square', color: '#111', cursor: s[3], title: 'Crop',
        onStart: function (ctx) { start = U.clone(ctx.el()); },
        onMove: function (p, ev, ctx) {
          var o = start, c = Object.assign({ l: 0, t: 0, r: 0, b: 0 }, o.crop);
          var fullW = o.w / (1 - c.l - c.r), fullH = o.h / (1 - c.t - c.b);
          var x0 = 0, y0 = 0, x1 = o.w, y1 = o.h;
          if (s[2].indexOf('l') >= 0) x0 = U.clamp(p.x, -c.l * fullW, x1 - 10);
          if (s[2].indexOf('r') >= 0) x1 = U.clamp(p.x, x0 + 10, o.w + c.r * fullW);
          if (s[2].indexOf('t') >= 0) y0 = U.clamp(p.y, -c.t * fullH, y1 - 10);
          if (s[2].indexOf('b') >= 0) y1 = U.clamp(p.y, y0 + 10, o.h + c.b * fullH);
          var dx = ((x0 + x1) / 2 - o.w / 2) * (o.flipH ? -1 : 1), dy = ((y0 + y1) / 2 - o.h / 2) * (o.flipV ? -1 : 1);
          var a = (o.rot || 0) * Math.PI / 180;
          var cx = o.x + o.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), cy = o.y + o.h / 2 + dx * Math.sin(a) + dy * Math.cos(a);
          ctx.mutate('Crop picture', function (e) {
            e.crop = clampCrop({ l: c.l + x0 / fullW, r: c.r + (o.w - x1) / fullW, t: c.t + y0 / fullH, b: c.b + (o.h - y1) / fullH });
            e.w = x1 - x0; e.h = y1 - y0;
            e.x = cx - e.w / 2; e.y = cy - e.h / 2;
          });
        }
      };
    });
  }

  /* ------------------------------------------------------------------ picture styles */
  function border(color, w) { return { type: 'solid', color: color, w: w }; }
  function shadow(blur, dist, angle, alpha) { return { type: 'outer', color: '#000000', blur: blur, dist: dist, angle: angle, alpha: alpha }; }
  var white = '#FFFFFF', black = '#000000';
  P.styles = [
    ['plain', 'No Style', {}],
    ['simpleWhite', 'Simple Frame, White', { line: border(white, 7), effects: { shadow: shadow(4, 3, 45, 0.4) } }],
    ['bevelMatte', 'Beveled Matte, White', { line: border(white, 12), effects: { shadow: shadow(10, 4, 90, 0.35) } }],
    ['metal', 'Metal Frame', { line: border({ scheme: 'bg1', lumMod: 0.75 }, 10), effects: { shadow: shadow(6, 3, 60, 0.45) } }],
    ['dropShadow', 'Drop Shadow Rectangle', { effects: { shadow: shadow(18, 8, 45, 0.5) } }],
    ['reflected', 'Reflected Rounded Rectangle', { prst: 'roundRect', effects: { reflection: { blur: 0.5, dist: 1, size: 0.35, startAlpha: 0.4, endAlpha: 0 } } }],
    ['softEdge', 'Soft Edge Rectangle', { effects: { softEdge: 9 } }],
    ['doubleBlack', 'Double Frame, Black', { line: Object.assign(border(black, 8), { compound: 'thickThin' }) }],
    ['thickBlack', 'Thick Matte, Black', { line: border(black, 12) }],
    ['simpleBlack', 'Simple Frame, Black', { line: border(black, 3) }],
    ['rounded', 'Rounded Corners', { prst: 'roundRect' }],
    ['snip', 'Snip Diagonal Corner, White', { prst: 'snip2DiagRect', line: border(white, 6), effects: { shadow: shadow(8, 3, 45, 0.4) } }],
    ['oval', 'Soft Edge Oval', { prst: 'ellipse', effects: { softEdge: 7 } }],
    ['ovalBlack', 'Bevel Oval, Black', { prst: 'ellipse', line: border(black, 6), effects: { shadow: shadow(10, 5, 90, 0.4) } }],
    ['rotated', 'Rotated, White', { line: border(white, 10), effects: { shadow: shadow(12, 4, 60, 0.45) }, rot: 3 }],
    ['glow', 'Glow Edge', { prst: 'roundRect', effects: { glow: { color: { scheme: 'accent1', alpha: 0.6 }, radius: 9 } } }]
  ].map(function (s) { return { id: s[0], name: s[1], props: s[2] }; });
  P.applyStyle = function (el, id) {
    var s = P.styles.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    el.prst = s.props.prst || 'rect';
    delete el.adj;
    el.line = s.props.line ? U.clone(s.props.line) : { type: 'none' };
    el.effects = s.props.effects ? U.clone(s.props.effects) : null;
    el.rot = s.props.rot || 0;
    el.pictureStyle = id;
  };

  SW.onReady(function () {
    SW.editor.registerHandleProvider('image', cropHandles);
    SW.bus.on('selection:change', function () {
      if (croppingId && SW.store.state.selection.indexOf(croppingId) < 0) P.cropMode(null);
    });
    document.addEventListener('keydown', function (ev) {
      if (croppingId && (ev.key === 'Escape' || ev.key === 'Enter')) { ev.preventDefault(); ev.stopPropagation(); P.cropMode(null); }
    }, true);
  }, 75);
})();
