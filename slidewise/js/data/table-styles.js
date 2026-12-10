/* js/data/table-styles.js — OWNER: M agent. Built-in table styles catalog (PowerPoint's 70+ styles, derived by formula).
   Classic script (no modules). Attach to window.SW. See /SPEC.md.

   API
     SW.tableStyles.list([group])        -> [{id, key, name, group, guid, accent}]   (catalog order = PowerPoint gallery order)
     SW.tableStyles.groups()             -> [{name, items:[style]}]                    ('Best Match for Document' first)
     SW.tableStyles.get(idOrKeyOrGuid)   -> style def | null
     SW.tableStyles.DEFAULT              -> id of "Medium Style 2 - Accent 1"
     SW.tableStyles.resolveCellStyle(styleId, flags, r, c, nRows, nCols, theme)
         -> {fill:css|null, textColor:css, bold:bool, borders:{l,r,t,b: {w:pt,color:css,dash}|null}}
     SW.tableStyles.resolveCellRaw(...)  -> same but with colour VALUES (scheme objects) instead of css strings (used by the exporter).
     SW.tableStyles.thumb(styleId, {w,h,theme,flags}) -> HTMLElement (svg) mini preview for galleries
   Style ids ARE the OOXML tableStyleId GUIDs ('{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}' = Medium Style 2 - Accent 1), so
   element.table.style can be written to / read from a PPTX unchanged. `key` is a readable slug ('medium2-accent1'). */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;

  var GUIDS = {
    'nostyle-nogrid': '{2D5ABB26-0587-4C30-8999-92F81FD0307C}', 'nostyle-grid': '{5940675A-B579-460E-94D1-54222C63F5DA}',
    'light1': '{9D7B26C5-4107-4FEC-AEDC-1716B250A1EF}', 'light1-accent1': '{3B4B98B0-60AC-42C2-AFA5-B58CD77FA1E5}', 'light1-accent2': '{0E3FDE45-AF77-4B5C-9715-49D594BDF05E}',
    'light1-accent3': '{C083E6E3-FA7D-4D7B-A595-EF9225AFEA82}', 'light1-accent4': '{D27102A9-8310-4765-A935-A1911B00CA55}', 'light1-accent5': '{5FD0F851-EC5A-4D38-B0AD-8093EC10F338}', 'light1-accent6': '{68D230F3-CF80-4859-8CE7-A43EE81993B5}',
    'light2': '{7E9639D4-E3E2-4D34-9284-5A2195B3D0D7}', 'light2-accent1': '{69012ECD-51FC-41F1-AA8D-1B2483CD663E}', 'light2-accent2': '{72833802-FEF1-4C79-8D5D-14CF1EAF98D9}',
    'light2-accent3': '{F2DE63D5-997A-4646-A377-4702673A728D}', 'light2-accent4': '{17292A2E-F333-43FB-9621-5CBBE7FDCDCB}', 'light2-accent5': '{5A111915-BE36-4E01-A7E5-04B1672EAD32}', 'light2-accent6': '{912C8C85-51F0-491E-9774-3900AFEF0FD7}',
    'light3': '{616DA210-FB5B-4158-B5E0-FEB733F419BA}', 'light3-accent1': '{BC89EF96-8CEA-46FF-86C4-4CE0E7609802}', 'light3-accent2': '{5DA37D80-6434-44D0-A028-1B22A696006F}',
    'light3-accent3': '{8799B23B-EC83-4686-B30A-512413B5E67A}', 'light3-accent4': '{ED083AE6-46FA-4A59-8FB0-9F97EB10719F}', 'light3-accent5': '{BDBED569-4797-4DF1-A0F4-6AAB3CD982D8}', 'light3-accent6': '{E8B1032C-EA38-4F05-BA0D-38AFFFC7BED3}',
    'medium1': '{793D81CF-94F2-401A-BA57-92F5A7B2D0C5}', 'medium1-accent1': '{B301B821-A1FF-4177-AEE7-76D212191A09}', 'medium1-accent2': '{9DCAF9ED-07DC-4A11-8D7F-57B35C25682E}',
    'medium1-accent3': '{1FECB4D8-DB02-4DC6-A0A2-4F2EBAE1DC90}', 'medium1-accent4': '{1E171933-4619-4E11-9A3F-F7608DF75F80}', 'medium1-accent5': '{FABFCF23-3B69-468F-B69F-88F6DE6A72F2}', 'medium1-accent6': '{10A1B5D5-9B99-4C35-A422-299274C87663}',
    'medium2': '{073A0DAA-6AF3-43AB-8588-CEC1D06C72B9}', 'medium2-accent1': '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}', 'medium2-accent2': '{21E4AEA4-8DFA-4A89-87EB-49C32662AFE0}',
    'medium2-accent3': '{F5AB1C69-6EDB-4FF4-983F-18BD219EF322}', 'medium2-accent4': '{00A15C55-8517-42AA-B614-E9B94910E393}', 'medium2-accent5': '{7DF18680-E054-41AD-8BC1-D1AEF772440D}', 'medium2-accent6': '{93296810-A885-4BE3-A3E7-6D5BEEA58F35}',
    'medium3': '{8EC20E35-A176-4012-BC5E-935CFFF8708E}', 'medium3-accent1': '{6E25E649-3F16-4E02-A733-19D2CDBF48F0}', 'medium3-accent2': '{85BE263C-DBD7-4A20-BB59-AAB30ACAA65A}',
    'medium3-accent3': '{EB344D84-9AFB-497E-A393-DC336BA19D2E}', 'medium3-accent4': '{EB9631B5-78F2-41C9-869B-9F39066F8104}', 'medium3-accent5': '{74C1A8A3-306A-4EB7-A6B1-4F7E0EB9C5D6}', 'medium3-accent6': '{2A488322-F2BA-4B5B-9748-0D474271808F}',
    'medium4': '{D7AC3CCA-C797-4891-BE02-D94E43425B78}', 'medium4-accent1': '{69CF1AB2-1976-4502-BF36-3FF5EA218861}', 'medium4-accent2': '{8A107856-5554-42FB-B03E-39F5DBC370BA}',
    'medium4-accent3': '{0505E3EF-67EA-436B-97B2-0124C06EBD24}', 'medium4-accent4': '{C4B1156A-380E-4F78-BDF5-A606A8083BF9}', 'medium4-accent5': '{22838BEF-8BB2-4498-84A7-C5851F593DF1}', 'medium4-accent6': '{16D9F66E-5EB9-4882-86FB-DCBF35E3C3E4}',
    'dark1': '{E8034E78-7F5D-4C2E-B375-FC64B27BC917}', 'dark1-accent1': '{125E5076-3810-47DD-B79F-674D7AD40C01}', 'dark1-accent2': '{37CE84F3-28C3-443E-9E96-99CF82512B78}',
    'dark1-accent3': '{D03447BB-5D67-496B-8E87-E561075AD55C}', 'dark1-accent4': '{E929F9F4-4A8F-4326-A1B4-22849713DDAB}', 'dark1-accent5': '{8FD4443E-F989-4FC4-A0C8-D5A2AF1F390B}', 'dark1-accent6': '{AF606853-7671-496A-8E4F-DF71F8EC918B}',
    'dark2': '{5202B0CA-FC54-4496-8BCA-5EF66A818D29}', 'dark2-accent1': '{0660B408-B3CF-4A94-85FC-2B1E0A45F4A2}', 'dark2-accent3': '{91EBBBCC-DAD2-459C-BE2E-F6DE35CF9A28}', 'dark2-accent5': '{46F890A9-2807-4EBB-B81D-B2AA78EC7F39}',
    'themed1-accent1': '{3C2FFA5D-87B4-456A-9821-1D502468CF0F}', 'themed1-accent2': '{284E427A-3D55-4303-BF80-6455036E1DE7}', 'themed1-accent3': '{69C7853C-536D-4A76-A0AE-DD22124D55A5}',
    'themed1-accent4': '{775DCB02-9BB8-47FD-8907-85C794F793BA}', 'themed1-accent5': '{35758FB7-9AC5-4552-8A53-C91805E547FA}', 'themed1-accent6': '{08FB837D-C827-4EFA-A057-4D05807E0F7C}',
    'themed2-accent1': '{D113A9D2-9D6B-4929-AA2D-F23B5EE8CBE7}', 'themed2-accent2': '{18603FDC-E32A-4AB5-989C-0864C3EAD2B8}', 'themed2-accent3': '{306799F8-075E-4A3A-A7F6-7FBC6576F1A4}',
    'themed2-accent4': '{E269D01E-BC32-4049-B463-5C60D7B0CCD2}', 'themed2-accent5': '{327F97BB-C833-4FB7-BDE5-3F7075034690}', 'themed2-accent6': '{638B1855-1B75-4FBE-930C-398BA8C253C6}'
  };

  var list = [], byId = {}, byKey = {}, byGuid = {};
  var DK1 = { scheme: 'dk1' }, LT1 = { scheme: 'lt1' };
  function tint(c, t) { return Object.assign({}, c, { tint: t }); }
  function shade(c, t) { return Object.assign({}, c, { shade: t }); }
  function alpha(c, a) { return Object.assign({}, c, { alpha: a }); }
  function B(w, c) { return { w: w, color: c }; }
  function all(w, c) { return { l: B(w, c), r: B(w, c), t: B(w, c), b: B(w, c), h: B(w, c), v: B(w, c) }; }

  /* part = {fill, color, b, borders:{l,r,t,b,h,v}}  ; parts: whole, band1H, band1V, firstRow, lastRow, firstCol, lastCol */
  function mk(key, name, group, accent, parts) {
    var guid = GUIDS[key] || null;
    var def = { id: guid || ('sw:' + key), key: key, name: name, group: group, guid: guid, accent: accent, parts: parts };
    list.push(def); byId[def.id] = def; byKey[key] = def; if (guid && !byGuid[guid.toUpperCase()]) byGuid[guid.toUpperCase()] = def;
    return def;
  }
  function accName(n) { return n ? ' - Accent ' + n : ''; }
  function baseOf(n) { return n ? { scheme: 'accent' + n } : DK1; }
  function sfx(n) { return n ? '-accent' + n : ''; }

  /* ---- builders ---- */
  function light1(n) {
    var b = baseOf(n);
    return mk('light1' + sfx(n), 'Light Style 1' + accName(n), 'Light', n, {
      whole: { color: DK1, borders: { t: B(1, b), b: B(1, b) } },
      band1H: { fill: alpha(b, 0.2) }, band1V: { fill: alpha(b, 0.2) },
      firstRow: { b: true, borders: { b: B(1, b) } }, lastRow: { b: true, borders: { t: B(1, b) } }, firstCol: { b: true }, lastCol: { b: true }
    });
  }
  function light2(n) {
    var b = baseOf(n);
    return mk('light2' + sfx(n), 'Light Style 2' + accName(n), 'Light', n, {
      whole: { color: DK1, borders: { l: B(1, b), r: B(1, b), t: B(1, b), b: B(1, b) } },
      band1H: { borders: { t: B(1, b), b: B(1, b) } }, band1V: { borders: { l: B(1, b), r: B(1, b) } },
      firstRow: { fill: b, color: LT1, b: true }, lastRow: { b: true, borders: { t: B(2, b) } }, firstCol: { b: true }, lastCol: { b: true }
    });
  }
  function light3(n) {
    var b = baseOf(n);
    return mk('light3' + sfx(n), 'Light Style 3' + accName(n), 'Light', n, {
      whole: { color: DK1, borders: all(1, b) },
      band1H: { fill: alpha(b, 0.2) }, band1V: { fill: alpha(b, 0.2) },
      firstRow: { b: true, color: b, borders: { b: B(2, b) } }, lastRow: { b: true, borders: { t: B(2, b) } }, firstCol: { b: true }, lastCol: { b: true }
    });
  }
  function medium1(n) {
    var b = baseOf(n);
    return mk('medium1' + sfx(n), 'Medium Style 1' + accName(n), 'Medium', n, {
      whole: { fill: LT1, color: DK1, borders: { l: B(1, b), r: B(1, b), t: B(1, b), b: B(1, b), h: B(1, b) } },
      band1H: { fill: tint(b, 0.2) }, band1V: { fill: tint(b, 0.2) },
      firstRow: { fill: b, color: LT1, b: true }, lastRow: { b: true, fill: LT1, borders: { t: B(2, b) } }, firstCol: { b: true }, lastCol: { b: true }
    });
  }
  function medium2(n) {
    var b = baseOf(n);
    return mk('medium2' + sfx(n), 'Medium Style 2' + accName(n), 'Medium', n, {
      whole: { fill: tint(b, 0.2), color: DK1, borders: all(1, LT1) },
      band1H: { fill: tint(b, 0.4) }, band1V: { fill: tint(b, 0.4) },
      firstRow: { fill: b, color: LT1, b: true, borders: { b: B(3, LT1) } },
      lastRow: { fill: b, color: LT1, b: true, borders: { t: B(3, LT1) } },
      firstCol: { fill: b, color: LT1, b: true }, lastCol: { fill: b, color: LT1, b: true }
    });
  }
  function medium3(n) {
    var b = baseOf(n);
    return mk('medium3' + sfx(n), 'Medium Style 3' + accName(n), 'Medium', n, {
      whole: { fill: LT1, color: DK1, borders: { l: B(1, DK1), r: B(1, DK1), t: B(1, DK1), b: B(1, DK1), h: B(1, DK1) } },
      band1H: { fill: tint(DK1, 0.2) }, band1V: { fill: tint(DK1, 0.2) },
      firstRow: { fill: b, color: LT1, b: true, borders: { b: B(3, DK1) } },
      lastRow: { fill: LT1, b: true, borders: { t: B(3, DK1) } },
      firstCol: { fill: b, color: LT1, b: true }, lastCol: { fill: b, color: LT1, b: true }
    });
  }
  function medium4(n) {
    var b = baseOf(n);
    return mk('medium4' + sfx(n), 'Medium Style 4' + accName(n), 'Medium', n, {
      whole: { fill: tint(b, 0.2), color: DK1, borders: all(1, b) },
      band1H: { fill: tint(b, 0.4) }, band1V: { fill: tint(b, 0.4) },
      firstRow: { b: true, borders: { b: B(3, b) } }, lastRow: { b: true, borders: { t: B(3, b) } }, firstCol: { b: true }, lastCol: { b: true }
    });
  }
  function dark1(n) {
    var b = baseOf(n), neutral = !n;
    return mk('dark1' + sfx(n), 'Dark Style 1' + accName(n), 'Dark', n, {
      whole: { fill: neutral ? tint(DK1, 0.8) : shade(b, 0.3), color: LT1 },
      band1H: { fill: neutral ? tint(DK1, 0.6) : shade(b, 0.45) }, band1V: { fill: neutral ? tint(DK1, 0.6) : shade(b, 0.45) },
      firstRow: { fill: DK1, color: LT1, b: true, borders: { b: B(3, LT1) } },
      lastRow: { fill: neutral ? tint(DK1, 0.5) : shade(b, 0.65), color: LT1, b: true, borders: { t: B(3, LT1) } },
      firstCol: { fill: neutral ? tint(DK1, 0.5) : shade(b, 0.65), color: LT1, b: true }, lastCol: { fill: neutral ? tint(DK1, 0.5) : shade(b, 0.65), color: LT1, b: true }
    });
  }
  function dark2(n) {      // n = 0 neutral, or 1/3/5 (pair n, n+1)
    var b = baseOf(n), h = n ? { scheme: 'accent' + (n + 1) } : DK1;
    var key = 'dark2' + sfx(n);
    return mk(key, 'Dark Style 2' + (n ? ' - Accent ' + n + '/Accent ' + (n + 1) : ''), 'Dark', n, {
      whole: { fill: tint(b, 0.2), color: DK1 },
      band1H: { fill: tint(b, 0.4) }, band1V: { fill: tint(b, 0.4) },
      firstRow: { fill: h, color: LT1, b: true, borders: { b: B(3, LT1) } },
      lastRow: { fill: h, color: LT1, b: true, borders: { t: B(3, LT1) } },
      firstCol: { fill: h, color: LT1, b: true }, lastCol: { fill: h, color: LT1, b: true }
    });
  }
  function themed1(n) {
    var b = baseOf(n);
    return mk('themed1' + sfx(n), 'Themed Style 1' + accName(n), 'Themed', n, {
      whole: { color: DK1, borders: all(1, b) },
      band1H: { fill: tint(b, 0.2) }, band1V: { fill: tint(b, 0.2) },
      firstRow: { fill: b, color: LT1, b: true }, lastRow: { b: true, borders: { t: B(2, b) } }, firstCol: { b: true }, lastCol: { b: true }
    });
  }
  function themed2(n) {
    var b = baseOf(n);
    return mk('themed2' + sfx(n), 'Themed Style 2' + accName(n), 'Themed', n, {
      whole: { color: DK1, borders: { l: B(1, b), r: B(1, b), t: B(1, b), b: B(1, b) } },
      band1H: { fill: alpha(b, 0.15) }, band1V: { fill: alpha(b, 0.15) },
      firstRow: { fill: b, color: LT1, b: true, borders: { b: B(2, b) } }, lastRow: { b: true, borders: { t: B(2, b) } }, firstCol: { b: true }, lastCol: { b: true }
    });
  }

  /* ---- catalog (Best Match first, then PowerPoint's gallery order: Light, Medium, Dark; No Style first) ---- */
  mk('nostyle-nogrid', 'No Style, No Grid', 'Light', 0, { whole: { color: DK1 } });
  mk('nostyle-grid', 'No Style, Table Grid', 'Light', 0, { whole: { color: DK1, borders: all(1, DK1) } });
  var i;
  [light1, light2, light3, medium1, medium2, medium3, medium4].forEach(function (fn) { for (i = 0; i <= 6; i++) fn(i); });
  dark1(0); for (i = 1; i <= 6; i++) dark1(i);
  dark2(0); dark2(1); dark2(3); dark2(5);
  for (i = 1; i <= 6; i++) themed1(i);
  for (i = 1; i <= 6; i++) themed2(i);

  var DEFAULT = byKey['medium2-accent1'].id;

  function get(id) {
    if (!id) return null;
    return byId[id] || byKey[id] || byGuid[String(id).toUpperCase()] || null;
  }

  /* ---- resolution ---- */
  var ORDER = ['whole', 'band1H', 'band1V', 'lastCol', 'firstCol', 'lastRow', 'firstRow'];
  function edgeFrom(part, side, r, c, nR, nC, isWhole) {
    var bd = part.borders; if (!bd) return undefined;
    var v;
    if (side === 'l') { v = (isWhole ? (c === 0 ? bd.l : bd.v) : (bd.l !== undefined ? bd.l : (c > 0 ? bd.v : undefined))); }
    else if (side === 'r') { v = (isWhole ? (c === nC - 1 ? bd.r : bd.v) : (bd.r !== undefined ? bd.r : (c < nC - 1 ? bd.v : undefined))); }
    else if (side === 't') { v = (isWhole ? (r === 0 ? bd.t : bd.h) : (bd.t !== undefined ? bd.t : (r > 0 ? bd.h : undefined))); }
    else { v = (isWhole ? (r === nR - 1 ? bd.b : bd.h) : (bd.b !== undefined ? bd.b : (r < nR - 1 ? bd.h : undefined))); }
    return v;
  }
  function resolveRaw(styleId, flags, r, c, nR, nC) {
    var def = get(styleId) || byId[DEFAULT];
    flags = flags || {};
    var P = def.parts, out = { fill: null, textColor: DK1, bold: false, borders: { l: null, r: null, t: null, b: null } };
    var isFirstRow = !!flags.firstRow && r === 0, isLastRow = !!flags.lastRow && r === nR - 1;
    var isFirstCol = !!flags.firstCol && c === 0, isLastCol = !!flags.lastCol && c === nC - 1;
    // banding: counts from the first body row/col
    var r0 = flags.firstRow ? 1 : 0, c0 = flags.firstCol ? 1 : 0;
    var inBodyRow = !isFirstRow && !isLastRow, inBodyCol = !isFirstCol && !isLastCol;
    var band1H = !!flags.bandRow && inBodyRow && ((r - r0) % 2 === 0);
    var band1V = !!flags.bandCol && inBodyCol && ((c - c0) % 2 === 0);
    ORDER.forEach(function (k) {
      var on = k === 'whole' || (k === 'band1H' && band1H) || (k === 'band1V' && band1V) || (k === 'firstRow' && isFirstRow) ||
        (k === 'lastRow' && isLastRow) || (k === 'firstCol' && isFirstCol) || (k === 'lastCol' && isLastCol);
      var p = P[k]; if (!on || !p) return;
      if (p.fill) out.fill = p.fill;
      if (p.color) out.textColor = p.color;
      if (p.b) out.bold = true;
      ['l', 'r', 't', 'b'].forEach(function (s) {
        var e = edgeFrom(p, s, r, c, nR, nC, k === 'whole');
        if (e !== undefined) out.borders[s] = e;
      });
    });
    return out;
  }
  function resolveCss(styleId, flags, r, c, nR, nC, theme) {
    var o = resolveRaw(styleId, flags, r, c, nR, nC);
    function css(col) { return SW.color.css(col, theme); }
    var res = { fill: o.fill ? css(o.fill) : null, textColor: css(o.textColor), bold: o.bold, borders: {} };
    ['l', 'r', 't', 'b'].forEach(function (s) { var e = o.borders[s]; res.borders[s] = e ? { w: e.w, color: css(e.color), dash: 'solid' } : null; });
    return res;
  }

  /* mini preview (svg element) for galleries */
  function thumb(styleId, opts) {
    opts = opts || {};
    var W = opts.w || 56, H = opts.h || 42, nR = opts.rows || 4, nC = opts.cols || 4, theme = opts.theme || (SW.model && SW.model.currentTheme && SW.model.currentTheme());
    var flags = opts.flags || { firstRow: true, bandRow: true };
    var cw = (W - 4) / nC, ch = (H - 4) / nR, parts = [];
    parts.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#fff"/>');
    var lines = [];
    for (var r = 0; r < nR; r++) for (var c = 0; c < nC; c++) {
      var st = resolveCss(styleId, flags, r, c, nR, nC, theme), x = 2 + c * cw, y = 2 + r * ch;
      if (st.fill) parts.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (cw + 0.4).toFixed(1) + '" height="' + (ch + 0.4).toFixed(1) + '" fill="' + st.fill + '"/>');
      // text stub
      parts.push('<rect x="' + (x + 2).toFixed(1) + '" y="' + (y + ch / 2 - 1).toFixed(1) + '" width="' + (cw - 5).toFixed(1) + '" height="2" fill="' + st.textColor + '" opacity="' + (st.bold ? 0.9 : 0.55) + '"/>');
      var bw = function (e) { return Math.max(0.6, Math.min(2.2, e.w * 0.8)); };
      if (st.borders.t) lines.push('<line x1="' + x + '" y1="' + y + '" x2="' + (x + cw) + '" y2="' + y + '" stroke="' + st.borders.t.color + '" stroke-width="' + bw(st.borders.t) + '"/>');
      if (st.borders.b) lines.push('<line x1="' + x + '" y1="' + (y + ch) + '" x2="' + (x + cw) + '" y2="' + (y + ch) + '" stroke="' + st.borders.b.color + '" stroke-width="' + bw(st.borders.b) + '"/>');
      if (st.borders.l) lines.push('<line x1="' + x + '" y1="' + y + '" x2="' + x + '" y2="' + (y + ch) + '" stroke="' + st.borders.l.color + '" stroke-width="' + bw(st.borders.l) + '"/>');
      if (st.borders.r) lines.push('<line x1="' + (x + cw) + '" y1="' + y + '" x2="' + (x + cw) + '" y2="' + (y + ch) + '" stroke="' + st.borders.r.color + '" stroke-width="' + bw(st.borders.r) + '"/>');
    }
    var wrap = document.createElement('div');
    wrap.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="display:block">' + parts.join('') + lines.join('') + '</svg>';
    return wrap.firstChild;
  }

  SW.tableStyles = {
    DEFAULT: DEFAULT,
    list: function (group) { return list.filter(function (s) { return !group || s.group === group; }).map(function (s) { return { id: s.id, key: s.key, name: s.name, group: s.group, guid: s.guid, accent: s.accent }; }); },
    groups: function () {
      var out = [{ name: 'Best Match for Document', items: [byId[DEFAULT]] }];
      ['Light', 'Medium', 'Dark', 'Themed'].forEach(function (g) { out.push({ name: g, items: list.filter(function (s) { return s.group === g; }) }); });
      return out;
    },
    get: get,
    nameOf: function (id) { var d = get(id); return d ? d.name : 'Custom'; },
    resolveCellStyle: resolveCss,
    resolveCellRaw: resolveRaw,
    thumb: thumb
  };
})();
