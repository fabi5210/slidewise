/* js/ui/comments.js — OWNER: P agent. Comment threads: pane, pins on the slide, commands.
   Public: SW.comments.add(text, slideId) -> id, reply(cid, text), edit(cid, text), resolve(cid, bool), remove(cid), removeAll(scope), go(dir) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  var activeId = null, draft = false, refreshPane = null;
  function st() { return SW.store.state; }
  function deck() { return st().deck; }
  function author() { return (SW.settings && SW.settings.get('userName')) || 'You'; }
  function initials(n) { return String(n || '?').split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase(); }
  function locate(d, cid) {
    for (var i = 0; i < d.slides.length; i++) { var l = d.slides[i].comments || []; for (var j = 0; j < l.length; j++) if (l[j].id === cid) return { slide: d.slides[i], list: l, c: l[j], index: j }; }
    return null;
  }
  function change(label, cid, fn) { SW.store.mutate(label, function (d) { var h = locate(d, cid); if (h) fn(h); }); }

  function add(text, slideId) {
    text = String(text || '').trim(); if (!text) return null;
    var id = U.uid('cm'), sel = SW.store.selectedElements()[0], pos = {};
    if (sel) { var g = SW.model.geom(deck(), SW.store.container(), sel); pos = { x: g.x + g.w, y: g.y }; }
    SW.store.mutate('New Comment', function (d) {
      var s = SW.model.findSlide(d, slideId || st().currentSlideId); if (!s) return;
      s.comments = s.comments || [];
      var n = s.comments.length;
      s.comments.push({ id: id, author: author(), initials: initials(author()), text: text, date: new Date().toISOString(), resolved: false, x: pos.x != null ? pos.x : d.size.w - 40 - n * 28, y: pos.y != null ? pos.y : 16, replies: [] });
    });
    activeId = id;
    return id;
  }
  function reply(cid, text) { text = String(text || '').trim(); if (text) change('Reply to Comment', cid, function (h) { (h.c.replies = h.c.replies || []).push({ id: U.uid('rp'), author: author(), text: text, date: new Date().toISOString() }); }); }
  function edit(cid, text) { text = String(text || '').trim(); if (text) change('Edit Comment', cid, function (h) { h.c.text = text; }); }
  function resolve(cid, v) { change(v ? 'Resolve Comment' : 'Reopen Comment', cid, function (h) { h.c.resolved = !!v; }); }
  function remove(cid) { change('Delete Comment', cid, function (h) { h.list.splice(h.index, 1); }); if (activeId === cid) activeId = null; }
  function removeAll(scope) { SW.store.mutate('Delete All Comments', function (d) { d.slides.forEach(function (s) { if (scope === 'deck' || s.id === st().currentSlideId) s.comments = []; }); }); }
  function all() { var out = []; deck().slides.forEach(function (s) { (s.comments || []).forEach(function (c) { out.push({ slide: s.id, c: c }); }); }); return out; }
  function go(dir) {
    var l = all(); if (!l.length) { SW.ui.toast('There are no comments in this presentation'); return; }
    var i = l.map(function (x) { return x.c.id; }).indexOf(activeId);
    if (i < 0) {   // nearest comment from the current slide
      var cur = SW.model.slideIndex(deck(), st().currentSlideId);
      var cands = l.filter(function (x) { var k = SW.model.slideIndex(deck(), x.slide); return dir > 0 ? k >= cur : k <= cur; });
      i = l.indexOf(cands.length ? cands[dir > 0 ? 0 : cands.length - 1] : l[dir > 0 ? 0 : l.length - 1]);
    } else i = (i + dir + l.length) % l.length;
    activeId = l[i].c.id; SW.store.setCurrentSlide(l[i].slide); show();
  }
  function show() { if (!SW.ui.pane) return; SW.ui.pane.show('comments'); if (refreshPane) refreshPane(); pins(); }

  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  function composer(placeholder, label, onPost, onCancel, value) {
    var ta = el('textarea', { class: 'sw-cm-input', rows: '2', placeholder: placeholder, 'aria-label': placeholder });
    ta.value = value || '';
    function post() { if (ta.value.trim()) onPost(ta.value); }
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); post(); } else if (e.key === 'Escape' && onCancel) { e.preventDefault(); onCancel(); } });
    return el('div', { class: 'sw-cm-compose' }, [ta, el('div', { class: 'sw-cm-actions' }, [el('button', { class: 'sw-btn primary', type: 'button', text: label, onclick: post }), onCancel ? el('button', { class: 'sw-btn', type: 'button', text: 'Cancel', onclick: onCancel }) : null])]);
  }
  function link(text, fn) { return el('button', { class: 'sw-link', type: 'button', text: text, onclick: function (e) { e.stopPropagation(); fn(); } }); }
  function head(who, date) { return el('div', { class: 'sw-cm-head' }, [el('span', { class: 'sw-cm-avatar', text: initials(who) }), el('span', {}, [el('b', { text: who || 'Unknown' }), el('small', { text: when(date) })])]); }
  function renderPane(box) {
    var editing = null;
    function draw() {
      var s = SW.store.currentSlide(); box.textContent = ''; box.classList.add('sw-cm-pane');
      box.appendChild(el('div', { class: 'sw-cm-top' }, [el('button', { class: 'sw-btn primary', type: 'button', text: '+ New', onclick: function () { draft = true; draw(); } }),
        el('button', { class: 'sw-btn', type: 'button', text: '‹ Previous', onclick: function () { go(-1); } }), el('button', { class: 'sw-btn', type: 'button', text: 'Next ›', onclick: function () { go(1); } })]));
      if (draft) {
        var c0 = composer('Start a conversation', 'Post', function (v) { draft = false; add(v); }, function () { draft = false; draw(); });
        box.appendChild(c0); setTimeout(function () { c0.querySelector('textarea').focus(); }, 0);
      }
      var list = (s && s.comments) || [];
      if (!list.length && !draft) box.appendChild(el('div', { class: 'sw-pane-empty', text: 'No comments on this slide.' }));
      list.forEach(function (c) {
        var card = el('div', { class: 'sw-cm-card' + (c.resolved ? ' resolved' : '') + (c.id === activeId ? ' active' : ''), onclick: function () { if (activeId !== c.id) { activeId = c.id; draw(); pins(); } } }, [head(c.author, c.date)]);
        if (editing === c.id) card.appendChild(composer('Edit comment', 'Save', function (v) { editing = null; edit(c.id, v); }, function () { editing = null; draw(); }, c.text));
        else card.appendChild(el('div', { class: 'sw-cm-text', text: c.text }));
        card.appendChild(el('div', { class: 'sw-cm-actions' }, [link(c.resolved ? 'Reopen' : 'Resolve', function () { resolve(c.id, !c.resolved); }), link('Edit', function () { editing = c.id; draw(); }), link('Delete', function () { remove(c.id); })]));
        (c.replies || []).forEach(function (r) { card.appendChild(el('div', { class: 'sw-cm-reply' }, [head(r.author, r.date), el('div', { class: 'sw-cm-text', text: r.text })])); });
        if (!c.resolved && c.id === activeId && editing !== c.id) card.appendChild(composer('Reply', 'Reply', function (v) { reply(c.id, v); }));
        box.appendChild(card);
      });
    }
    refreshPane = draw; draw();
    var offs = [SW.bus.on('deck:change', draw), SW.bus.on('slide:change', draw)];
    return function () { refreshPane = null; offs.forEach(function (f) { f(); }); };
  }

  function pins() {
    var E = SW.editor; if (!E || !E.layer || !E.fromSlideCoords) return;
    var layer; try { layer = E.layer('comments'); } catch (e) { return; }
    if (!layer) return;
    layer.textContent = '';
    var s = SW.store.currentSlide(); if (!s || st().editing.kind !== 'slide') return;
    var origin = layer.getBoundingClientRect();
    (s.comments || []).forEach(function (c) {
      if (c.resolved) return;
      var p = E.fromSlideCoords(c.x || 0, c.y || 0);
      layer.appendChild(el('button', { class: 'sw-cm-pin' + (c.id === activeId ? ' active' : ''), type: 'button', title: c.author + ': ' + c.text, text: c.initials || initials(c.author),
        style: { left: (p.x - origin.left) + 'px', top: (p.y - origin.top) + 'px' },
        onpointerdown: function (e) { e.stopPropagation(); }, onclick: function (e) { e.stopPropagation(); activeId = c.id; show(); } }));
    });
  }

  SW.comments = { add: add, reply: reply, edit: edit, resolve: resolve, remove: remove, removeAll: removeAll, go: go, all: all };
  SW.onReady(function () {
    if (SW.ui && SW.ui.pane) SW.ui.pane.register({ id: 'comments', title: 'Comments', render: renderPane });
    var has = function () { return !!all().length; };
    var hasHere = function () { var s = SW.store.currentSlide(); return !!(s && s.comments && s.comments.length); };
    SW.cmd.register('comment.new', { label: 'New Comment', icon: 'p-comment', shortcut: 'Mod+Alt+m', global: true, run: function () { draft = true; show(); } });
    SW.cmd.register('comment.pane', { label: 'Show Comments', icon: 'p-comment', run: function () { SW.ui.pane.toggle('comments'); }, isActive: function () { return SW.ui.pane.current() === 'comments'; } });
    SW.cmd.register('comment.delete', { label: 'Delete Comment', icon: 'delete', isEnabled: hasHere, run: function () { var s = SW.store.currentSlide(); var c = s.comments.filter(function (x) { return x.id === activeId; })[0] || s.comments[0]; remove(c.id); } });
    SW.cmd.register('comment.deleteSlide', { label: 'Delete All Comments on This Slide', isEnabled: hasHere, run: function () { removeAll('slide'); } });
    SW.cmd.register('comment.deleteAll', { label: 'Delete All Comments in This Presentation', isEnabled: has, run: function () { removeAll('deck'); } });
    SW.cmd.register('comment.next', { label: 'Next Comment', icon: 'p-next', isEnabled: has, run: function () { go(1); } });
    SW.cmd.register('comment.prev', { label: 'Previous Comment', icon: 'p-prev', isEnabled: has, run: function () { go(-1); } });
    if (SW.editor && SW.editor.onOverlay) SW.editor.onOverlay(pins);
    SW.bus.on('deck:change', function () { requestAnimationFrame(pins); });
    SW.bus.on('slide:change', function () { activeId = null; requestAnimationFrame(pins); });
  }, 75);
  if (SW.icons) {
    SW.icons.register('p-prev', '<path d="M4 5h16v11H11l-4.500 3.500V16H4zM13 8l-3 2.500 3 2.500"/>');
    SW.icons.register('p-next', '<path d="M4 5h16v11H11l-4.500 3.500V16H4zM11 8l3 2.500-3 2.500"/>');
  }
})();
