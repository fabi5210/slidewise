(function () {
  'use strict';
  var SW = window.SW,
    E = SW.editor,
    S = SW.store,
    U = SW.util,
    P = SW.shapes.pathUtil;
  var vertices = [],
    mode = null,
    editId = null,
    activePoint = null;
  function xy(p) {
    return U.round(p.x) + ' ' + U.round(p.y);
  }
  function path(points, closed, curve) {
    if (!points.length) return '';
    var d = 'M' + xy(points[0]);
    for (var i = 1; i < points.length; i++) {
      if (curve && points.length > 2) {
        var a = points[i - 1],
          b = points[i],
          before = points[Math.max(0, i - 2)],
          after = points[Math.min(points.length - 1, i + 1)];
        d +=
          'C' +
          xy({ x: a.x + (b.x - before.x) / 6, y: a.y + (b.y - before.y) / 6 }) +
          ' ' +
          xy({ x: b.x - (after.x - a.x) / 6, y: b.y - (after.y - a.y) / 6 }) +
          ' ' +
          xy(b);
      } else d += 'L' + xy(points[i]);
    }
    return d + (closed ? 'Z' : '');
  }
  E.strokePath = path;
  function finish(close) {
    if (vertices.length < 2) {
      E.setTool(null);
      return;
    }
    var bbox = E.geo.aabbOfPoints(vertices),
      d = path(
        vertices.map(function (p) {
          return { x: p.x - bbox.x, y: p.y - bbox.y };
        }),
        close,
        mode === 'curve'
      );
    bbox.w = Math.max(1, bbox.w);
    bbox.h = Math.max(1, bbox.h);
    var t = S.state.tool;
    vertices = [];
    E.clearDrawingPreview();
    if (!t.lock) E.setTool(null);
    SW.shapes.insertShape(
      Object.assign({}, bbox, {
        prst: 'rect',
        custGeom: { w: bbox.w, h: bbox.h, closed: close, paths: [{ d: d, fill: close, stroke: true }] },
        fill: close ? { type: 'solid', color: { scheme: 'accent1' } } : { type: 'none' },
        props: { openPath: !close }
      })
    );
  }
  ['freeform', 'curve', 'scribble'].forEach(function (kind) {
    E.registerTool(kind, {
      onDown: function (p) {
        mode = kind;
        if (!vertices.length || kind === 'scribble') vertices = [p];
      },
      onMove: function (p) {
        if (
          kind === 'scribble' ||
          (kind === 'freeform' &&
            vertices.length &&
            Math.hypot(vertices.at(-1).x - p.x, vertices.at(-1).y - p.y) > 4 / E.scale())
        )
          vertices.push(p);
        E.previewPath(path(vertices.concat([p]), false, kind === 'curve'));
      },
      onUp: function (p, ev) {
        var nearFirst =
          vertices.length > 2 && Math.hypot(p.x - vertices[0].x, p.y - vertices[0].y) < 8 / E.scale();
        if (nearFirst) {
          finish(true);
          return;
        }
        var last = vertices.at(-1);
        if (last && Math.hypot(last.x - p.x, last.y - p.y) > 1) vertices.push(p);
        if (kind === 'scribble' || ev.detail >= 2) finish(false);
        else E.previewPath(path(vertices, false, kind === 'curve'));
      }
    });
  });
  SW.onReady(function () {
    E.viewport().addEventListener('dblclick', function () {
      if (vertices.length && S.state.tool) finish(false);
    });
  }, 40);
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && vertices.length && S.state.tool) {
      ev.preventDefault();
      finish(false);
    }
    if (ev.key === 'Escape' && editId) {
      editId = null;
      E.refreshOverlay();
    }
  });
  SW.bus.on('state:change', function (ev) {
    if (ev.keys.includes('tool')) vertices = [];
  });
  function can() {
    return (
      S.selectedElements().length === 1 &&
      S.selectedElements()[0].type === 'shape' &&
      !S.selectedElements()[0].locked
    );
  }
  function convert() {
    E.changeSelected('Convert to freeform', function (el) {
      if (!el.custGeom) el.custGeom = SW.shapes.toCustGeom(Object.assign({}, el, E.geomOf(el)));
    });
  }
  SW.cmd.register('shape.convertToFreeform', { label: 'Convert to Freeform', isEnabled: can, run: convert });
  SW.cmd.register('shape.edit.points', {
    label: 'Edit Points',
    isEnabled: can,
    run: function () {
      convert();
      editId = S.state.selection[0];
      E.refreshOverlay();
    }
  });
  SW.bus.on('selection:change', function () {
    if (!S.isSelected(editId)) editId = null;
  });
  function pointEdit(action) {
    if (!activePoint || editId !== activePoint.id) return;
    var el = E.pathOf(editId);
    if (!el || el.el.locked) return;
    var contour = el.el.custGeom.paths[activePoint.path],
      segs = P.parse(contour.d),
      idx = activePoint.index,
      cur = segs[idx];
    if (!cur || cur.t === 'Z') return;
    var first = idx,
      last = idx;
    while (first > 0 && segs[first].t !== 'M') first--;
    while (last + 1 < segs.length && !['M', 'Z'].includes(segs[last + 1].t)) last++;
    var next = segs[idx === last ? first : idx + 1],
      prev = segs[idx === first ? last : idx - 1],
      close = segs[last + 1] && segs[last + 1].t === 'Z';
    if (action === 'add') {
      segs.splice(idx + 1, 0, { t: 'L', x: (cur.x + next.x) / 2, y: (cur.y + next.y) / 2 });
    }
    if (action === 'remove') {
      if (last - first < 2) return;
      segs.splice(idx, 1);
      if (idx === first) segs[first].t = 'M';
    }
    if (action === 'close' && !close) segs.splice(last + 1, 0, { t: 'Z' });
    if (action === 'open' && close) segs.splice(last + 1, 1);
    if (action === 'straight' && idx !== first) segs[idx] = { t: 'L', x: cur.x, y: cur.y };
    if (action === 'smooth' && idx !== first) {
      var dx = (next.x - prev.x) / 6,
        dy = (next.y - prev.y) / 6;
      segs[idx] = {
        t: 'C',
        x1: prev.x + (cur.x - prev.x) / 3,
        y1: prev.y + (cur.y - prev.y) / 3,
        x2: cur.x - dx,
        y2: cur.y - dy,
        x: cur.x,
        y: cur.y
      };
      if (idx < last)
        segs[idx + 1] = {
          t: 'C',
          x1: cur.x + dx,
          y1: cur.y + dy,
          x2: next.x + (cur.x - next.x) / 3,
          y2: next.y + (cur.y - next.y) / 3,
          x: next.x,
          y: next.y
        };
    }
    S.mutate('Edit freeform path', function () {
      contour.d = P.toString(segs, 4);
      if (action === 'close' || action === 'open') {
        contour.fill = action === 'close';
        el.el.openPath = action === 'open';
        el.el.custGeom.closed = !el.el.openPath;
      }
    });
  }
  var pointActions = {
    add: 'Add Point',
    remove: 'Delete Point',
    straight: 'Straight Point',
    smooth: 'Smooth Point',
    close: 'Close Path',
    open: 'Open Path'
  };
  Object.keys(pointActions).forEach(function (k) {
    SW.cmd.register('shape.point.' + k, {
      label: pointActions[k],
      isEnabled: function () {
        return !!editId && !!activePoint && editId === activePoint.id;
      },
      run: function () {
        pointEdit(k);
      }
    });
  });
  E.registerHandleProvider('shape', function (el, ctx) {
    if (el.id !== editId || !el.custGeom) return [];
    var geom = el.custGeom,
      handles = [];
    geom.paths.forEach(function (contour, idx) {
      var segs = P.parse(contour.d);
      segs.forEach(function (seg, i) {
        if (seg.x == null) return;
        var sx = ctx.geom.w / (geom.w || 1),
          sy = ctx.geom.h / (geom.h || 1);
        function update(p, preview) {
          var copy = U.clone(segs);
          copy[i].x = p.x / sx;
          copy[i].y = p.y / sy;
          var d = P.toString(copy);
          if (preview) {
            var clone = U.clone(el);
            clone.custGeom.paths[idx].d = d;
            E.previewTop(clone);
          } else
            S.mutate('Edit point', function () {
              el.custGeom.paths[idx].d = d;
            });
        }
        handles.push({
          x: seg.x * sx,
          y: seg.y * sy,
          color: '#292929',
          shape: 'square',
          title: 'Edit point',
          cursor: 'move',
          menu: function () {
            activePoint = { id: el.id, path: idx, index: i };
            return Object.keys(pointActions).map(function (k) {
              return { label: pointActions[k], cmd: 'shape.point.' + k };
            });
          },
          onMove: function (p) {
            update(p, true);
          },
          onUp: function (p) {
            update(p, false);
          }
        });
      });
    });
    return handles;
  });
})();
