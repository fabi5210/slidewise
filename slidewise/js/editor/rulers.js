(function () {
  'use strict';
  var SW = window.SW,
    E = SW.editor,
    S = SW.store,
    U = SW.util;
  function add(axis, value) {
    var size = S.deck().size;
    S.mutate('Add guide', function (d) {
      d.guides = d.guides || { v: [], h: [] };
      d.guides[axis].push(value == null ? (axis === 'v' ? size.w : size.h) / 2 : value);
    });
    S.setState({ showGuides: true });
  }
  [
    ['grid', 'Gridlines', 'showGrid'],
    ['guides', 'Guides', 'showGuides'],
    ['ruler', 'Ruler', 'showRuler']
  ].forEach(function (v) {
    SW.cmd.register('view.' + v[0], {
      label: v[1],
      isActive: function () {
        return S.state[v[2]];
      },
      run: function () {
        var next = !S.state[v[2]];
        S.setState({ [v[2]]: next });
        if (v[0] === 'guides' && next && !S.deck().guides.v.length && !S.deck().guides.h.length) {
          add('v');
          add('h');
        }
      }
    });
  });
  ['v', 'h'].forEach(function (axis) {
    SW.cmd.register('view.guide' + axis.toUpperCase(), {
      label: 'Add ' + (axis === 'v' ? 'Vertical' : 'Horizontal') + ' Guide',
      run: function (v) {
        add(axis, Number.isFinite(v) ? v : null);
      }
    });
  });
  SW.cmd.register('view.gridSettings', {
    label: 'Grid and Guides…',
    run: function () {
      var F = SW.ui.field,
        state = S.state,
        spacing = F.numberInput({
          label: 'Grid spacing',
          value: state.gridSize,
          min: 1,
          max: 192,
          step: 1,
          unit: 'px'
        }),
        grid = F.checkbox({ label: 'Snap objects to grid', checked: state.snapToGrid }),
        objects = F.checkbox({ label: 'Snap objects to other objects', checked: state.snapToObjects }),
        show = F.checkbox({ label: 'Display grid on screen', checked: state.showGrid });
      SW.ui.dialog({
        title: 'Grid and Guides',
        body: U.el('div', {}, [grid, objects, F.row('Spacing', spacing), show]),
        buttons: [
          { label: 'Cancel', cancel: true },
          {
            label: 'OK',
            primary: true,
            onClick: function () {
              S.setState({
                gridSize: U.clamp(+spacing.get() || 12, 1, 192),
                snapToGrid: grid.get(),
                snapToObjects: objects.get(),
                showGrid: show.get()
              });
            }
          }
        ]
      });
    }
  });
  function ruler(host, axis) {
    var r = host.getBoundingClientRect(),
      page = E.dom.page.getBoundingClientRect(),
      hor = axis === 'x',
      span = hor ? r.width : r.height,
      origin = hor ? page.left - r.left : page.top - r.top,
      step = 12 * E.scale();
    if (!step) return;
    var frag = document.createDocumentFragment(),
      every = Math.max(1, Math.ceil(4 / step));
    for (var i = Math.ceil(-origin / step / every) * every; i * step + origin < span; i += every) {
      var pos = Math.round(i * step + origin),
        big = i % 8 === 0,
        len = big ? 7 : i % 4 === 0 ? 5 : 3;
      var tick = U.el('span', {
        style: { position: 'absolute', background: 'currentColor', opacity: '.55' }
      });
      Object.assign(
        tick.style,
        hor
          ? { left: pos + 'px', bottom: 0, height: len + 'px', width: '1px' }
          : { top: pos + 'px', right: 0, width: len + 'px', height: '1px' }
      );
      frag.appendChild(tick);
      if (big) {
        var label = U.el('span', { text: String(i / 8), style: { position: 'absolute', fontSize: '9px' } });
        Object.assign(
          label.style,
          hor ? { left: pos + 2 + 'px', top: 0 } : { top: pos + 1 + 'px', left: '1px' }
        );
        frag.appendChild(label);
      }
    }
    host.replaceChildren(frag);
  }
  E.onOverlay(function () {
    var d = S.deck();
    if (!d) return;
    var state = S.state,
      s = E.scale(),
      D = E.dom;
    D.grid.classList.toggle('sw-rulers-visible', !!state.showRuler);
    if (state.showRuler) {
      ruler(D.rulerH, 'x');
      ruler(D.rulerV, 'y');
    }
    var grid = E.layer('grid');
    grid.style.backgroundImage = state.showGrid
      ? 'radial-gradient(circle,#7778 .8px,transparent 1px)'
      : 'none';
    grid.style.backgroundSize = state.gridSize * s + 'px ' + state.gridSize * s + 'px';
    var layer = E.layer('guides');
    layer.replaceChildren();
    if (!state.showGuides || !d.guides) return;
    ['v', 'h'].forEach(function (axis) {
      d.guides[axis].forEach(function (v, i) {
        var line = U.el('div', { class: 'sw-guide sw-guide-' + axis }),
          key = axis === 'v' ? 'left' : 'top';
        line.style[key] = v * s + 'px';
        line.style.pointerEvents = 'auto';
        line.style.cursor = axis === 'v' ? 'ew-resize' : 'ns-resize';
        layer.appendChild(line);
        line.onpointerdown = function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          function val(e) {
            return E.toSlideCoords(e.clientX, e.clientY)[axis === 'v' ? 'x' : 'y'];
          }
          E.trackPointer(
            ev,
            function (e) {
              line.style[key] = val(e) * s + 'px';
            },
            function (e, cancel) {
              if (!cancel)
                S.mutate('Move guide', function () {
                  var value = val(e);
                  if (value < 0 || value > d.size[axis === 'v' ? 'w' : 'h']) d.guides[axis].splice(i, 1);
                  else d.guides[axis][i] = value;
                });
              E.refreshOverlay();
            }
          );
        };
      });
    });
  });
  SW.onReady(function () {
    [
      [E.dom.rulerH, 'h'],
      [E.dom.rulerV, 'v']
    ].forEach(function (it) {
      it[0].onpointerdown = function (ev) {
        ev.preventDefault();
        E.trackPointer(
          ev,
          function () {},
          function (e, cancel) {
            if (!cancel) add(it[1], E.toSlideCoords(e.clientX, e.clientY)[it[1] === 'v' ? 'x' : 'y']);
          }
        );
      };
    });
    if (SW.ribbon)
      SW.ribbon.addGroup('view', {
        id: 'view-show',
        label: 'Show',
        order: 30,
        controls: [
          {
            type: 'col',
            controls: ['ruler', 'grid', 'guides'].map(function (id) {
              var cmd = 'view.' + id;
              return {
                type: 'check',
                label: SW.cmd.get(cmd).label,
                cmd: cmd,
                get: function () {
                  return SW.cmd.isActive(cmd);
                }
              };
            })
          }
        ]
      });
  }, 70);
})();
