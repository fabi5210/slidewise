(function () {
  'use strict';
  var SW = window.SW, U = SW.util, M = SW.model, IO = SW.io = SW.io || {};
  var A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  var P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
  var R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
  var MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  var HDR = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  var NS = ' xmlns:a="' + A + '" xmlns:p="' + P + '" xmlns:r="' + R + '"';
  var MAP = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
  var MAP_OVERRIDE = '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
  var TABLE_STYLE = '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}';
  var EMPTY_XFRM = '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  var GROUP_HEAD = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' + EMPTY_XFRM;
  var emu = U.pxToEmu;
  var clip = U.clamp;
  function esc(value) { return U.esc(String(value ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '')); }
  function attrs(values) {
    return Object.entries(values).filter(function (pair) { return pair[1] !== undefined && pair[1] !== null; }).map(function (pair) {
      return ' ' + pair[0] + '="' + esc(typeof pair[1] === 'boolean' ? +pair[1] : pair[1]) + '"';
    }).join('');
  }
  function xml(tag, attributes, body) {
    return '<' + tag + attrs(attributes || {}) + (body == null ? '/>' : '>' + body + '</' + tag + '>');
  }
  function percent(value) { return Math.round(+value * 100000); }
  function pt(value) { return Math.max(0, Math.round((+value || 0) * 12700)); }
  function angle(value) { return Math.round((((+value || 0) % 360 + 360) % 360) * 60000); }
  function secs(value) { return Math.round(Math.max(0, +value || 0) * 1000); }
  function sane(value, fallback) { return Number.isFinite(+value) && value != null ? +value : fallback; }
  function color(value, theme, alpha) {
    if (value && value.scheme && ['dk1','lt1','dk2','lt2','tx1','tx2','bg1','bg2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink','phClr'].includes(value.scheme)) {
      var modifiers = ['lumMod', 'lumOff', 'tint', 'shade', 'alpha'].map(function (key) {
        var n = value[key];
        if (key === 'alpha' && alpha != null) n = (n == null ? 1 : n) * alpha;
        return n == null ? '' : xml('a:' + key, { val: percent(clip(n, 0, key === 'lumMod' ? 100 : 1)) });
      }).join('');
      return xml('a:schemeClr', { val: value.scheme }, modifiers || undefined);
    }
    var rgba = SW.color.resolve(value || '#000000', theme);
    var amount = clip((rgba.a ?? 1) * (alpha ?? 1), 0, 1);
    return xml('a:srgbClr', { val: SW.color.toHex(rgba).slice(1).toUpperCase() }, amount < 1 ? xml('a:alpha', { val: percent(amount) }) : undefined);
  }
  function blipFill(tag, rid, crop, alpha, mode) {
    var cropAttrs = {};
    if (crop) ['l', 't', 'r', 'b'].forEach(function (side) { cropAttrs[side] = percent(sane(crop[side], 0)); });
    return xml(tag, null, xml('a:blip', { 'r:embed': rid }, alpha == null || alpha === 1 ? undefined : xml('a:alphaModFix', { amt: percent(clip(alpha, 0, 1)) })) +
      (crop ? xml('a:srcRect', cropAttrs) : '') +
      (mode === 'tile' ? '<a:tile/>' : '<a:stretch><a:fillRect/></a:stretch>'));
  }
  function fill(f, ctx) {
    if (!f || f.type === 'none') return '<a:noFill/>';
    if (f.type === 'solid') return xml('a:solidFill', null, color(f.color, ctx.theme));
    if (f.type === 'gradient' && f.stops?.length) {
      var stops = f.stops.slice().sort(function (a, b) { return a.pos - b.pos; });
      if (stops.length === 1) return xml('a:solidFill', null, color(stops[0].color, ctx.theme));
      var axis = f.kind === 'linear' || !f.kind ? xml('a:lin', { ang: angle(f.angle), scaled: false }) :
        xml('a:path', { path: f.kind === 'radial' ? 'circle' : f.kind === 'path' ? 'shape' : 'rect' }, '<a:fillToRect l="50000" t="50000" r="50000" b="50000"/>');
      return xml('a:gradFill', { rotWithShape: f.rotWithShape !== false }, xml('a:gsLst', null, stops.map(function (stop) {
        return xml('a:gs', { pos: percent(clip(stop.pos, 0, 1)) }, color(stop.color, ctx.theme));
      }).join('')) + axis);
    }
    if (f.type === 'pattern') return xml('a:pattFill', { prst: f.pattern || 'ltDnDiag' },
      xml('a:fgClr', null, color(f.fg, ctx.theme)) + xml('a:bgClr', null, color(f.bg || '#ffffff', ctx.theme)));
    if (f.type === 'image') {
      var rid = ctx.image(f.src);
      if (rid) return blipFill('a:blipFill', rid, f.offset, f.alpha, f.mode);
    }
    return '<a:noFill/>';
  }
  function line(l, ctx, tag) {
    if (!l) return '';
    tag = tag || 'a:ln';
    if (l.type === 'none') return xml(tag, null, '<a:noFill/>');
    function end(value, name) {
      return value ? xml('a:' + name + 'End', { type: value.type || 'none', w: value.w || 'med', len: value.len || 'med' }) : '';
    }
    return xml(tag, { w: clip(pt(l.w ?? 1), 0, 20116800), cap: l.cap === 'square' ? 'sq' : l.cap === 'round' ? 'rnd' : l.cap, cmpd: l.compound },
      fill(l.type === 'gradient' ? Object.assign({ kind: 'linear', stops: l.stops || [] }, l) : { type: 'solid', color: l.color || '#000000' }, ctx) +
      (l.dash ? xml('a:prstDash', { val: l.dash }) : '') +
      (l.join === 'round' ? '<a:round/>' : l.join === 'bevel' ? '<a:bevel/>' : '') + end(l.head, 'head') + end(l.tail, 'tail'));
  }
  function effects(fx, ctx) {
    if (!fx) return '';
    var out = '', shadow = fx.shadow;
    if (fx.glow) out += xml('a:glow', { rad: pt(fx.glow.radius) }, color(fx.glow.color || '#ffffff', ctx.theme));
    if (shadow) {
      var inner = shadow.type === 'inner';
      out += xml(inner ? 'a:innerShdw' : 'a:outerShdw',
        { blurRad: pt(shadow.blur), dist: pt(shadow.dist), dir: angle(shadow.angle), algn: inner ? null : 'ctr', rotWithShape: inner ? null : false },
        color(shadow.color || '#000000', ctx.theme, shadow.alpha ?? .5));
    }
    if (fx.reflection) out += xml('a:reflection', { blurRad: pt(fx.reflection.blur), dist: pt(fx.reflection.dist), stA: percent(fx.reflection.startAlpha ?? .5),
      endA: percent(fx.reflection.endAlpha ?? 0), endPos: percent(fx.reflection.size ?? .6), dir: 5400000, sy: -100000, algn: 'bl', rotWithShape: false });
    if (fx.softEdge) out += xml('a:softEdge', { rad: pt(fx.softEdge) });
    return out ? xml('a:effectLst', null, out) : '';
  }
  function fontName(font) { return font === '+mj' ? '+mj-lt' : font === '+mn' ? '+mn-lt' : font; }
  function runProps(r, ctx, tag) {
    var fillXml = r.fx?.fill ? fill(r.fx.fill, ctx) : r.color != null ? xml('a:solidFill', null, color(r.color, ctx.theme)) : '';
    var content = line(r.fx?.outline && Object.assign({ type: 'solid' }, r.fx.outline), ctx) + fillXml +
      effects(r.fx, ctx) + (r.hl ? xml('a:highlight', null, color(r.hl, ctx.theme)) : '') +
      (r.font ? xml('a:latin', { typeface: fontName(r.font) }) : '') + ctx.hyperlink(r.link);
    return xml(tag || 'a:rPr', { lang: r.lang, sz: r.sz == null ? null : clip(Math.round(+r.sz * 100) || 1800, 100, 400000),
      b: r.b, i: r.i, u: r.u === true ? 'sng' : r.u === false ? 'none' : r.u,
      strike: r.s == null ? null : r.s ? 'sngStrike' : 'noStrike',
      baseline: r.baseline != null ? Math.round(r.baseline * 1000) : r.sup ? 30000 : r.sub ? -25000 : null,
      cap: r.caps, spc: r.spc == null ? null : clip(Math.round(r.spc * 100), -400000, 400000) }, content || undefined);
  }
  function paraProps(p, ctx, tag) {
    function spacing(value, key) {
      if (!value) return '';
      return xml('a:' + key, null, value.pts != null ? xml('a:spcPts', { val: clip(Math.round(value.pts * 100), 0, 158400) }) :
        xml('a:spcPct', { val: clip(Math.round(sane(value.pct, 100) * 1000), 0, 1000000) }));
    }
    var b = p.bullet, bu = '';
    if (b) {
      if (b.type === 'none') bu = '<a:buNone/>';
      else {
        if (b.color) bu += xml('a:buClr', null, color(b.color, ctx.theme));
        if (b.size) bu += xml('a:buSzPct', { val: clip(Math.round(b.size * 1000), 25000, 400000) });
        if (b.font) bu += xml('a:buFont', { typeface: fontName(b.font) });
        if (b.type === 'char') bu += xml('a:buChar', { char: Array.from(b.char || '•')[0] });
        if (b.type === 'num') {
          var numType = { arabic: 'arabicPeriod', alphaLc: 'alphaLcPeriod', alphaUc: 'alphaUcPeriod', romanLc: 'romanLcPeriod', romanUc: 'romanUcPeriod' }[b.numType] || b.numType || 'arabicPeriod';
          bu += xml('a:buAutoNum', { type: numType, startAt: clip(Math.round(b.startAt || 1), 1, 32767) });
        }
      }
    }
    var tabs = p.tabs?.length ? xml('a:tabLst', null, p.tabs.map(function (tab) {
      return xml('a:tab', { pos: emu(tab.pos || 0), algn: tab.algn });
    }).join('')) : '';
    return xml(tag || 'a:pPr', { algn: p.algn, lvl: tag || p.lvl == null ? undefined : clip(p.lvl, 0, 8),
      marL: p.marL == null ? null : Math.max(0, emu(p.marL)), indent: p.indent == null ? null : emu(p.indent), rtl: p.rtl },
      spacing(p.lnSpc, 'lnSpc') + spacing(p.spcBef, 'spcBef') + spacing(p.spcAft, 'spcAft') + bu + tabs + runProps(p, ctx, 'a:defRPr'));
  }
  function para(p, ctx) {
    var runs = (p.runs || []).map(function (r) {
      if (r.br) return xml('a:br', null, runProps(r, ctx));
      var content = runProps(r, ctx) + xml('a:t', null, esc(r.t));
      if (r.field) {
        var type = r.field === 'slidenum' ? 'slidenum' : r.field.startsWith('datetime') ? 'datetime' : r.field;
        var id = r.fieldId || '{' + (window.crypto?.randomUUID ? window.crypto.randomUUID() : '00000000-0000-4000-8000-000000000001') + '}';
        return xml('a:fld', { id: id.toUpperCase(), type: type }, content);
      }
      return xml('a:r', null, content);
    }).join('');
    return xml('a:p', null, paraProps(p, ctx) + runs + '<a:endParaRPr lang="en-US"/>');
  }
  function textBody(tb, ctx, tag, inherited) {
    tb = tb || {};
    var ins = tb.insets;
    var props = { anchor: tb.anchor, wrap: tb.wrap == null ? undefined : tb.wrap ? 'square' : 'none', vert: tb.vert, numCol: tb.cols,
      spcCol: tb.colGap == null ? undefined : emu(tb.colGap), lIns: ins && emu(ins[0]), tIns: ins && emu(ins[1]), rIns: ins && emu(ins[2]), bIns: ins && emu(ins[3]) };
    var autofit = tb.autofit === 'shape' ? '<a:spAutoFit/>' : tb.autofit === 'norm' ?
      xml('a:normAutofit', { fontScale: tb.fontScale == null ? undefined : percent(tb.fontScale) }) : inherited && !tb.autofit ? '' : '<a:noAutofit/>';
    var levels = tb.levels || [];
    if (!levels.length && inherited && tb.paras?.[0] && Object.keys(tb.paras[0]).some(function (key) { return key !== 'runs'; })) levels = [tb.paras[0]];
    var paras = tb.paras?.length ? tb.paras : [{}];
    return xml(tag || 'p:txBody', null, xml('a:bodyPr', props, autofit || undefined) +
      xml('a:lstStyle', null, levels.slice(0, 9).map(function (level, i) { return paraProps(level, ctx, 'a:lvl' + (i + 1) + 'pPr'); }).join('')) +
      paras.map(function (p) { return para(p, ctx); }).join(''));
  }
  function xfrm(g, tag, group) {
    var off = { x: emu(sane(g.x, 0)), y: emu(sane(g.y, 0)) };
    var ext = { cx: Math.max(0, emu(sane(g.w, 0))), cy: Math.max(0, emu(sane(g.h, 0))) };
    return xml(tag || 'a:xfrm', { rot: g.rot ? angle(g.rot) : null, flipH: g.flipH || undefined, flipV: g.flipV || undefined },
      xml('a:off', off) + xml('a:ext', ext) + (group ? xml('a:chOff', off) + xml('a:chExt', ext) : ''));
  }

  function pathCommands(d) {
    var tokens = String(d || '').match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) || [];
    var out = '', cmd, x = 0, y = 0, sx = 0, sy = 0, lastCubic, lastQuad, index = 0;
    var count = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 };
    function point(px, py) { return xml('a:pt', { x: Math.round(px), y: Math.round(py) }); }
    function arc(v, x2, y2) {
      var rx = Math.abs(v[0]), ry = Math.abs(v[1]), phi = v[2] * Math.PI / 180;
      if (!rx || !ry) return xml('a:lnTo', null, point(x2, y2));
      if (x === x2 && y === y2) return '';
      var co = Math.cos(phi), si = Math.sin(phi), dx = (x - x2) / 2, dy = (y - y2) / 2;
      var xp = co * dx + si * dy, yp = -si * dx + co * dy;
      var scale = xp * xp / (rx * rx) + yp * yp / (ry * ry);
      if (scale > 1) { rx *= Math.sqrt(scale); ry *= Math.sqrt(scale); }
      var f = (v[3] === v[4] ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp) / (rx * rx * yp * yp + ry * ry * xp * xp)));
      var cxp = f * rx * yp / ry, cyp = -f * ry * xp / rx;
      var cx = co * cxp - si * cyp + (x + x2) / 2, cy = si * cxp + co * cyp + (y + y2) / 2;
      var start = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx);
      var finish = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx);
      var delta = finish - start;
      if (v[4] && delta < 0) delta += 2 * Math.PI;
      if (!v[4] && delta > 0) delta -= 2 * Math.PI;
      var segments = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2))), result = '';
      function p(u, vv) { return point(cx + co * rx * u - si * ry * vv, cy + si * rx * u + co * ry * vv); }
      for (var i = 0; i < segments; i++) {
        var a = start + delta * i / segments, b = start + delta * (i + 1) / segments;
        var k = 4 / 3 * Math.tan((b - a) / 4);
        result += xml('a:cubicBezTo', null, p(Math.cos(a) - k * Math.sin(a), Math.sin(a) + k * Math.cos(a)) +
          p(Math.cos(b) + k * Math.sin(b), Math.sin(b) - k * Math.cos(b)) + p(Math.cos(b), Math.sin(b)));
      }
      return result;
    }
    while (index < tokens.length) {
      if (/^[A-Za-z]$/.test(tokens[index])) cmd = tokens[index++];
      if (!cmd) break;
      var upper = cmd.toUpperCase(), relative = cmd !== upper;
      if (upper === 'Z') { out += '<a:close/>'; x = sx; y = sy; cmd = null; lastCubic = lastQuad = null; continue; }
      var n = count[upper], v = tokens.slice(index, index + n).map(Number);
      if (!n || v.length < n || v.some(function (value) { return !Number.isFinite(value); })) break;
      index += n;
      var ax = relative ? x : 0, ay = relative ? y : 0, nx = x, ny = y;
      if (upper === 'M' || upper === 'L' || upper === 'T') {
        nx = ax + v[0]; ny = ay + v[1];
        if (upper === 'M') {
          out += xml('a:moveTo', null, point(nx, ny)); sx = nx; sy = ny; cmd = relative ? 'l' : 'L';
        } else if (upper === 'L') out += xml('a:lnTo', null, point(nx, ny));
        else {
          lastQuad = lastQuad ? [2 * x - lastQuad[0], 2 * y - lastQuad[1]] : [x, y];
          out += xml('a:quadBezTo', null, point(lastQuad[0], lastQuad[1]) + point(nx, ny));
        }
      } else if (upper === 'H' || upper === 'V') {
        if (upper === 'H') nx = ax + v[0]; else ny = ay + v[0];
        out += xml('a:lnTo', null, point(nx, ny));
      } else if (upper === 'C' || upper === 'S') {
        var first = upper === 'C' ? [ax + v[0], ay + v[1]] : lastCubic ? [2 * x - lastCubic[0], 2 * y - lastCubic[1]] : [x, y];
        lastCubic = [ax + v[n - 4], ay + v[n - 3]];
        nx = ax + v[n - 2]; ny = ay + v[n - 1];
        out += xml('a:cubicBezTo', null, point(first[0], first[1]) + point(lastCubic[0], lastCubic[1]) + point(nx, ny));
      } else if (upper === 'Q') {
        lastQuad = [ax + v[0], ay + v[1]]; nx = ax + v[2]; ny = ay + v[3];
        out += xml('a:quadBezTo', null, point(lastQuad[0], lastQuad[1]) + point(nx, ny));
      } else if (upper === 'A') {
        nx = ax + v[5]; ny = ay + v[6]; out += arc(v, nx, ny);
      }
      if (!['C', 'S'].includes(upper)) lastCubic = null;
      if (!['Q', 'T'].includes(upper)) lastQuad = null;
      x = nx; y = ny;
    }
    return out;
  }
  function geometry(el) {
    var custom = el.custGeom;
    if (custom?.paths?.length) {
      var paths = custom.paths.map(function (path) {
        return xml('a:path', { w: Math.max(1, Math.round(custom.w || 1)), h: Math.max(1, Math.round(custom.h || 1)),
          fill: path.fill === false || path.fill === 'none' ? 'none' : 'norm', stroke: path.stroke !== false }, pathCommands(path.d));
      }).join('');
      return '<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst>' + paths + '</a:pathLst></a:custGeom>';
    }
    var prst = el.prst || 'rect';
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(prst) || SW.shapes?.get && !SW.shapes.get(prst)) prst = 'rect';
    return xml('a:prstGeom', { prst: prst }, xml('a:avLst', null, Object.entries(el.adj || {}).map(function (entry) {
      return xml('a:gd', { name: entry[0], fmla: 'val ' + Math.round(sane(entry[1], 0)) });
    }).join('')));
  }
  function ph(value) {
    return value ? xml('p:ph', { type: value.type === 'obj' ? null : value.type, idx: value.idx || undefined, sz: value.sz }) : '';
  }
  function nv(el, ctx, name, extra, kindAttrs) {
    var suffix = { sp: 'Sp', pic: 'Pic', cxnSp: 'CxnSp', grpSp: 'GrpSp', graphicFrame: 'GraphicFrame' }[name];
    return xml('p:nv' + suffix + 'Pr', null, xml('p:cNvPr', { id: ctx.ids.get(el.id), name: el.name || el.type,
      descr: el.alt || undefined, title: el.altTitle, hidden: el.hidden || undefined }, ctx.hyperlink(el.link) || undefined) +
      xml('p:cNv' + suffix + 'Pr', kindAttrs, extra || undefined) + xml('p:nvPr', null, ph(el.placeholder) || undefined));
  }
  function table(el, ctx, g) {
    var t = el.table;
    if (!t?.cols?.length || !t.rows?.length) return '';
    var flags = {};
    ['firstRow', 'lastRow', 'firstCol', 'lastCol', 'bandRow', 'bandCol'].forEach(function (k) { flags[k] = t.flags?.[k]; });
    var grid = xml('a:tblGrid', null, t.cols.map(function (w) { return xml('a:gridCol', { w: Math.max(0, emu(w)) }); }).join(''));
    var rows = t.rows.map(function (r) {
      var cells = t.cols.map(function (_, i) {
        var cell = r.cells?.[i] || {}, margins = cell.margins;
        var borders = ['l', 'r', 't', 'b'].map(function (side) {
          var value = cell.borders?.[side];
          return value ? line(value, ctx, 'a:ln' + side.toUpperCase()) : '';
        }).join('');
        var props = xml('a:tcPr', { marL: margins && emu(margins[0]), marT: margins && emu(margins[1]),
          marR: margins && emu(margins[2]), marB: margins && emu(margins[3]), anchor: cell.anchor },
          borders + (cell.fill ? fill(cell.fill, ctx) : ''));
        return xml('a:tc', { gridSpan: cell.colSpan > 1 ? cell.colSpan : null, rowSpan: cell.rowSpan > 1 ? cell.rowSpan : null,
          hMerge: cell.hMerge || undefined, vMerge: cell.vMerge || undefined }, textBody(cell.text, ctx, 'a:txBody') + props);
      }).join('');
      return xml('a:tr', { h: Math.max(0, emu(r.h || 35)) }, cells);
    }).join('');
    var style = /^\{[a-f0-9-]{36}\}$/i.test(t.style) ? t.style : TABLE_STYLE;
    return graphicFrame(el, ctx, g, A.replace('/main', '/table'), xml('a:tbl', null,
      xml('a:tblPr', flags, xml('a:tableStyleId', null, style)) + grid + rows));
  }
  function graphicFrame(el, ctx, g, uri, graphic) {
    return xml('p:graphicFrame', null, nv(el, ctx, 'graphicFrame') + xfrm(g, 'p:xfrm') + xml('a:graphic', null, xml('a:graphicData', { uri: uri }, graphic)));
  }
  function connector(el, ctx) {
    return ['start', 'end'].map(function (key) {
      var ref = el.conn?.[key], id = ref && ctx.ids.get(ref.id);
      return id ? xml(key === 'start' ? 'a:stCxn' : 'a:endCxn', { id: id, idx: ref.site || 0 }) : '';
    }).join('');
  }
  function writeElement(el, ctx) {
    var g = M.geom(ctx.deck, ctx.container, el);
    if (el.type === 'group') return xml('p:grpSp', null, nv(el, ctx, 'grpSp') + xml('p:grpSpPr', null, xfrm(g, 'a:xfrm', true)) +
      (el.children || []).map(function (child) { return writeElement(child, ctx); }).join(''));
    if (el.type === 'table') return table(el, ctx, g);
    if (el.type === 'chart' && el.chart) {
      var chartRel = ctx.chart(el.chart);
      return graphicFrame(el, ctx, g, C, xml('c:chart', { 'xmlns:c': C, 'r:id': chartRel }));
    }
    if (el.type === 'ink') {
      var strokes = (el.paths || []).map(function (stroke) {
        var child = { id: U.uid('stroke'), name: el.name || 'Ink', type: 'shape', x: g.x, y: g.y, w: g.w, h: g.h,
          custGeom: { w: g.w, h: g.h, paths: [{ d: stroke.d, fill: false }] }, fill: { type: 'none' },
          line: { type: 'solid', color: SW.color.css(stroke.color, ctx.theme), w: stroke.w, cap: 'round', join: 'round' }, effects: { opacity: stroke.alpha } };
        ctx.ids.set(child.id, ctx.nextShape++);
        return writeElement(child, ctx);
      }).join('');
      return xml('p:grpSp', null, nv(el, ctx, 'grpSp') + xml('p:grpSpPr', null, xfrm(g, 'a:xfrm', true)) + strokes);
    }
    var pictureRef = el.type === 'image' ? ctx.image(el.src) : ctx.image(ctx.fallbacks.get(el.id));
    if (pictureRef) {
      var alpha = el.imageFx?.transparency == null ? el.effects?.opacity : 1 - el.imageFx.transparency;
      return xml('p:pic', null, nv(el, ctx, 'pic', '<a:picLocks noChangeAspect="1"/>') +
        blipFill('p:blipFill', pictureRef, el.crop, alpha) +
        xml('p:spPr', null, xfrm(g) + geometry(el) + line(el.line, ctx) + effects(el.effects, ctx)));
    }
    var isShape = el.type === 'shape';
    var isConnector = isShape && /^(?:line|straightConnector|bentConnector|curvedConnector)/.test(el.prst);
    var inherited = !!el.placeholder;
    var effectiveFill = el.fill || (inherited ? null : { type: el.textBox || isConnector || !isShape ? 'none' : 'solid', color: { scheme: 'accent1' } });
    var effectiveLine = el.line || (!inherited && !isConnector ? { type: 'none' } : null);
    if (el.effects?.opacity != null && effectiveFill?.type === 'solid') {
      var rgba = SW.color.resolve(effectiveFill.color, ctx.theme);
      effectiveFill = { type: 'solid', color: 'rgba(' + [rgba.r, rgba.g, rgba.b, rgba.a * el.effects.opacity].join(',') + ')' };
    }
    if (el.effects?.opacity != null && effectiveLine && effectiveLine.type !== 'none') {
      var strokeColor = SW.color.resolve(effectiveLine.color, ctx.theme);
      effectiveLine = Object.assign({}, effectiveLine, { color: 'rgba(' + [strokeColor.r, strokeColor.g, strokeColor.b, strokeColor.a * el.effects.opacity].join(',') + ')' });
    }
    var properties = (inherited && ctx.container.layoutId && el.x == null ? '' : xfrm(g)) +
      (inherited && ctx.container.layoutId && !el.custGeom && (!el.prst || el.prst === 'rect') ? '' : geometry(el)) +
      (effectiveFill && !isConnector ? fill(effectiveFill, ctx) : '') + line(effectiveLine, ctx) + effects(el.effects, ctx);
    var name = isConnector ? 'cxnSp' : 'sp';
    var fallbackText = isShape ? '' : el.equation?.latex || el.alt || (el.type === 'video' || el.type === 'audio' ? el.name : '');
    var tb = el.text || (fallbackText ? M.textBodyFromString(fallbackText) : null);
    return xml('p:' + name, null,
      nv(el, ctx, name, isConnector ? connector(el, ctx) : inherited ? '<a:spLocks noGrp="1"/>' : '', el.textBox ? { txBox: true } : null) +
        xml('p:spPr', null, properties || undefined) + (!isConnector && tb ? textBody(tb, ctx, 'p:txBody', inherited) : ''));
  }

  function chartXml(chart) {
    var tags = { column: 'bar', bar: 'bar', line: 'line', area: 'area', pie: 'pie', doughnut: 'doughnut', scatter: 'scatter', bubble: 'bubble', radar: 'radar' };
    var kind = tags[chart.kind] || 'bar';
    var pie = kind === 'pie' || kind === 'doughnut', xy = kind === 'scatter' || kind === 'bubble';
    var cats = chart.cats || [];
    var grouping = chart.grouping === 'percent' ? 'percentStacked' : chart.grouping === 'stacked' ? 'stacked' : kind === 'bar' ? 'clustered' : 'standard';
    function lit(tag, values, str) {
      return xml('c:' + tag, null, xml(str ? 'c:strLit' : 'c:numLit', null,
        (str ? '' : '<c:formatCode>General</c:formatCode>') + xml('c:ptCount', { val: values.length }) + values.map(function (v, i) {
          return xml('c:pt', { idx: i }, xml('c:v', null, str ? esc(v) : sane(v, 0)));
        }).join('')));
    }
    var series = (chart.series || []).map(function (ser, i) {
      var vals = ser.vals || [];
      return xml('c:ser', null, xml('c:idx', { val: i }) + xml('c:order', { val: i }) +
        xml('c:tx', null, xml('c:v', null, esc(ser.name || 'Series ' + (i + 1)))) +
        (ser.color ? xml('c:spPr', null, xml('a:solidFill', null, color(ser.color))) : '') +
        (xy ? lit('xVal', ser.x || vals.map(function (_, j) { return j + 1; })) + lit('yVal', vals) + (kind === 'bubble' ? lit('bubbleSize', ser.size || vals.map(function () { return 1; })) : '') :
          lit('cat', cats, true) + lit('val', vals)));
    }).join('');
    var labels = chart.labels?.show ? xml('c:dLbls', null, ['Value', 'CatName', 'Percent'].map(function (name) {
      return xml('c:show' + (name === 'Value' ? 'Val' : name), { val: !!chart.labels[{ Value: 'value', CatName: 'cat', Percent: 'percent' }[name]] });
    }).join('')) : '';
    var catId = 164038401, valId = 164038402;
    var mode = kind === 'bar' ? xml('c:barDir', { val: chart.kind === 'bar' ? 'bar' : 'col' }) + xml('c:grouping', { val: grouping }) :
      ['line', 'area'].includes(kind) ? xml('c:grouping', { val: grouping }) : kind === 'scatter' ? '<c:scatterStyle val="marker"/>' :
        kind === 'radar' ? '<c:radarStyle val="standard"/>' : '';
    var tail = kind === 'bar' ? '<c:gapWidth val="150"/>' + xml('c:overlap', { val: grouping === 'clustered' ? 0 : 100 }) :
      kind === 'doughnut' ? '<c:holeSize val="55"/>' : '';
    function axis(id, otherId, model, tag, pos) {
      model = model || {};
      var options = '<c:orientation val="minMax"/>' + (Number.isFinite(model.max) ? xml('c:max', { val: model.max }) : '') +
        (Number.isFinite(model.min) ? xml('c:min', { val: model.min }) : '');
      return xml('c:' + tag, null, xml('c:axId', { val: id }) + xml('c:scaling', null, options) + xml('c:delete', { val: model.show === false }) +
        xml('c:axPos', { val: pos }) + (model.grid ? '<c:majorGridlines/>' : '') + (model.title ? chartTitle(model.title) : '') +
        (model.numFmt ? xml('c:numFmt', { formatCode: model.numFmt, sourceLinked: false }) : '') + '<c:tickLblPos val="nextTo"/>' +
        xml('c:crossAx', { val: otherId }) + '<c:crosses val="autoZero"/>' +
        (tag === 'catAx' ? '<c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/>' : '<c:crossBetween val="between"/>'));
    }
    function chartTitle(value) {
      return xml('c:title', null, '<c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>' + esc(value) + '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/>');
    }
    var axes = pie ? '' : axis(catId, valId, chart.axes?.cat, xy ? 'valAx' : 'catAx', chart.kind === 'bar' ? 'l' : 'b') +
      axis(valId, catId, chart.axes?.val, 'valAx', chart.kind === 'bar' ? 'b' : 'l');
    var plot = xml('c:plotArea', null, '<c:layout/>' + xml('c:' + kind + 'Chart', null,
      mode + (['bar', 'pie', 'doughnut'].includes(kind) ? xml('c:varyColors', { val: pie }) : '') + series + labels + tail +
      (pie ? '' : xml('c:axId', { val: catId }) + xml('c:axId', { val: valId }))) + axes);
    return HDR + xml('c:chartSpace', { 'xmlns:c': C, 'xmlns:a': A, 'xmlns:r': R }, xml('c:chart', null,
      (chart.title?.show ? chartTitle(chart.title.text) : '<c:autoTitleDeleted val="1"/>') + plot +
      (chart.legend?.show ? xml('c:legend', null, xml('c:legendPos', { val: chart.legend.pos || 'r' }) + '<c:overlay val="0"/>') : '') +
      '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/>'));
  }
  function themeXml(theme) {
    var name = theme.name || 'Slidewise Theme', reference = '<a:schemeClr val="phClr"/>';
    var colors = ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'].map(function (key) {
      return xml('a:' + key, null, color(theme.colors[key] || M.themes.office.colors[key], theme));
    }).join('');
    var fonts = ['major', 'minor'].map(function (key) {
      return xml('a:' + key + 'Font', null, xml('a:latin', { typeface: theme.fonts[key] || M.themes.office.fonts[key] }) + '<a:ea typeface=""/><a:cs typeface=""/>');
    }).join('');
    var solid = '<a:solidFill>' + reference + '</a:solidFill>';
    var lines = [6350, 12700, 19050].map(function (w) {
      return xml('a:ln', { w: w, cap: 'flat', cmpd: 'sng', algn: 'ctr' }, solid + '<a:prstDash val="solid"/><a:miter lim="800000"/>');
    }).join('');
    return HDR + xml('a:theme', { 'xmlns:a': A, name: name }, xml('a:themeElements', null,
      xml('a:clrScheme', { name: name }, colors) + xml('a:fontScheme', { name: name }, fonts) +
      xml('a:fmtScheme', { name: name }, xml('a:fillStyleLst', null, solid.repeat(3)) + xml('a:lnStyleLst', null, lines) +
        xml('a:effectStyleLst', null, '<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)) +
        xml('a:bgFillStyleLst', null, solid.repeat(3)))) + '<a:objectDefaults/><a:extraClrSchemeLst/>');
  }
  function background(f, ctx) {
    return f ? xml('p:bg', null, xml('p:bgPr', null, fill(f, ctx) + '<a:effectLst/>')) : '';
  }
  function cSld(container, ctx) {
    return xml('p:cSld', { name: container.name || undefined }, background(container.background, ctx) +
      xml('p:spTree', null, GROUP_HEAD + (container.elements || []).map(function (el) { return writeElement(el, ctx); }).join('')));
  }
  function transitionXml(t, ctx) {
    if (!t) return '';
    var type = t.type, dir = t.dir, duration = Number.isFinite(t.dur) ? t.dur : 1, effect = '';
    if (['push','wipe','cover','uncover','reveal'].includes(type)) {
      var tag = type === 'uncover' ? 'pull' : type === 'reveal' ? 'pull' : type;
      var valid = type === 'push' || type === 'wipe' ? ['l','r','u','d'] : ['l','r','u','d','lu','ld','ru','rd'];
      effect = xml('p:' + tag, { dir: dir && valid.includes(dir) ? dir : dir && valid.includes(dir[0]) ? dir[0] : 'l' });
    } else if (type === 'split') effect = xml('p:split', { orient: dir?.startsWith('horz') ? 'horz' : 'vert', dir: dir?.endsWith('in') ? 'in' : 'out' });
    else if (type === 'fade' || type === 'morph') effect = xml('p:fade', { thruBlk: dir === 'black' || undefined });
    else if (type === 'randomBar' || type === 'blinds' || type === 'checker') effect = xml('p:' + type, { dir: dir === 'horz' ? 'horz' : 'vert' });
    else if (type === 'shape') effect = xml('p:' + (['circle','diamond','plus'].includes(dir) ? dir : 'circle'));
    else if (type === 'zoom') effect = xml('p:zoom', { dir: dir === 'out' ? 'out' : 'in' });
    else if (['dissolve','cut','circle','diamond','plus','random','newsflash','wedge','wheel'].includes(type)) effect = xml('p:' + type);
    var sound = t.sound && ctx.media(t.sound);
    if (t.sound === 'stop') effect += '<p:sndAc><p:endSnd/></p:sndAc>';
    else if (sound && sound.ext === 'wav') {
      effect += xml('p:sndAc', null, xml('p:stSnd', { loop: t.opts?.loopSound || undefined }, xml('p:snd', {
        'r:embed': ctx.rel('audio', sound.target), name: sound.name
      })));
    }
    return xml('p:transition', { spd: duration < .6 ? 'fast' : duration > 1.3 ? 'slow' : 'med', 'p14:dur': duration > 0 ? secs(duration) : undefined,
      advClick: t.onClick !== false, advTm: t.after == null ? undefined : secs(t.after) }, effect || undefined);
  }
  function timingXml(slide, ctx) {
    var list = (slide.anims || []).filter(function (anim) { return ctx.ids.has(anim.target); });
    if (!list.length) return '';
    var n = 2, groups = [], previousStart = 0, previousEnd = 0;
    function id() { return ++n; }
    function cond(delay, extra, content) { return xml('p:stCondLst', null, xml('p:cond', Object.assign({ delay: delay }, extra), content)); }
    function target(id) { return xml('p:tgtEl', null, xml('p:spTgt', { spid: id })); }
    list.forEach(function (anim) {
      var clickTarget = anim.opts?.clickTarget && ctx.ids.get(anim.opts.clickTarget);
      if (anim.trigger === 'click' || clickTarget || !groups.length) {
        groups.push({ id: id(), click: anim.trigger === 'click' || !!clickTarget, target: clickTarget, effects: [] });
        previousStart = previousEnd = 0;
      }
      var group = groups[groups.length - 1], start = (anim.trigger === 'after' ? previousEnd : anim.trigger === 'with' ? previousStart : 0) + secs(anim.delay);
      var duration = Math.max(1, secs(anim.dur));
      previousStart = start; previousEnd = start + duration;
      var item = SW.anim?.get(anim.effect, anim.cat);
      var category = item?.ooxml?.presetClass || { entrance: 'entr', exit: 'exit', emphasis: 'emph', path: 'path' }[anim.cat] || 'entr';
      var preset = item?.ooxml?.presetID || (anim.effect === 'fade' ? 10 : 1);
      var effectId = id(), spid = ctx.ids.get(anim.target);
      function behavior(dur, attr, delay, repeat) {
        return xml('p:cBhvr', null, xml('p:cTn', { id: id(), dur: dur, fill: anim.rewind ? 'remove' : 'hold',
          autoRev: repeat && anim.autoReverse || undefined,
          repeatCount: repeat ? typeof anim.repeat === 'number' && anim.repeat > 1 ? secs(anim.repeat) : typeof anim.repeat === 'string' ? 'indefinite' : null : null },
          delay == null ? undefined : cond(delay)) +
          target(spid) + (attr ? xml('p:attrNameLst', null, xml('p:attrName', null, attr)) : ''));
      }
      var appearance = anim.cat === 'entrance' || anim.cat === 'exit';
      var set = appearance ? xml('p:set', null, behavior(1, 'style.visibility', anim.cat === 'exit' ? duration : 0) +
        xml('p:to', null, xml('p:strVal', { val: anim.cat === 'entrance' ? 'visible' : 'hidden' }))) : '';
      var body = '';
      if (appearance && !['appear', 'disappear'].includes(anim.effect)) {
        var option = { left: 'left', right: 'right', top: 'up', bottom: 'down' }[anim.dir] || 'right';
        var filter = { wipe: 'wipe(' + option + ')', split: 'barn(inVertical)', shape: 'box(in)', circle: 'circle(in)', diamond: 'diamond(in)',
          plus: 'plus(in)', blinds: 'blinds(horizontal)', checkerboard: 'checkerboard(across)', randomBars: 'randombar(horizontal)', dissolve: 'dissolve' }[anim.effect] || 'fade';
        body = xml('p:animEffect', { transition: anim.cat === 'entrance' ? 'in' : 'out', filter: filter }, behavior(duration, null, null, true));
      } else if (anim.effect === 'spin') {
        body = xml('p:animRot', { by: Math.round((anim.opts?.angle || 360) * 60000) }, behavior(duration, 'r', null, true));
      } else if (anim.effect === 'grow' || anim.effect === 'pulse') {
        var amount = percent(anim.opts?.amount || 1.25);
        body = xml('p:animScale', null, behavior(duration, null, null, true) + xml('p:to', { x: amount, y: amount }));
      } else if (anim.cat === 'path') {
        var x = anim.dir === 'left' ? -.22 : anim.dir === 'right' ? .22 : 0;
        var y = anim.dir === 'up' ? -.22 : anim.dir === 'left' || anim.dir === 'right' ? 0 : .22;
        body = xml('p:animMotion', { origin: 'layout', path: 'M 0 0 L ' + x + ' ' + y + ' E', pathEditMode: 'relative' },
          behavior(duration, null, null, true));
      } else if (!appearance) {
        body = xml('p:animEffect', { transition: 'in', filter: 'fade' }, behavior(duration, null, null, true));
      }
      group.effects.push(xml('p:par', null, xml('p:cTn', { id: effectId, presetID: preset, presetClass: category, presetSubtype: 0,
        fill: 'hold', grpId: 0, nodeType: anim.trigger === 'with' ? 'withEffect' : anim.trigger === 'after' ? 'afterEffect' : 'clickEffect' },
        cond(start) + xml('p:childTnLst', null, set + body))));
    });
    function navigation(tag, event) {
      return xml('p:' + tag + 'CondLst', null, xml('p:cond', { evt: event, delay: 0 }, '<p:tgtEl><p:sldTgt/></p:tgtEl>'));
    }
    var sequence = groups.map(function (group) {
      var begin = group.target ? cond(0, { evt: 'onClick' }, target(group.target)) : cond(group.click ? 'indefinite' : 0);
      var wrapped = xml('p:par', null, xml('p:cTn', { id: id(), fill: 'hold' }, cond(0) + xml('p:childTnLst', null, group.effects.join(''))));
      return xml('p:par', null, xml('p:cTn', { id: group.id, fill: 'hold' }, begin + xml('p:childTnLst', null, wrapped)));
    }).join('');
    var main = xml('p:seq', { concurrent: true, nextAc: 'seek' }, xml('p:cTn', { id: 2, dur: 'indefinite', nodeType: 'mainSeq' }, xml('p:childTnLst', null, sequence)) +
      navigation('prev', 'onPrev') + navigation('next', 'onNext'));
    var root = xml('p:par', null, xml('p:cTn', { id: 1, dur: 'indefinite', restart: 'never', nodeType: 'tmRoot' }, xml('p:childTnLst', null, main)));
    // PowerPoint only writes build entries for text-bearing shapes (never pictures, charts or groups).
    var targets = new Set();
    M.walk(slide.elements || [], function (el) {
      if (el.type === 'shape' && (el.text || el.placeholder) && list.some(function (anim) { return anim.target === el.id; })) targets.add(ctx.ids.get(el.id));
    });
    return xml('p:timing', null, xml('p:tnLst', null, root) + (targets.size ? xml('p:bldLst', null, Array.from(targets, function (targetId) {
      return xml('p:bldP', { spid: targetId, grpId: 0, animBg: true });
    }).join('')) : ''));
  }

  function rels(entries) {
    return HDR + xml('Relationships', { xmlns: 'http://schemas.openxmlformats.org/package/2006/relationships' }, entries.map(function (rel) {
      return xml('Relationship', { Id: rel.id, Type: rel.type.startsWith('http') ? rel.type : R + '/' + rel.type,
        Target: rel.target, TargetMode: rel.external ? 'External' : null });
    }).join(''));
  }
  function relationshipPath(path) {
    var index = path.lastIndexOf('/') + 1;
    return path.slice(0, index) + '_rels/' + path.slice(index) + '.rels';
  }
  var imageExtensions = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/gif': 'gif', 'image/bmp': 'bmp', 'image/tiff': 'tiff',
    'image/x-emf': 'emf', 'image/emf': 'emf', 'image/wmf': 'wmf', 'image/x-wmf': 'wmf', 'audio/wav': 'wav', 'audio/wave': 'wav', 'audio/x-wav': 'wav' };
  function collectRefs(deck) {
    var refs = new Set();
    function collect(value) {
      if (typeof value === 'string' && /^(m:|data:|blob:)/.test(value)) refs.add(value);
      else if (value && typeof value === 'object') Object.values(value).forEach(collect);
    }
    collect(deck);
    return refs;
  }
  async function normalizedImage(blob) {
    var source = URL.createObjectURL(blob);
    try {
      var img = await U.loadImage(source);
      var scale = Math.min(1, 4096 / Math.max(img.naturalWidth, img.naturalHeight));
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      return await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/png'); });
    } catch (error) { return null; }
    finally { URL.revokeObjectURL(source); }
  }
  async function collectFallbacks(deck) {
    var result = new Map(), pending = [];
    if (!SW.render?.toBlob || !SW.render?.slide) return result;
    var layers = new Set(['smartart', 'icon', 'equation']);
    deck.slides.forEach(function (slide) {
      M.walk(slide.elements || [], function (el) {
        if (!layers.has(el.type) && !(el.type === 'image' && el.imageFx && Object.keys(el.imageFx).length)) return;
        var geom = M.geom(deck, slide, el);
        if (!geom.w || !geom.h || el.hidden) return;
        pending.push(async function () {
          var width = Math.min(2048, Math.max(1, Math.ceil(geom.w))), height = Math.min(2048, Math.max(1, Math.ceil(geom.h)));
          var renderDeck = Object.assign({}, deck, { size: { w: width, h: height } });
          var rendered = Object.assign({}, el, { x: 0, y: 0, w: width, h: height, rot: 0, flipH: false, flipV: false, placeholder: null });
          var renderSlide = Object.assign({}, slide, { followMaster: false, background: { type: 'none' }, elements: [rendered] });
          try {
            var blob = await SW.render.toBlob(renderSlide, { deck: renderDeck, scale: 1, type: 'image/png', background: 'transparent' });
            if (blob?.size) result.set(el.id, blob);
          } catch (error) {}
        });
      });
    });
    for (var start = 0; start < pending.length; start += 4) await Promise.all(pending.slice(start, start + 4).map(function (run) { return run(); }));
    return result;
  }

  IO.exportPptx = async function (deck) {
    deck = U.clone(deck || SW.store.deck());
    if (!window.JSZip) throw new Error('The ZIP library could not be loaded.');
    var zip = new window.JSZip(), overrides = new Map(), defaults = new Map([
      ['rels', 'application/vnd.openxmlformats-package.relationships+xml'], ['xml', 'application/xml']
    ]);
    var slides = deck.slides, slideIds = new Map(slides.map(function (slide, i) { return [slide.id, i + 1]; }));
    var masters = deck.masters, layoutIds = new Map(), media = new Map(), fallbackRefs = new Map(), mediaCount = 0, chartCount = 0;
    masters.forEach(function (master) { master.layouts.forEach(function (layout) { layoutIds.set(layout.id, layoutIds.size + 1); }); });
    function part(path, content, extension) {
      zip.file(path, content, { createFolders: false });
      if (extension) overrides.set('/' + path, extension.startsWith('application/') ? extension : MIME.replace(/\.presentation$/, '.' + extension) + '+xml');
    }
    function addContext(container, theme) {
      var context = { deck: deck, container: container, theme: theme, ids: new Map(), nextShape: 2, rels: [], fallbacks: fallbackRefs };
      M.walk(container.elements || [], function (el) { context.ids.set(el.id, context.nextShape++); });
      context.rel = function (type, target, external) {
        var previous = context.rels.find(function (item) { return item.type === type && item.target === target && item.external === external; });
        if (previous) return previous.id;
        var id = 'rId' + (context.rels.length + 1);
        context.rels.push({ id: id, type: type, target: target, external: external });
        return id;
      };
      context.media = function (ref) { return media.get(ref); };
      context.image = function (ref) {
        var item = media.get(ref);
        return item && item.type.startsWith('image/') ? context.rel('image', item.target) : '';
      };
      context.chart = function (chart) {
        var n = ++chartCount;
        part('ppt/charts/chart' + n + '.xml', chartXml(chart), 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml');
        return context.rel('chart', '../charts/chart' + n + '.xml');
      };
      context.hyperlink = function (link) {
        if (!link) return '';
        if (link.url && /^(https?:|mailto:|tel:)/i.test(link.url)) return xml('a:hlinkClick', { 'r:id': context.rel('hyperlink', link.url, true) });
        var index = slideIds.get(link.slide);
        if (index) return xml('a:hlinkClick', { 'r:id': context.rel('slide', '../slides/slide' + index + '.xml'), action: 'ppaction://hlinksldjump' });
        var action = { next: 'nextslide', prev: 'previousslide', first: 'firstslide', last: 'lastslide', end: 'endshow' }[link.action];
        return action ? xml('a:hlinkClick', { 'r:id': '', action: 'ppaction://hlinkshowjump?jump=' + action }) : '';
      };
      return context;
    }
    async function addMedia(ref, blob, name) {
      var ext = imageExtensions[blob.type];
      if (!ext && blob.type.startsWith('image/')) {
        blob = await normalizedImage(blob);
        ext = blob && 'png';
      }
      if (!ext || !blob) return;
      var file = 'asset' + (++mediaCount) + '.' + ext;
      defaults.set(ext, blob.type);
      zip.file('ppt/media/' + file, await blob.arrayBuffer(), { createFolders: false });
      media.set(ref, { type: blob.type, ext: ext, target: '../media/' + file, name: name || file });
    }
    await Promise.all(Array.from(collectRefs(deck), async function (ref) {
      if (ref.startsWith('m:') && !SW.media.get(ref)) return;
      try {
        var blob = await SW.media.toBlob(ref);
        if (blob) await addMedia(ref, blob, SW.media.get(ref)?.name);
      } catch (error) {}
    }));
    var fallbackBlobs = await collectFallbacks(deck);
    await Promise.all(Array.from(fallbackBlobs, async function (entry) {
      var ref = 'fallback:' + entry[0];
      await addMedia(ref, entry[1]);
      if (media.has(ref)) fallbackRefs.set(entry[0], ref);
    }));

    var packageContext = addContext({ elements: [] }, masters[0]?.theme || M.themes.office);
    var masterList = [], slideList = [], notesMasterId, hasNotes = slides.some(function (slide) { return M.textOf(slide.notes).trim(); });
    masters.forEach(function (master, i) {
      var n = i + 1, filename = 'ppt/slideMasters/slideMaster' + n + '.xml';
      var ctx = addContext(master, master.theme || M.themes.office);
      var masterRel = packageContext.rel('slideMaster', 'slideMasters/slideMaster' + n + '.xml');
      masterList.push(xml('p:sldMasterId', { id: 2147483648 + i, 'r:id': masterRel }));
      var layoutList = master.layouts.map(function (layout) {
        var number = layoutIds.get(layout.id);
        var path = 'ppt/slideLayouts/slideLayout' + number + '.xml';
        var layoutCtx = addContext(layout, ctx.theme);
        layoutCtx.rel('slideMaster', '../slideMasters/slideMaster' + n + '.xml');
        part(path, HDR + xml('p:sldLayout', Object.assign({ type: layout.type || 'cust', preserve: true, showMasterSp: layout.showMasterShapes === false ? false : undefined },
          { 'xmlns:a': A, 'xmlns:p': P, 'xmlns:r': R }), cSld(layout, layoutCtx) + MAP_OVERRIDE), 'slideLayout');
        part(relationshipPath(path), rels(layoutCtx.rels));
        return xml('p:sldLayoutId', { id: 2147483648 + masters.length + number, 'r:id': ctx.rel('slideLayout', '../slideLayouts/slideLayout' + number + '.xml') });
      }).join('');
      ctx.rel('theme', '../theme/theme' + n + '.xml');
      var txStyles = ['title', 'body', 'other'].map(function (key) {
        return xml('p:' + key + 'Style', null, (master.textStyles?.[key] || M.defaultTextStyles()[key]).slice(0, 9).map(function (style, j) {
          return paraProps(style, ctx, 'a:lvl' + (j + 1) + 'pPr');
        }).join(''));
      }).join('');
      part(filename, HDR + '<p:sldMaster' + NS + '>' + cSld(master, ctx) + MAP + xml('p:sldLayoutIdLst', null, layoutList) +
        xml('p:txStyles', null, txStyles) + '</p:sldMaster>', 'slideMaster');
      part(relationshipPath(filename), rels(ctx.rels));
      part('ppt/theme/theme' + n + '.xml', themeXml(ctx.theme), 'application/vnd.openxmlformats-officedocument.theme+xml');
    });
    function notesElements(note, master) {
      var slideImage = M.newElement('shape', { id: U.uid('notes'), name: 'Slide Image', x: 72, y: 100, w: 575, h: 323,
        placeholder: { type: 'sldImg', idx: 2 }, fill: { type: 'none' }, line: { type: 'none' } });
      var text = M.newElement('shape', { id: U.uid('notes'), name: 'Notes Placeholder', x: 72, y: 453, w: 575, h: 385,
        placeholder: { type: 'body', idx: 3 }, fill: { type: 'none' }, line: { type: 'none' }, text: note || M.textBodyFromString('') });
      if (!master) { delete slideImage.text; delete slideImage.x; delete text.x; }
      return [slideImage, text];
    }
    if (hasNotes) {
      notesMasterId = packageContext.rel('notesMaster', 'notesMasters/notesMaster1.xml');
      var notesMaster = { elements: notesElements(null, true) }, notesCtx = addContext(notesMaster, M.themes.office);
      notesCtx.rel('theme', '../theme/theme1.xml');
      part('ppt/notesMasters/notesMaster1.xml', HDR + '<p:notesMaster' + NS + '>' + cSld(notesMaster, notesCtx) + MAP +
        xml('p:notesStyle', null, paraProps({ sz: 12, font: '+mn', color: { scheme: 'tx1' } }, notesCtx, 'a:lvl1pPr')) + '</p:notesMaster>', 'notesMaster');
      part('ppt/notesMasters/_rels/notesMaster1.xml.rels', rels(notesCtx.rels));
    }
    slides.forEach(function (slide, i) {
      var n = i + 1, filename = 'ppt/slides/slide' + n + '.xml', ctx = addContext(slide, M.themeOf(deck, slide));
      ctx.rel('slideLayout', '../slideLayouts/slideLayout' + (layoutIds.get(slide.layoutId) || 1) + '.xml');
      var slideRel = packageContext.rel('slide', 'slides/slide' + n + '.xml');
      slideList.push(xml('p:sldId', { id: 255 + n, 'r:id': slideRel }));
      if (M.textOf(slide.notes).trim()) {
        ctx.rel('notesSlide', '../notesSlides/notesSlide' + n + '.xml');
        var notes = { elements: notesElements(slide.notes, false), layoutId: slide.layoutId };
        var notesContext = addContext(notes, ctx.theme);
        notesContext.rel('notesMaster', '../notesMasters/notesMaster1.xml');
        notesContext.rel('slide', '../slides/slide' + n + '.xml');
        var file = 'ppt/notesSlides/notesSlide' + n + '.xml';
        part(file, HDR + '<p:notes' + NS + '>' + cSld(notes, notesContext) + MAP_OVERRIDE + '</p:notes>', 'notesSlide');
        part(relationshipPath(file), rels(notesContext.rels));
      }
      part(filename, HDR + '<p:sld' + NS + attrs({ show: slide.hidden ? false : undefined, showMasterSp: slide.followMaster === false ? false : undefined,
        'xmlns:p14': 'http://schemas.microsoft.com/office/powerpoint/2010/main', 'xmlns:mc': 'http://schemas.openxmlformats.org/markup-compatibility/2006', 'mc:Ignorable': 'p14' }) + '>' +
        cSld(slide, ctx) + MAP_OVERRIDE + transitionXml(slide.transition, ctx) + timingXml(slide, ctx) + '</p:sld>', 'slide');
      part(relationshipPath(filename), rels(ctx.rels));
    });
    packageContext.rel('presProps', 'presProps.xml');
    packageContext.rel('viewProps', 'viewProps.xml');
    packageContext.rel('tableStyles', 'tableStyles.xml');
    var shows = (deck.customShows || []).map(function (show, i) {
      var entries = show.slideIds.filter(function (id) { return slideIds.has(id); });
      return entries.length ? xml('p:custShow', { name: show.name, id: i + 1 }, xml('p:sldLst', null, entries.map(function (id) {
        var entry = packageContext.rels.find(function (rel) { return rel.target === 'slides/slide' + slideIds.get(id) + '.xml'; });
        return xml('p:sld', { 'r:id': entry.id });
      }).join(''))) : '';
    }).join('');
    var size = deck.size;
    part('ppt/presentation.xml', HDR + '<p:presentation' + NS + '>' + xml('p:sldMasterIdLst', null, masterList.join('')) +
      (notesMasterId ? xml('p:notesMasterIdLst', null, xml('p:notesMasterId', { 'r:id': notesMasterId })) : '') +
      xml('p:sldIdLst', null, slideList.join('')) + xml('p:sldSz', { cx: clip(emu(size.w), 914400, 51206400), cy: clip(emu(size.h), 914400, 51206400) }) +
      '<p:notesSz cx="6858000" cy="9144000"/>' + (shows ? xml('p:custShowLst', null, shows) : '') +
      '<p:defaultTextStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr></p:defaultTextStyle></p:presentation>', 'presentation.main');
    part('ppt/_rels/presentation.xml.rels', rels(packageContext.rels));
    var config = deck.showSettings || {};
    var showType = config.type === 'kiosk' ? '<p:kiosk/>' : config.type === 'individual' ? '<p:browse/>' : '<p:present/>';
    var showScope = config.slideRange ? xml('p:sldRg', { st: config.slideRange.from, end: config.slideRange.to }) : '<p:sldAll/>';
    var showIndex = (deck.customShows || []).findIndex(function (show) { return show.id === config.customShow; });
    if (showIndex >= 0) showScope = xml('p:custShow', { id: showIndex + 1 });
    part('ppt/presProps.xml', HDR + '<p:presentationPr' + NS + '>' + xml('p:showPr', { loop: !!config.loop, showNarration: !config.showWithoutNarration,
      showAnimation: !config.showWithoutAnimation, useTimings: config.advance === 'timings' && config.useTimings !== false }, showType + showScope +
      (config.penColor ? xml('p:penClr', null, color(config.penColor)) : '')) + '</p:presentationPr>', 'presProps');
    part('ppt/viewProps.xml', HDR + '<p:viewPr' + NS + '/>', 'viewProps');
    part('ppt/tableStyles.xml', HDR + xml('a:tblStyleLst', { 'xmlns:a': A, def: TABLE_STYLE }), 'application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml');
    var meta = deck.meta || {}, dc = 'http://purl.org/dc/elements/1.1/';
    function timestamp(value) { var d = new Date(value || Date.now()); return Number.isNaN(+d) ? new Date().toISOString() : d.toISOString(); }
    part('docProps/core.xml', HDR + xml('cp:coreProperties', { 'xmlns:cp': 'http://schemas.openxmlformats.org/package/2006/metadata/core-properties',
      'xmlns:dc': dc, 'xmlns:dcterms': 'http://purl.org/dc/terms/', 'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance' },
      xml('dc:title', null, esc(meta.title)) + xml('dc:subject', null, esc(meta.subject)) + xml('dc:creator', null, esc(meta.author)) +
      xml('cp:keywords', null, esc(meta.keywords)) + xml('dcterms:created', { 'xsi:type': 'dcterms:W3CDTF' }, timestamp(meta.created)) +
      xml('dcterms:modified', { 'xsi:type': 'dcterms:W3CDTF' }, timestamp(meta.modified))),
      'application/vnd.openxmlformats-package.core-properties+xml');
    part('docProps/app.xml', HDR + xml('Properties', { xmlns: 'http://schemas.openxmlformats.org/officeDocument/2006/extended-properties' },
      '<Application>Slidewise</Application>' + xml('Slides', null, slides.length) + xml('Notes', null, slides.filter(function (slide) { return M.textOf(slide.notes).trim(); }).length) +
      xml('HiddenSlides', null, slides.filter(function (slide) { return slide.hidden; }).length)), 'application/vnd.openxmlformats-officedocument.extended-properties+xml');
    part('_rels/.rels', rels([
      { id: 'rId1', type: 'officeDocument', target: 'ppt/presentation.xml' },
      { id: 'rId2', type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', target: 'docProps/core.xml' },
      { id: 'rId3', type: 'extended-properties', target: 'docProps/app.xml' }
    ]));
    part('[Content_Types].xml', HDR + xml('Types', { xmlns: 'http://schemas.openxmlformats.org/package/2006/content-types' },
      Array.from(defaults, function (entry) { return xml('Default', { Extension: entry[0], ContentType: entry[1] }); }).join('') +
      Array.from(overrides, function (entry) { return xml('Override', { PartName: entry[0], ContentType: entry[1] }); }).join('')));
    return zip.generateAsync({ type: 'blob', mimeType: MIME, compression: 'DEFLATE' });
  };
})();
