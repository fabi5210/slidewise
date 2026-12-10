(function () {
  'use strict';
  var SW = window.SW,
    E = SW.editor,
    G = E.geo,
    U = SW.util,
    S = SW.store;
  E.trackPointer = function (ev, move, finish) {
    var id = ev.pointerId;
    function mv(e) {
      if (e.pointerId === id) move(e);
    }
    function end(e) {
      if (e.pointerId !== id) return;
      clean();
      finish(e, e.type === 'pointercancel');
    }
    function key(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        clean();
        finish(ev, true);
      }
    }
    function clean() {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('keydown', key, true);
    }
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('keydown', key, true);
  };
  E.setBox = function (el, to) {
    var from = E.geomOf(el),
      sx = from.w ? to.w / from.w : 1,
      sy = from.h ? to.h / from.h : 1;
    (el.children || []).forEach(function (child) {
      var g = E.geomOf(child),
        size = G.axisScale(g, sx, sy);
      E.setBox(child, {
        x: to.x + (g.x + g.w / 2 - from.x) * sx - size.w / 2,
        y: to.y + (g.y + g.h / 2 - from.y) * sy - size.h / 2,
        w: size.w,
        h: size.h
      });
    });
    if (el.table) {
      el.table.cols = el.table.cols.map(function (w) {
        return w * sx;
      });
      el.table.rows.forEach(function (r) {
        r.h *= sy;
      });
    }
    if (el.type === 'ink' && (sx !== 1 || sy !== 1)) {
      var paths = SW.shapes.pathUtil;
      el.paths.forEach(function (p) {
        p.d = paths.toString(paths.transform(paths.parse(p.d), [sx, 0, 0, sy, 0, 0]), 4);
      });
    }
    Object.assign(el, to);
  };
  E.reframeParents = function (paths) {
    var groups = new Set();
    paths.forEach(function (p) {
      p.parents.forEach(function (el) {
        groups.add(el);
      });
    });
    Array.from(groups)
      .sort(function (a, b) {
        return E.pathOf(b.id).parents.length - E.pathOf(a.id).parents.length;
      })
      .forEach(function (group) {
        var box = U.unionRects(group.children.map(E.topLevelAABB));
        if (!box) return;
        var cx = box.x + box.w / 2,
          cy = box.y + box.h / 2,
          world = G.apply(G.elemM(E.geomOf(group)), cx, cy),
          dx = world.x - cx,
          dy = world.y - cy;
        if (dx || dy)
          group.children.forEach(function (child) {
            var g = E.geomOf(child);
            g.x += dx;
            g.y += dy;
            E.setBox(child, g);
          });
        Object.assign(group, box, { x: box.x + dx, y: box.y + dy });
      });
  };
  function local(ev, m) {
    var p = E.toSlideCoords(ev.clientX, ev.clientY);
    return G.apply(m, p.x, p.y);
  }
  function transform(ev, first, h) {
    var f = E.selectionFrame();
    if (!f || f.locked) return;
    var r = f.rect,
      inv = G.inv(f.P),
      p0 = local(ev, inv),
      cx = r.x + r.w / 2,
      cy = r.y + r.h / 2;
    var records = f.items.map(function (it) {
      return { id: it.id, src: U.clone(it.el), g: E.geomOf(it.el), P: G.parentMatrix(it.parents) };
    });
    var initialBox = U.unionRects(
      f.items.map(function (it) {
        return E.worldInfo(it.el, it.parents).aabb;
      })
    );
    var changes = {},
      label = h ? (h.kind === 'rotate' ? 'Rotate' : 'Resize') : 'Move';
    SW.snap.begin({
      exclude: records.map(function (o) {
        return o.id;
      })
    });
    function update(e) {
      E.liveGeom = null;
      var p = local(e, inv),
        dx = p.x - p0.x,
        dy = p.y - p0.y;
      var ang = 0,
        sx = 1,
        sy = 1,
        newCenter = { x: cx, y: cy };
      if (!h) {
        if (e.shiftKey) {
          if (Math.abs(dx) > Math.abs(dy)) dy = 0;
          else dx = 0;
        }
        var world = G.apply(f.P, dx, dy),
          off = G.apply(f.P, 0, 0);
        dx = world.x - off.x;
        dy = world.y - off.y;
        var snap = SW.snap.move(
          Object.assign({}, initialBox, { x: initialBox.x + dx, y: initialBox.y + dy }),
          e
        );
        dx += snap.dx;
        dy += snap.dy;
      } else if (h.kind === 'rotate') {
        ang = U.deg(Math.atan2(p.y - cy, p.x - cx) - Math.atan2(p0.y - cy, p0.x - cx));
        if (e.shiftKey) ang = Math.round((ang + r.rot) / 15) * 15 - r.rot;
      } else {
        var dir = E.HANDLE_DEFS[h.name],
          wp = E.toSlideCoords(e.clientX, e.clientY);
        wp = SW.snap.point(wp, e);
        p = G.apply(inv, wp.x, wp.y);
        var a = U.rotatePoint(p.x, p.y, cx, cy, -r.rot),
          start = U.rotatePoint(p0.x, p0.y, cx, cy, -r.rot);
        var factor = e.ctrlKey || e.metaKey ? 2 : 1;
        var w = dir[0] ? Math.max(1, r.w + dir[0] * (a.x - start.x) * factor) : r.w;
        var ht = dir[1] ? Math.max(1, r.h + dir[1] * (a.y - start.y) * factor) : r.h;
        if ((e.shiftKey || (f.single && f.items[0].el.lockAspect)) && dir[0] && dir[1]) {
          var ratio = Math.max(w / (r.w || 1), ht / (r.h || 1));
          w = r.w * ratio;
          ht = r.h * ratio;
        }
        if (factor === 1)
          newCenter = U.rotatePoint(
            cx + (dir[0] * (w - r.w)) / 2,
            cy + (dir[1] * (ht - r.h)) / 2,
            cx,
            cy,
            r.rot
          );
        sx = w / (r.w || 1);
        sy = ht / (r.h || 1);
      }
      records.forEach(function (o) {
        var g = o.g,
          center = { x: g.x + g.w / 2, y: g.y + g.h / 2 },
          to = Object.assign({}, g);
        if (!h) {
          var m = G.inv(o.P);
          to.x += m[0] * dx + m[2] * dy;
          to.y += m[1] * dx + m[3] * dy;
        } else if (h.kind === 'rotate') {
          center = U.rotatePoint(center.x, center.y, cx, cy, ang);
          to.x = center.x - g.w / 2;
          to.y = center.y - g.h / 2;
          to.rot = G.norm360(g.rot + ang);
        } else {
          var size = f.single ? { w: g.w * sx, h: g.h * sy } : G.axisScale(g, sx, sy);
          to.w = size.w;
          to.h = size.h;
          to.x = newCenter.x + (center.x - cx) * sx - to.w / 2;
          to.y = newCenter.y + (center.y - cy) * sy - to.h / 2;
        }
        changes[o.id] = to;
        var preview = U.clone(o.src);
        E.setBox(preview, to);
        E.previewTop(preview);
      });
      E.liveGeom = changes;
      E.refreshOverlay();
    }
    function finish(e, cancel) {
      if (!cancel) update(e);
      E.liveGeom = null;
      SW.snap.end();
      if (!cancel)
        S.mutate(label, function () {
          records.forEach(function (o) {
            var p = E.pathOf(o.id);
            if (p) E.setBox(p.el, changes[o.id]);
          });
          E.reframeParents(E.selectedPaths());
          if (E.updateConnectors) E.updateConnectors();
        });
      E.rerender();
    }
    E.trackPointer(ev, update, finish);
    if (first) update(first);
  }
  E.beginMove = function (ev, first) {
    transform(ev, first, null);
  };
  E.startHandleDrag = function (h, ev) {
    if (h.lineEnd && E.dragLineEnd) {
      E.dragLineEnd(h.lineEnd, ev);
      return;
    }
    transform(ev, null, h);
  };
  E.startProviderDrag = function (id, h, ev) {
    var p = E.pathOf(id),
      g = E.geomOf(p.el),
      inv = G.inv(G.mul(G.parentMatrix(p.parents), G.elemM(g)));
    function point(e) {
      var q = local(e, inv);
      return { x: q.x - g.x, y: q.y - g.y };
    }
    var ctx = {
      id: id,
      key: U.uid('handle'),
      scale: E.scale(),
      el: function () {
        var path = E.pathOf(id);
        return path && path.el;
      },
      toLocal: point,
      mutate: function (label, fn) {
        S.mutate(
          label,
          function () {
            var el = ctx.el();
            if (el) fn(el);
          },
          { key: ctx.key }
        );
      }
    };
    if (h.onStart) h.onStart(ctx);
    if (h.onDown) h.onDown(point(ev), ev);
    E.trackPointer(
      ev,
      function (e) {
        if (h.onMove) h.onMove(point(e), e, ctx);
      },
      function (e, cancel) {
        if (h.onUp && !cancel) h.onUp(point(e), e);
        if (h.onCancel && cancel) h.onCancel();
        if (h.onEnd) h.onEnd(ctx, !cancel);
        S.endCoalesce();
        E.rerender();
      }
    );
  };
  E.changeSelected = function (label, fn, opts) {
    S.mutate(
      label,
      function () {
        E.selectedPaths().forEach(function (p) {
          if (
            !p.el.locked &&
            !p.parents.some(function (a) {
              return a.locked;
            })
          )
            fn(p.el, p);
        });
        E.reframeParents(E.selectedPaths());
        if (E.updateConnectors) E.updateConnectors();
      },
      opts
    );
  };
  E.nudge = function (dx, dy, opts) {
    opts = opts || {};
    var step = opts.fine ? 1 : Math.max(1, S.state.snapToGrid ? S.state.gridSize : 1);
    E.changeSelected(
      opts.resize ? 'Resize' : 'Nudge',
      function (el) {
        var g = E.geomOf(el);
        if (opts.resize) {
          g.w = Math.max(1, g.w + dx * step);
          g.h = Math.max(1, g.h + dy * step);
        } else {
          g.x += dx * step;
          g.y += dy * step;
        }
        E.setBox(el, g);
      },
      { key: 'nudge-' + S.state.selection.join() }
    );
  };
  E.rotateBy = function (deg) {
    E.changeSelected('Rotate', function (el) {
      el.rot = G.norm360((el.rot || 0) + deg);
    });
  };
})();
