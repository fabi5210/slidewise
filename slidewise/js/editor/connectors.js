(function () {
  'use strict';
  var SW = window.SW,
    E = SW.editor,
    S = SW.store,
    U = SW.util,
    G = E.geo;
  function sites(el, parents) {
    var g = E.geomOf(el),
      M = G.mul(G.parentMatrix(parents), G.elemM(g)),
      list = el.type === 'shape' ? SW.shapes.sitesOf(Object.assign({}, el, g)) : [];
    if (!list.length)
      list = [
        { x: g.w / 2, y: 0 },
        { x: g.w, y: g.h / 2 },
        { x: g.w / 2, y: g.h },
        { x: 0, y: g.h / 2 }
      ];
    return list.map(function (pt, i) {
      return Object.assign(G.apply(M, g.x + pt.x, g.y + pt.y), { id: el.id, site: i });
    });
  }
  E.nearestSite = function (p, exclude) {
    var best = null,
      distance = 14 / E.scale();
    function scan(list, parents) {
      list.forEach(function (el) {
        if (el.id === exclude || el.hidden || E.isLineLike(el)) return;
        if (el.children) {
          scan(el.children, parents.concat(el));
          return;
        }
        sites(el, parents).forEach(function (site) {
          var d = Math.hypot(p.x - site.x, p.y - site.y);
          if (d <= distance) {
            distance = d;
            best = site;
          }
        });
      });
    }
    scan(S.elements(), []);
    return best;
  };
  function ends(el) {
    var g = E.geomOf(el),
      m = G.elemM(g);
    return [G.apply(m, g.x, g.y), G.apply(m, g.x + g.w, g.y + g.h)];
  }
  function setEnds(el, a, b) {
    Object.assign(el, {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      w: Math.abs(b.x - a.x),
      h: Math.abs(b.y - a.y),
      rot: 0,
      flipH: b.x < a.x,
      flipV: b.y < a.y
    });
  }
  E.updateConnectors = function () {
    function scan(list, parents) {
      list.forEach(function (el) {
        if (el.children) scan(el.children, parents.concat(el));
        if (!el.conn) return;
        var pts = ends(el),
          inv = G.inv(G.parentMatrix(parents)),
          changed = false;
        ['start', 'end'].forEach(function (k, i) {
          var link = el.conn[k];
          if (!link) return;
          var path = E.pathOf(link.id);
          if (!path) {
            el.conn[k] = null;
            return;
          }
          var site = sites(path.el, path.parents)[link.site];
          if (site) {
            pts[i] = G.apply(inv, site.x, site.y);
            changed = true;
          }
        });
        if (changed) setEnds(el, pts[0], pts[1]);
      });
    }
    scan(S.elements(), []);
  };
  E.dragLineEnd = function (end, ev) {
    var path = E.selectedPaths()[0],
      el = path.el,
      P = G.parentMatrix(path.parents),
      inv = G.inv(P),
      pts = ends(el),
      idx = end === 'start' ? 0 : 1;
    function apply(e, commit) {
      var point = E.toSlideCoords(e.clientX, e.clientY),
        site = el.conn && E.nearestSite(point, el.id),
        p = site || point;
      pts[idx] = G.apply(inv, p.x, p.y);
      var dest = commit ? el : U.clone(el);
      setEnds(dest, pts[0], pts[1]);
      if (dest.conn) dest.conn[end] = site ? { id: site.id, site: site.site } : null;
      if (!commit) E.previewTop(dest);
    }
    E.trackPointer(
      ev,
      function (e) {
        apply(e, false);
      },
      function (e, cancel) {
        if (!cancel)
          S.mutate('Move line endpoint', function () {
            apply(e, true);
          });
        E.rerender();
      }
    );
  };
  SW.cmd.register('shape.reroute', {
    label: 'Reroute Connectors',
    isEnabled: function () {
      return S.selectedElements().some(function (el) {
        return !!el.conn;
      });
    },
    run: function () {
      S.mutate('Reroute connectors', E.updateConnectors);
    }
  });
})();
