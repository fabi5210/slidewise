(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  function create(frame, size, settings) {
    var svg = U.svgEl('svg', { class: 'sw-show-ink', viewBox: '0 0 ' + size.w + ' ' + size.h, 'aria-hidden': 'true' });
    var group = U.svgEl('g'), dot = U.svgEl('circle', { r: 5, fill: settings.laserColor || '#ff3131', class: 'sw-show-laser' });
    svg.append(group, dot);
    frame.append(svg);
    var strokes = new Map(), slideId, mode = 'arrow', line, pointer, swallowed = false, visible = true;
    var pen = settings.penColor || '#ff3131', marker = settings.highlighterColor || '#ffff00';
    function color(value) {
      if (value) { if (mode === 'highlighter') marker = value; else if (mode === 'laser') dot.setAttribute('fill', value); else pen = value; }
      return mode === 'highlighter' ? marker : mode === 'laser' ? dot.getAttribute('fill') : pen;
    }
    function attach(id) {
      line = null; pointer = null; slideId = id;
      if (!strokes.has(id)) strokes.set(id, []);
      group.replaceChildren();
      strokes.get(id).forEach(function (stroke) { group.append(stroke.node); });
      dot.style.visibility = 'hidden';
    }
    function tool(value) {
      if (value && ['arrow', 'pen', 'laser', 'highlighter', 'eraser'].includes(value)) {
        mode = value;
        frame.dataset.pointer = value;
        if (value !== 'laser') dot.style.visibility = 'hidden';
      }
      return mode;
    }
    function point(event) {
      var rect = frame.getBoundingClientRect();
      return { x: U.clamp((event.clientX - rect.left) * size.w / rect.width, 0, size.w), y: U.clamp((event.clientY - rect.top) * size.h / rect.height, 0, size.h) };
    }
    function laser(p) { dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y); dot.style.visibility = 'visible'; }
    function erase(p) {
      var list = strokes.get(slideId);
      if (!list) return;
      if (!p) { list.length = 0; group.replaceChildren(); return; }
      for (var i = list.length - 1; i >= 0; i--) {
        if (list[i].points.some(function (q) { return Math.hypot(p.x - q.x, p.y - q.y) < 15; })) {
          list[i].node.remove(); list.splice(i, 1); return;
        }
      }
    }
    function down(event) {
      swallowed = false;
      if (event.button !== 0 || !slideId || event.target.closest('audio,video')) return;
      var kind = event.ctrlKey && mode === 'arrow' ? 'laser' : mode;
      if (kind === 'arrow') return;
      event.preventDefault();
      pointer = event.pointerId;
      swallowed = true;
      frame.setPointerCapture?.(pointer);
      var p = point(event);
      if (kind === 'laser') laser(p);
      else if (kind === 'eraser') erase(p);
      else {
        var c = kind === 'highlighter' ? marker : pen;
        var width = kind === 'highlighter' ? 13 : 3;
        var alpha = kind === 'highlighter' ? .4 : 1;
        var d = 'M ' + p.x + ' ' + p.y + ' l .01 0';
        var node = U.svgEl('path', { d: d, stroke: c, 'stroke-width': width, 'stroke-opacity': alpha, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
        line = { node: node, d: d, points: [p], color: c, width: width, alpha: alpha, tool: kind };
        group.append(node); strokes.get(slideId).push(line);
      }
    }
    function move(event) {
      var p = point(event);
      if (mode === 'laser' || (event.ctrlKey && pointer === event.pointerId && mode === 'arrow')) laser(p);
      else if (pointer === event.pointerId && mode === 'eraser') erase(p);
      if (line && pointer === event.pointerId) {
        var prev = line.points[line.points.length - 1];
        if (Math.hypot(p.x - prev.x, p.y - prev.y) < 1) return;
        line.points.push(p);
        line.d += ' L ' + U.round(p.x) + ' ' + U.round(p.y);
        line.node.setAttribute('d', line.d);
      }
    }
    function up() { line = null; pointer = null; if (mode !== 'laser') dot.style.visibility = 'hidden'; }
    function leave() { dot.style.visibility = 'hidden'; }
    frame.addEventListener('pointerdown', down);
    frame.addEventListener('pointermove', move);
    frame.addEventListener('pointerup', up);
    frame.addEventListener('pointercancel', up);
    frame.addEventListener('pointerleave', leave);
    return {
      attach: attach, tool: tool, color: color,
      erase: function () { erase(); },
      toggle: function () { visible = !visible; group.style.display = visible ? '' : 'none'; },
      consumeClick: function () { var value = swallowed; swallowed = false; return value; },
      dispose: function () {
        var data = [];
        frame.removeEventListener('pointerdown', down);
        frame.removeEventListener('pointermove', move);
        frame.removeEventListener('pointerup', up);
        frame.removeEventListener('pointercancel', up);
        frame.removeEventListener('pointerleave', leave);
        svg.remove();
        strokes.forEach(function (items, id) { if (items.length) data.push({ id: id, items: items }); });
        return data.length ? data : null;
      }
    };
  }
  async function offerKeep(data) {
    var deck = SW.store.deck();
    var keep = SW.ui?.confirm ? await SW.ui.confirm('Keep your ink annotations?', { title: 'Slide Show Ink', okLabel: 'Keep', cancelLabel: 'Discard' }) : window.confirm('Keep your ink annotations?');
    if (!keep || deck !== SW.store.deck()) return;
    SW.store.mutate('Keep Slide Show Ink', function (target) {
      data.forEach(function (entry) {
        var slide = SW.model.findSlide(target, entry.id);
        if (!slide) return;
        slide.elements.push(SW.model.newElement('ink', { x: 0, y: 0, w: target.size.w, h: target.size.h, name: 'Slide Show Ink', paths: entry.items.map(function (item) {
          return { d: item.d, color: item.color, w: U.pxToPt(item.width), alpha: item.alpha, tool: item.tool };
        }) }));
      });
    });
  }
  SW.showInk = { create: create, offerKeep: offerKeep };
})();
