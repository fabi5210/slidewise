/* js/ui/design-tab.js — OWNER: D agent. Themes, variants, colour/font schemes, backgrounds, layouts, Design ribbon tab.
   Public (adds to SW.design): applyTheme(id|Theme, {variant, slides:[ids]}), applyLayout(slideIds, layoutId), resetSlide(ids),
     setColors(schemeId|colors), setFonts(schemeId|{major,minor}), setBgStyle(n), setBackground(fill), applyBackgroundToAll(), resetBackground(),
     themeSwatch(defId, variant, w) -> svg string */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el, M = SW.model;
  var D = SW.design = SW.design || {};
  function st() { return SW.store.state; }
  function deck() { return st().deck; }
  var FOOT = { dt: 1, ftr: 1, sldNum: 1 };

  /* master that governs what is on screen */
  function curMaster(d) {
    d = d || deck();
    var c = SW.store.container();
    if (c && c.layouts) return c;
    if (c && c.masterId) return M.findMaster(d, c.masterId) || d.masters[0];
    return c ? M.masterOfSlide(d, c) : d.masters[0];
  }
  D.currentMaster = curMaster;
  function matchLayout(master, old) {
    return master.layouts.filter(function (l) { return l.type === old.type && l.name === old.name; })[0] ||
      master.layouts.filter(function (l) { return l.name === old.name; })[0] ||
      (old.type && old.type !== 'cust' ? master.layouts.filter(function (l) { return l.type === old.type; })[0] : null) || null;
  }

  /* ---------------- themes ---------------- */
  D.applyTheme = function (theme, o) {
    o = o || {};
    var id = typeof theme === 'string' ? theme : theme && (theme.themeId || theme.id);
    var def = D.themeDef(id);
    if (!def) {   // a bare Theme object (or registry id): swap colours and fonts
      var t = typeof theme === 'object' ? theme : M.themes[theme];
      if (!t) return false;
      SW.store.mutate('Apply Theme', function (d) { d.masters.forEach(function (m) { m.theme = U.clone(t); }); });
      return true;
    }
    var subset = o.slides && o.slides.length && o.slides.length < deck().slides.length ? o.slides : null;
    SW.store.mutate('Apply Theme', function (d) {
      var base = curMaster(d), fresh = D.buildMaster(def, d.size, { variant: o.variant || 0 });
      if (subset) {
        var map = {};
        subset.forEach(function (sid) {
          var s = M.findSlide(d, sid); if (!s) return;
          var old = M.layoutOfSlide(d, s) || {};
          if (!map[old.id]) map[old.id] = (matchLayout(fresh, old) || fresh.layouts[1]).id;
          s.layoutId = map[old.id];
        });
        d.masters.push(fresh);
      } else {
        var oldLayouts = [];
        d.masters.forEach(function (m) { m.layouts.forEach(function (l) { oldLayouts.push({ l: l, master: m }); }); });
        var used = {}, remap = {};
        fresh.id = base.id;
        fresh.layouts.forEach(function (l) { l.masterId = fresh.id; });
        oldLayouts.sort(function (a, b) { return (b.master === base) - (a.master === base); }).forEach(function (x) {
          var hit = matchLayout(fresh, x.l);
          if (hit && !used[hit.id]) { used[x.l.id] = 1; hit.id = x.l.id; used[hit.id] = 1; }
          else if (hit) remap[x.l.id] = hit.id;
          else { var keep = U.clone(x.l); keep.masterId = fresh.id; fresh.layouts.push(keep); }
        });
        d.slides.forEach(function (s) { if (remap[s.layoutId]) s.layoutId = remap[s.layoutId]; });
        d.masters = [fresh];
      }
      cleanSelection();
    });
    return true;
  };
  function cleanSelection() {
    var d = deck(), e = st().editing;
    if (e.kind === 'master' && !M.findMaster(d, e.id)) st().editing = { kind: 'master', id: d.masters[0].id };
    if (e.kind === 'layout' && !M.findLayout(d, e.id)) st().editing = { kind: 'master', id: d.masters[0].id };
  }

  /* ---------------- layouts ---------------- */
  function family(t) { return t === 'title' || t === 'ctrTitle' ? 'title' : FOOT[t] ? t : 'content'; }
  function isEmpty(e) { return e.type === 'shape' && !(e.text && M.textOf(e.text).trim()); }
  function emptyPh(le) { return { id: U.uid('e'), type: 'shape', name: le.name, prst: 'rect', placeholder: { type: le.placeholder.type, idx: le.placeholder.idx }, text: { paras: [{ runs: [] }] } }; }
  D.applyLayout = function (ids, layoutId) {
    ids = [].concat(ids || []).filter(Boolean);
    if (!ids.length) ids = [st().currentSlideId];
    SW.store.mutate('Change Layout', function (d) {
      var f = M.findLayout(d, layoutId); if (!f) return;
      ids.forEach(function (id) {
        var s = M.findSlide(d, id); if (!s) return;
        var slots = f.layout.elements.filter(function (e) { return e.placeholder && !FOOT[e.placeholder.type]; });
        var taken = [], out = [];
        // filled placeholders claim slots first so that content survives
        var phs = s.elements.filter(function (e) { return e.placeholder && !FOOT[e.placeholder.type]; });
        phs.sort(function (a, b) { return isEmpty(a) - isEmpty(b); });
        var assigned = {};
        phs.forEach(function (e) {
          var fam = family(e.placeholder.type);
          var slot = slots.filter(function (x) { return taken.indexOf(x) < 0 && family(x.placeholder.type) === fam && x.placeholder.idx === e.placeholder.idx; })[0] ||
            slots.filter(function (x) { return taken.indexOf(x) < 0 && family(x.placeholder.type) === fam; })[0];
          if (slot) { taken.push(slot); assigned[e.id] = slot; }
        });
        s.elements.forEach(function (e) {
          if (!e.placeholder || FOOT[e.placeholder.type]) { out.push(e); return; }
          var slot = assigned[e.id];
          if (slot) {
            e.placeholder = { type: e.type === 'shape' ? slot.placeholder.type : e.placeholder.type, idx: slot.placeholder.idx };
            if (e.type === 'shape') { delete e.x; delete e.y; delete e.w; delete e.h; delete e.rot; }
            out.push(e);
          } else if (!isEmpty(e)) { M.materializeGeom(d, s, e); out.push(e); }   // keep content where it was
        });
        slots.forEach(function (x) { if (taken.indexOf(x) < 0) out.push(emptyPh(x)); });
        s.layoutId = layoutId;
        s.elements = out;
      });
    });
  };
  D.resetSlide = function (ids) {
    ids = [].concat(ids || []).filter(Boolean);
    if (!ids.length) ids = SW.slides ? SW.slides.selectedIds() : [st().currentSlideId];
    SW.store.mutate('Reset Slide', function (d) {
      ids.forEach(function (id) {
        var s = M.findSlide(d, id); if (!s) return;
        var layout = M.layoutOfSlide(d, s); if (!layout) return;
        s.elements.forEach(function (e) {
          if (!e.placeholder) return;
          if (e.type !== 'shape') {   // pictures, tables ... return to the placeholder box
            var p = M.getPlaceholderParent(d, s, e);
            if (p) { var g = M.geom(d, layout, p); e.x = g.x; e.y = g.y; if (e.type !== 'table') { e.w = g.w; e.h = g.h; } e.rot = 0; }
            return;
          }
          ['x', 'y', 'w', 'h', 'rot', 'flipH', 'flipV', 'fill', 'line', 'effects'].forEach(function (k) { delete e[k]; });
          e.prst = 'rect';
          if (e.text) e.text = { paras: (e.text.paras || []).map(function (p) { return { lvl: p.lvl || 0, runs: (p.runs || []).map(function (r) { var n = r.br ? { br: true } : { t: r.t }; if (r.field) n.field = r.field; if (r.link) n.link = r.link; return n; }) }; }) };
        });
        layout.elements.forEach(function (le) {
          if (!le.placeholder || FOOT[le.placeholder.type]) return;
          if (!s.elements.some(function (e) { return e.placeholder && e.placeholder.idx === le.placeholder.idx && family(e.placeholder.type) === family(le.placeholder.type); })) s.elements.push(emptyPh(le));
        });
      });
    });
  };

  /* ---------------- colours, fonts ---------------- */
  D.setColors = function (scheme) {
    var s = typeof scheme === 'string' ? D.colorScheme(scheme) : { name: scheme.name || 'Custom', colors: scheme.colors || scheme };
    if (!s) return;
    SW.store.mutate('Theme Colors', function (d) { d.masters.forEach(function (m) { m.theme.colors = m.theme.swapped ? D.swapColors(s.colors) : U.clone(s.colors); m.theme.colorScheme = s.name; }); });
  };
  D.setFonts = function (fs) {
    var f = typeof fs === 'string' ? D.fontScheme(fs) : fs; if (!f) return;
    SW.store.mutate('Theme Fonts', function (d) { d.masters.forEach(function (m) { m.theme.fonts = { major: f.major, minor: f.minor }; m.theme.fontScheme = f.name || 'Custom'; }); });
  };
  D.setBgStyle = function (n) {
    var info = D.bgStyles[n - 1]; if (!info) return;
    SW.store.mutate('Background Style', function (d) {
      d.masters.forEach(function (m) {
        if (!!m.theme.swapped !== info.dark) { m.theme.colors = D.swapColors(m.theme.colors); m.theme.swapped = info.dark; }
        m.background = D.bgStyleFill(n);
        m.layouts.forEach(function (l) { l.background = null; });
      });
      d.slides.forEach(function (s) { s.background = null; });
    });
  };
  function customColors() {
    var m = curMaster(), colors = m.theme.swapped ? D.swapColors(m.theme.colors) : U.clone(m.theme.colors);
    var names = { dk1: 'Text/Background - Dark 1', lt1: 'Text/Background - Light 1', dk2: 'Text/Background - Dark 2', lt2: 'Text/Background - Light 2', accent1: 'Accent 1', accent2: 'Accent 2', accent3: 'Accent 3', accent4: 'Accent 4', accent5: 'Accent 5', accent6: 'Accent 6', hlink: 'Hyperlink', folHlink: 'Followed Hyperlink' };
    var inputs = {}, body = el('div', { class: 'sw-d-form' });
    Object.keys(names).forEach(function (k) {
      inputs[k] = el('input', { type: 'color', value: SW.color.hex(colors[k]).toLowerCase() });
      body.appendChild(el('label', {}, [el('span', { text: names[k] }), inputs[k]]));
    });
    SW.ui.dialog({ title: 'Create New Theme Colors', body: body, width: 340, buttons: [
      { label: 'Save', primary: true, onClick: function () { var c = {}; Object.keys(inputs).forEach(function (k) { c[k] = inputs[k].value.toUpperCase(); }); D.setColors({ name: 'Custom', colors: c }); } },
      { label: 'Cancel', cancel: true }] });
  }
  function customFonts() {
    var cur = curMaster().theme.fonts, names = Object.keys(M.fontFamilies).sort();
    function sel(v) { var s = el('select', { class: 'sw-input' }, (names.indexOf(v) < 0 ? [v].concat(names) : names).map(function (n) { return el('option', { value: n, text: n }); })); s.value = v; return s; }
    var a = sel(cur.major), b = sel(cur.minor);
    SW.ui.dialog({ title: 'Create New Theme Fonts', width: 340, body: el('div', { class: 'sw-d-form' }, [el('label', {}, [el('span', { text: 'Heading font' }), a]), el('label', {}, [el('span', { text: 'Body font' }), b])]), buttons: [
      { label: 'Save', primary: true, onClick: function () { D.setFonts({ name: 'Custom', major: a.value, minor: b.value }); } }, { label: 'Cancel', cancel: true }] });
  }

  /* ---------------- background ---------------- */
  function targets(d) {
    if (st().editing.kind !== 'slide') return [SW.store.container()];
    var ids = SW.slides ? SW.slides.selectedIds() : [st().currentSlideId];
    return ids.map(function (id) { return M.findSlide(d, id); }).filter(Boolean);
  }
  D.setBackground = function (fill, key) { SW.store.mutate('Format Background', function (d) { targets(d).forEach(function (c) { c.background = U.clone(fill); }); }, key ? { key: key } : undefined); };
  D.resetBackground = function () { SW.store.mutate('Reset Background', function (d) { targets(d).forEach(function (c) { if (!c.layouts) c.background = null; else c.background = { type: 'solid', color: { scheme: 'bg1' } }; }); }); };
  D.applyBackgroundToAll = function () {
    var fill = U.clone(D.effectiveBackground());
    SW.store.mutate('Apply Background to All', function (d) {
      d.masters.forEach(function (m) { m.background = U.clone(fill); m.layouts.forEach(function (l) { l.background = null; }); });
      d.slides.forEach(function (s) { s.background = null; });
    });
  };
  D.effectiveBackground = function () {
    var d = deck(), c = SW.store.container(); if (c.background) return c.background;
    if (c.layoutId) { var l = M.layoutOfSlide(d, c); if (l && l.background) return l.background; }
    return curMaster().background || { type: 'solid', color: { scheme: 'bg1' } };
  };
  var PATTERNS = ['pct5', 'pct20', 'pct50', 'ltDnDiag', 'ltUpDiag', 'dkDnDiag', 'dkUpDiag', 'ltHorz', 'ltVert', 'dkHorz', 'dkVert', 'smCheck', 'lgCheck', 'smGrid', 'lgGrid', 'cross', 'diagCross', 'dotGrid', 'wave', 'zigZag'];
  var PRESET_GRADS = [['accent1', 90], ['accent2', 90], ['accent3', 45], ['accent4', 45], ['accent5', 135], ['accent6', 135]];
  function bgPane(box) {
    var picked = null;
    function draw() {
      box.textContent = ''; box.classList.add('sw-bg-pane');
      var f = D.effectiveBackground(), type = picked || (f.type === 'none' ? 'solid' : f.type), c = SW.store.container();
      var radios = el('div', { class: 'sw-bg-types' });
      [['solid', 'Solid fill'], ['gradient', 'Gradient fill'], ['image', 'Picture or texture fill'], ['pattern', 'Pattern fill']].forEach(function (t) {
        var r = el('input', { type: 'radio', name: 'sw-bg-type', value: t[0] }); r.checked = type === t[0];
        r.addEventListener('change', function () {
          picked = t[0];
          if (t[0] === 'solid') D.setBackground({ type: 'solid', color: { scheme: 'bg1' } });
          else if (t[0] === 'gradient') D.setBackground({ type: 'gradient', kind: 'linear', angle: 90, stops: [{ pos: 0, color: { scheme: 'accent1', lumMod: 0.2, lumOff: 0.8 } }, { pos: 1, color: { scheme: 'accent1' } }] });
          else if (t[0] === 'pattern') D.setBackground({ type: 'pattern', pattern: 'ltDnDiag', fg: { scheme: 'accent1' }, bg: { scheme: 'bg1' } });
          draw();
        });
        radios.appendChild(el('label', {}, [r, ' ' + t[1]]));
      });
      box.appendChild(radios);
      function colorRow(label, value, onPick) {
        var sw = el('button', { class: 'sw-bg-color', type: 'button', 'aria-label': label }); sw.style.background = SW.color.css(value, M.currentTheme());
        sw.addEventListener('click', function () { SW.ui.colorPicker({ anchor: sw, value: value, onPick: function (v) { if (v != null) onPick(v); } }); });
        box.appendChild(el('label', { class: 'sw-bg-row' }, [el('span', { text: label }), sw]));
      }
      function slider(label, min, max, value, unit, onInput) {
        var out = el('output', { text: value + unit });
        var r = el('input', { type: 'range', min: String(min), max: String(max), value: String(value), 'aria-label': label });
        r.addEventListener('input', function () { out.textContent = r.value + unit; onInput(+r.value); });
        box.appendChild(el('label', { class: 'sw-bg-row' }, [el('span', { text: label }), r, out]));
      }
      function patch(p, key) { D.setBackground(Object.assign(U.clone(D.effectiveBackground()), p), key); }
      if (type === 'solid' && f.type === 'solid') {
        colorRow('Color', f.color, function (v) { D.setBackground({ type: 'solid', color: v }); });
        slider('Transparency', 0, 100, Math.round((1 - SW.color.alpha(f.color, M.currentTheme())) * 100), '%', function (v) { patch({ color: SW.ui.colorWithAlpha(D.effectiveBackground().color, 1 - v / 100) }, 'bg-alpha'); });
      } else if (type === 'gradient' && f.type === 'gradient') {
        var presets = el('div', { class: 'sw-bg-presets' });
        PRESET_GRADS.forEach(function (p) {
          var fill = { type: 'gradient', kind: 'linear', angle: p[1], stops: [{ pos: 0, color: { scheme: p[0], lumMod: 0.2, lumOff: 0.8 } }, { pos: 1, color: { scheme: p[0] } }] };
          var b = el('button', { type: 'button', title: 'Gradient ' + p[0], onclick: function () { D.setBackground(fill); } });
          b.style.background = 'linear-gradient(' + (p[1] + 90) + 'deg,' + SW.color.css(fill.stops[0].color, M.currentTheme()) + ',' + SW.color.css(fill.stops[1].color, M.currentTheme()) + ')';
          presets.appendChild(b);
        });
        box.appendChild(presets);
        var kind = el('select', { class: 'sw-input' }, [el('option', { value: 'linear', text: 'Linear' }), el('option', { value: 'radial', text: 'Radial' })]);
        kind.value = f.kind === 'radial' ? 'radial' : 'linear';
        kind.addEventListener('change', function () { patch({ kind: kind.value }); });
        box.appendChild(el('label', { class: 'sw-bg-row' }, [el('span', { text: 'Type' }), kind]));
        slider('Angle', 0, 359, f.angle || 0, '°', function (v) { patch({ angle: v }, 'bg-angle'); });
        f.stops.forEach(function (s, i) {
          colorRow('Stop ' + (i + 1) + ' color', s.color, function (v) { var st2 = U.clone(D.effectiveBackground().stops); st2[i].color = v; patch({ stops: st2 }); });
          slider('Stop ' + (i + 1) + ' position', 0, 100, Math.round(s.pos * 100), '%', function (v) { var st2 = U.clone(D.effectiveBackground().stops); st2[i].pos = v / 100; patch({ stops: st2 }, 'bg-stop' + i); });
        });
      } else if (type === 'image') {
        box.appendChild(el('button', { class: 'sw-btn', type: 'button', text: 'Insert picture from file…', onclick: function () {
          U.pickFiles('image/*').then(function (files) { if (files.length) SW.media.add(files[0]).then(function (ref) { D.setBackground({ type: 'image', src: ref, mode: 'stretch' }); }); });
        } }));
        if (f.type === 'image') {
          var tile = el('input', { type: 'checkbox' }); tile.checked = f.mode === 'tile';
          tile.addEventListener('change', function () { patch({ mode: tile.checked ? 'tile' : 'stretch' }); });
          box.appendChild(el('label', { class: 'sw-bg-row' }, [tile, ' Tile picture as texture']));
          slider('Transparency', 0, 100, Math.round((1 - (f.alpha == null ? 1 : f.alpha)) * 100), '%', function (v) { patch({ alpha: 1 - v / 100 }, 'bg-alpha'); });
        }
      } else if (type === 'pattern' && f.type === 'pattern') {
        var ps = el('select', { class: 'sw-input' }, PATTERNS.map(function (p) { return el('option', { value: p, text: p }); }));
        ps.value = f.pattern; ps.addEventListener('change', function () { patch({ pattern: ps.value }); });
        box.appendChild(el('label', { class: 'sw-bg-row' }, [el('span', { text: 'Pattern' }), ps]));
        colorRow('Foreground', f.fg, function (v) { patch({ fg: v }); });
        colorRow('Background', f.bg, function (v) { patch({ bg: v }); });
      }
      if (!c.layouts) {
        var key = c.masterId ? 'showMasterShapes' : 'followMaster';
        var hide = el('input', { type: 'checkbox' }); hide.checked = c[key] === false;
        hide.addEventListener('change', function () { SW.store.mutate('Hide Background Graphics', function (d) { targets(d).forEach(function (t) { t[key] = !hide.checked; }); }); });
        box.appendChild(el('label', { class: 'sw-bg-row' }, [hide, ' Hide background graphics']));
      }
      box.appendChild(el('div', { class: 'sw-bg-foot' }, [
        el('button', { class: 'sw-btn primary', type: 'button', text: 'Apply to All', onclick: D.applyBackgroundToAll }),
        el('button', { class: 'sw-btn', type: 'button', text: 'Reset Background', onclick: function () { picked = null; D.resetBackground(); } })]));
    }
    draw();
    var offs = [SW.bus.on('deck:change', function (p) { if (!p || !p.key || p.key.indexOf('bg-') !== 0) draw(); }), SW.bus.on('slide:change', function () { picked = null; draw(); }), SW.bus.on('edit:target', function () { picked = null; draw(); })];
    return function () { offs.forEach(function (x) { x(); }); };
  }

  /* ---------------- galleries ---------------- */
  var swatchCache = {};
  D.themeSwatch = function (defId, variant, w) {
    var key = defId + ':' + (variant || 0) + ':' + w;
    if (swatchCache[key]) return swatchCache[key];
    var m = D.buildMaster(defId, { w: 1280, h: 720 }, { variant: variant || 0 }), t = m.theme, h = Math.round(w * 9 / 16);
    function col(c) { return SW.color.css(c, t); }
    function paint(f) { if (!f || f.type === 'none') return 'none'; if (f.type === 'solid') return col(f.color); if (f.type === 'gradient') return col(f.stops[f.stops.length > 2 ? 1 : 0].color); return '#2d2036'; }
    var title = m.layouts[0], bg = paint(title.background || m.background);
    var shapes = (title.showMasterShapes ? m.elements : []).concat(title.elements).filter(function (e) { return e.themeDecor; }).map(function (e) {
      var a = ' fill="' + paint(e.fill) + '"' + (e.line && e.line.type === 'solid' ? ' stroke="' + col(e.line.color) + '" stroke-width="6"' : '');
      if (e.prst === 'ellipse') return '<ellipse cx="' + (e.x + e.w / 2) + '" cy="' + (e.y + e.h / 2) + '" rx="' + e.w / 2 + '" ry="' + e.h / 2 + '"' + a + '/>';
      if (e.prst === 'line') return '<path d="M' + e.x + ' ' + e.y + 'l' + e.w + ' ' + e.h + '" stroke="' + col(e.line.color) + '" stroke-width="6"/>';
      if (e.prst === 'triangle') return '<path d="M' + (e.x + e.w / 2) + ' ' + e.y + 'l' + e.w / 2 + ' ' + e.h + 'h' + (-e.w) + 'z"' + a + '/>';
      return '<rect x="' + e.x + '" y="' + e.y + '" width="' + e.w + '" height="' + e.h + '"' + a + '/>';
    }).join('');
    var ct = title.elements.filter(function (e) { return e.placeholder && e.placeholder.type === 'ctrTitle'; })[0];
    var p = ct && ct.text.paras[0] || {};
    var g = ct ? M.geom({ masters: [m], slides: [] }, title, ct) : { x: 160, y: 120, w: 960, h: 250 };
    var tx = p.algn === 'l' ? g.x : p.algn === 'r' ? g.x + g.w : g.x + g.w / 2, anchor = p.algn === 'l' ? 'start' : p.algn === 'r' ? 'end' : 'middle';
    var color = col(p.color || m.textStyles.title[0].color);
    var dots = ''; for (var i = 1; i <= 6; i++) dots += '<rect x="' + (330 + (i - 1) * 105) + '" y="610" width="95" height="60" fill="' + col({ scheme: 'accent' + i }) + '"/>';
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 1280 720" preserveAspectRatio="none"><rect width="1280" height="720" fill="' + bg + '"/>' + shapes +
      '<text x="' + tx + '" y="' + (g.y + g.h * 0.75) + '" text-anchor="' + anchor + '" font-size="210" fill="' + color + '" font-family="' + M.cssFont(t.fonts.major, t).replace(/"/g, "'") + '">Aa</text>' + dots + '</svg>';
    return (swatchCache[key] = svg);
  };
  function themeItems() {
    var cur = curMaster().theme.themeId;
    return D.themeDefs.map(function (d) { return { id: d.id, label: d.name, title: d.name, html: D.themeSwatch(d.id, 0, 76), cmd: 'design.theme', args: d.id, active: d.id === cur }; });
  }
  function variantItems() {
    var t = curMaster().theme, def = D.themeDef(t.themeId) || D.themeDef('office');
    return D.variantList(def).map(function (v, i) { return { id: 'v' + i, label: 'Variant ' + (i + 1), html: D.themeSwatch(def.id, i, 68), cmd: 'design.variant', args: i, active: (t.variant || 0) === i }; });
  }
  function dots(c) { return '<span class="sw-d-dots">' + ['dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'].map(function (k) { return '<i style="background:' + c[k] + '"></i>'; }).join('') + '</span>'; }
  function colorMenu() {
    return D.colorSchemes.map(function (s) { return { custom: function (box, api) { var b = el('button', { type: 'button', class: 'sw-d-scheme', html: dots(s.colors) + '<span>' + U.esc(s.name) + '</span>' }); b.addEventListener('click', function () { D.setColors(s.id); if (api && api.close) api.close(); }); box.appendChild(b); } }; })
      .concat([{ separator: true }, { label: 'Customize Colors…', cmd: 'theme.customColors' }]);
  }
  function fontMenu() { return D.fontSchemes.map(function (f) { return { label: f.name + '  —  ' + f.major + ' / ' + f.minor, cmd: 'theme.fonts', args: f.id }; }).concat([{ separator: true }, { label: 'Customize Fonts…', cmd: 'theme.customFonts' }]); }
  function bgMenu() { return D.bgStyles.map(function (b) { return { label: b.name, cmd: 'bg.style', args: b.index }; }).concat([{ separator: true }, { label: 'Format Background…', cmd: 'bg.format' }]); }
  D.variantMenu = function () { return [{ label: 'Colors', icon: 'd-colors', submenu: colorMenu }, { label: 'Fonts', icon: 'd-fonts', submenu: fontMenu }, { label: 'Background Styles', icon: 'd-bg', submenu: bgMenu }]; };

  SW.onReady(function () {
    var has = function () { return !!deck(); };
    function reg(id, label, run, icon) { SW.cmd.register(id, { label: label, run: run, icon: icon, isEnabled: has }); }
    reg('design.theme', 'Apply Theme', function (a) { D.applyTheme(a || 'office'); });
    reg('design.themeSelected', 'Apply Theme to Selected Slides', function (a) { D.applyTheme(a, { slides: SW.slides.selectedIds() }); });
    reg('design.variant', 'Apply Variant', function (i) { D.applyTheme(curMaster().theme.themeId || 'office', { variant: i || 0 }); });
    reg('theme.colors', 'Theme Colors', function (a) { if (a) D.setColors(a); }, 'd-colors');
    reg('theme.fonts', 'Theme Fonts', function (a) { if (a) D.setFonts(a); }, 'd-fonts');
    reg('theme.customColors', 'Customize Colors', customColors);
    reg('theme.customFonts', 'Customize Fonts', customFonts);
    reg('bg.style', 'Background Style', function (n) { D.setBgStyle(n || 1); });
    reg('bg.format', 'Format Background', function () { SW.ui.pane.show('background', { rerender: true }); }, 'd-bg');
    reg('slide.layout', 'Layout', function (a) { var id = a && (a.layoutId || a.id) || a; if (typeof id === 'string') D.applyLayout(SW.slides.selectedIds(), id); });
    reg('slide.reset', 'Reset Slide', function () { D.resetSlide(SW.slides.selectedIds()); }, 'p-reset');
    if (SW.ui && SW.ui.pane) SW.ui.pane.register({ id: 'background', title: 'Format Background', render: bgPane });
    if (!SW.ribbon) return;
    SW.ribbon.addGroup('design', { id: 'themes', label: 'Themes', order: 10, controls: [
      { type: 'gallery', id: 'd-themes', title: 'Themes', columns: 6, rows: 1, itemW: 84, itemH: 54, items: themeItems,
        more: [{ label: 'Apply Current Theme to Selected Slides', onClick: function () { SW.cmd.run('design.themeSelected', curMaster().theme.themeId || 'office'); } }] }] });
    SW.ribbon.addGroup('design', { id: 'variants', label: 'Variants', order: 20, controls: [
      { type: 'gallery', id: 'd-variants', title: 'Variants', columns: 4, rows: 1, itemW: 76, itemH: 50, items: variantItems, more: D.variantMenu() },
      { type: 'col', controls: [
        { type: 'menu', id: 'd-colors', label: 'Colors', icon: 'd-colors', size: 'small', menu: colorMenu },
        { type: 'menu', id: 'd-fonts', label: 'Fonts', icon: 'd-fonts', size: 'small', menu: fontMenu },
        { type: 'menu', id: 'd-bgstyles', label: 'Background Styles', icon: 'd-bg', size: 'small', menu: bgMenu }] }] });
    SW.ribbon.addGroup('design', { id: 'customize', label: 'Customize', order: 30, controls: [
      { type: 'menu', id: 'd-size', label: 'Slide Size', icon: 'd-size', size: 'large', menu: function () { return SW.slideSize ? SW.slideSize.menu() : []; } },
      { type: 'button', id: 'd-formatbg', label: 'Format Background', icon: 'd-bg', size: 'large', cmd: 'bg.format' }] });
  }, 70);

  if (SW.icons) {
    SW.icons.register('d-colors', '<circle cx="12" cy="12" r="8.500"/><circle cx="9" cy="9" r="1.500" fill="#d13438" stroke="none"/><circle cx="15" cy="9" r="1.500" fill="#0f6cbd" stroke="none"/><circle cx="9" cy="15" r="1.500" fill="#107c10" stroke="none"/><circle cx="15" cy="15" r="1.500" fill="#ffb900" stroke="none"/>');
    SW.icons.register('d-fonts', '<path d="M3 18L8 6l5 12M5 14h6M15 18v-5a3 3 0 016 0v5M15 15h6"/>');
    SW.icons.register('d-bg', '<rect x="3.500" y="5" width="17" height="14" rx="1"/><path d="M3.500 16l5-5 4 4 3-3 5 5"/><circle cx="15.500" cy="9" r="1.500"/>');
    SW.icons.register('d-size', '<rect x="3.500" y="7" width="17" height="11" rx="1"/><path d="M4 4h16M4 3v2M20 3v2"/>');
  }
})();
