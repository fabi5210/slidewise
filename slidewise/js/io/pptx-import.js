(function () {
  'use strict';
  var SW = window.SW, U = SW.util, M = SW.model, IO = SW.io = SW.io || {};
  var R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var imageTypes = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', tif: 'image/tiff',
    tiff: 'image/tiff', svg: 'image/svg+xml', webp: 'image/webp', emf: 'image/x-emf', wmf: 'image/x-wmf',
    wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm' };
  function children(el) { return el ? Array.from(el.children || []) : []; }
  function kids(el, name) { return children(el).filter(function (child) { return child.localName === name; }); }
  function kid(el, name) { return children(el).find(function (child) { return child.localName === name; }); }
  function at(el) { return Array.prototype.slice.call(arguments, 1).reduce(kid, el); }
  function deep(el, name) { return el?.getElementsByTagNameNS('*', name)[0]; }
  function attr(el, name, fallback) { return el?.hasAttribute(name) ? el.getAttribute(name) : fallback; }
  function rid(el, name) {
    if (!el) return '';
    name = name || 'id';
    return el.getAttributeNS(R, name) || Array.from(el.attributes).find(function (a) {
      return a.localName === name && a.namespaceURI?.endsWith('/relationships');
    })?.value || '';
  }
  function num(el, name, fallback) {
    var value = attr(el, name);
    return value != null && Number.isFinite(+value) ? +value : fallback;
  }
  function truth(el, name, fallback) {
    var v = attr(el, name);
    return v == null ? fallback : v === '1' || v === 'true' || v === 'on';
  }
  function px(el, name, fallback) {
    var value = num(el, name);
    return value == null ? fallback : U.emuToPx(value);
  }
  function text(el) { return el?.textContent || ''; }
  function assign(out, key, value) { if (value !== undefined) out[key] = value; }
  function attrsTo(out, el, names) { names.forEach(function (name) { assign(out, name, attr(el, name)); }); }
  function safeLink(url) { return /^(https?:|mailto:|tel:)/i.test(url || '') ? url : null; }

  function pathName(path, target) {
    var root = target[0] === '/' ? target : path.slice(0, path.lastIndexOf('/') + 1) + target;
    var parts = [];
    root.split('/').forEach(function (part) {
      if (part === '..') parts.pop();
      else if (part && part !== '.') parts.push(part);
    });
    try { return decodeURI(parts.join('/')); } catch (error) { return parts.join('/'); }
  }
  function packageReader(zip) {
    var xmlCache = new Map(), relCache = new Map(), mediaCache = new Map(), types = new Map(), overrides = new Map();
    function read(path) {
      if (!path) return Promise.resolve(null);
      if (!xmlCache.has(path)) xmlCache.set(path, (async function () {
        var file = zip.file(path);
        if (!file) return null;
        var doc = new DOMParser().parseFromString(await file.async('string'), 'application/xml');
        if (doc.getElementsByTagName('parsererror').length) throw new Error('Invalid XML in ' + path + '.');
        return doc.documentElement;
      })());
      return xmlCache.get(path);
    }
    function relationships(path) {
      if (!relCache.has(path)) relCache.set(path, (async function () {
        var i = path.lastIndexOf('/') + 1;
        var root = await read(path.slice(0, i) + '_rels/' + path.slice(i) + '.rels');
        var map = new Map();
        kids(root, 'Relationship').forEach(function (node) {
          var external = attr(node, 'TargetMode') === 'External', target = attr(node, 'Target', '');
          if (!target) return;
          var partType = attr(node, 'Type', '').split('/').pop();
          map.set(attr(node, 'Id'), { type: partType, target: external ? target : pathName(path, target), external: external });
        });
        return map;
      })());
      return relCache.get(path);
    }
    async function init() {
      var root = await read('[Content_Types].xml');
      kids(root, 'Default').forEach(function (node) { types.set(attr(node, 'Extension', '').toLowerCase(), attr(node, 'ContentType')); });
      kids(root, 'Override').forEach(function (node) { overrides.set(attr(node, 'PartName', '').replace(/^\//, ''), attr(node, 'ContentType')); });
    }
    function asset(rel) {
      if (!rel || rel.external) return Promise.resolve(null);
      var path = rel.target;
      if (!mediaCache.has(path)) mediaCache.set(path, (async function () {
        var file = zip.file(path);
        if (!file) return null;
        var ext = path.split('.').pop().toLowerCase();
        var mime = imageTypes[ext] || overrides.get(path) || types.get(ext);
        if (!mime || !/^(?:image|video|audio)\//i.test(mime)) return null;
        var blob = new Blob([await file.async('uint8array')], { type: mime });
        return SW.media.add(blob, { name: path.split('/').pop() });
      })());
      return mediaCache.get(path);
    }
    return { read: read, relationships: relationships, asset: asset, init: init };
  }
  function relationship(rels, type) {
    return Array.from(rels.values()).find(function (item) { return item.type === type && !item.external; });
  }
  function effectiveMap(parent, node) {
    var override = kid(node, 'clrMap') || at(node, 'clrMapOvr', 'overrideClrMapping');
    var out = Object.assign({}, parent);
    if (override) Array.from(override.attributes).forEach(function (entry) {
      if (/^(tx[12]|bg[12]|accent[1-6]|hlink|folHlink)$/.test(entry.localName)) out[entry.localName] = entry.value;
    });
    return out;
  }
  function color(node, ctx) {
    if (!node) return undefined;
    var value = attr(node, 'val', ''), type = node.localName, out;
    if (type === 'schemeClr') {
      if (value === 'phClr' && ctx?.phColor) out = U.clone(ctx.phColor);
      else out = { scheme: ctx?.map?.[value] || value };
    } else if (type === 'srgbClr' || type === 'sysClr') {
      var rgb = type === 'sysClr' ? attr(node, 'lastClr', value === 'window' ? 'FFFFFF' : '000000') : value;
      out = /^[0-9a-f]{6}$/i.test(rgb) ? '#' + rgb : '#000000';
    } else if (type === 'prstClr') {
      var lookup = { black: '#000000', white: '#FFFFFF', red: '#FF0000', blue: '#0000FF', green: '#008000', yellow: '#FFFF00',
        gray: '#808080', dkGray: '#A9A9A9', ltGray: '#D3D3D3', orange: '#FFA500', purple: '#800080', cyan: '#00FFFF', magenta: '#FF00FF' };
      out = lookup[value] || '#000000';
    } else if (type === 'scrgbClr') {
      function channel(name) {
        var n = U.clamp(num(node, name, 0) / 100000, 0, 1);
        return (n <= .0031308 ? 12.92 * n : 1.055 * Math.pow(n, 1 / 2.4) - .055) * 255;
      }
      out = SW.color.toHex({ r: channel('r'), g: channel('g'), b: channel('b') });
    } else if (type === 'hslClr') {
      out = SW.color.toHex(SW.color.hslToRgb({ h: num(node, 'hue', 0) / 60000, s: num(node, 'sat', 0) / 100000, l: num(node, 'lum', 0) / 100000 }));
    } else return undefined;
    var supported = ['lumMod', 'lumOff', 'tint', 'shade', 'alpha'];
    var mods = children(node).filter(function (entry) { return supported.includes(entry.localName); });
    if (!mods.length) return out;
    if (typeof out === 'object' && out.scheme) {
      mods.forEach(function (entry) { out[entry.localName] = num(entry, 'val', 100000) / 100000; });
      return out;
    }
    var rgba = SW.color.resolve(out, ctx?.theme);
    mods.forEach(function (entry) {
      var n = num(entry, 'val', 100000) / 100000, k = entry.localName;
      if (k === 'alpha') rgba.a *= n;
      if (k === 'lumMod' || k === 'lumOff') {
        var hsl = SW.color.rgbToHsl(rgba);
        hsl.l = U.clamp(k === 'lumMod' ? hsl.l * n : hsl.l + n, 0, 1);
        Object.assign(rgba, SW.color.hslToRgb(hsl));
      }
      if (k === 'tint' || k === 'shade') ['r', 'g', 'b'].forEach(function (c) { rgba[c] = k === 'shade' ? rgba[c] * n : rgba[c] * n + 255 * (1 - n); });
    });
    return rgba.a >= 1 ? SW.color.toHex(rgba) : 'rgba(' + [rgba.r, rgba.g, rgba.b, rgba.a].map(function (n) { return U.round(n, 4); }).join(',') + ')';
  }
  function readTheme(root) {
    var theme = U.clone(M.themes.office);
    if (!root) return theme;
    theme.id = U.uid('theme');
    theme.name = attr(root, 'name', theme.name);
    var ele = kid(root, 'themeElements'), colors = kid(ele, 'clrScheme'), fonts = kid(ele, 'fontScheme');
    Object.keys(theme.colors).forEach(function (key) { theme.colors[key] = color(children(kid(colors, key))[0]) || theme.colors[key]; });
    theme.fonts.major = attr(at(fonts, 'majorFont', 'latin'), 'typeface', theme.fonts.major);
    theme.fonts.minor = attr(at(fonts, 'minorFont', 'latin'), 'typeface', theme.fonts.minor);
    return theme;
  }
  function crop(node) {
    return node && ['l', 't', 'r', 'b'].reduce(function (out, key) { out[key] = num(node, key, 0) / 100000; return out; }, {});
  }
  async function fill(node, ctx) {
    var fillNode = children(node).find(function (el) { return ['noFill','solidFill','gradFill','blipFill','pattFill','grpFill'].includes(el.localName); });
    if (!fillNode) return undefined;
    var kind = fillNode.localName;
    if (kind === 'noFill' || kind === 'grpFill') return { type: 'none' };
    if (kind === 'solidFill') return { type: 'solid', color: color(children(fillNode)[0], ctx) || '#000000' };
    if (kind === 'gradFill') {
      var path = kid(fillNode, 'path'), lin = kid(fillNode, 'lin');
      return { type: 'gradient', kind: path ? ({ circle: 'radial', rect: 'rect', shape: 'path' }[attr(path, 'path')] || 'radial') : 'linear',
        angle: num(lin, 'ang', 0) / 60000, rotWithShape: truth(fillNode, 'rotWithShape', true),
        stops: kids(kid(fillNode, 'gsLst'), 'gs').map(function (stop) {
          return { pos: num(stop, 'pos', 0) / 100000, color: color(children(stop)[0], ctx) || '#000000' };
        }) };
    }
    if (kind === 'pattFill') return { type: 'pattern', pattern: attr(fillNode, 'prst', 'ltDnDiag'), fg: color(children(kid(fillNode, 'fgClr'))[0], ctx), bg: color(children(kid(fillNode, 'bgClr'))[0], ctx) };
    var blip = kid(fillNode, 'blip'), src = await ctx.reader.asset(ctx.rels.get(rid(blip, 'embed')));
    if (!src) return undefined;
    return { type: 'image', src: src, mode: kid(fillNode, 'tile') ? 'tile' : 'stretch', offset: crop(kid(fillNode, 'srcRect')),
      alpha: num(kid(blip, 'alphaModFix'), 'amt', 100000) / 100000 };
  }
  async function line(node, ctx) {
    if (!node) return undefined;
    var f = await fill(node, ctx), l = { type: !f || f.type !== 'none' ? f?.type === 'gradient' ? 'gradient' : 'solid' : 'none' };
    if (f?.type === 'gradient') Object.assign(l, f);
    if (f?.color != null) l.color = f.color;
    assign(l, 'w', num(node, 'w') == null ? undefined : num(node, 'w') / 12700);
    assign(l, 'dash', attr(kid(node, 'prstDash'), 'val'));
    var cap = attr(node, 'cap'), join = ['round', 'bevel', 'miter'].find(function (key) { return kid(node, key); });
    if (cap) l.cap = { sq: 'square', rnd: 'round' }[cap] || cap;
    assign(l, 'join', join);
    assign(l, 'compound', attr(node, 'cmpd'));
    ['head', 'tail'].forEach(function (key) {
      var end = kid(node, key + 'End');
      if (end) l[key] = { type: attr(end, 'type', 'none'), w: attr(end, 'w', 'med'), len: attr(end, 'len', 'med') };
    });
    return l;
  }
  function effects(node, ctx) {
    var root = kid(node, 'effectLst'), result = {};
    if (!root) return undefined;
    var shadow = kid(root, 'outerShdw') || kid(root, 'innerShdw');
    if (shadow) result.shadow = { type: shadow.localName === 'innerShdw' ? 'inner' : 'outer',
      blur: num(shadow, 'blurRad', 0) / 12700, dist: num(shadow, 'dist', 0) / 12700, angle: num(shadow, 'dir', 0) / 60000,
      color: color(children(shadow)[0], ctx) || '#000000' };
    var glow = kid(root, 'glow');
    if (glow) result.glow = { radius: num(glow, 'rad', 0) / 12700, color: color(children(glow)[0], ctx) };
    var edge = kid(root, 'softEdge');
    if (edge) result.softEdge = num(edge, 'rad', 0) / 12700;
    var reflection = kid(root, 'reflection');
    if (reflection) result.reflection = { blur: num(reflection, 'blurRad', 0) / 12700, dist: num(reflection, 'dist', 0) / 12700,
      startAlpha: num(reflection, 'stA', 50000) / 100000, endAlpha: num(reflection, 'endA', 0) / 100000, size: num(reflection, 'endPos', 60000) / 100000 };
    return Object.keys(result).length ? result : undefined;
  }
  function hyperlink(node, ctx) {
    if (!node) return undefined;
    var relation = ctx.rels.get(rid(node)), action = attr(node, 'action', '');
    if (relation && !relation.external && ctx.slidePaths.has(relation.target)) return { slide: ctx.slidePaths.get(relation.target) };
    if (relation?.external && safeLink(relation.target)) return { url: relation.target };
    var jump = action.split('jump=')[1], name = { nextslide: 'next', previousslide: 'prev', firstslide: 'first', lastslide: 'last', endshow: 'end' }[jump];
    return name ? { action: name } : undefined;
  }
  function runProps(node, ctx) {
    var out = {};
    if (!node) return out;
    assign(out, 'sz', num(node, 'sz') == null ? undefined : num(node, 'sz') / 100);
    assign(out, 'b', truth(node, 'b'));
    assign(out, 'i', truth(node, 'i'));
    var u = attr(node, 'u'), strike = attr(node, 'strike'), baseline = num(node, 'baseline');
    if (u != null) out.u = u === 'none' ? false : u === 'sng' ? true : u;
    if (strike != null) out.s = strike !== 'noStrike';
    if (baseline != null) { out.baseline = baseline / 1000; out.sup = baseline > 0; out.sub = baseline < 0; }
    assign(out, 'spc', num(node, 'spc') == null ? undefined : num(node, 'spc') / 100);
    assign(out, 'caps', attr(node, 'cap') === 'none' ? undefined : attr(node, 'cap'));
    assign(out, 'lang', attr(node, 'lang'));
    var font = attr(kid(node, 'latin'), 'typeface');
    assign(out, 'font', font === '+mj-lt' ? '+mj' : font === '+mn-lt' ? '+mn' : font);
    assign(out, 'color', color(children(kid(node, 'solidFill'))[0], ctx));
    assign(out, 'hl', color(children(kid(node, 'highlight'))[0], ctx));
    assign(out, 'link', hyperlink(kid(node, 'hlinkClick'), ctx));
    var fx = effects(node, ctx), outline = kid(node, 'ln'), shading = kid(node, 'gradFill');
    if (outline) fx = Object.assign(fx || {}, { outline: { w: num(outline, 'w', 12700) / 12700, color: color(children(kid(outline, 'solidFill'))[0], ctx) || '#000' } });
    if (shading) {
      var stops = kids(kid(shading, 'gsLst'), 'gs').map(function (entry) { return { pos: num(entry, 'pos', 0) / 100000, color: color(children(entry)[0], ctx) }; });
      fx = Object.assign(fx || {}, { fill: { type: 'gradient', kind: kid(shading, 'path') ? 'radial' : 'linear', angle: num(kid(shading, 'lin'), 'ang', 0) / 60000, stops: stops } });
    }
    assign(out, 'fx', fx);
    return out;
  }
  function paraProps(node, ctx) {
    var p = runProps(kid(node, 'defRPr'), ctx);
    attrsTo(p, node, ['algn']);
    assign(p, 'lvl', num(node, 'lvl'));
    assign(p, 'marL', px(node, 'marL'));
    assign(p, 'indent', px(node, 'indent'));
    assign(p, 'rtl', truth(node, 'rtl'));
    ['lnSpc', 'spcBef', 'spcAft'].forEach(function (key) {
      var spacing = children(kid(node, key))[0];
      if (spacing) p[key] = spacing.localName === 'spcPts' ? { pts: num(spacing, 'val', 0) / 100 } : { pct: num(spacing, 'val', 100000) / 1000 };
    });
    var bullet = children(node).find(function (el) { return ['buNone','buChar','buAutoNum'].includes(el.localName); });
    if (bullet) {
      p.bullet = { type: { buNone: 'none', buChar: 'char', buAutoNum: 'num' }[bullet.localName] };
      if (bullet.localName === 'buChar') p.bullet.char = attr(bullet, 'char', '•');
      if (bullet.localName === 'buAutoNum') {
        p.bullet.numType = attr(bullet, 'type', 'arabicPeriod');
        p.bullet.startAt = num(bullet, 'startAt', 1);
      }
      assign(p.bullet, 'font', attr(kid(node, 'buFont'), 'typeface'));
      assign(p.bullet, 'color', color(children(kid(node, 'buClr'))[0], ctx));
      var size = num(kid(node, 'buSzPct'), 'val');
      if (size != null) p.bullet.size = size / 1000;
    }
    var tabs = kids(kid(node, 'tabLst'), 'tab');
    if (tabs.length) p.tabs = tabs.map(function (tab) { return { pos: px(tab, 'pos', 0), algn: attr(tab, 'algn', 'l') }; });
    return p;
  }
  function levels(root, ctx) {
    return Array.from({ length: 9 }, function (_, i) { return paraProps(kid(root, 'lvl' + (i + 1) + 'pPr'), ctx); });
  }
  function textBody(root, ctx, inherited, fontRef) {
    if (!root) return undefined;
    var body = kid(root, 'bodyPr'), list = kid(root, 'lstStyle'), styles = levels(list, ctx);
    var base = paraProps(kid(list, 'defPPr'), ctx);
    var tb = { paras: kids(root, 'p').map(function (p) {
      var props = kid(p, 'pPr');
      var level = U.clamp(num(props, 'lvl', 0), 0, 8);
      var pStyles = Object.assign({}, fontRef || {}, base, styles[level], paraProps(props, ctx));
      pStyles.runs = children(p).filter(function (node) { return ['r','br','fld'].includes(node.localName); }).map(function (node) {
        var r = runProps(kid(node, 'rPr'), ctx);
        if (node.localName === 'br') r.br = true;
        else r.t = text(kid(node, 't'));
        if (node.localName === 'fld') {
          assign(r, 'field', attr(node, 'type'));
          assign(r, 'fieldId', attr(node, 'id'));
        }
        return r;
      });
      var end = runProps(kid(p, 'endParaRPr'), ctx);
      if (!pStyles.runs.length && Object.keys(end).length) pStyles.runs.push(Object.assign({ t: '' }, end));
      return pStyles;
    }) };
    if (!tb.paras.length) tb.paras.push({ runs: [] });
    if (styles.some(function (lvl) { return Object.keys(lvl).length; })) tb.levels = styles;
    attrsTo(tb, body, ['anchor', 'vert']);
    var wrap = attr(body, 'wrap');
    if (wrap != null) tb.wrap = wrap !== 'none';
    var ins = ['lIns', 'tIns', 'rIns', 'bIns'];
    if (ins.some(function (key) { return body?.hasAttribute(key); })) tb.insets = ins.map(function (key, i) { return px(body, key, i % 2 ? 4.8 : 9.6); });
    assign(tb, 'cols', num(body, 'numCol'));
    assign(tb, 'colGap', px(body, 'spcCol'));
    if (kid(body, 'spAutoFit')) tb.autofit = 'shape';
    else if (kid(body, 'normAutofit')) {
      tb.autofit = 'norm';
      tb.fontScale = num(kid(body, 'normAutofit'), 'fontScale', 100000) / 100000;
    } else if (kid(body, 'noAutofit') || !inherited) tb.autofit = 'none';
    return tb;
  }
  function xfrm(node) {
    if (!node) return {};
    var off = kid(node, 'off'), ext = kid(node, 'ext'), g = {};
    assign(g, 'x', px(off, 'x')); assign(g, 'y', px(off, 'y'));
    assign(g, 'w', px(ext, 'cx')); assign(g, 'h', px(ext, 'cy'));
    assign(g, 'rot', num(node, 'rot') == null ? undefined : num(node, 'rot') / 60000);
    assign(g, 'flipH', truth(node, 'flipH'));
    assign(g, 'flipV', truth(node, 'flipV'));
    return g;
  }
  function pathToSvg(root) {
    var x = 0, y = 0, sx = 0, sy = 0;
    return children(root).map(function (part) {
      var points = kids(part, 'pt').map(function (point) { return [num(point, 'x', 0), num(point, 'y', 0)]; });
      var kind = part.localName;
      if (kind === 'close') { x = sx; y = sy; return 'Z'; }
      if (kind === 'arcTo') {
        var rx = num(part, 'wR', 0), ry = num(part, 'hR', 0);
        var a = num(part, 'stAng', 0) * Math.PI / 10800000, delta = num(part, 'swAng', 0) * Math.PI / 10800000;
        function offset(angle) {
          var length = rx * ry / (Math.hypot(ry * Math.cos(angle), rx * Math.sin(angle)) || 1);
          return [length * Math.cos(angle), length * Math.sin(angle)];
        }
        var start = offset(a), cx = x - start[0], cy = y - start[1], n = Math.max(1, Math.ceil(Math.abs(delta) / Math.PI)), arcs = [];
        for (var i = 1; i <= n; i++) {
          var pt = offset(a + delta * i / n);
          x = cx + pt[0]; y = cy + pt[1];
          arcs.push('A ' + rx + ' ' + ry + ' 0 0 ' + (delta >= 0 ? 1 : 0) + ' ' + U.round(x, 4) + ' ' + U.round(y, 4));
        }
        return arcs.join(' ');
      }
      if (!points.length) return '';
      var end = points[points.length - 1]; x = end[0]; y = end[1];
      if (kind === 'moveTo') { sx = x; sy = y; }
      return ({ moveTo: 'M', lnTo: 'L', quadBezTo: 'Q', cubicBezTo: 'C' }[kind] || 'L') + ' ' + points.flat().join(' ');
    }).join(' ');
  }
  function geometry(el, node) {
    var prst = kid(node, 'prstGeom'), custom = kid(node, 'custGeom');
    if (prst) {
      el.prst = attr(prst, 'prst', 'rect');
      var guides = kids(kid(prst, 'avLst'), 'gd');
      if (guides.length) {
        el.adj = {};
        guides.forEach(function (guide) {
          var key = attr(guide, 'name'), value = /^val\s+([-\d.]+)$/.exec(attr(guide, 'fmla', ''));
          if (key && key !== '__proto__' && value) el.adj[key] = +value[1];
        });
      }
    }
    if (custom) {
      var paths = kids(kid(custom, 'pathLst'), 'path');
      if (paths.length) el.custGeom = { w: num(paths[0], 'w', el.w || 100), h: num(paths[0], 'h', el.h || 100),
        paths: paths.map(function (path) { return { d: pathToSvg(path), fill: attr(path, 'fill', 'norm') !== 'none', stroke: truth(path, 'stroke', true) }; }) };
    }
  }
  async function presetFill(ctx, ref, isBg) {
    var index = num(ref, 'idx', 0);
    if (!index) return undefined;
    var list = kid(ctx.format, isBg || index >= 1001 ? 'bgFillStyleLst' : 'fillStyleLst');
    var node = children(list)[index >= 1001 ? index - 1001 : index - 1];
    if (!node) return undefined;
    var sc = color(children(ref)[0], ctx);
    return fill({ children: [node] }, Object.assign({}, ctx, { phColor: sc }));
  }
  async function presetLine(ctx, ref) {
    var index = num(ref, 'idx', 0);
    var node = index && children(kid(ctx.format, 'lnStyleLst'))[index - 1];
    if (!node) return undefined;
    return line(node, Object.assign({}, ctx, { phColor: color(children(ref)[0], ctx) }));
  }
  async function background(node, ctx) {
    var bg = at(node, 'cSld', 'bg');
    return await fill(kid(bg, 'bgPr'), ctx) || await presetFill(ctx, kid(bg, 'bgRef'), true) || null;
  }
  function tableFlags(node) {
    var flags = {};
    ['firstRow', 'lastRow', 'firstCol', 'lastCol', 'bandRow', 'bandCol'].forEach(function (name) { flags[name] = truth(node, name, false); });
    return flags;
  }
  async function parseTable(root, ctx) {
    var props = kid(root, 'tblPr');
    var cols = kids(kid(root, 'tblGrid'), 'gridCol').map(function (col) { return px(col, 'w', 100); });
    var rows = await Promise.all(kids(root, 'tr').map(async function (tr) {
      var cells = await Promise.all(kids(tr, 'tc').map(async function (tc) {
        var p = kid(tc, 'tcPr'), c = { text: textBody(kid(tc, 'txBody'), ctx) || M.textBodyFromString('') };
        assign(c, 'colSpan', num(tc, 'gridSpan')); assign(c, 'rowSpan', num(tc, 'rowSpan'));
        assign(c, 'hMerge', truth(tc, 'hMerge')); assign(c, 'vMerge', truth(tc, 'vMerge'));
        assign(c, 'anchor', attr(p, 'anchor'));
        var margins = ['marL', 'marT', 'marR', 'marB'];
        if (margins.some(function (key) { return p?.hasAttribute(key); })) c.margins = margins.map(function (key, i) { return px(p, key, i % 2 ? 4.8 : 9.6); });
        assign(c, 'fill', await fill(p, ctx));
        var borders = {};
        for (var key of ['l', 'r', 't', 'b']) assign(borders, key, await line(kid(p, 'ln' + key.toUpperCase()), ctx));
        if (Object.keys(borders).length) c.borders = borders;
        return c;
      }));
      return { h: px(tr, 'h', 35), cells: cells };
    }));
    return { cols: cols, rows: rows, style: text(kid(props, 'tableStyleId')), flags: tableFlags(props) };
  }
  function chartModel(node, ctx) {
    var plot = deep(node, 'plotArea');
    var graph = children(plot).find(function (entry) { return /Chart$/.test(entry.localName); });
    if (!graph) return null;
    var kind = graph.localName.replace(/Chart$/, '');
    if (kind === 'bar') kind = attr(kid(graph, 'barDir'), 'val') === 'bar' ? 'bar' : 'column';
    var chart = SW.charts?.defaultChart ? SW.charts.defaultChart(kind) : {};
    chart.kind = kind;
    chart.grouping = { stacked: 'stacked', percentStacked: 'percent' }[attr(kid(graph, 'grouping'), 'val')] || 'clustered';
    chart.cats = [];
    function points(container) {
      if (!container) return [];
      var byIndex = new Map(Array.from(container.getElementsByTagNameNS('*', 'pt'), function (p) { return [num(p, 'idx', 0), text(kid(p, 'v'))]; }));
      var size = num(deep(container, 'ptCount'), 'val', byIndex.size);
      return Array.from({ length: Math.min(100000, Math.max(0, size)) }, function (_, i) { return byIndex.get(i) ?? ''; });
    }
    chart.series = kids(graph, 'ser').map(function (entry, i) {
      var title = kid(entry, 'tx'), categories = points(kid(entry, 'cat'));
      if (categories.length && !chart.cats.length) chart.cats = categories;
      var vals = points(kid(entry, 'val') || kid(entry, 'yVal')).map(Number);
      var series = { name: text(deep(title, 'v')) || 'Series ' + (i + 1), vals: vals };
      if (kid(entry, 'xVal')) series.x = points(kid(entry, 'xVal')).map(Number);
      if (kid(entry, 'bubbleSize')) series.size = points(kid(entry, 'bubbleSize')).map(Number);
      assign(series, 'color', color(children(at(entry, 'spPr', 'solidFill'))[0], ctx));
      return series;
    });
    function chartText(container) {
      return Array.from(container?.getElementsByTagNameNS('*', 't') || [], text).join('');
    }
    var ch = kid(node, 'chart'), title = kid(ch, 'title'), legend = kid(ch, 'legend'), labels = kid(graph, 'dLbls');
    chart.title = { show: !!title, text: chartText(title) };
    chart.legend = { show: !!legend, pos: attr(kid(legend, 'legendPos'), 'val', 'r') };
    chart.labels = { show: !!labels, value: truth(kid(labels, 'showVal'), 'val', false), percent: truth(kid(labels, 'showPercent'), 'val', false), cat: truth(kid(labels, 'showCatName'), 'val', false) };
    var axis = children(plot).filter(function (entry) { return ['catAx', 'dateAx', 'valAx'].includes(entry.localName); });
    function readAxis(entry) {
      var scaling = kid(entry, 'scaling');
      return { title: chartText(kid(entry, 'title')), show: !truth(kid(entry, 'delete'), 'val', false), grid: !!kid(entry, 'majorGridlines'),
        min: num(kid(scaling, 'min'), 'val'), max: num(kid(scaling, 'max'), 'val'), numFmt: attr(kid(entry, 'numFmt'), 'formatCode') };
    }
    chart.axes = { cat: readAxis(axis[0]), val: readAxis(axis[1]) };
    return chart;
  }
  function elementsFrom(root) {
    return children(root).flatMap(function (entry) {
      if (entry.localName !== 'AlternateContent') return [entry];
      var choice = kid(entry, 'Choice'), fallback = kid(entry, 'Fallback');
      var choiceParts = elementsFrom(choice);
      return choiceParts.some(function (part) { return ['sp','pic','graphicFrame','grpSp','cxnSp'].includes(part.localName); }) ? choiceParts : elementsFrom(fallback);
    });
  }
  function remapGroup(node, shape) {
    var chOff = kid(node, 'chOff'), chExt = kid(node, 'chExt');
    if (!chOff || !chExt || shape.w == null || shape.h == null) return;
    var oldX = px(chOff, 'x', 0), oldY = px(chOff, 'y', 0);
    var sx = shape.w / (px(chExt, 'cx') || shape.w || 1), sy = shape.h / (px(chExt, 'cy') || shape.h || 1);
    M.walk(shape.children, function (child) {
      if (child.x == null) return;
      child.x = shape.x + (child.x - oldX) * sx;
      child.y = shape.y + (child.y - oldY) * sy;
      child.w *= sx;
      child.h *= sy;
      if (child.table) {
        child.table.cols = child.table.cols.map(function (width) { return width * sx; });
        child.table.rows.forEach(function (row) { row.h *= sy; });
      }
    });
  }
  async function parseElement(node, ctx) {
    var type = node.localName;
    if (!['sp', 'grpSp', 'pic', 'cxnSp', 'graphicFrame'].includes(type)) return null;
    var nv = children(node).find(function (part) { return /^nv.*Pr$/.test(part.localName); });
    var info = kid(nv, 'cNvPr'), prop = kid(nv, 'nvPr'), placeholder = kid(prop, 'ph');
    var shapeProps = kid(node, type === 'grpSp' ? 'grpSpPr' : 'spPr');
    var transform = kid(shapeProps, 'xfrm') || kid(node, 'xfrm');
    var el = Object.assign({ id: U.uid('el'), type: 'shape', name: attr(info, 'name', ''), hidden: truth(info, 'hidden', false),
      alt: attr(info, 'descr', ''), altTitle: attr(info, 'title', '') }, xfrm(transform));
    var oid = attr(info, 'id');
    if (oid) ctx.elements.set(oid, el.id);
    assign(el, 'link', hyperlink(kid(info, 'hlinkClick'), ctx));
    if (placeholder) el.placeholder = { type: attr(placeholder, 'type', 'obj'), idx: num(placeholder, 'idx', 0) };
    if (type === 'grpSp') {
      el.type = 'group';
      el.children = (await Promise.all(elementsFrom(node).map(function (part) { return parseElement(part, ctx); }))).filter(Boolean);
      remapGroup(transform, el);
      return el;
    }
    if (type === 'graphicFrame') {
      var data = at(node, 'graphic', 'graphicData'), tbl = kid(data, 'tbl');
      if (tbl) {
        el.type = 'table';
        el.table = await parseTable(tbl, ctx);
        if (!el.table.cols.length || !el.table.rows.length) return null;
        el.w = el.table.cols.reduce(function (a, b) { return a + b; }, 0);
        el.h = el.table.rows.reduce(function (a, b) { return a + b.h; }, 0);
        return el;
      }
      var chart = kid(data, 'chart'), rel = ctx.rels.get(rid(chart));
      el.chart = rel && !rel.external ? chartModel(await ctx.reader.read(rel.target), ctx) : null;
      if (!el.chart) return null;
      el.type = 'chart';
      return el;
    }
    var styling = kid(node, 'style'), font = kid(styling, 'fontRef');
    var fontRef = font ? { color: color(children(font)[0], ctx), font: attr(font, 'idx') === 'major' ? '+mj' : '+mn' } : undefined;
    if (fontRef?.color === undefined && fontRef) delete fontRef.color;
    geometry(el, shapeProps);
    assign(el, 'fill', await fill(shapeProps, ctx) || await presetFill(ctx, kid(styling, 'fillRef')));
    assign(el, 'line', await line(kid(shapeProps, 'ln'), ctx) || await presetLine(ctx, kid(styling, 'lnRef')));
    assign(el, 'effects', effects(shapeProps, ctx));
    if (type === 'pic') {
      var blipFill = kid(node, 'blipFill'), blip = kid(blipFill, 'blip');
      var image = await ctx.reader.asset(ctx.rels.get(rid(blip, 'embed')));
      var mediaNode = kid(prop, 'videoFile') || kid(prop, 'audioFile') || deep(prop, 'media');
      var media = await ctx.reader.asset(ctx.rels.get(rid(mediaNode, 'link') || rid(mediaNode, 'embed')));
      if (media) {
        el.type = mediaNode.localName === 'audioFile' || /^audio\//.test(SW.media.mime(media)) ? 'audio' : 'video';
        el.src = media;
        el.poster = image;
        el.play = { auto: false, loop: false, volume: 1, controls: true };
        return el;
      }
      if (!image) return null;
      el.type = 'image';
      el.src = image;
      assign(el, 'crop', crop(kid(blipFill, 'srcRect')));
      var opacity = num(kid(blip, 'alphaModFix'), 'amt'), lum = kid(blip, 'lum');
      if (opacity != null || lum || kid(blip, 'grayscl')) el.imageFx = {
        transparency: opacity == null ? 0 : 1 - opacity / 100000,
        brightness: num(lum, 'bright', 0) / 100000, contrast: num(lum, 'contrast', 0) / 100000,
        grayscale: !!kid(blip, 'grayscl')
      };
      return el;
    }
    el.prst = el.prst || (type === 'cxnSp' ? 'line' : 'rect');
    assign(el, 'textBox', truth(kid(nv, 'cNvSpPr'), 'txBox'));
    assign(el, 'text', textBody(kid(node, 'txBody'), ctx, !!placeholder, fontRef));
    if (!placeholder && !el.fill && !el.line) {
      el.fill = { type: 'none' };
      el.line = type === 'cxnSp' ? { type: 'solid', color: { scheme: 'tx1' }, w: 1 } : { type: 'none' };
    }
    if (type === 'cxnSp') {
      var connection = kid(nv, 'cNvCxnSpPr');
      var ref = ['stCxn', 'endCxn'].map(function (key) {
        var conn = kid(connection, key);
        return conn ? { id: attr(conn, 'id'), site: num(conn, 'idx', 0) } : null;
      });
      if (ref[0] || ref[1]) ctx.connections.push({ el: el, links: ref });
    }
    return el;
  }
  async function parseShapes(root, ctx) {
    var elements = (await Promise.all(elementsFrom(at(root, 'cSld', 'spTree')).map(function (node) { return parseElement(node, ctx); }))).filter(Boolean);
    ctx.connections.forEach(function (entry) {
      function resolve(ref) { return ref && ctx.elements.has(ref.id) ? { id: ctx.elements.get(ref.id), site: ref.site } : null; }
      entry.el.conn = { start: resolve(entry.links[0]), end: resolve(entry.links[1]) };
    });
    return elements;
  }
  async function transition(root, ctx) {
    var node = kid(root, 'transition');
    if (!node) {
      var choices = kids(root, 'AlternateContent');
      for (var item of choices) {
        node = at(item, 'Choice', 'transition') || at(item, 'Fallback', 'transition');
        if (node) break;
      }
    }
    if (!node) return null;
    var core = children(node).find(function (el) { return !['sndAc', 'extLst'].includes(el.localName); });
    var name = core?.localName || 'none', type = name, dir = attr(core, 'dir');
    if (name === 'pull') type = 'uncover';
    if (['circle','diamond','plus'].includes(name)) { type = 'shape'; dir = name; }
    if (name === 'split') dir = attr(core, 'orient', 'vert') + '-' + attr(core, 'dir', 'out');
    if (name === 'fade' && truth(core, 'thruBlk', false)) dir = 'black';
    if (name === 'morph') dir = { byObject: 'objects', byWord: 'words', byChar: 'characters' }[attr(core, 'option')] || 'objects';
    if (SW.transitions && !SW.transitions.list.some(function (entry) { return entry.id === type; })) type = 'fade';
    var time = Array.from(node.attributes).find(function (entry) { return entry.localName === 'dur'; })?.value;
    var adv = num(node, 'advTm');
    var soundNode = at(node, 'sndAc', 'stSnd');
    var sound = at(node, 'sndAc', 'endSnd') ? 'stop' : await ctx.reader.asset(ctx.rels.get(rid(kid(soundNode, 'snd'), 'embed')));
    return { type: type, dir: dir, dur: time != null && Number.isFinite(+time) ? +time / 1000 : ({ fast: .4, med: .7, slow: 2 }[attr(node, 'spd')] || .7),
      onClick: truth(node, 'advClick', true), after: adv == null ? null : adv / 1000, sound: sound || null,
      opts: soundNode && truth(soundNode, 'loop', false) ? { loopSound: true } : undefined };
  }
  function readAnimations(root, ctx, size) {
    var timing = kid(root, 'timing');
    if (!timing) return [];
    var list = [], absEnd = 0, absStart = 0;
    var categories = { entr: 'entrance', exit: 'exit', emph: 'emphasis', path: 'path' };
    Array.from(timing.getElementsByTagNameNS('*', 'cTn')).forEach(function (node) {
      var type = attr(node, 'nodeType'), preset = num(node, 'presetID'), cat = categories[attr(node, 'presetClass')];
      if (!cat || !['clickEffect','withEffect','afterEffect','interactiveSeq'].includes(type)) return;
      var effectRoot = kid(node, 'childTnLst');
      var spTarget = deep(effectRoot, 'spTgt'), target = ctx.elements.get(attr(spTarget, 'spid'));
      if (!target) return;
      var candidates = SW.anim?.effects?.filter(function (entry) { return entry.cat === cat && entry.ooxml.presetID === preset; }) || [];
      var nativeType = children(effectRoot).find(function (part) { return /^anim/.test(part.localName); });
      var effect = candidates[0]?.id || (cat === 'path' ? 'line' : cat === 'emphasis' ? 'pulse' : preset === 1 ? cat === 'exit' ? 'disappear' : 'appear' : 'fade');
      if (nativeType?.localName === 'animScale' && cat === 'emphasis') effect = 'grow';
      var subtype = num(node, 'presetSubtype'), dur = at(nativeType, 'cBhvr', 'cTn') || deep(effectRoot, 'cTn');
      var trigger = type === 'withEffect' ? 'with' : type === 'afterEffect' ? 'after' : 'click';
      var absolute = num(at(node, 'stCondLst', 'cond'), 'delay', 0);
      if (trigger === 'click') absStart = absEnd = 0;
      var delay = Math.max(0, absolute - (trigger === 'with' ? absStart : trigger === 'after' ? absEnd : 0));
      var duration = num(dur, 'dur', effect === 'appear' || effect === 'disappear' ? 10 : 750);
      absStart = absolute; absEnd = absolute + duration;
      var repeat = attr(dur, 'repeatCount'), path = attr(nativeType, 'path'), opts = {};
      var triggerParent = node.parentElement?.parentElement?.parentElement?.parentElement?.parentElement;
      var click = at(triggerParent, 'stCondLst', 'cond');
      if (attr(click, 'evt') === 'onClick') assign(opts, 'clickTarget', ctx.elements.get(attr(at(click, 'tgtEl', 'spTgt'), 'spid')));
      var direction = { 1: 'top', 2: 'right', 4: 'bottom', 8: 'left' }[subtype];
      var wipe = /^wipe\((.+)\)$/.exec(attr(nativeType, 'filter', ''));
      if (wipe) direction = { down: 'bottom', up: 'top' }[wipe[1]] || wipe[1];
      if (path) {
        var usingX = true;
        path = path.replace(/\bE\b/gi, '').replace(/[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?|[MLCQZ]/gi, function (token) {
          if (/^[A-Z]$/i.test(token)) { usingX = true; return token.toUpperCase(); }
          var value = U.round(+token * (usingX ? size.w : size.h), 4);
          usingX = !usingX;
          return value;
        }).trim();
      }
      list.push({ id: U.uid('anim'), target: target, effect: effect, cat: cat, trigger: trigger, dir: direction, path: path,
        dur: duration / 1000, delay: delay / 1000, repeat: repeat === 'indefinite' ? 'untilEnd' : repeat ? +repeat / 1000 : 1,
        autoReverse: truth(dur, 'autoRev', false), rewind: attr(dur, 'fill') === 'remove', opts: opts });
    });
    return list;
  }

  IO.importPptx = async function (buffer) {
    if (!window.JSZip) throw new Error('The ZIP library could not be loaded.');
    var zip = await window.JSZip.loadAsync(buffer instanceof Blob ? await buffer.arrayBuffer() : buffer);
    var reader = packageReader(zip);
    var rootRels = await reader.relationships('');
    var presentationPath = relationship(rootRels, 'officeDocument')?.target || 'ppt/presentation.xml';
    var presentation = await reader.read(presentationPath);
    if (!presentation || presentation.localName !== 'presentation') throw new Error('This archive is not a PowerPoint presentation.');
    await reader.init();
    var presRels = await reader.relationships(presentationPath);
    var width = px(kid(presentation, 'sldSz'), 'cx', 1280), height = px(kid(presentation, 'sldSz'), 'cy', 720);
    var w = U.clamp(width, 10, 100000), h = U.clamp(height, 10, 100000);
    var deck = M.newDeck({ size: { w: w, h: h }, preset: w / h === 16 / 9 ? '16:9' : w / h === 4 / 3 ? '4:3' : 'custom', empty: true });
    deck.size.orientation = w >= h ? 'landscape' : 'portrait';
    var slideEntries = kids(kid(presentation, 'sldIdLst'), 'sldId').map(function (item) { return presRels.get(rid(item)); }).filter(function (item) { return item && !item.external; });
    var slidePaths = new Map(slideEntries.map(function (entry) { return [entry.target, U.uid('s')]; }));
    var masterCache = new Map(), layoutCache = new Map();
    function context(node, rels, theme, mapping, format) {
      return { reader: reader, rels: rels, theme: theme, map: effectiveMap(mapping, node), format: format,
        slidePaths: slidePaths, elements: new Map(), connections: [] };
    }
    var fallback = deck.masters[0];
    deck.masters = [];
    function readMaster(path) {
      if (!path) return Promise.resolve(null);
      if (!masterCache.has(path)) masterCache.set(path, (async function () {
        var root = await reader.read(path);
        if (!root) return null;
        var rels = await reader.relationships(path);
        var themeRoot = await reader.read(relationship(rels, 'theme')?.target);
        var theme = readTheme(themeRoot), format = at(themeRoot, 'themeElements', 'fmtScheme');
        var ctx = context(root, rels, theme, {}, format);
        var master = { id: U.uid('mas'), name: attr(kid(root, 'cSld'), 'name', theme.name), theme: theme, layouts: [],
          textStyles: M.defaultTextStyles(), elements: await parseShapes(root, ctx), background: await background(root, ctx) };
        var tx = kid(root, 'txStyles');
        ['title', 'body', 'other'].forEach(function (key) {
          var style = kid(tx, key + 'Style');
          if (style) {
            var defaults = paraProps(kid(style, 'defPPr'), ctx);
            master.textStyles[key] = levels(style, ctx).map(function (entry, i) {
              var modelDefault = master.textStyles[key][i] || master.textStyles[key][0];
              return Object.assign({}, modelDefault, defaults, entry);
            });
          }
        });
        deck.masters.push(master);
        return { model: master, ctx: ctx, rels: rels, root: root };
      })());
      return masterCache.get(path);
    }
    function readLayout(path, defaultMaster) {
      if (!path) return Promise.resolve(null);
      if (!layoutCache.has(path)) layoutCache.set(path, (async function () {
        var root = await reader.read(path);
        if (!root) return null;
        var rels = await reader.relationships(path);
        var master = await readMaster(relationship(rels, 'slideMaster')?.target) || defaultMaster;
        var model = master?.model || fallback;
        var ctx = context(root, rels, model.theme, master?.ctx.map || {}, master?.ctx.format);
        var layout = { id: U.uid('lay'), masterId: model.id, type: attr(root, 'type', 'cust'), name: attr(kid(root, 'cSld'), 'name', 'Layout'),
          showMasterShapes: truth(root, 'showMasterSp', true), elements: await parseShapes(root, ctx), background: await background(root, ctx) };
        model.layouts.push(layout);
        if (!deck.masters.includes(model)) deck.masters.push(model);
        return { model: layout, ctx: ctx };
      })());
      return layoutCache.get(path);
    }
    var masterRefs = kids(kid(presentation, 'sldMasterIdLst'), 'sldMasterId').map(function (entry) { return presRels.get(rid(entry)); }).filter(Boolean);
    var importedMasters = [];
    for (var masterRef of masterRefs) {
      var imported = !masterRef.external && await readMaster(masterRef.target);
      if (imported) importedMasters.push(imported);
    }
    for (var masterInfo of importedMasters) {
      for (var layoutEntry of kids(kid(masterInfo.root, 'sldLayoutIdLst'), 'sldLayoutId')) {
        var layoutRef = masterInfo.rels.get(rid(layoutEntry));
        if (layoutRef && !layoutRef.external) await readLayout(layoutRef.target, masterInfo);
      }
    }
    var defaultMaster = importedMasters[0];
    if (!deck.masters.length) deck.masters.push(fallback);
    var defaultModel = defaultMaster?.model || fallback;
    var blank = defaultModel.layouts.find(function (layout) { return layout.type === 'blank'; }) || defaultModel.layouts[0];
    if (!blank) {
      blank = M.newLayout(defaultModel.id, { type: 'blank', name: 'Blank', els: [] }, deck.size);
      defaultModel.layouts.push(blank);
    }
    var defaultStyles = levels(kid(presentation, 'defaultTextStyle'), context(presentation, presRels, defaultModel.theme, defaultMaster?.ctx.map));
    var authorsRef = relationship(presRels, 'commentAuthors');
    var authors = await reader.read(authorsRef?.target);
    var authorById = new Map(kids(authors, 'cmAuthor').map(function (entry) { return [attr(entry, 'id'), entry]; }));
    deck.slides = (await Promise.all(slideEntries.map(async function (entry) {
      var root = await reader.read(entry.target);
      if (!root) return null;
      var rels = await reader.relationships(entry.target);
      var layout = await readLayout(relationship(rels, 'slideLayout')?.target, defaultMaster);
      var ctx = context(root, rels, layout?.ctx.theme || defaultModel.theme, layout?.ctx.map || defaultMaster?.ctx.map,
        layout?.ctx.format || defaultMaster?.ctx.format);
      var slide = M.newSlide(deck, layout?.model.id || blank.id, {
        id: slidePaths.get(entry.target), name: attr(kid(root, 'cSld'), 'name', ''), hidden: !truth(root, 'show', true), followMaster: truth(root, 'showMasterSp', true),
        elements: await parseShapes(root, ctx), background: await background(root, ctx), transition: await transition(root, ctx)
      });
      slide.anims = readAnimations(root, ctx, deck.size);
      var notesRel = relationship(rels, 'notesSlide');
      if (notesRel) {
        var notesRoot = await reader.read(notesRel.target);
        var notesShape = kids(at(notesRoot, 'cSld', 'spTree'), 'sp').find(function (shape) { return attr(at(shape, 'nvSpPr', 'nvPr', 'ph'), 'type') === 'body'; });
        slide.notes = textBody(kid(notesShape, 'txBody'), context(notesRoot, await reader.relationships(notesRel.target), ctx.theme, ctx.map)) || slide.notes;
      }
      var commentRel = relationship(rels, 'comments');
      var commentRoot = await reader.read(commentRel?.target);
      slide.comments = kids(commentRoot, 'cm').map(function (item) {
        var person = authorById.get(attr(item, 'authorId')), pos = kid(item, 'pos');
        return { id: U.uid('cm'), author: attr(person, 'name', 'Unknown'), initials: attr(person, 'initials', ''),
          text: text(kid(item, 'text')), date: Date.parse(attr(item, 'dt', '')) || Date.now(), resolved: false,
          x: num(pos, 'x', 0), y: num(pos, 'y', 0), replies: [] };
      });
      M.walk(slide.elements, function (el) {
        if (el.placeholder || !el.text) return;
        el.text.paras = el.text.paras.map(function (para) { return Object.assign({}, defaultStyles[para.lvl || 0], para); });
      });
      return slide;
    }))).filter(Boolean);
    if (!deck.slides.length) deck.slides.push(M.newSlide(deck, blank.id));
    deck.customShows = kids(kid(presentation, 'custShowLst'), 'custShow').map(function (entry) {
      return { id: U.uid('custom'), name: attr(entry, 'name', 'Custom Show'), pptxId: attr(entry, 'id'),
        slideIds: kids(kid(entry, 'sldLst'), 'sld').map(function (node) { return slidePaths.get(presRels.get(rid(node))?.target); }).filter(Boolean) };
    });
    var props = await reader.read(relationship(presRels, 'presProps')?.target);
    var show = kid(props, 'showPr');
    if (show) {
      var cfg = deck.showSettings;
      cfg.type = kid(show, 'kiosk') ? 'kiosk' : kid(show, 'browse') ? 'individual' : 'speaker';
      cfg.loop = truth(show, 'loop', false);
      cfg.showWithoutNarration = !truth(show, 'showNarration', true);
      cfg.showWithoutAnimation = !truth(show, 'showAnimation', true);
      cfg.useTimings = truth(show, 'useTimings', true);
      cfg.advance = cfg.useTimings ? 'timings' : 'manual';
      cfg.penColor = color(children(kid(show, 'penClr'))[0]) || cfg.penColor;
      var range = kid(show, 'sldRg');
      if (range) cfg.slideRange = { from: num(range, 'st', 1), to: num(range, 'end', deck.slides.length) };
      var showId = attr(kid(show, 'custShow'), 'id');
      cfg.customShow = deck.customShows.find(function (entry) { return entry.pptxId === showId; })?.id || null;
    }
    deck.customShows.forEach(function (entry) { delete entry.pptxId; });
    var core = await reader.read(relationship(rootRels, 'core-properties')?.target || 'docProps/core.xml');
    [['title','title'],['subject','subject'],['creator','author'],['keywords','keywords']].forEach(function (pair) {
      var value = text(kid(core, pair[0]));
      if (value) deck.meta[pair[1]] = value;
    });
    ['created', 'modified'].forEach(function (key) {
      var stamp = Date.parse(text(kid(core, key)));
      if (Number.isFinite(stamp)) deck.meta[key] = stamp;
    });
    return deck;
  };
})();
