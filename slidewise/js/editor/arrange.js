(function () {
  'use strict';
  var SW = window.SW,
    E = SW.editor,
    S = SW.store,
    U = SW.util,
    G = E.geo,
    lastGroup = [];
  function selected() {
    return E.selectedPaths();
  }
  function editable() {
    var p = selected();
    return (
      p.length &&
      p.every(function (it) {
        return (
          !it.el.locked &&
          !it.parents.some(function (el) {
            return el.locked;
          })
        );
      })
    );
  }
  function siblings() {
    var p = selected();
    return (
      editable() &&
      p.every(function (it) {
        return it.list === p[0].list;
      })
    );
  }
  function reg(id, label, run, on, shortcut) {
    SW.cmd.register('arrange.' + id, {
      label: label,
      run: run,
      isEnabled: on || editable,
      shortcut: shortcut
    });
  }
  var orders = {
    front: 'Bring to Front',
    back: 'Send to Back',
    forward: 'Bring Forward',
    backward: 'Send Backward'
  };
  Object.keys(orders).forEach(function (id) {
    reg(
      id,
      orders[id],
      function () {
        S.mutate(orders[id], function () {
          var list = selected()[0].list,
            ids = new Set(S.state.selection);
          if (id === 'front' || id === 'back') {
            var a = list.filter(function (el) {
                return ids.has(el.id);
              }),
              b = list.filter(function (el) {
                return !ids.has(el.id);
              });
            list.splice.apply(list, [0, list.length].concat(id === 'front' ? b.concat(a) : a.concat(b)));
            return;
          }
          var f = id === 'forward',
            step = f ? -1 : 1;
          for (var i = f ? list.length - 2 : 1; f ? i >= 0 : i < list.length; i += step) {
            var j = i - step;
            if (ids.has(list[i].id) && !ids.has(list[j].id)) {
              var tmp = list[i];
              list[i] = list[j];
              list[j] = tmp;
            }
          }
        });
      },
      siblings,
      id === 'forward' ? 'Mod+]' : id === 'backward' ? 'Mod+[' : null
    );
  });
  function group() {
    var p = selected(),
      list = p[0].list,
      ids = new Set(S.state.selection),
      children = list.filter(function (it) {
        return ids.has(it.id);
      }),
      group;
    S.mutate('Group', function () {
      children.forEach(function (el) {
        Object.assign(el, E.geomOf(el));
      });
      group = SW.model.newElement(
        'group',
        Object.assign({}, U.unionRects(children.map(E.topLevelAABB)), { children: children })
      );
      for (var i = list.length - 1; i >= 0; i--)
        if (ids.has(list[i].id)) {
          if (i === list.indexOf(children[children.length - 1])) list.splice(i, 1, group);
          else list.splice(i, 1);
        }
    });
    S.select(group.id);
  }
  reg(
    'group',
    'Group',
    group,
    function () {
      return siblings() && selected().length > 1;
    },
    'Mod+g'
  );
  reg(
    'ungroup',
    'Ungroup',
    function () {
      var ids = [];
      S.mutate('Ungroup', function () {
        selected().forEach(function (p) {
          var group = p.el;
          if (group.type !== 'group') return;
          var M = G.elemM(E.geomOf(group));
          group.children.forEach(function (el) {
            var g = E.geomOf(el),
              center = G.apply(M, g.x + g.w / 2, g.y + g.h / 2);
            E.setBox(
              el,
              Object.assign(
                {},
                g,
                { x: center.x - g.w / 2, y: center.y - g.h / 2 },
                G.decompose(G.mul(M, G.elemM(g)))
              )
            );
            ids.push(el.id);
          });
          p.list.splice.apply(p.list, [p.list.indexOf(group), 1].concat(group.children));
        });
      });
      lastGroup = ids;
      S.select(ids);
    },
    function () {
      return (
        editable() &&
        selected().some(function (p) {
          return p.el.type === 'group';
        })
      );
    },
    'Mod+Shift+g'
  );
  reg(
    'regroup',
    'Regroup',
    function () {
      S.select(lastGroup);
      group();
    },
    function () {
      return (
        lastGroup.length > 1 &&
        S.state.selection.some(function (id) {
          return lastGroup.includes(id);
        }) &&
        lastGroup.every(function (id) {
          var p = E.pathOf(id);
          return p && !p.el.locked && p.list === E.pathOf(lastGroup[0]).list;
        })
      );
    },
    'Mod+Shift+j'
  );
  [
    ['Left', -90],
    ['Right', 90]
  ].forEach(function (v) {
    reg('rotate' + v[0], 'Rotate ' + v[0] + ' 90°', function () {
      E.rotateBy(v[1]);
    });
  });
  [
    ['H', 'Horizontal'],
    ['V', 'Vertical']
  ].forEach(function (v) {
    reg('flip' + v[0], 'Flip ' + v[1], function () {
      E.changeSelected('Flip ' + v[1], function (el) {
        el['flip' + v[0]] = !el['flip' + v[0]];
      });
    });
  });
  ['lock', 'unlock'].forEach(function (k) {
    reg(
      k,
      k === 'lock' ? 'Lock' : 'Unlock',
      function () {
        S.mutate(k, function () {
          selected().forEach(function (p) {
            p.el.locked = k === 'lock';
          });
        });
      },
      function () {
        return selected().length > 0;
      }
    );
  });
  reg(
    'alignToSlide',
    'Align to Slide',
    function () {
      S.setState({ alignTo: 'slide' });
    },
    function () {
      return true;
    }
  );
  reg(
    'alignToSelection',
    'Align Selected Objects',
    function () {
      S.setState({ alignTo: 'selection' });
    },
    function () {
      return true;
    }
  );
  function align(k) {
    var paths = selected(),
      items = paths.map(function (p) {
        return { p: p, b: E.worldInfo(p.el, p.parents).aabb };
      }),
      slide = S.state.alignTo === 'slide' || items.length === 1;
    var range = slide
      ? Object.assign({ x: 0, y: 0 }, S.deck().size)
      : U.unionRects(
          items.map(function (it) {
            return it.b;
          })
        );
    var axis = /Left|Right|Center|Horizontal/.test(k) ? 'x' : 'y',
      len = axis === 'x' ? 'w' : 'h',
      fraction = /Center|Middle/.test(k) ? 0.5 : /Right|Bottom/.test(k) ? 1 : 0;
    var spread = k.indexOf('distribute') === 0,
      offset = range[axis],
      gap = 0;
    if (spread) {
      items.sort(function (a, b) {
        return a.b[axis] - b.b[axis];
      });
      gap =
        (range[len] -
          items.reduce(function (a, it) {
            return a + it.b[len];
          }, 0)) /
        (items.length - 1);
    }
    S.mutate('Arrange objects', function () {
      items.forEach(function (it) {
        var g = E.geomOf(it.p.el),
          m = G.inv(G.parentMatrix(it.p.parents)),
          delta = (spread ? offset : range[axis] + fraction * (range[len] - it.b[len])) - it.b[axis];
        g.x += (axis === 'x' ? m[0] : m[2]) * delta;
        g.y += (axis === 'x' ? m[1] : m[3]) * delta;
        E.setBox(it.p.el, g);
        offset += it.b[len] + gap;
      });
      if (E.updateConnectors) E.updateConnectors();
    });
  }
  var aligns = [
    'alignLeft',
    'alignCenter',
    'alignRight',
    'alignTop',
    'alignMiddle',
    'alignBottom',
    'distributeHorizontal',
    'distributeVertical',
    'alignToSlide',
    'alignToSelection'
  ];
  aligns.slice(0, 8).forEach(function (k) {
    reg(
      k,
      k.replace(/([A-Z])/g, ' $1').replace(/^./, function (c) {
        return c.toUpperCase();
      }),
      function () {
        align(k);
      },
      function () {
        return editable() && (!k.startsWith('distribute') || selected().length >= 2);
      }
    );
  });
  function menu(ids) {
    return ids.map(function (k) {
      return { label: SW.cmd.get('arrange.' + k).label, cmd: 'arrange.' + k };
    });
  }
  E.arrangeMenu = function () {
    return menu(Object.keys(orders)).concat([
      {
        label: 'Align',
        submenu: menu(aligns).concat([{ label: 'Grid and Guides…', cmd: 'view.gridSettings' }])
      },
      { label: 'Group Objects', submenu: menu(['group', 'ungroup', 'regroup']) },
      { label: 'Rotate', submenu: menu(['rotateRight', 'rotateLeft', 'flipH', 'flipV']) },
      { label: 'Selection Pane', cmd: 'selpane.show' }
    ]);
  };
  SW.onReady(function () {
    if (!SW.ribbon) return;
    ['shapeformat', 'pictureformat', 'graphicsformat', 'home'].forEach(function (tab) {
      SW.ribbon.addGroup(tab, {
        id: tab === 'home' ? 'home-drawing-shapes' : 'arrange',
        label: tab === 'home' ? 'Drawing' : 'Arrange',
        order: 75,
        controls: [
          {
            type: 'menu',
            id: tab + '-arrange',
            order: 20,
            label: 'Arrange',
            icon: 'arrange',
            size: 'large',
            menu: E.arrangeMenu
          }
        ]
      });
    });
  }, 70);
})();
