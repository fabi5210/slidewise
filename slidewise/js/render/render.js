/* js/render/render.js — OWNER: R agent. Slide/element DOM renderer, shape SVG, backgrounds, placeholder inheritance, thumbnails.
   Classic script (no modules). Attach to window.SW. See /SPEC.md §8.

   Public API (SW.render):
     slide(deck, slide, opts) / container(deck, container, opts) -> div.sw-slide
        opts: {mode:'edit'|'view'|'thumb'|'print', prompts, hideEls:[ids], animState?:{id:{hidden?,style?}}, slideNumber?}
     element(el, ctx) -> div.sw-el[data-id][data-type]  (ctx: {deck, container, slide?, theme, mode, parent?, size, prompts})
     registerType(type, fn(el, ctx) -> Node) ; hasType(type)
     thumbnail(slideId|slide, width, opts) -> div.sw-thumb-box (cached by slide JSON)
     shapeSvg(el, ctx) -> SVGElement ; backgroundOf(deck, container) -> Fill ; effectiveEl(deck, container, el) -> merged el (placeholder inheritance)
     phChain(deck, container, el) -> [parentPh (layout), grandParentPh (master)]
     fillCss / lineCss / effectsCss (effects.js)
*/
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, M = SW.model;
  var R = SW.render = SW.render || {};
  var fx = R.fx;
  var types = {};
  function r3(v) { return Math.round(v * 1000) / 1000; }

  R.registerType = function (type, fn) { types[type] = fn; R._ver++; };
  R.hasType = function (type) { return !!types[type]; };
  R._ver = 0;

  /* ------------------------------------------------------------------ inheritance */
  R.phChain = function (deck, container, el) {
    var out = [], c = container, cur = el, guard = 0;
    while (cur && cur.placeholder && guard++ < 3) {
      var p = M.getPlaceholderParent(deck, c, cur);
      if (!p) break;
      out.push(p);
      c = M.kindOf(c) === 'slide' ? M.layoutOfSlide(deck, c) : M.kindOf(c) === 'layout' ? M.findMaster(deck, c.masterId) : null;
      if (!c) break;
      cur = p;
    }
    return out;
  };
  /* element with geometry + visual props inherited from placeholder parents (shallow: own props win) */
  R.effectiveEl = function (deck, container, el) {
    if (!el.placeholder || !deck) return el;
    var chain = R.phChain(deck, container, el);
    if (!chain.length) return el;
    var e = Object.assign({}, el), g = M.geom(deck, container, el);
    e.x = g.x; e.y = g.y; e.w = g.w; e.h = g.h; if (e.rot == null) e.rot = g.rot;
    ['prst', 'adj', 'custGeom', 'fill', 'line', 'effects'].forEach(function (k) {
      if (e[k] !== undefined) return;
      for (var i = 0; i < chain.length; i++) if (chain[i][k] !== undefined) { e[k] = chain[i][k]; break; }
    });
    return e;
  };
  R.backgroundOf = function (deck, container) {
    var k = M.kindOf(container);
    if (container.background) return container.background;
    if (k === 'slide') {
      var f = M.findLayout(deck, container.layoutId);
      if (f && f.layout.background) return f.layout.background;
      var m = f ? f.master : deck.masters[0];
      return (m && m.background) || { type: 'solid', color: { scheme: 'bg1' } };
    }
    if (k === 'layout') { var mm = M.findMaster(deck, container.masterId); return (mm && mm.background) || { type: 'solid', color: '#ffffff' }; }
    return { type: 'solid', color: { scheme: 'bg1' } };
  };

  /* ------------------------------------------------------------------ default styles */
  function isLine(el) { return SW.shapes && SW.shapes.isLine ? SW.shapes.isLine(el.prst) : /^(line|straightConnector1|bentConnector\d|curvedConnector\d)$/.test(el.prst || ''); }
  function defFill(el) {
    if (el.type !== 'shape' && el.type !== 'icon') return { type: 'none' };
    if (el.textBox || el.placeholder || isLine(el)) return { type: 'none' };
    if (el.type === 'icon') return { type: 'solid', color: { scheme: 'accent1' } };
    if (SW.shapes && SW.shapes.defaultStyle) { var d = SW.shapes.defaultStyle(el.prst); if (d && d.fill) return d.fill; }
    return { type: 'solid', color: { scheme: 'accent1' } };
  }
  function defLine(el) {
    if (el.type !== 'shape') return { type: 'none' };
    if (el.textBox || el.placeholder) return { type: 'none' };
    if (isLine(el)) return { type: 'solid', color: { scheme: 'accent1' }, w: 1.5 };
    return { type: 'solid', color: { scheme: 'accent1', lumMod: 0.75 }, w: 1 };
  }
  R.defaultFill = defFill; R.defaultLine = defLine;

  /* ------------------------------------------------------------------ element wrapper */
  R.element = function (el, ctx) {
    ctx = ctx || {};
    if (!ctx.theme) ctx.theme = M.themeOf(ctx.deck, ctx.container);
    var e = el.placeholder && ctx.deck && ctx.container && !ctx.parent ? R.effectiveEl(ctx.deck, ctx.container, el) : el;
    if (e.x == null || e.w == null) { var g = ctx.deck && ctx.container ? M.geom(ctx.deck, ctx.container, el) : { x: 0, y: 0, w: 100, h: 100 }; e = Object.assign({}, e, { x: e.x == null ? g.x : e.x, y: e.y == null ? g.y : e.y, w: e.w == null ? g.w : e.w, h: e.h == null ? g.h : e.h }); }
    var w = Math.max(0, +e.w || 0), h = Math.max(0, +e.h || 0);
    var ox = ctx.parent ? ctx.parentX || 0 : 0, oy = ctx.parent ? ctx.parentY || 0 : 0;
    var d = document.createElement('div');
    d.className = 'sw-el sw-el-' + e.type + (e.placeholder ? ' sw-ph sw-ph-' + e.placeholder.type : '') + (e.textBox ? ' sw-textbox' : '');
    d.setAttribute('data-id', e.id); d.setAttribute('data-type', e.type);
    if (e.name) d.setAttribute('data-name', e.name);
    var st = d.style;
    st.left = r3(e.x - ox) + 'px'; st.top = r3(e.y - oy) + 'px'; st.width = r3(w) + 'px'; st.height = r3(h) + 'px';
    var tf = '';
    if (e.rot) tf += 'rotate(' + r3(e.rot) + 'deg) ';
    if (e.flipH || e.flipV) tf += 'scale(' + (e.flipH ? -1 : 1) + ',' + (e.flipV ? -1 : 1) + ')';
    if (tf) st.transform = tf.trim();
    if (e.hidden) { if (ctx.mode === 'edit') d.classList.add('sw-hidden-el'); else st.display = 'none'; }
    var eff = e.effects || null;
    if (eff && eff.opacity != null && eff.opacity < 1) st.opacity = eff.opacity;
    if (e.alt) d.setAttribute('aria-label', e.alt);
    if (e.link && ctx.mode === 'view') { d.classList.add('sw-has-link'); d.setAttribute('data-link', JSON.stringify(e.link)); }
    if (e.tooltip) d.title = e.tooltip;

    var content = null, cctx = Object.assign({}, ctx, { el: e, accRot: (ctx.accRot || 0) + (e.rot || 0) });
    try {
      var fn = types[e.type];
      if (fn) content = fn(e, cctx);
      else content = fallbackContent(e, cctx);
    } catch (err) {
      console.error('[render] ' + e.type + ' failed', err);
      content = U.el('div', { class: 'sw-render-err', text: '⚠ ' + e.type });
    }
    if (content) {
      if (content.classList) content.classList.add('sw-content');
      d.appendChild(content);
    }
    // CSS effects for non-shape types (shapes use SVG filters on geometry; reflection / 3-D are CSS for all)
    if (eff) {
      var shapeLike = e.type === 'shape' || e.type === 'icon';
      var skip = shapeLike ? { shadow: true, glow: true, softEdge: true, bevel: true } : {};
      var css = R.effectsCss(eff, cctx, e, skip);
      var target = content && content.style ? content : d;
      if (css.filter) target.style.filter = (target.style.filter ? target.style.filter + ' ' : '') + css.filter;
      if (css.webkitBoxReflect) d.style.webkitBoxReflect = css.webkitBoxReflect;
      if (css.maskImage) { target.style.webkitMaskImage = css.webkitMaskImage; target.style.maskImage = css.maskImage; target.style.webkitMaskComposite = css.webkitMaskComposite; target.style.maskComposite = css.maskComposite; }
      if (css.transform && content && content.style) { content.style.transform = css.transform; content.style.transformOrigin = '50% 50%'; }
      if (shapeLike && eff.shadow && e.type === 'shape' && fillIsNone(e) && strokeIsNone(e) && e.text) {
        // text-only shape with shadow: PowerPoint applies the shadow to the text
        var tx = d.querySelector('.sw-text'); if (tx) { var o = fx.shadowOffset(eff.shadow, e, ctx); tx.style.textShadow = r3(o.dx) + 'px ' + r3(o.dy) + 'px ' + r3((eff.shadow.blur || 0) * 96 / 72) + 'px ' + SW.color.css(eff.shadow.color || '#000', ctx.theme, eff.shadow.alpha == null ? 0.4 : eff.shadow.alpha); }
      }
    }
    if (ctx.animState && ctx.animState[e.id]) {
      var as = ctx.animState[e.id];
      if (as.hidden) st.visibility = 'hidden';
      if (as.style) Object.keys(as.style).forEach(function (k) { st[k] = as.style[k]; });
    }
    return d;
  };
  function fillIsNone(e) { var f = e.fill === undefined ? defFill(e) : e.fill; return !f || f.type === 'none'; }
  function strokeIsNone(e) { var l = e.line === undefined ? defLine(e) : e.line; return !l || l.type === 'none'; }

  function fallbackContent(e, ctx) {
    var box = U.el('div', { class: 'sw-fallback' });
    if (e.text && SW.text && SW.text.render) box.appendChild(textNode(e, ctx, { l: 0, t: 0, r: e.w, b: e.h }));
    else if (ctx.mode === 'edit') box.appendChild(U.el('span', { class: 'sw-fallback-lbl', text: e.type }));
    return box;
  }

  /* ------------------------------------------------------------------ text box inside an element */
  function textNode(e, ctx, rect) {
    var box = document.createElement('div');
    box.className = 'sw-text-box';
    var s = box.style;
    var l = rect ? rect.l : 0, t = rect ? rect.t : 0, rr = rect ? rect.r : e.w, b = rect ? rect.b : e.h;
    s.left = r3(l) + 'px'; s.top = r3(t) + 'px'; s.width = r3(Math.max(0, rr - l)) + 'px'; s.height = r3(Math.max(0, b - t)) + 'px';
    if (e.flipH || e.flipV) s.transform = 'scale(' + (e.flipH ? -1 : 1) + ',' + (e.flipV ? -1 : 1) + ')';
    var tn = null;
    try { tn = SW.text && SW.text.render ? SW.text.render(e.text, ctx, e) : null; } catch (err) { console.error('[render text]', err); }
    if (!tn) { tn = document.createElement('div'); tn.className = 'sw-text'; tn.textContent = M.textOf(e.text); }
    box.appendChild(tn);
    return box;
  }
  R.textNode = textNode;

  /* ------------------------------------------------------------------ shape */
  R.shapeSvg = function (el, ctx) {
    ctx = ctx || {};
    var theme = ctx.theme || M.themeOf(ctx.deck, ctx.container);
    var w = Math.max(0, +el.w || 0), h = Math.max(0, +el.h || 0);
    var geo = SW.shapes && SW.shapes.geometry ? SW.shapes.geometry({ prst: el.prst || 'rect', adj: el.adj, custGeom: el.custGeom, w: w, h: h }) : { paths: [{ d: 'M0 0H' + w + 'V' + h + 'H0Z', fill: 'norm', stroke: true }], textRect: { l: 0, t: 0, r: w, b: h } };
    var fill = el.fill === undefined ? defFill(el) : el.fill, line = el.line === undefined ? defLine(el) : el.line;
    var F = fx.svgFill(fill, theme, w, h), S = fx.svgStroke(line, theme, w, h);
    var defs = F.defs + (S.defs || ''), body = '';
    var fe = el.effects && fx.svgEffects(el.effects, el, ctx, w, h);
    if (fe) defs += fe.defs;
    var isLn = isLine(el);
    var fillOp = F.opacity != null ? ' fill-opacity="' + F.opacity + '"' : '';
    var paths = geo.paths || [];
    paths.forEach(function (p) {
      var d = p.d; if (!d) return;
      var segs = null, arrows = null, stroke = p.stroke !== false && !S.none;
      if (stroke && (line.head || line.tail) && (p.fill === 'none' || isLn)) {
        try {
          segs = fx.path.parse(d);
          var ends = fx.path.ends(segs);
          if (ends) {
            arrows = fx.arrowheads(line, ends, S);
            if (arrows.trimStart || arrows.trimEnd) d = fx.path.stringify(fx.path.trim(segs, arrows.trimStart, arrows.trimEnd, ends));
          }
        } catch (e2) { arrows = null; }
      }
      var fp = p.fill === 'none' || F.paint === 'none' ? 'none' : F.paint;
      if (fp !== 'none') {
        body += '<path d="' + p.d + '" fill="' + fp + '"' + fillOp + ' stroke="none"/>';
        var shade = { darken: 0.4, darkenLess: 0.2, lighten: -0.4, lightenLess: -0.2 }[p.fill];
        if (shade) body += '<path d="' + p.d + '" fill="' + (shade > 0 ? '#000' : '#fff') + '" fill-opacity="' + Math.abs(shade) + '" stroke="none"/>';
      }
      if (stroke) {
        if (S.compound) {
          body += '<path d="' + d + '" fill="none" ' + S.attrs + '/>';
          body += '<path d="' + d + '" fill="none" ' + S.attrs.replace(/stroke="[^"]*"/, 'stroke="' + (fp !== 'none' && F.paint.charAt(0) === '#' ? F.paint : '#ffffff') + '"').replace(/stroke-width="([\d.]+)"/, function (m, v) { return 'stroke-width="' + r3(v / 3) + '"'; }) + '/>';
        } else body += '<path d="' + d + '" fill="none" ' + S.attrs + '/>';
        if (arrows) body += arrows.markup;
      }
    });
    var pad = Math.ceil(S.wpx || 0) + 2;
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" class="sw-shape-svg" width="' + r3(w) + '" height="' + r3(h) + '" viewBox="0 0 ' + r3(w) + ' ' + r3(h) + '" overflow="visible" style="overflow:visible">' +
      (defs ? '<defs>' + defs + '</defs>' : '') + '<g' + (fe ? ' filter="url(#' + fe.id + ')"' : '') + '>' + body + '</g></svg>';
    void pad;
    var holder = document.createElement('div');
    holder.innerHTML = svg;
    var node = holder.firstChild;
    node._textRect = geo.textRect;
    return node;
  };
  types.shape = function (el, ctx) {
    var box = document.createElement('div');
    box.className = 'sw-shape';
    var svg = R.shapeSvg(el, ctx);
    box.appendChild(svg);
    var hasText = el.text && (M.textOf(el.text).length || (el.placeholder && ctx.prompts && ctx.mode === 'edit') || ctx.forceText);
    if (el.text && (hasText || ctx.mode === 'edit')) {
      var tr = svg._textRect || { l: 0, t: 0, r: el.w, b: el.h };
      if (el.textBox || el.placeholder || el.custGeom) tr = { l: 0, t: 0, r: el.w, b: el.h };
      box.appendChild(textNode(el, ctx, tr));
    }
    if (el.placeholder && ctx.mode === 'edit' && isEmptyText(el.text)) box.classList.add('sw-ph-empty');
    return box;
  };
  function isEmptyText(tb) { return !tb || !M.textOf(tb).replace(/\s/g, '').length && !(tb.paras || []).some(function (p) { return (p.runs || []).some(function (r) { return r.field; }); }); }
  R.isEmptyText = isEmptyText;

  /* ------------------------------------------------------------------ image */
  types.image = function (el, ctx) {
    var box = document.createElement('div');
    box.className = 'sw-image';
    var url = fx.mediaUrl(el.src);
    var theme = ctx.theme;
    var crop = el.crop || null, w = el.w, h = el.h;
    var img = document.createElement('img');
    img.draggable = false; img.alt = el.alt || '';
    img.decoding = 'async';
    if (url) img.src = url;
    var is = img.style;
    if (crop && (crop.l || crop.t || crop.r || crop.b)) {
      var cw = 1 - (crop.l || 0) - (crop.r || 0), ch = 1 - (crop.t || 0) - (crop.b || 0);
      cw = Math.max(cw, 0.001); ch = Math.max(ch, 0.001);
      is.width = r3(w / cw) + 'px'; is.height = r3(h / ch) + 'px';
      is.left = r3(-(crop.l || 0) * w / cw) + 'px'; is.top = r3(-(crop.t || 0) * h / ch) + 'px';
    } else { is.width = '100%'; is.height = '100%'; is.left = '0'; is.top = '0'; }
    var f = fx.imageFilter(el.imageFx, theme);
    if (f.css) is.filter = f.css;
    if (f.svg) { var hold = document.createElement('div'); hold.className = 'sw-imgfx-defs'; hold.innerHTML = f.svg; box.appendChild(hold); }
    if (f.opacity != null) is.opacity = f.opacity;
    var clip = document.createElement('div'); clip.className = 'sw-image-clip';
    // crop to shape
    if (el.prst && el.prst !== 'rect' && SW.shapes && SW.shapes.geometry) {
      var g = SW.shapes.geometry({ prst: el.prst, adj: el.adj, w: w, h: h });
      var dd = (g.paths || []).filter(function (p) { return p.fill !== 'none'; }).map(function (p) { return p.d; }).join(' ');
      if (dd) clip.style.clipPath = 'path("' + dd.replace(/"/g, '') + '")';
    }
    if (!url) { box.classList.add('sw-image-missing'); clip.appendChild(U.el('div', { class: 'sw-image-ph' }, [SW.icons ? SW.icons.el('picture', 32) : null])); }
    else clip.appendChild(img);
    if (el.fill && el.fill.type && el.fill.type !== 'none') { var bg = R.fillCss(el.fill, ctx, w, h); clip.style.background = bg.background; }
    box.appendChild(clip);
    if (el.line && el.line.type && el.line.type !== 'none') {
      var ol = el.prst && el.prst !== 'rect' ? R.shapeSvg(Object.assign({}, el, { fill: { type: 'none' } }), ctx) : null;
      if (ol) box.appendChild(ol);
      else { var bd = document.createElement('div'); bd.className = 'sw-image-border'; var lc = R.lineCss(el.line, ctx); bd.style.border = lc.border; box.appendChild(bd); }
    }
    if (el.text && M.textOf(el.text)) box.appendChild(textNode(el, ctx, { l: 0, t: 0, r: w, b: h }));
    return box;
  };

  /* ------------------------------------------------------------------ group */
  types.group = function (el, ctx) {
    var box = document.createElement('div');
    box.className = 'sw-group';
    (el.children || []).forEach(function (c) {
      var n = R.element(c, Object.assign({}, ctx, { parent: el, parentX: el.x, parentY: el.y }));
      if (n) box.appendChild(n);
    });
    return box;
  };

  /* ------------------------------------------------------------------ ink */
  types.ink = function (el, ctx) {
    var s = '<svg xmlns="http://www.w3.org/2000/svg" class="sw-ink-svg" width="' + r3(el.w) + '" height="' + r3(el.h) + '" overflow="visible" style="overflow:visible">';
    (el.paths || []).forEach(function (p) {
      var c = SW.color.css(p.color || '#000', ctx.theme), wd = (p.w || 1) * 96 / 72, a = p.alpha == null ? (p.tool === 'highlighter' ? 0.4 : 1) : p.alpha;
      s += '<path d="' + U.esc(p.d || '') + '" fill="none" stroke="' + c + '" stroke-width="' + r3(wd) + '" stroke-opacity="' + r3(a) + '" stroke-linecap="' + (p.tool === 'highlighter' ? 'square' : 'round') + '" stroke-linejoin="round"' + (p.tool === 'highlighter' ? ' style="mix-blend-mode:multiply"' : '') + '/>';
    });
    s += '</svg>';
    var box = document.createElement('div'); box.className = 'sw-ink'; box.innerHTML = s;
    return box;
  };

  /* ------------------------------------------------------------------ video / audio (fallback; M agent may override) */
  types.video = function (el, ctx) {
    var box = document.createElement('div'); box.className = 'sw-media sw-video';
    var url = fx.mediaUrl(el.src), poster = el.poster ? fx.mediaUrl(el.poster) : '';
    if (ctx.mode === 'view' && url) {
      var v = document.createElement('video'); v.src = url; if (poster) v.poster = poster;
      v.playsInline = true; v.controls = !!(el.play && el.play.controls !== false); v.loop = !!(el.play && el.play.loop);
      v.volume = el.play && el.play.volume != null ? U.clamp(el.play.volume, 0, 1) : 1;
      v.setAttribute('data-autoplay', el.play && el.play.auto ? '1' : '0');
      box.appendChild(v);
    } else if (poster) { box.style.background = 'url("' + poster + '") center/cover no-repeat #000'; }
    else if (url && ctx.mode !== 'thumb') { var v2 = document.createElement('video'); v2.src = url + '#t=0.1'; v2.muted = true; v2.preload = 'metadata'; box.appendChild(v2); }
    if (ctx.mode !== 'view') box.appendChild(U.el('div', { class: 'sw-media-badge' }, [SW.icons ? SW.icons.el('play', 20) : '▶']));
    return box;
  };
  types.audio = function (el, ctx) {
    var box = document.createElement('div'); box.className = 'sw-media sw-audio';
    box.appendChild(U.el('div', { class: 'sw-audio-ic' }, [SW.icons ? SW.icons.el('audio', Math.max(16, Math.min(el.w, el.h) * 0.7)) : '♪']));
    if (ctx.mode === 'view' && el.src) {
      var a = document.createElement('audio'); a.src = fx.mediaUrl(el.src); a.loop = !!(el.play && el.play.loop);
      a.setAttribute('data-autoplay', el.play && el.play.auto ? '1' : '0');
      if (el.play && el.play.hideInShow) box.style.visibility = 'hidden';
      box.appendChild(a);
    }
    return box;
  };

  /* ------------------------------------------------------------------ slide / container */
  function bgNode(deck, container, ctx) {
    var bg = R.backgroundOf(deck, container), d = document.createElement('div');
    d.className = 'sw-slide-bg';
    var css = R.fillCss(bg, ctx, deck.size.w, deck.size.h);
    d.style.background = css.background;
    if (css.imageRendering) d.style.imageRendering = css.imageRendering;
    if (bg && bg.type === 'solid' && !bg.color) d.style.background = '#ffffff';
    return d;
  }
  function makeRoot(deck, opts) {
    var root = document.createElement('div');
    root.className = 'sw-slide sw-mode-' + (opts.mode || 'edit');
    root.style.width = deck.size.w + 'px'; root.style.height = deck.size.h + 'px';
    return root;
  }
  function addEls(root, list, ctx, filter) {
    (list || []).forEach(function (e) {
      if (filter && !filter(e)) return;
      if (ctx.hideEls && ctx.hideEls.indexOf(e.id) >= 0) return;
      var n = R.element(e, ctx); if (n) root.appendChild(n);
    });
  }
  function nonPh(e) { return !e.placeholder; }
  R.slide = function (deck, slide, opts) {
    opts = opts || {};
    if (!slide) return makeRoot(deck, opts);
    if (M.kindOf(slide) !== 'slide') return R.container(deck, slide, opts);
    var f = M.findLayout(deck, slide.layoutId), layout = f && f.layout, master = f ? f.master : deck.masters[0];
    var theme = M.themeOf(deck, slide), mode = opts.mode || 'edit';
    var root = makeRoot(deck, opts);
    root.setAttribute('data-slide-id', slide.id);
    var base = { deck: deck, theme: theme, mode: mode, size: deck.size, prompts: opts.prompts !== false && mode === 'edit', hideEls: opts.hideEls, animState: opts.animState,
      slideNumber: opts.slideNumber || M.slideNumber(deck, slide.id), slide: slide };
    root.appendChild(bgNode(deck, slide, base));
    var showMaster = slide.followMaster !== false;
    var under = document.createElement('div'); under.className = 'sw-master-shapes';
    if (showMaster && master && (!layout || layout.showMasterShapes !== false)) addEls(under, master.elements, Object.assign({}, base, { container: master, prompts: false, mode: mode === 'edit' ? 'view-static' : mode, inherited: true }), nonPh);
    if (showMaster && layout) addEls(under, layout.elements, Object.assign({}, base, { container: layout, prompts: false, mode: mode === 'edit' ? 'view-static' : mode, inherited: true }), nonPh);
    if (under.children.length) root.appendChild(under);
    addEls(root, slide.elements, Object.assign({}, base, { container: slide }));
    return root;
  };
  R.container = function (deck, c, opts) {
    opts = opts || {};
    var kind = M.kindOf(c);
    if (kind === 'slide') return R.slide(deck, c, opts);
    var mode = opts.mode || 'edit', theme = M.themeOf(deck, c);
    var root = makeRoot(deck, opts);
    root.setAttribute('data-' + kind + '-id', c.id);
    var base = { deck: deck, theme: theme, mode: mode, size: deck.size, prompts: opts.prompts !== false, hideEls: opts.hideEls, masterPrompts: true, slideNumber: 0 };
    root.appendChild(bgNode(deck, c, base));
    if (kind === 'layout') {
      var m = M.findMaster(deck, c.masterId);
      if (m && c.showMasterShapes !== false) { var under = document.createElement('div'); under.className = 'sw-master-shapes'; addEls(under, m.elements, Object.assign({}, base, { container: m, prompts: false, mode: mode === 'edit' ? 'view-static' : mode, inherited: true }), nonPh); root.appendChild(under); }
    }
    addEls(root, c.elements, Object.assign({}, base, { container: c }));
    return root;
  };

  /* ------------------------------------------------------------------ thumbnails */
  var thumbCache = {}, thumbN = 0;
  function sigOf(deck, slide) {
    var f = M.findLayout(deck, slide.layoutId);
    // layouts/masters change rarely; include them so master edits propagate
    return JSON.stringify(slide) + '|' + (f ? JSON.stringify(f.layout) + JSON.stringify(f.master.elements) + JSON.stringify(f.master.theme) + JSON.stringify(f.master.background) + JSON.stringify(f.master.textStyles) : '') + '|' + deck.size.w + 'x' + deck.size.h + '|' + M.slideNumber(deck, slide.id) + '|' + R._ver;
  }
  R.thumbnail = function (slideOrId, width, opts) {
    opts = opts || {};
    var deck = opts.deck || (SW.store && SW.store.deck());
    if (!deck) return document.createElement('div');
    var slide = typeof slideOrId === 'string' ? (M.findSlide(deck, slideOrId) || (function () { var f = M.findLayout(deck, slideOrId); return f ? f.layout : M.findMaster(deck, slideOrId); })()) : slideOrId;
    width = width || 160;
    var sc = width / deck.size.w, hgt = Math.round(deck.size.h * sc);
    var box = document.createElement('div');
    box.className = 'sw-thumb-box';
    box.style.width = width + 'px'; box.style.height = hgt + 'px';
    if (!slide) return box;
    var key = slide.id, sig = sigOf(deck, slide), ent = thumbCache[key], node;
    if (ent && ent.sig === sig) node = ent.node.cloneNode(true);
    else {
      var kind = M.kindOf(slide);
      node = kind === 'slide' ? R.slide(deck, slide, { mode: 'thumb', prompts: false }) : R.container(deck, slide, { mode: 'thumb', prompts: true });
      if (!ent) thumbN++;
      thumbCache[key] = { sig: sig, node: node.cloneNode(true) };
      if (thumbN > 400) { thumbCache = {}; thumbN = 0; }
    }
    node.style.transform = 'scale(' + sc + ')'; node.style.transformOrigin = '0 0';
    box.appendChild(node);
    return box;
  };
  R.invalidateThumbs = function () { thumbCache = {}; thumbN = 0; };

  /* refresh image-tiling patterns once natural sizes are known */
  SW.bus.on('media:change', function () { R._ver++; });
})();
