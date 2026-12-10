/* js/show/anim-pane.js — OWNER: T agent. Animation pane, on-slide order tags, extra anim.* commands. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, A = SW.anim;

  function slide() { return SW.store.currentSlide(); }
  function list() { return A.list(); }
  function targetName(anim) {
    var hit = SW.store.find(anim.target), el = hit && hit.el;
    if (!el) return 'Object';
    var text = el.text ? SW.model.textOf(el.text).trim().split('\n')[typeof anim.para === 'number' ? anim.para : 0] : '';
    return (el.name || el.type) + (text ? ': ' + text.slice(0, 40) : '');
  }
  /* click numbers: 0 = plays automatically after the slide appears */
  function numbers() {
    var n = 0, out = {};
    list().forEach(function (a) { if (!a.trigger || a.trigger === 'click') n++; out[a.id] = n; });
    return out;
  }
  function option(patch) {
    var a = A.current();
    if (a) A.patch('Change Effect Options', { opts: Object.assign({}, a.opts, patch) });
  }
  function textBuild(mode) {
    var a = A.current();
    if (!a) return;
    var hit = SW.store.find(a.target), paras = hit && hit.el.text && hit.el.text.paras || [], target = a.target;
    var template = U.clone(a);
    SW.store.mutate('Change Animation Sequence', function () {
      var s = slide(), at = s.anims.findIndex(function (x) { return x.target === target && x.effect === template.effect && x.cat === template.cat; });
      s.anims = s.anims.filter(function (x) { return !(x.target === target && x.effect === template.effect && x.cat === template.cat); });
      var made = [];
      if (mode === 'paragraph') paras.forEach(function (p, i) {
        if (!(p.runs || []).some(function (r) { return r.t; })) return;
        made.push(Object.assign(U.clone(template), { id: U.uid('anim'), para: i, trigger: 'click' }));
      });
      if (!made.length) made.push(Object.assign(U.clone(template), { id: U.uid('anim'), para: mode === 'all' ? 'all' : null }));
      s.anims.splice.apply(s.anims, [Math.max(0, at), 0].concat(made));
    });
  }
  function trigger(id) {
    var a = A.current();
    if (!a) return;
    var opts = Object.assign({}, a.opts);
    if (id) opts.clickTarget = id; else delete opts.clickTarget;
    A.patch('Change Animation Trigger', { opts: opts });
  }
  function drawPath() {
    if (!SW.store.state.selection.length || !SW.ui.dialog) return;
    var W = 520, H = 300, points = [], drawing = false;
    var size = SW.store.deck().size;
    var line = U.svgEl('polyline', { fill: 'none', stroke: '#2467a8', 'stroke-width': 3 });
    var svg = U.svgEl('svg', { class: 'sw-anim-path-editor', width: W, height: H, viewBox: '0 0 ' + W + ' ' + H }, [
      U.svgEl('circle', { cx: W / 2, cy: H / 2, r: 6, fill: '#237b55' }), line]);
    function add(event) {
      var r = svg.getBoundingClientRect();
      points.push([U.round(event.clientX - r.left - W / 2, 1), U.round(event.clientY - r.top - H / 2, 1)]);
      line.setAttribute('points', points.map(function (p) { return (p[0] + W / 2) + ',' + (p[1] + H / 2); }).join(' '));
    }
    svg.addEventListener('pointerdown', function (e) { drawing = true; points = [[0, 0]]; svg.setPointerCapture(e.pointerId); add(e); });
    svg.addEventListener('pointermove', function (e) { if (drawing) add(e); });
    svg.addEventListener('pointerup', function () { drawing = false; });
    SW.ui.dialog({ title: 'Draw Motion Path', width: W + 44, body: U.el('div', {}, [U.el('p', { text: 'Drag from the green dot (the object’s position).' }), svg]), buttons: [
      { label: 'Cancel', cancel: true },
      { label: 'OK', primary: true, onClick: function () {
        if (points.length < 2) return false;
        var k = size.w / W;
        SW.cmd.run('anim.select', { effect: 'custom', cat: 'path', path: points.map(function (p, i) { return (i ? 'L' : 'M') + U.round(p[0] * k, 1) + ' ' + U.round(p[1] * k, 1); }).join(' ') });
      } }
    ] });
  }

  function paneRender(container) {
    function paint() {
      var items = list(), nums = numbers(), current = A.current();
      var root = U.el('div', { class: 'sw-anim-pane' });
      function tool(label, cmd, title, args) {
        var b = U.el('button', { type: 'button', class: 'sw-btn', text: label, title: title || label, onclick: function () { SW.cmd.run(cmd, args); } });
        b.disabled = !items.length;
        return b;
      }
      root.append(U.el('div', { class: 'sw-anim-toolbar' }, [
        tool(current ? '▶ Play From' : '▶ Play All', 'anim.preview', 'Play', current ? { id: current.id } : undefined),
        tool('▲', 'anim.moveEarlier', 'Move Earlier'), tool('▼', 'anim.moveLater', 'Move Later'), tool('Remove', 'anim.remove', 'Remove')
      ]));
      if (!items.length) root.append(U.el('p', { text: 'No animations on this slide. Select an object, then choose an effect on the Animations tab.' }));
      var total = Math.max.apply(null, [1].concat(items.map(function (a) { return (+a.delay || 0) + (+a.dur || 0); })));
      var rows = U.el('div', { role: 'listbox', 'aria-label': 'Animation order' });
      items.forEach(function (a, index) {
        var effect = A.get(a.effect, a.cat);
        var label = targetName(a);
        var bar = U.el('span', { style: { marginLeft: ((+a.delay || 0) / total * 100) + '%', width: ((+a.dur || 0) / total * 100) + '%' } });
        var row = U.el('div', { class: 'sw-anim-row', role: 'option', tabindex: '0', draggable: 'true', 'data-anim': a.id,
          'aria-selected': current && current.id === a.id ? 'true' : 'false',
          title: (effect ? effect.label : a.effect) + ' · ' + ({ with: 'With Previous', after: 'After Previous' }[a.trigger] || 'On Click') + ' · ' + a.dur + 's' }, [
          U.el('span', { text: !a.trigger || a.trigger === 'click' ? String(nums[a.id]) : a.trigger === 'after' ? '◷' : '' }),
          U.el('span', { class: 'sw-show-effect-glyph', 'data-cat': a.cat, text: '★' }),
          U.el('span', { class: 'sw-anim-label', text: label }),
          U.el('span', { class: 'sw-anim-track', 'data-cat': a.cat }, [bar])
        ]);
        row.addEventListener('click', function () { A.choose(a.id); paint(); SW.ribbon.refresh(); });
        row.addEventListener('keydown', function (e) {
          if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); SW.cmd.run('anim.remove', { id: a.id }); }
          else if (e.key === 'Enter') { e.preventDefault(); A.choose(a.id); paint(); }
        });
        row.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/sw-anim', a.id); });
        row.addEventListener('dragover', function (e) { e.preventDefault(); });
        row.addEventListener('drop', function (e) {
          e.preventDefault(); e.stopPropagation();
          var id = e.dataTransfer.getData('text/sw-anim');
          if (id) SW.cmd.run('anim.move', { id: id, to: index });
        });
        rows.append(row);
      });
      root.append(rows);
      container.replaceChildren(root);
    }
    paint();
    var offs = ['deck:change', 'selection:change', 'slide:change', 'anim:selection'].map(function (name) { return SW.bus.on(name, paint); });
    return function () { offs.forEach(function (off) { off(); }); };
  }

  /* numbered tags beside animated objects while the Animations tab or pane is open */
  var layer = null, scheduled = false;
  function drawTags() {
    scheduled = false;
    if (layer) { layer.remove(); layer = null; }
    var visible = SW.ribbon.activeTab && SW.ribbon.activeTab() === 'animations' || SW.ui.pane.current() === 'animation';
    var st = SW.store.state;
    if (!visible || st.presenting || st.view !== 'normal' || st.editing.kind !== 'slide' || !list().length) return;
    var host = SW.editor && SW.editor.overlayLayer && SW.editor.overlayLayer();
    if (!host) return;
    layer = U.el('div', { class: 'sw-anim-tag-layer' });
    host.append(layer);
    var base = layer.getBoundingClientRect(), nums = numbers(), used = {};
    list().forEach(function (a) {
      var node = SW.editor.elementNode && SW.editor.elementNode(a.target);
      if (!node) return;
      var r = node.getBoundingClientRect(), row = used[a.target] = (used[a.target] || 0) + 1;
      var tag = U.el('button', { type: 'button', class: 'sw-anim-tag', 'data-cat': a.cat, text: String(nums[a.id]), title: 'Animation ' + nums[a.id] });
      tag.style.left = (r.left - base.left - 22) + 'px';
      tag.style.top = (r.top - base.top + (row - 1) * 20) + 'px';
      tag.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      tag.addEventListener('click', function (e) { e.stopPropagation(); A.choose(a.id); });
      layer.append(tag);
    });
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () { requestAnimationFrame(drawTags); });
  }

  function move(delta) { return function () { var a = A.current() || list()[0]; if (a) SW.cmd.run('anim.move', { id: a.id, delta: delta }); }; }
  function position(delta) {
    var a = A.current(), i = a ? list().findIndex(function (x) { return x.id === a.id; }) : -1;
    return i >= 0 && i + delta >= 0 && i + delta < list().length;
  }
  SW.cmd.registerMany({
    'anim.pane': { label: 'Animation Pane', isActive: function () { return SW.ui.pane.current() === 'animation'; }, run: function () { SW.ui.pane.toggle('animation'); schedule(); SW.ribbon.refresh(); } },
    'anim.option': { label: 'Effect Option', run: option },
    'anim.textBuild': { label: 'Text Animation Sequence', run: textBuild },
    'anim.trigger': { label: 'Animation Trigger', run: trigger },
    'anim.customPath': { label: 'Draw Custom Path', run: drawPath },
    'anim.moveEarlier': { label: 'Move Earlier', isEnabled: function () { return position(-1); }, run: move(-1) },
    'anim.moveLater': { label: 'Move Later', isEnabled: function () { return position(1); }, run: move(1) }
  });
  SW.onReady(function () {
    SW.ui.pane.register({ id: 'animation', title: 'Animation Pane', width: 300, render: paneRender, onHide: schedule, onShow: schedule });
    ['deck:change', 'selection:change', 'slide:change', 'ribbon:tab', 'state:change', 'zoom:change', 'view:change', 'show:end'].forEach(function (name) { SW.bus.on(name, schedule); });
    window.addEventListener('resize', schedule);
  }, 70);
})();
