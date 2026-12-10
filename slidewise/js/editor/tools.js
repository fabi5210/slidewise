(function () {
  'use strict';
  var SW = window.SW,
    E = SW.editor,
    S = SW.store,
    U = SW.util;
  function clear() {
    var layer = E.layer('extra');
    if (layer)
      layer.querySelectorAll('.sw-drawing-preview').forEach(function (n) {
        n.remove();
      });
  }
  E.clearDrawingPreview = clear;
  E.previewPath = function (d, color, fill, width) {
    clear();
    var scale = E.scale(),
      svg = U.svgEl('svg', {
        class: 'sw-drawing-preview',
        style: { position: 'absolute', inset: '0', width: '100%', height: '100%', overflow: 'visible' }
      });
    svg.appendChild(
      U.svgEl('path', {
        d: d,
        transform: 'scale(' + scale + ')',
        stroke: color || '#0f6cbd',
        fill: fill || 'none',
        'stroke-width': width || 1.5 / scale,
        'stroke-linejoin': 'round',
        'stroke-linecap': 'round'
      })
    );
    E.layer('extra').appendChild(svg);
  };
  E.addDownHandler(function (ev, p) {
    var tool = S.state.tool,
      def = tool && E.toolDef(tool.kind);
    if (!def) return false;
    if (ev.pointerType === 'touch' && tool.kind === 'ink' && S.state.drawWithTouch === false) return true;
    ev.preventDefault();
    var container = S.container();
    if (def.onDown) def.onDown(p, ev);
    E.trackPointer(
      ev,
      function (e) {
        if (S.container() === container && S.state.tool === tool && def.onMove)
          def.onMove(E.toSlideCoords(e.clientX, e.clientY), e);
      },
      function (e, cancel) {
        if (cancel || S.container() !== container || S.state.tool !== tool) {
          if (def.onCancel) def.onCancel();
          clear();
          return;
        }
        if (def.onUp) def.onUp(E.toSlideCoords(e.clientX, e.clientY), e);
      }
    );
    return true;
  }, 10);
  var start, tool, fromSite;
  function line() {
    return tool.kind === 'line' || tool.kind === 'connector' || SW.shapes.isLine(tool.prst);
  }
  function geometry(p, ev, click) {
    var end = SW.snap.point(p, ev),
      x = start.x,
      y = start.y,
      dx = end.x - x,
      dy = end.y - y;
    if (click && Math.hypot(p.x - x, p.y - y) * E.scale() < 4) {
      var size = tool.kind === 'textbox' ? { w: 240, h: 52 } : SW.shapes.defaultSize(tool.prst || 'rect');
      dx = size.w;
      dy = size.h;
    }
    if (ev.shiftKey) {
      if (line()) {
        var a = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI) / 4,
          l = Math.hypot(dx, dy);
        dx = Math.cos(a) * l;
        dy = Math.sin(a) * l;
      } else {
        var side = Math.max(Math.abs(dx), Math.abs(dy));
        dx = Math.sign(dx || 1) * side;
        dy = Math.sign(dy || 1) * side;
      }
    }
    var site = tool.kind === 'connector' && E.nearestSite && E.nearestSite(p);
    if (site) {
      dx = site.x - x;
      dy = site.y - y;
    }
    return {
      x: Math.min(x, x + dx),
      y: Math.min(y, y + dy),
      w: Math.max(line() ? 0 : 1, Math.abs(dx)),
      h: Math.max(line() ? 0 : 1, Math.abs(dy)),
      flipH: line() && dx < 0,
      flipV: line() && dy < 0,
      endSite: site
    };
  }
  var basic = {
    cursor: 'crosshair',
    onDown: function (p, ev) {
      tool = Object.assign({prst:S.state.tool.kind==='line'?'line':S.state.tool.kind==='connector'?'straightConnector1':'rect'},S.state.tool);
      SW.snap.begin();
      fromSite = tool.kind === 'connector' && E.nearestSite && E.nearestSite(p);
      start = fromSite || p;
    },
    onMove: function (p, ev) {
      var g = geometry(p, ev, false),
        def = SW.shapes.get(tool.prst || 'rect'),
        paths = def.path(Math.max(0.01, g.w), Math.max(0.01, g.h), {}).paths;
      E.previewPath(
        paths
          .map(function (a) {
            return a.d;
          })
          .join(' '),
        '#0f6cbd',
        line() ? 'none' : 'rgba(15,108,189,.1)'
      );
      var path = E.layer('extra').querySelector('.sw-drawing-preview path');
      path.setAttribute(
        'transform',
        'scale(' +
          E.scale() +
          ') translate(' +
          (g.x + (g.flipH ? g.w : 0)) +
          ' ' +
          (g.y + (g.flipV ? g.h : 0)) +
          ') scale(' +
          (g.flipH ? -1 : 1) +
          ' ' +
          (g.flipV ? -1 : 1) +
          ')'
      );
    },
    onUp: function (p, ev) {
      var g = geometry(p, ev, true),
        end = g.endSite;
      delete g.endSite;
      SW.snap.end();
      clear();
      var t = tool;
      if (!t.lock) E.setTool(null);
      if (t.kind === 'textbox') {
        var el = SW.model.newElement('textbox', g);
        if (SW.styles) SW.styles.applyDefaults(el, 'textBox');
        S.mutate('Insert text box', function () {
          S.elements().push(el);
        });
        S.select(el.id);
        E.rerender();
        E.beginTextEdit(el.id, { caretAtEnd: true });
      } else {
        var opts = Object.assign({}, t, g);
        if (t.kind === 'connector') {
          opts.conn = {
            start: fromSite ? { id: fromSite.id, site: fromSite.site } : null,
            end: end ? { id: end.id, site: end.site } : null
          };
        }
        SW.shapes.insertShape(opts);
      }
    },
    onCancel: function () {
      SW.snap.end();
    }
  };
  ['shape', 'textbox', 'connector', 'line'].forEach(function (k) {
    E.registerTool(k, basic);
  });
  E.registerHandleProvider('shape', function (el, ctx) {
    if (el.custGeom || el.textBox || el.placeholder) return [];
    return SW.shapes.adjustHandles(Object.assign({}, el, ctx.geom)).map(function (h) {
      function apply(p, preview) {
        var patch = h.set(p.x, p.y);
        if (preview) {
          var clone = U.clone(el);
          clone.adj = Object.assign({}, clone.adj, patch);
          E.previewTop(clone);
        } else
          S.mutate('Adjust shape', function () {
            var target = E.pathOf(el.id);
            if (target) target.el.adj = Object.assign({}, target.el.adj, patch);
          });
      }
      return {
        x: h.x,
        y: h.y,
        title: 'Adjust shape',
        cursor: h.cursor,
        onMove: function (p) {
          apply(p, true);
        },
        onUp: function (p) {
          apply(p, false);
        }
      };
    });
  });
  SW.bus.on('state:change', function (evt) {
    if (evt.keys.includes('tool')) {
      clear();
      var t = S.state.tool,
        def = t && E.toolDef(t.kind);
      if (E.viewport()) E.viewport().style.cursor = t ? (def && def.cursor) || 'crosshair' : '';
    }
  });
})();
