/* Split flattened shape outlines at intersections. Keep the edges separating
   the requested filled region from its exterior, then trace its contours. */
(function () {
  'use strict';
  var SW = window.SW,
    E = SW.editor,
    S = SW.store,
    U = SW.util,
    P = SW.shapes.pathUtil,
    G = E.geo;
  function cross(a, b) {
    return a.x * b.y - a.y * b.x;
  }
  function minus(a, b) {
    return { x: a.x - b.x, y: a.y - b.y };
  }
  function along(e, t) {
    return { x: e.a.x + t * e.v.x, y: e.a.y + t * e.v.y };
  }
  function key(p) {
    return Math.round(p.x * 1e5) + ',' + Math.round(p.y * 1e5);
  }
  function boundaries(elements, operation) {
    var ctx = document.createElement('canvas').getContext('2d'),
      edges = [],
      paths = [];
    elements.forEach(function (el) {
      var g = E.geomOf(el),
        M = G.elemM(g),
        path = new Path2D();
      paths.push(path);
      SW.shapes
        .geometry(Object.assign({}, el, g))
        .paths.filter(function (p) {
          return p.fill !== false && p.fill !== 'none';
        })
        .forEach(function (shape) {
          P.flatten(P.parse(shape.d), function (len) {
            return Math.max(4, Math.min(32, Math.ceil(len / 6)));
          }).forEach(function (loop) {
            var pts = loop.pts.map(function (pt) {
              return G.apply(M, g.x + pt[0], g.y + pt[1]);
            });
            if (pts.length < 3) return;
            path.moveTo(pts[0].x, pts[0].y);
            pts.forEach(function (a, i) {
              var b = pts[(i + 1) % pts.length],
                v = minus(b, a);
              path.lineTo(b.x, b.y);
              if (Math.hypot(v.x, v.y) > 1e-6) edges.push({ a: a, b: b, v: v, splits: [0, 1] });
            });
            path.closePath();
          });
        });
    });
    function cut(e, t) {
      if (t > 1e-8 && t < 1 - 1e-8) e.splits.push(t);
    }
    function project(e, p) {
      var v = e.v;
      return Math.abs(v.x) > Math.abs(v.y) ? (p.x - e.a.x) / v.x : (p.y - e.a.y) / v.y;
    }
    edges.forEach(function (e, i) {
      for (var j = i + 1; j < edges.length; j++) {
        var f = edges[j];
        if (
          Math.max(e.a.x, e.b.x) < Math.min(f.a.x, f.b.x) ||
          Math.max(f.a.x, f.b.x) < Math.min(e.a.x, e.b.x) ||
          Math.max(e.a.y, e.b.y) < Math.min(f.a.y, f.b.y) ||
          Math.max(f.a.y, f.b.y) < Math.min(e.a.y, e.b.y)
        )
          continue;
        var delta = minus(f.a, e.a),
          den = cross(e.v, f.v);
        if (Math.abs(den) < 1e-8) {
          if (Math.abs(cross(delta, e.v)) < 1e-6) {
            cut(e, project(e, f.a));
            cut(e, project(e, f.b));
            cut(f, project(f, e.a));
            cut(f, project(f, e.b));
          }
          continue;
        }
        var t = cross(delta, f.v) / den,
          u = cross(delta, e.v) / den;
        if (t >= -1e-8 && t <= 1 + 1e-8 && u >= -1e-8 && u <= 1 + 1e-8) {
          cut(e, t);
          cut(f, u);
        }
      }
    });
    function membership(x, y) {
      var hits = [];
      paths.forEach(function (p, i) {
        if (ctx.isPointInPath(p, x, y)) hits.push(i);
      });
      if (!hits.length) return '';
      if (operation === 'fragment') return hits.join(',');
      var keep =
        operation === 'union' ||
        (operation === 'combine' && hits.length % 2 === 1) ||
        (operation === 'intersect' && hits.length === paths.length) ||
        (operation === 'subtract' && hits.length === 1 && hits[0] === 0);
      return keep ? 'filled' : '';
    }
    var regions = new Map();
    function add(region, a, b) {
      if (!region) return;
      if (!regions.has(region)) regions.set(region, new Map());
      regions.get(region).set(key(a) + '>' + key(b), { a: a, b: b });
    }
    edges.forEach(function (e) {
      var ts = e.splits.sort(function (a, b) {
        return a - b;
      });
      for (var i = 1; i < ts.length; i++) {
        if (ts[i] - ts[i - 1] < 1e-8) continue;
        var a = along(e, ts[i - 1]),
          b = along(e, ts[i]),
          m = along(e, (ts[i - 1] + ts[i]) / 2),
          len = Math.hypot(e.v.x, e.v.y),
          eps = Math.min(0.04, len * (ts[i] - ts[i - 1]) * 0.05),
          nx = (-e.v.y / len) * eps,
          ny = (e.v.x / len) * eps;
        var left = membership(m.x + nx, m.y + ny),
          right = membership(m.x - nx, m.y - ny);
        if (left !== right) {
          add(left, a, b);
          add(right, b, a);
        }
      }
    });
    var out = [];
    regions.forEach(function (map) {
      var starts = new Map(),
        loops = [];
      map.forEach(function (e) {
        var k = key(e.a);
        if (!starts.has(k)) starts.set(k, []);
        starts.get(k).push(e);
      });
      map.forEach(function (first) {
        if (first.used) return;
        var pts = [],
          e = first;
        while (e && !e.used) {
          e.used = true;
          pts.push([e.a.x, e.a.y]);
          if (key(e.b) === key(first.a)) break;
          e = (starts.get(key(e.b)) || []).find(function (candidate) {
            return !candidate.used;
          });
        }
        if (e && pts.length >= 3) loops.push({ pts: pts, closed: true });
      });
      if (loops.length) out.push(loops);
    });
    return out;
  }
  ['union', 'combine', 'fragment', 'intersect', 'subtract'].forEach(function (op) {
    SW.cmd.register('shape.merge.' + op, {
      label: op[0].toUpperCase() + op.slice(1),
      isEnabled: function () {
        var p = E.selectedPaths();
        return (
          p.length >= 2 &&
          p.every(function (t) {
            return t.list === p[0].list && !t.el.locked && t.el.type === 'shape' && !E.isLineLike(t.el);
          })
        );
      },
      run: function () {
        var selected = E.selectedPaths(),
          list = selected[0].list,
          els = selected.map(function (p) {
            return p.el;
          }),
          regions = boundaries(els, op),
          newIds = [];
        S.mutate('Merge shapes', function () {
          var index = Math.min.apply(
            null,
            els.map(function (el) {
              return list.indexOf(el);
            })
          );
          els.forEach(function (el) {
            list.splice(list.indexOf(el), 1);
          });
          regions.forEach(function (loops) {
            var points = loops.flatMap(function (l) {
                return l.pts.map(function (p) {
                  return { x: p[0], y: p[1] };
                });
              }),
              box = G.aabbOfPoints(points);
            loops.forEach(function (l) {
              l.pts.forEach(function (p) {
                p[0] -= box.x;
                p[1] -= box.y;
              });
            });
            var el = SW.model.newElement(
              'shape',
              Object.assign({}, box, {
                name: 'Freeform',
                fill: els[0].fill,
                line: els[0].line,
                effects: els[0].effects,
                custGeom: {
                  w: box.w,
                  h: box.h,
                  closed: true,
                  paths: [{ d: P.polysToD(loops, 4), fill: true, stroke: true }]
                }
              })
            );
            list.splice(index++, 0, el);
            newIds.push(el.id);
          });
        });
        S.select(newIds);
      }
    });
  });
})();
