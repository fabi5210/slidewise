/* js/ui/slides-cmds.js — OWNER: P agent. Slide-level operations (add/duplicate/remove/move/clipboard/hide/reuse), commands,
   Home > Slides + Insert > Slides ribbon groups and shared slide-list UI helpers (selection, drag & drop, context menu).
   Classic script (no modules). Attach to window.SW. See /SPEC.md.

   Public API (SW.slides):
     ids() selectedIds() current() select(ids,{current,anchor}) selectAll()
     add(layoutId, afterId) -> id          duplicate(ids) -> [ids]     remove(ids)         move(ids, toIndex, {sectionId})
     copyTo(ids, toIndex, {sectionId})     copy(ids) cut(ids) paste(mode,{index,sectionId}) canPaste()
     hide(ids, hidden?)   reuse()   layoutForNew()   cloneSlide(slide)   normalizeSections(deck)   groups()
     ui: shared helpers for thumbs.js / sorter.js (contextItems, attachList, makeThumb ...) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var CLIP_PREFIX = 'SLIDEWISE-SLIDES:';

  function deck() { return SW.store.state.deck; }
  function st() { return SW.store.state; }
  function idxOf(id) { return SW.model.slideIndex(deck(), id); }
  function exists(id) { return !!SW.model.findSlide(deck(), id); }
  function toast(msg, kind) { try { if (SW.ui && SW.ui.toast) SW.ui.toast(msg, kind); else SW.bus.emit('toast', { msg: msg, kind: kind }); } catch (e) { /* ignore */ } }

  /* ============================================================ selection */
  function ids() { return deck() ? deck().slides.map(function (s) { return s.id; }) : []; }
  function current() { return st().currentSlideId; }
  /* selected slide ids in deck order (never empty while a deck exists) */
  function selectedIds() {
    var d = deck(); if (!d) return [];
    var sel = (st().selectedSlides || []).filter(exists);
    if (!sel.length && exists(st().currentSlideId)) sel = [st().currentSlideId];
    var order = {}; d.slides.forEach(function (s, i) { order[s.id] = i; });
    return sel.sort(function (a, b) { return order[a] - order[b]; });
  }
  var anchorId = null;
  function select(list, o) {
    o = o || {};
    list = (list || []).filter(exists); if (!list.length) return;
    var cur = o.current && list.indexOf(o.current) >= 0 ? o.current : list[list.length - 1];
    if (o.anchor !== undefined) anchorId = o.anchor; else if (list.length === 1) anchorId = list[0];
    if (cur !== st().currentSlideId) SW.store.setCurrentSlide(cur, { keepSlideSelection: true });
    SW.store.setState({ selectedSlides: list.slice() });
  }
  function selectAll() { select(ids(), { current: st().currentSlideId }); }

  /* ============================================================ sections helper (contiguity) */
  function normalizeSections(d) {
    d = d || deck();
    var secs = d.sections || (d.sections = []), pos = {};
    secs.forEach(function (s, i) { pos[s.id] = i; });
    var prev = null, ok = true, last = -1;
    d.slides.forEach(function (s) {
      if (s.sectionId && pos[s.sectionId] == null) s.sectionId = prev;
      if (!s.sectionId && prev && secs.length) s.sectionId = prev;   // a slide after a section belongs to a section
      if (!s.sectionId) s.sectionId = null;
      var p = s.sectionId ? pos[s.sectionId] : -1;
      if (p < last) ok = false;
      last = p; prev = s.sectionId;
    });
    if (!ok) {
      var order = {}; d.slides.forEach(function (s, i) { order[s.id] = i; });
      d.slides.sort(function (a, b) { var pa = a.sectionId ? pos[a.sectionId] : -1, pb = b.sectionId ? pos[b.sectionId] : -1; return pa - pb || order[a.id] - order[b.id]; });
    }
    if (!secs.length) d.slides.forEach(function (s) { s.sectionId = null; });
  }
  /* [{section|null, slides:[slide...]}] in display order, INCLUDING empty sections */
  function groups(d) {
    d = d || deck();
    var out = [], by = {}, nul = [];
    (d.sections || []).forEach(function (sec) { var g = { section: sec, slides: [] }; by[sec.id] = g; out.push(g); });
    d.slides.forEach(function (s) { if (s.sectionId && by[s.sectionId]) by[s.sectionId].slides.push(s); else nul.push(s); });
    if (nul.length || !out.length) out.unshift({ section: null, slides: nul });
    return out;
  }

  /* ============================================================ cloning */
  function remapIds(list, map) {
    (list || []).forEach(function (e) {
      var old = e.id; e.id = U.uid('e'); if (old) map[old] = e.id;
      if (e.type === 'group' && e.children) remapIds(e.children, map);
    });
  }
  function fixRefs(list, map) {
    (list || []).forEach(function (e) {
      if (e.conn) { ['start', 'end'].forEach(function (k) { if (e.conn[k] && e.conn[k].id && map[e.conn[k].id]) e.conn[k].id = map[e.conn[k].id]; }); }
      if (e.type === 'group' && e.children) fixRefs(e.children, map);
    });
  }
  function cloneSlide(slide) {
    var c = U.clone(slide), map = {};
    c.id = U.uid('s');
    remapIds(c.elements, map);
    fixRefs(c.elements, map);
    (c.anims || []).forEach(function (a) { a.id = U.uid('an'); if (a.target && map[a.target]) a.target = map[a.target]; });
    (c.comments || []).forEach(function (cm) { cm.id = U.uid('cm'); (cm.replies || []).forEach(function (r) { r.id = U.uid('rp'); }); });
    return c;
  }

  /* ============================================================ add / duplicate / remove / move */
  function layoutForNew() {
    var d = deck(), cur = SW.model.findSlide(d, st().currentSlideId), f = cur && SW.model.findLayout(d, cur.layoutId);
    if (!f) return d.masters[0].layouts[1] ? d.masters[0].layouts[1].id : d.masters[0].layouts[0].id;
    if (f.layout.type === 'title') {   // PowerPoint rule: the slide after a Title Slide is Title and Content
      var o = f.master.layouts.filter(function (l) { return l.type === 'obj'; })[0] || f.master.layouts.filter(function (l) { return l.type !== 'title'; })[0];
      if (o) return o.id;
    }
    return f.layout.id;
  }
  function add(layoutId, afterId) {
    var d = deck(); if (!d) return null;
    var newId = null;
    if (!afterId) { var s = selectedIds(); afterId = s.length ? s[s.length - 1] : st().currentSlideId; }
    if (!layoutId) layoutId = layoutForNew();
    SW.store.mutate('New Slide', function (dk) {
      var ns = SW.model.newSlide(dk, layoutId), i = SW.model.slideIndex(dk, afterId);
      var after = i >= 0 ? dk.slides[i] : null;
      ns.sectionId = after ? after.sectionId || null : (dk.slides.length ? dk.slides[dk.slides.length - 1].sectionId || null : null);
      dk.slides.splice(i >= 0 ? i + 1 : dk.slides.length, 0, ns);
      newId = ns.id;
    });
    if (newId) select([newId]);
    return newId;
  }
  function duplicate(list) {
    var d = deck(); list = list && list.length ? list.filter(exists) : selectedIds();
    if (!list.length) return [];
    var order = {}; d.slides.forEach(function (s, i) { order[s.id] = i; });
    list.sort(function (a, b) { return order[a] - order[b]; });
    var out = [];
    SW.store.mutate('Duplicate Slide', function (dk) {
      var last = SW.model.slideIndex(dk, list[list.length - 1]);
      var copies = list.map(function (id) { var c = cloneSlide(SW.model.findSlide(dk, id)); out.push(c.id); return c; });
      dk.slides.splice.apply(dk.slides, [last + 1, 0].concat(copies));
    });
    if (out.length) select(out);
    return out;
  }
  function remove(list) {
    var d = deck(); list = (list && list.length ? list : selectedIds()).filter(exists);
    if (!list.length) return;
    var order = ids(), first = Infinity, lastI = -1;
    list.forEach(function (id) { var i = order.indexOf(id); first = Math.min(first, i); lastI = Math.max(lastI, i); });
    var keep = order.filter(function (id) { return list.indexOf(id) < 0; });
    var next = keep.length ? (keep[Math.min(first, keep.length - 1)]) : null;
    var newId = null;
    SW.store.mutate(list.length > 1 ? 'Delete Slides' : 'Delete Slide', function (dk) {
      var fs = SW.model.findSlide(dk, list[0]);
      var secId = fs ? fs.sectionId || null : null, layoutId = fs ? fs.layoutId : null;
      dk.slides = dk.slides.filter(function (s) { return list.indexOf(s.id) < 0; });
      if (!dk.slides.length) {
        var ns = SW.model.newSlide(dk, layoutId || dk.masters[0].layouts[0].id); ns.sectionId = secId; dk.slides.push(ns); newId = ns.id;
      }
      normalizeSections(dk);
    });
    var target = newId || next;
    if (target) { SW.store.setCurrentSlide(target); select([target]); }
  }
  /* insert position helper: slides array AFTER removing the moved ones; returns {at, sectionId} */
  function resolveSection(rest, at, wantSection) {
    if (wantSection !== undefined) return wantSection;
    if (at > 0) return rest[at - 1].sectionId || null;
    return rest.length ? rest[0].sectionId || null : null;
  }
  function move(list, toIndex, o) {
    o = o || {};
    var d = deck(); list = (list && list.length ? list : selectedIds()).filter(exists);
    if (!list.length) return;
    SW.store.mutate('Move Slide', function (dk) {
      var movedSet = {}; list.forEach(function (id) { movedSet[id] = 1; });
      var moved = [], rest = [], shift = 0;
      dk.slides.forEach(function (s, i) { if (movedSet[s.id]) { moved.push(s); if (i < toIndex) shift++; } else rest.push(s); });
      var at = U.clamp(toIndex - shift, 0, rest.length);
      var sec = resolveSection(rest, at, o.sectionId);
      if ((dk.sections || []).length) moved.forEach(function (s) { s.sectionId = sec; });
      rest.splice.apply(rest, [at, 0].concat(moved));
      dk.slides = rest;
      normalizeSections(dk);
    });
    select(list, { current: current() });
  }
  function copyTo(list, toIndex, o) {
    o = o || {};
    list = (list && list.length ? list : selectedIds()).filter(exists);
    var out = [];
    SW.store.mutate('Copy Slides', function (dk) {
      var order = {}; dk.slides.forEach(function (s, i) { order[s.id] = i; });
      list.sort(function (a, b) { return order[a] - order[b]; });
      var copies = list.map(function (id) { var c = cloneSlide(SW.model.findSlide(dk, id)); out.push(c.id); return c; });
      var at = U.clamp(toIndex, 0, dk.slides.length), sec = resolveSection(dk.slides, at, o.sectionId);
      if ((dk.sections || []).length) copies.forEach(function (s) { s.sectionId = sec; });
      dk.slides.splice.apply(dk.slides, [at, 0].concat(copies));
      normalizeSections(dk);
    });
    select(out);
    return out;
  }
  function moveBy(kind) {
    var list = selectedIds(), all = ids(); if (!list.length) return;
    var first = all.indexOf(list[0]), last = all.indexOf(list[list.length - 1]);
    if (kind === 'up') { if (first <= 0) return; move(list, first - 1); }
    else if (kind === 'down') { if (last >= all.length - 1) return; move(list, last + 2); }
    else if (kind === 'top') { if (first === 0 && last === list.length - 1) return; move(list, 0); }
    else if (kind === 'bottom') move(list, all.length);
  }
  function hide(list, val) {
    list = (list && list.length ? list : selectedIds()).filter(exists);
    if (!list.length) return;
    var d = deck();
    if (val === undefined) val = !list.every(function (id) { return SW.model.findSlide(d, id).hidden; });
    SW.store.mutate(val ? 'Hide Slide' : 'Unhide Slide', function (dk) { list.forEach(function (id) { SW.model.findSlide(dk, id).hidden = !!val; }); });
  }

  /* ============================================================ clipboard (internal + system JSON) */
  var clip = null;
  function mastersFor(d, slides) {
    var seen = {}, out = [];
    slides.forEach(function (s) { var f = SW.model.findLayout(d, s.layoutId); if (f && !seen[f.master.id]) { seen[f.master.id] = 1; out.push(U.clone(f.master)); } });
    return out;
  }
  function payloadFrom(d, slides) {
    return { fmt: 'slidewise-slides', v: 1, size: { w: d.size.w, h: d.size.h }, slides: slides.map(function (s) { return U.clone(s); }), masters: mastersFor(d, slides) };
  }
  function copy(list) {
    var d = deck(); list = (list && list.length ? list : selectedIds()).filter(exists);
    if (!list.length) return false;
    var slides = list.map(function (id) { return SW.model.findSlide(d, id); });
    clip = payloadFrom(d, slides); clip.srcDeck = d.meta && d.meta.created;
    var pseudo = { slides: clip.slides, masters: clip.masters };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        var p = SW.media && SW.media.exportFor ? SW.media.exportFor(pseudo) : Promise.resolve({});
        p.then(function (media) { var o = U.clone(clip); o.media = media; return navigator.clipboard.writeText(CLIP_PREFIX + JSON.stringify(o)); }).catch(function () { /* internal clip still works */ });
      }
    } catch (e) { /* ignore */ }
    toast(list.length + (list.length > 1 ? ' slides copied' : ' slide copied'));
    return true;
  }
  function cut(list) { list = (list && list.length ? list : selectedIds()); if (copy(list)) remove(list); }
  function parseClip(text) {
    if (!text || text.indexOf(CLIP_PREFIX) !== 0) return null;
    try { var o = JSON.parse(text.slice(CLIP_PREFIX.length)); if (o && o.fmt === 'slidewise-slides') return o; } catch (e) { /* ignore */ }
    return null;
  }
  function canPaste() { return !!clip; }
  function readClipText() {
    try { if (navigator.clipboard && navigator.clipboard.readText) return navigator.clipboard.readText().catch(function () { return ''; }); } catch (e) { /* ignore */ }
    return Promise.resolve('');
  }
  function scaleEls(list, fx, fy) {
    (list || []).forEach(function (e) {
      if (e.x != null) e.x *= fx; if (e.w != null) e.w *= fx; if (e.y != null) e.y *= fy; if (e.h != null) e.h *= fy;
      if (e.type === 'group' && e.children) scaleEls(e.children, fx, fy);
      if (e.table) { e.table.cols = e.table.cols.map(function (c) { return c * fx; }); (e.table.rows || []).forEach(function (r) { r.h *= fy; }); }
    });
  }
  function sameMasterLook(a, b) { return a.name === b.name && JSON.stringify(a.theme && a.theme.colors) === JSON.stringify(b.theme && b.theme.colors) && JSON.stringify(a.theme && a.theme.fonts) === JSON.stringify(b.theme && b.theme.fonts); }
  function cloneMasterFresh(m) {
    var c = U.clone(m), map = {};
    c.id = U.uid('mas');
    remapIds(c.elements, map); fixRefs(c.elements, map);
    (c.layouts || []).forEach(function (l) { l.id = U.uid('lay'); l.masterId = c.id; remapIds(l.elements, map); });
    return c;
  }
  /* merge payload slides into deck `dk` (inside a mutate). mode 'keep' | 'dest'. Returns the new slide ids. */
  function importInto(dk, payload, mode, at, sectionId) {
    var layoutMap = {};   // source layout id -> destination layout id
    var curS = SW.model.findSlide(dk, st().currentSlideId), curF = curS && SW.model.findLayout(dk, curS.layoutId);
    var destMaster = (curF && curF.master) || dk.masters[0];
    function defaultLayout() { return destMaster.layouts.filter(function (l) { return l.type === 'obj'; })[0] || destMaster.layouts[0]; }
    function byName(master, l) { return master.layouts.filter(function (x) { return x.name === l.name; })[0] || master.layouts.filter(function (x) { return x.type === l.type; })[0] || null; }
    (payload.masters || []).forEach(function (m) {
      m.layouts.forEach(function (l) {
        if (SW.model.findLayout(dk, l.id)) { layoutMap[l.id] = l.id; return; }
      });
      var anyMissing = m.layouts.some(function (l) { return !layoutMap[l.id]; });
      if (!anyMissing) return;
      if (mode === 'keep') {
        var same = dk.masters.filter(function (x) { return sameMasterLook(x, m); })[0];
        if (!same) { same = cloneMasterFresh(m); dk.masters.push(same); }
        m.layouts.forEach(function (l) { if (!layoutMap[l.id]) { var t = byName(same, l); layoutMap[l.id] = (t || same.layouts[0]).id; } });
      } else {
        m.layouts.forEach(function (l) { if (!layoutMap[l.id]) { var t = byName(destMaster, l) || defaultLayout(); layoutMap[l.id] = t.id; } });
      }
    });
    var fx = payload.size && payload.size.w ? dk.size.w / payload.size.w : 1, fy = payload.size && payload.size.h ? dk.size.h / payload.size.h : 1;
    var out = [], hasSec = (dk.sections || []).length > 0;
    var news = payload.slides.map(function (s) {
      var c = cloneSlide(s);
      c.layoutId = layoutMap[c.layoutId] || (SW.model.findLayout(dk, c.layoutId) ? c.layoutId : defaultLayout().id);
      if (Math.abs(fx - 1) > 0.001 || Math.abs(fy - 1) > 0.001) scaleEls(c.elements, fx, fy);
      c.sectionId = hasSec ? sectionId : null;
      out.push(c.id); return c;
    });
    dk.slides.splice.apply(dk.slides, [at, 0].concat(news));
    normalizeSections(dk);
    return out;
  }
  function paste(mode, o, text) {
    o = o || {};
    function go(payload) {
      if (!payload) { toast('Nothing to paste'); return null; }
      var out = [];
      SW.store.mutate('Paste Slides', function (dk) {
        var sel = selectedIds(), li = sel.length ? SW.model.slideIndex(dk, sel[sel.length - 1]) : dk.slides.length - 1;
        var at = o.index != null ? o.index : li + 1;
        var sec = o.sectionId !== undefined ? o.sectionId : (at > 0 ? dk.slides[at - 1].sectionId || null : (dk.slides[0] ? dk.slides[0].sectionId || null : null));
        out = importInto(dk, payload, mode || 'dest', at, sec);
      });
      if (out.length) select(out);
      return out;
    }
    if (text !== undefined) return Promise.resolve(go(parseClip(text) || clip));
    return readClipText().then(function (t) {
      var p = parseClip(t);
      if (p && p.media && SW.media && SW.media.importAll) { try { SW.media.importAll(p.media); } catch (e) { /* ignore */ } }
      if (p && clip && clip.srcDeck && p.slides && JSON.stringify(p.slides) === JSON.stringify(clip.slides)) p = clip;   // our own copy
      return go(p || clip);
    });
  }

  /* ============================================================ reuse slides */
  function loadDeckFile(file) {
    var name = file.name || '';
    if (/\.pptx?$/i.test(name) || /\.potx$/i.test(name)) {
      if (!(SW.io && SW.io.importPptx)) return Promise.reject(new Error('PPTX import is not available'));
      return U.readFile(file, 'arraybuffer').then(function (buf) { return SW.io.importPptx(buf); }).then(function (r) { return r && r.deck ? r.deck : r; });
    }
    return U.readFile(file, 'text').then(function (txt) {
      var o = JSON.parse(txt);
      if (!o || !o.deck) throw new Error('Not a Slidewise file');
      if (o.media && SW.media) SW.media.importAll(o.media);
      return o.deck;
    });
  }
  function scaledSlideNode(srcDeck, slide, w) {
    var h = Math.round(w * srcDeck.size.h / srcDeck.size.w);
    var frame = U.el('div', { class: 'sw-thumb-frame', style: { width: w + 'px', height: h + 'px' } });
    try {
      if (SW.render && SW.render.slide) {
        var n = SW.render.slide(srcDeck, slide, { mode: 'thumb' });
        n.style.transformOrigin = '0 0'; n.style.transform = 'scale(' + (w / srcDeck.size.w) + ')'; n.style.position = 'absolute'; n.style.left = '0'; n.style.top = '0';
        frame.appendChild(n);
      }
    } catch (e) { console.error(e); }
    return frame;
  }
  function reuseFromDeck(srcDeck, opts) {
    opts = opts || {};
    var body = U.el('div', { class: 'sw-reuse' });
    var keep = U.el('input', { type: 'checkbox', id: 'sw-reuse-keep' });
    var list = U.el('div', { class: 'sw-reuse-list' });
    body.appendChild(U.el('div', { class: 'sw-reuse-head' }, [U.el('label', {}, [keep, ' Keep source formatting'])]));
    body.appendChild(list);
    var dlg;
    function insert(slides) {
      var payload = payloadFrom(srcDeck, slides);
      var out = [];
      SW.store.mutate('Reuse Slides', function (dk) {
        var sel = selectedIds(), li = sel.length ? SW.model.slideIndex(dk, sel[sel.length - 1]) : dk.slides.length - 1;
        var at = opts.index != null ? opts.index : li + 1;
        var sec = at > 0 ? dk.slides[at - 1].sectionId || null : null;
        out = importInto(dk, payload, keep.checked ? 'keep' : 'dest', at, sec);
      });
      if (out.length) select(out);
    }
    srcDeck.slides.forEach(function (s, i) {
      var item = U.el('div', { class: 'sw-reuse-item', title: 'Click to insert this slide' }, [scaledSlideNode(srcDeck, s, 220), U.el('div', { class: 'sw-reuse-t' }, [(i + 1) + '. ' + (SW.model.slideTitle(s) || 'Slide ' + (i + 1))])]);
      item.addEventListener('click', function () { insert([s]); });
      list.appendChild(item);
    });
    if (SW.ui && SW.ui.dialog) {
      dlg = SW.ui.dialog({ title: 'Reuse Slides', body: body, width: 520, height: 520, resizable: true, buttons: [
        { label: 'Insert All Slides', primary: true, onClick: function (close) { insert(srcDeck.slides.slice()); close(); } },
        { label: 'Close', cancel: true, onClick: function (close) { close(); } }] });
    }
    return dlg;
  }
  function reuse(file) {
    var p = file ? Promise.resolve([file]) : U.pickFiles('.swp,.pptx,.json', false);
    return p.then(function (files) {
      if (!files || !files.length) return null;
      return loadDeckFile(files[0]).then(function (d) { return reuseFromDeck(d); });
    }).catch(function (e) { toast('Could not open file: ' + (e && e.message || e), 'error'); });
  }

  /* images / decks dropped onto the thumbnail panel */
  function dropFiles(files, index) {
    files = Array.prototype.slice.call(files || []);
    var chain = Promise.resolve(), at = index;
    files.forEach(function (f) {
      if (/^image\//.test(f.type)) {
        chain = chain.then(function () {
          return SW.media.add(f).then(function (ref) {
            return U.loadImage(SW.media.url(ref)).catch(function () { return null; }).then(function (img) {
              var d = deck(), nw = img ? img.naturalWidth : 800, nh = img ? img.naturalHeight : 600;
              var k = Math.min(d.size.w * 0.9 / nw, d.size.h * 0.9 / nh, 1.5), w = nw * k, h = nh * k, nid = null;
              SW.store.mutate('Insert Picture Slide', function (dk) {
                var blank = null;
                dk.masters.forEach(function (m) { m.layouts.forEach(function (l) { if (!blank && l.type === 'blank') blank = l; }); });
                var ns = SW.model.newSlide(dk, (blank || dk.masters[0].layouts[0]).id);
                ns.elements.push(SW.model.newElement('image', { src: ref, name: f.name || 'Picture', x: (dk.size.w - w) / 2, y: (dk.size.h - h) / 2, w: w, h: h, alt: '' }));
                var i = at != null ? at : dk.slides.length;
                ns.sectionId = i > 0 ? dk.slides[i - 1].sectionId || null : null;
                dk.slides.splice(i, 0, ns); nid = ns.id; at = i + 1;
              });
              if (nid) select([nid]);
            });
          });
        });
      } else if (/\.(pptx|swp|json)$/i.test(f.name || '')) {
        chain = chain.then(function () { return loadDeckFile(f).then(function (d) { return reuseFromDeck(d, { index: at }); }); });
      }
    });
    return chain.catch(function (e) { toast('Drop failed: ' + (e && e.message || e), 'error'); });
  }

  /* ============================================================ layout gallery helpers (Home > Slides) */
  function layoutPreviewSvg(layout, size) {
    var W = 64, H = Math.round(64 * size.h / size.w), sx = W / size.w, sy = H / size.h;
    var parts = ['<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" class="sw-layout-prev"><rect x=".5" y=".5" width="' + (W - 1) + '" height="' + (H - 1) + '" fill="#fff" stroke="#bbb"/>'];
    (layout.elements || []).forEach(function (e) {
      if (!e.placeholder) return;
      var t = e.placeholder.type; if (t === 'dt' || t === 'ftr' || t === 'sldNum') return;
      var x = (e.x || 0) * sx, y = (e.y || 0) * sy, w = (e.w || 0) * sx, h = (e.h || 0) * sy;
      var title = t === 'title' || t === 'ctrTitle';
      if (title || t === 'subTitle' || t === 'body') { parts.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + (title ? '#cfd8e8' : '#e6e6e6') + '" stroke="#9aa" stroke-width=".6"/>'); }
      else parts.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="#f1f1f1" stroke="#9aa" stroke-width=".6" stroke-dasharray="2 1.5"/>');
    });
    return parts.join('') + '</svg>';
  }
  function layoutsOfCurrent() {
    var d = deck(), cur = SW.model.findSlide(d, st().currentSlideId), f = cur && SW.model.findLayout(d, cur.layoutId);
    return (f ? f.master : d.masters[0]).layouts;
  }
  function layoutGalleryItems(cmd, argsFn) {
    return layoutsOfCurrent().map(function (l) {
      return { id: l.id, label: l.name, html: layoutPreviewSvg(l, deck().size) + '<div class="sw-layout-name">' + U.esc(l.name) + '</div>', cmd: cmd, args: argsFn(l) };
    });
  }
  /* menu items for "New Slide" dropdown / Layout menu. Prefers D's gallery when it provides a menu-compatible structure */
  function layoutMenu(kind) {
    var cmd = kind === 'new' ? 'slide.newWithLayout' : 'slide.applyLayout';
    var items = [];
    var mine = { gallery: { columns: 3, itemW: 92, itemH: 80, title: kind === 'new' ? 'Office Theme' : 'Office Theme', items: function () { return layoutGalleryItems(cmd, function (l) { return { layoutId: l.id }; }); } } };
    var gal = null;
    try { gal = SW.design && SW.design.layoutGallery ? SW.design.layoutGallery(kind === 'new' ? { newSlide: true } : {}) : null; } catch (e) { gal = null; }
    if (gal && Array.isArray(gal) && gal.length && kind !== 'new') items = gal;
    else items = [mine];
    if (kind === 'new') {
      items.push({ separator: true });
      items.push({ label: 'Duplicate Selected Slides', cmd: 'slide.duplicate', icon: 'p-duplicate' });
      items.push({ label: 'Slides from Outline...', cmd: 'slide.fromOutline', icon: 'p-outline' });
      items.push({ label: 'Reuse Slides...', cmd: 'slide.reuse', icon: 'p-reuse' });
    }
    return items;
  }

  /* ============================================================ slide context menu */
  function firstCmd(list) { for (var i = 0; i < list.length; i++) if (SW.cmd.has(list[i])) return list[i]; return null; }
  function contextItems(o) {
    o = o || {};
    var sel = selectedIds(), d = deck(), hid = sel.length && sel.every(function (id) { return SW.model.findSlide(d, id).hidden; });
    function sc(c) { return SW.cmd.shortcutLabel ? SW.cmd.shortcutLabel(c) : ''; }
    var items = [
      { label: 'Cut', cmd: 'slide.cut', icon: 'cut', shortcut: 'Ctrl+X' },
      { label: 'Copy', cmd: 'slide.copy', icon: 'copy', shortcut: 'Ctrl+C' },
      { header: 'Paste Options:' },
      { label: 'Use Destination Theme', cmd: 'slide.pasteDest', icon: 'paste', disabled: function () { return !canPaste() && !(navigator.clipboard); } },
      { label: 'Keep Source Formatting', cmd: 'slide.pasteKeep', icon: 'paste', disabled: function () { return !canPaste() && !(navigator.clipboard); } },
      { separator: true },
      { label: 'New Slide', cmd: 'slide.new', icon: 'p-newslide', shortcut: 'Ctrl+M' },
      { label: 'Duplicate Slide', cmd: 'slide.duplicate', icon: 'p-duplicate', shortcut: 'Ctrl+D' },
      { label: 'Delete Slide', cmd: 'slide.delete', icon: 'delete', shortcut: 'Delete' },
      { separator: true },
      { label: 'Add Section', cmd: 'section.add', icon: 'p-section' },
      { label: 'Layout', icon: 'p-layout', submenu: layoutMenu('apply') },
      { label: 'Reset Slide', cmd: 'slide.reset', icon: 'p-reset' }
    ];
    var bg = firstCmd(['bg.format', 'design.formatBackground', 'bg.pane', 'design.background']);
    if (bg) items.push({ label: 'Format Background...', cmd: bg, icon: 'p-background' });
    items.push({ separator: true });
    items.push({ label: hid ? 'Unhide Slide' : 'Hide Slide', cmd: 'slide.hide', icon: 'p-hide' });
    items.push({ label: 'New Comment', cmd: 'comment.new', icon: 'p-comment' });
    if (o.move) { items.push({ separator: true }); items.push({ label: 'Move Slide Up', cmd: 'slide.moveUp' }); items.push({ label: 'Move Slide Down', cmd: 'slide.moveDown' }); }
    return items;
  }
  function showContextMenu(x, y, id) {
    if (id && selectedIds().indexOf(id) < 0) select([id]);
    var items = contextItems();
    if (SW.ui && SW.ui.contextMenu) SW.ui.contextMenu(x, y, items);
  }

  /* ============================================================ shared list interactions (thumbs + sorter) */
  var UI = {};
  /* order: ids of visible slides in display order */
  function clickSelect(id, ev, order) {
    var sel = selectedIds();
    if (ev.shiftKey) {
      var a = anchorId && order.indexOf(anchorId) >= 0 ? order.indexOf(anchorId) : order.indexOf(current()), b = order.indexOf(id);
      if (a < 0) a = b;
      var lo = Math.min(a, b), hi = Math.max(a, b);
      select(order.slice(lo, hi + 1), { current: id, anchor: order[a] });
    } else if (ev.ctrlKey || ev.metaKey) {
      var i = sel.indexOf(id);
      if (i >= 0) { if (sel.length > 1) { sel.splice(i, 1); select(sel, { current: sel[sel.length - 1], anchor: id }); } }
      else { sel.push(id); select(sel, { current: id, anchor: id }); }
    } else select([id], { current: id, anchor: id });
  }

  /* Attach selection, drag&drop, context menu, file drop and keyboard handling to a slide list.
     cfg: { host, scroller, itemSel, headerSel, grid:bool, order:()=>[ids], idOf(el), sectionOf(headerEl), onDblClick(id), columns:()=>n,
            indicator:(host)=>el, dropSel? } -> {destroy, cancel, isDragging} */
  UI.attachList = function (cfg) {
    var host = cfg.host, scroller = cfg.scroller || host;
    var drag = null, pending = null, suppressClick = false, ind = null, raf = 0;
    function itemOf(t) { return t && t.closest ? t.closest(cfg.itemSel) : null; }
    function headerOf(t) { return cfg.headerSel && t && t.closest ? t.closest(cfg.headerSel) : null; }
    function rectIn(el) { var r = el.getBoundingClientRect(); return r; }

    host.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0) return;
      if (ev.target.closest && ev.target.closest('input,textarea,[contenteditable="true"],.sw-sec-btn,.sw-sec-name-edit')) return;
      var it = itemOf(ev.target), hd = headerOf(ev.target);
      if (!it && !hd) return;
      var id = it ? cfg.idOf(it) : null, order = cfg.order();
      pending = { x: ev.clientX, y: ev.clientY, id: id, header: hd, collapseTo: null, ev: { shiftKey: ev.shiftKey, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey } };
      if (it) {
        var sel = selectedIds();
        if (!ev.shiftKey && !ev.ctrlKey && !ev.metaKey && sel.indexOf(id) >= 0 && sel.length > 1) pending.collapseTo = id;   // decide on pointerup
        else clickSelect(id, ev, order);
      }
      try { host.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
      document.addEventListener('pointermove', onMove, true);
      document.addEventListener('pointerup', onUp, true);
    });
    host.addEventListener('click', function (ev) { if (suppressClick) { ev.stopPropagation(); ev.preventDefault(); suppressClick = false; } }, true);
    host.addEventListener('dblclick', function (ev) { var it = itemOf(ev.target); if (it && cfg.onDblClick) cfg.onDblClick(cfg.idOf(it)); });
    host.addEventListener('contextmenu', function (ev) {
      var it = itemOf(ev.target), hd = headerOf(ev.target);
      if (hd && cfg.onHeaderContext) { ev.preventDefault(); cfg.onHeaderContext(ev, hd); return; }
      ev.preventDefault();
      showContextMenu(ev.clientX, ev.clientY, it ? cfg.idOf(it) : null);
    });

    function ensureGhost() {
      var ids = selectedIds(), first = host.querySelector(cfg.itemSel + '[data-id="' + (drag.dragId || pending.id) + '"]') || host.querySelector(cfg.itemSel);
      var g = U.el('div', { class: 'sw-drag-ghost' });
      if (first) { var c = first.querySelector('.sw-thumb-frame'); if (c) { var cl = c.cloneNode(true); cl.style.width = c.style.width; cl.style.height = c.style.height; g.appendChild(cl); } }
      if (ids.length > 1) g.appendChild(U.el('span', { class: 'sw-drag-count' }, [String(ids.length)]));
      document.body.appendChild(g);
      return g;
    }
    function onMove(ev) {
      if (!pending) return;
      if (!drag) {
        if (Math.abs(ev.clientX - pending.x) + Math.abs(ev.clientY - pending.y) < 5) return;
        if (pending.header) {   // dragging a section header
          if (!cfg.onHeaderDrag) { cleanup(); return; }
          drag = { kind: 'section', secId: cfg.sectionOf(pending.header) };
        } else {
          var sel = selectedIds(); if (sel.indexOf(pending.id) < 0) { select([pending.id]); sel = [pending.id]; }
          drag = { kind: 'slides', ids: sel, dragId: pending.id };
        }
        drag.ghost = ensureGhost();
        host.classList.add('sw-dragging');
        (drag.kind === 'slides' ? drag.ids : []).forEach(function (id) { var e = host.querySelector(cfg.itemSel + '[data-id="' + id + '"]'); if (e) e.classList.add('sw-drag-src'); });
        if (drag.kind === 'section') { var he = pending.header; he.classList.add('sw-drag-src'); }
        ind = U.el('div', { class: 'sw-drop-ind' + (cfg.grid ? ' v' : '') });
        scroller.appendChild(ind);
        startAuto();
      }
      drag.x = ev.clientX; drag.y = ev.clientY; drag.copy = ev.ctrlKey || ev.altKey;
      drag.ghost.style.left = (ev.clientX + 8) + 'px'; drag.ghost.style.top = (ev.clientY + 8) + 'px';
      drag.ghost.classList.toggle('copy', !!drag.copy);
      updateDrop();
      ev.preventDefault();
    }
    function entries() {
      var out = [];
      Array.prototype.forEach.call(host.querySelectorAll(cfg.itemSel + (cfg.headerSel ? ',' + cfg.headerSel : '')), function (el) {
        if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return;
        var r = el.getBoundingClientRect();
        if (!r.width && !r.height) return;
        out.push({ el: el, header: cfg.headerSel && el.matches(cfg.headerSel), r: r });
      });
      return out;
    }
    function updateDrop() {
      var es = entries(), x = drag.x, y = drag.y, best = null, bd = Infinity, hr = scroller.getBoundingClientRect();
      es.forEach(function (e) {
        var dx = x < e.r.left ? e.r.left - x : x > e.r.right ? x - e.r.right : 0, dy = y < e.r.top ? e.r.top - y : y > e.r.bottom ? y - e.r.bottom : 0;
        var dd = cfg.grid ? dy * 4 + dx : dy * 4 + dx * .2;
        if (dd < bd) { bd = dd; best = e; }
      });
      drag.drop = null;
      if (!best) { ind.style.display = 'none'; return; }
      var order = cfg.order(), d = deck(), target = { index: 0, sectionId: undefined }, before, line;
      if (best.header) {
        var sid = cfg.sectionOf(best.el);
        if (drag.kind === 'section') {
          var secs = d.sections, si = secs.map(function (s) { return s.id; }).indexOf(sid), bef = y < best.r.top + best.r.height / 2;
          drag.drop = { sectionIndex: bef ? si : si + 1 };
          line = { x: best.r.left, y: bef ? best.r.top : best.r.bottom, w: best.r.width, h: 0 };
        } else {
          var gi = groups(d).filter(function (g) { return (g.section ? g.section.id : null) === sid; })[0];
          var firstSlide = gi && gi.slides[0];
          var idx;
          if (gi && gi.section && gi.section.collapsed && gi.slides.length) idx = d.slides.indexOf(gi.slides[gi.slides.length - 1]) + 1;
          else if (firstSlide) idx = d.slides.indexOf(firstSlide);
          else { var gg = groups(d), pos = gg.indexOf(gi), cnt = 0; for (var k = 0; k < pos; k++) cnt += gg[k].slides.length; idx = cnt; }
          drag.drop = { index: idx, sectionId: sid };
          line = { x: best.r.left, y: best.r.bottom, w: best.r.width, h: 0 };
        }
      } else if (drag.kind === 'slides') {
        var id = cfg.idOf(best.el), i = d.slides.map(function (s) { return s.id; }).indexOf(id), sl = d.slides[i];
        before = cfg.grid ? (x < best.r.left + best.r.width / 2 || y < best.r.top) && !(y > best.r.bottom) : y < best.r.top + best.r.height / 2;
        drag.drop = { index: before ? i : i + 1, sectionId: (d.sections || []).length ? (sl.sectionId || null) : undefined };
        line = cfg.grid ? { x: before ? best.r.left - 5 : best.r.right + 4, y: best.r.top, w: 0, h: best.r.height } : { x: best.r.left, y: before ? best.r.top - 1 : best.r.bottom + 1, w: best.r.width, h: 0 };
      }
      if (!drag.drop || !line) { ind.style.display = 'none'; return; }
      ind.style.display = 'block';
      ind.style.left = (line.x - hr.left + scroller.scrollLeft) + 'px'; ind.style.top = (line.y - hr.top + scroller.scrollTop) + 'px';
      ind.style.width = line.w ? line.w + 'px' : ''; ind.style.height = line.h ? line.h + 'px' : '';
    }
    function startAuto() {
      cancelAnimationFrame(raf);
      (function tick() {
        if (!drag) return;
        var r = scroller.getBoundingClientRect(), dy = 0, edge = 44;
        if (drag.y < r.top + edge) dy = -Math.ceil((r.top + edge - drag.y) / 3); else if (drag.y > r.bottom - edge) dy = Math.ceil((drag.y - (r.bottom - edge)) / 3);
        if (dy && drag.x != null) { scroller.scrollTop += dy; updateDrop(); }
        raf = requestAnimationFrame(tick);
      })();
    }
    function cleanup() {
      document.removeEventListener('pointermove', onMove, true);
      document.removeEventListener('pointerup', onUp, true);
      cancelAnimationFrame(raf);
      if (drag && drag.ghost) drag.ghost.remove();
      if (ind) ind.remove(); ind = null;
      host.classList.remove('sw-dragging');
      Array.prototype.forEach.call(host.querySelectorAll('.sw-drag-src'), function (e) { e.classList.remove('sw-drag-src'); });
      drag = null; pending = null;
    }
    function onUp(ev) {
      var p = pending, dr = drag;
      if (dr && dr.drop) {
        suppressClick = true;
        var drop = dr.drop, copyIt = dr.copy;
        cleanup();
        if (dr.kind === 'slides') {
          if (copyIt) copyTo(dr.ids, drop.index, { sectionId: drop.sectionId }); else move(dr.ids, drop.index, { sectionId: drop.sectionId });
        } else if (cfg.onHeaderDrag) cfg.onHeaderDrag(dr.secId, drop.sectionIndex);
        return;
      }
      if (dr) { suppressClick = true; cleanup(); return; }
      if (p && p.collapseTo) clickSelect(p.collapseTo, p.ev, cfg.order());
      if (p && p.header && cfg.onHeaderClick) cfg.onHeaderClick(p.header, ev);
      cleanup();
    }
    function cancel() { if (drag) cleanup(); }
    document.addEventListener('keydown', function (ev) { if (drag && ev.key === 'Escape') { ev.stopPropagation(); cancel(); } }, true);

    /* external files */
    host.addEventListener('dragover', function (ev) { if (ev.dataTransfer && Array.prototype.indexOf.call(ev.dataTransfer.types || [], 'Files') >= 0) { ev.preventDefault(); host.classList.add('sw-filedrop'); } });
    host.addEventListener('dragleave', function (ev) { if (!host.contains(ev.relatedTarget)) host.classList.remove('sw-filedrop'); });
    host.addEventListener('drop', function (ev) {
      host.classList.remove('sw-filedrop');
      if (!ev.dataTransfer || !ev.dataTransfer.files || !ev.dataTransfer.files.length) return;
      ev.preventDefault();
      var it = itemOf(ev.target), at;
      if (it) { var i = idxOf(cfg.idOf(it)); var r = it.getBoundingClientRect(); at = (cfg.grid ? ev.clientX < r.left + r.width / 2 : ev.clientY < r.top + r.height / 2) ? i : i + 1; }
      dropFiles(ev.dataTransfer.files, at);
    });

    /* keyboard */
    host.addEventListener('keydown', function (ev) {
      if (ev.target.closest && ev.target.closest('input,textarea,[contenteditable="true"]')) return;
      var mod = ev.ctrlKey || ev.metaKey, k = ev.key, order = cfg.order(), sel = selectedIds(), cur = current(), ci = order.indexOf(cur), handled = true;
      function go(n, extend) {
        n = U.clamp(n, 0, order.length - 1); var id = order[n]; if (!id) return;
        if (extend) { var a = anchorId && order.indexOf(anchorId) >= 0 ? order.indexOf(anchorId) : ci; select(order.slice(Math.min(a, n), Math.max(a, n) + 1), { current: id, anchor: order[a] }); }
        else select([id], { current: id, anchor: id });
        var el = host.querySelector(cfg.itemSel + '[data-id="' + id + '"]'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      var cols = cfg.grid && cfg.columns ? Math.max(1, cfg.columns()) : 1;
      if (mod && !ev.shiftKey && (k === 'ArrowUp' || k === 'ArrowDown') && !cfg.grid) { moveBy(k === 'ArrowUp' ? 'up' : 'down'); }
      else if (mod && ev.shiftKey && (k === 'ArrowUp' || k === 'ArrowDown')) moveBy(k === 'ArrowUp' ? 'top' : 'bottom');
      else if (mod && cfg.grid && (k === 'ArrowLeft' || k === 'ArrowRight')) moveBy(k === 'ArrowLeft' ? 'up' : 'down');
      else if (k === 'ArrowUp') go(ci - cols, ev.shiftKey);
      else if (k === 'ArrowDown') go(ci + cols, ev.shiftKey);
      else if (k === 'ArrowLeft' && cfg.grid) go(ci - 1, ev.shiftKey);
      else if (k === 'ArrowRight' && cfg.grid) go(ci + 1, ev.shiftKey);
      else if (k === 'PageUp') go(ci - (cfg.pageSize ? cfg.pageSize() : 5), ev.shiftKey);
      else if (k === 'PageDown') go(ci + (cfg.pageSize ? cfg.pageSize() : 5), ev.shiftKey);
      else if (k === 'Home') go(0, ev.shiftKey);
      else if (k === 'End') go(order.length - 1, ev.shiftKey);
      else if (k === 'Delete' || k === 'Backspace') remove(sel);
      else if (k === 'Enter' && !mod) add(null, sel[sel.length - 1]);
      else if (mod && (k === 'a' || k === 'A') && !ev.shiftKey) selectAll();
      else if (mod && (k === 'd' || k === 'D')) duplicate(sel);
      else if (mod && (k === 'x' || k === 'X')) cut(sel);
      else if (mod && (k === 'c' || k === 'C') && !ev.shiftKey) copy(sel);
      else if (mod && (k === 'v' || k === 'V') && !ev.shiftKey) paste('dest');
      else if (k === 'F10' && ev.shiftKey || k === 'ContextMenu') { var el = host.querySelector(cfg.itemSel + '[data-id="' + cur + '"]'), r = el ? el.getBoundingClientRect() : host.getBoundingClientRect(); showContextMenu(r.left + 30, r.top + 20, cur); }
      else handled = false;
      if (handled) { ev.preventDefault(); ev.stopPropagation(); }
    });
    return { cancel: cancel, isDragging: function () { return !!drag; } };
  };

  /* slide thumbnail node scaled into a w-wide frame */
  var fitted = typeof WeakMap === 'function' ? new WeakMap() : null;
  UI.makeThumb = function (slideId, w) {
    var d = deck(), s = SW.model.findSlide(d, slideId), h = Math.round(w * d.size.h / d.size.w);
    var frame = U.el('div', { class: 'sw-thumb-frame', style: { width: w + 'px', height: h + 'px' } });
    var node = null;
    try {
      if (SW.render && SW.render.thumbnail) node = SW.render.thumbnail(slideId, w);
      else if (SW.render && SW.render.slide) node = SW.render.slide(d, s, { mode: 'thumb' });
    } catch (e) { console.error('[thumb]', e); }
    if (node && node.nodeType === 1) {
      if (node.parentNode) node.parentNode.removeChild(node);
      var nw = parseFloat(node.style.width) || (node.getBoundingClientRect && node.getBoundingClientRect().width) || d.size.w;
      if (Math.abs(nw - w) > 0.75) { node.style.transformOrigin = '0 0'; node.style.transform = 'scale(' + (w / nw) + ')'; if (fitted) fitted.set(node, 1); }
      else if (fitted && fitted.get(node)) { node.style.transform = ''; fitted.delete(node); }
      node.style.pointerEvents = 'none';
      node.style.position = node.style.position || 'absolute';
      frame.appendChild(node);
    } else {
      frame.classList.add('sw-thumb-fallback');
      frame.appendChild(U.el('div', { class: 'sw-thumb-fb-t' }, [s ? (SW.model.slideTitle(s) || '') : '']));
    }
    return frame;
  };
  UI.hasMotion = function (s) { return !!((s.transition && s.transition.type && s.transition.type !== 'none') || (s.anims && s.anims.length)); };
  UI.signature = function (s) { try { return JSON.stringify(s); } catch (e) { return String(Math.random()); } };
  UI.mastersSignature = function () { try { return JSON.stringify(deck().masters) + deck().size.w + 'x' + deck().size.h; } catch (e) { return ''; } };
  UI.contextItems = contextItems; UI.showContextMenu = showContextMenu; UI.clickSelect = clickSelect;
  UI.layoutMenu = layoutMenu; UI.layoutPreviewSvg = layoutPreviewSvg; UI.getAnchor = function () { return anchorId; };
  UI.scaledSlideNode = scaledSlideNode;

  /* ============================================================ public API */
  SW.slides = {
    ids: ids, selectedIds: selectedIds, current: current, select: select, selectAll: selectAll,
    add: add, duplicate: duplicate, remove: remove, move: move, copyTo: copyTo, moveBy: moveBy,
    copy: copy, cut: cut, paste: paste, canPaste: canPaste, hide: hide, reuse: reuse, reuseFromDeck: reuseFromDeck, dropFiles: dropFiles,
    layoutForNew: layoutForNew, cloneSlide: cloneSlide, normalizeSections: normalizeSections, groups: groups, ui: UI
  };

  /* ============================================================ commands */
  function hasDeck() { return !!deck(); }
  function reg(id, def) { def.isEnabled = def.isEnabled || hasDeck; SW.cmd.register(id, def); }
  SW.onReady(function () {
    reg('slide.new', { label: 'New Slide', shortcut: 'Mod+m', icon: 'p-newslide', global: true, run: function () { add(null); } });
    reg('slide.newWithLayout', { label: 'New Slide with Layout', run: function (a) { add(a && (a.layoutId || a.id || (typeof a === 'string' ? a : null))); } });
    reg('slide.duplicate', { label: 'Duplicate Slide', shortcut: 'Mod+Shift+d', icon: 'p-duplicate', run: function () { duplicate(); } });
    reg('slide.delete', { label: 'Delete Slide', icon: 'delete', run: function () { remove(); } });
    reg('slide.moveUp', { label: 'Move Slide Up', run: function () { moveBy('up'); } });
    reg('slide.moveDown', { label: 'Move Slide Down', run: function () { moveBy('down'); } });
    reg('slide.moveTop', { label: 'Move Slide to Beginning', run: function () { moveBy('top'); } });
    reg('slide.moveBottom', { label: 'Move Slide to End', run: function () { moveBy('bottom'); } });
    reg('slide.hide', { label: 'Hide Slide', icon: 'p-hide', run: function () { hide(); }, isActive: function () { var s = selectedIds(); return !!s.length && s.every(function (id) { return SW.model.findSlide(deck(), id).hidden; }); } });
    reg('slide.copy', { label: 'Copy Slide', run: function () { copy(); } });
    reg('slide.cut', { label: 'Cut Slide', run: function () { cut(); } });
    reg('slide.paste', { label: 'Paste Slide', run: function () { return paste('dest'); } });
    reg('slide.pasteKeep', { label: 'Paste (Keep Source Formatting)', run: function () { return paste('keep'); } });
    reg('slide.pasteDest', { label: 'Paste (Use Destination Theme)', run: function () { return paste('dest'); } });
    reg('slide.selectAll', { label: 'Select All Slides', run: selectAll });
    reg('slide.reuse', { label: 'Reuse Slides...', icon: 'p-reuse', run: function () { return reuse(); } });
    reg('slide.applyLayout', { label: 'Layout', run: function (a) {
      var lid = a && (a.layoutId || a.id || (typeof a === 'string' ? a : null)); if (!lid) return;
      if (SW.design && SW.design.applyLayout) SW.design.applyLayout(selectedIds(), lid);
      else SW.store.mutate('Change Layout', function (dk) { selectedIds().forEach(function (id) { SW.model.findSlide(dk, id).layoutId = lid; }); });
    } });
    reg('slide.fromOutline', { label: 'Slides from Outline...', run: function () {
      U.pickFiles('.txt,.md,.text,.outline', false).then(function (files) {
        if (!files.length) return;
        U.readFile(files[0], 'text').then(function (txt) { if (SW.outline && SW.outline.insertFromText) SW.outline.insertFromText(txt, { after: selectedIds().slice(-1)[0] }); });
      });
    } });
    regRibbon();
  }, 70);

  function regRibbon() {
    if (!SW.ribbon || !SW.ribbon.addGroup) return;
    SW.icons && SW.icons.register && [
      ['p-newslide', '<rect x="3.5" y="5" width="13" height="10" rx="1.2"/><path d="M6 18h8M18 3v7M14.5 6.5h7" class="acc"/>'],
      ['p-duplicate', '<rect x="4" y="6" width="11" height="8" rx="1"/><rect x="8" y="10" width="11" height="8" rx="1" fill="var(--sw-surface,#fff)"/>'],
      ['p-layout', '<rect x="3.5" y="4.5" width="17" height="15" rx="1.2"/><path d="M3.5 9.5h17M10 9.5v10"/>'],
      ['p-reset', '<rect x="4" y="5" width="16" height="13" rx="1.2"/><path d="M9 12a3.2 3.2 0 1 1 1 2.3M9 9.3V12h2.7"/>'],
      ['p-section', '<path d="M3.5 6h6l1.5 2h9.5v10h-17z"/><path d="M7 13h10" class="acc"/>'],
      ['p-hide', '<rect x="4" y="5" width="16" height="12" rx="1.2"/><path d="M3 20L21 3" />'],
      ['p-reuse', '<rect x="3.5" y="4" width="12" height="9" rx="1"/><path d="M17 11v5.5H8M11 14l-3 2.5L11 19" />'],
      ['p-outline', '<path d="M4 6h16M8 11h12M8 15h12M4 19h16"/>'],
      ['p-comment', '<path d="M4 5h16v11H11l-4.5 3.5V16H4z"/>'],
      ['p-background', '<rect x="4" y="5" width="16" height="13" rx="1.2"/><path d="M4 15l5-4 4 3 3-2 4 3" />']
    ].forEach(function (p) { SW.icons.register(p[0], p[1]); });

    SW.ribbon.addGroup('home', { id: 'slides', label: 'Slides', order: 20, controls: [
      { type: 'split', id: 'p-newslide', label: 'New Slide', icon: 'p-newslide', size: 'large', cmd: 'slide.new', tooltip: 'New Slide (Ctrl+M)', menu: function () { return layoutMenu('new'); } },
      { type: 'col', controls: [
        { type: 'menu', id: 'p-layout', label: 'Layout', icon: 'p-layout', size: 'small', menu: function () { return layoutMenu('apply'); } },
        { type: 'button', id: 'p-reset', label: 'Reset', icon: 'p-reset', size: 'small', cmd: 'slide.reset' },
        { type: 'menu', id: 'p-sectionmenu', label: 'Section', icon: 'p-section', size: 'small', menu: function () { return SW.sections && SW.sections.menuItems ? SW.sections.menuItems() : []; } }
      ] }
    ] });
    SW.ribbon.addGroup('insert', { id: 'insert-slides', label: 'Slides', order: 10, controls: [
      { type: 'split', id: 'p-newslide-ins', label: 'New Slide', icon: 'p-newslide', size: 'large', cmd: 'slide.new', menu: function () { return layoutMenu('new'); } }
    ] });
  }

  /* focus area routing (E's clipboard commands read SW.focusArea) */
  SW.focusArea = 'stage';
  document.addEventListener('focusin', function (ev) { areaFrom(ev.target); }, true);
  document.addEventListener('pointerdown', function (ev) { areaFrom(ev.target); }, true);
  function areaFrom(t) {
    if (!t || !t.closest) return;
    if (t.closest('#sw-thumbs,#sw-view-sorter')) SW.focusArea = 'thumbs';
    else if (t.closest('#sw-view-outline')) SW.focusArea = 'outline';
    else if (t.closest('#sw-notes,#sw-view-notes')) SW.focusArea = 'notes';
    else if (t.closest('#sw-sidepane,#sw-ribbon,#sw-titlebar,#sw-statusbar,#sw-overlays')) { /* keep previous */ }
    else SW.focusArea = 'stage';
  }
})();
