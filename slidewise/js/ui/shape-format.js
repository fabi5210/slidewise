(function () {
  'use strict';
  var SW = window.SW,
    E = SW.editor,
    S = SW.store,
    U = SW.util,
    styles = SW.styles;
  function can() {
    return S.selectedElements().some(function (el) {
      return !el.locked;
    });
  }
  function reg(id, label, fn) {
    SW.cmd.register(id, { label: label, isEnabled: can, run: fn });
  }
  function shapeProp(id, label, key, normalize) {
    reg(id, label, function (value) {
      E.changeSelected(label, function (el) {
        el[key] = U.clone(normalize(value, el));
      });
    });
  }
  shapeProp('shape.fill', 'Shape Fill', 'fill', function (v) {
    return v && v.type ? v : v ? { type: 'solid', color: v } : { type: 'none' };
  });
  shapeProp('shape.outline', 'Shape Outline', 'line', function (v, el) {
    return v && v.type
      ? v
      : v
        ? Object.assign({}, styles.effLine(el), { type: 'solid', color: v })
        : { type: 'none' };
  });
  reg('shape.effects', 'Shape Effects', function (v) {
    E.changeSelected('Shape effects', function (el) {
      el.effects = U.merge(el.effects || {}, v || {});
    });
  });
  reg('shape.style', 'Shape Style', function (id) {
    var style = styles.resolveShapeStyle(id, SW.model.currentTheme());
    if (!style) return;
    E.changeSelected('Shape style', function (el) {
      el.fill = U.clone(style.fill);
      el.line = U.clone(style.line);
      el.effects = U.clone(style.effects);
      if (el.text)
        el.text.paras.forEach(function (p) {
          p.color = style.fontColor;
          p.runs.forEach(function (r) {
            r.color = style.fontColor;
          });
        });
    });
  });
  reg('shape.setDefault', 'Set as Default Shape', function () {
    var el = S.selectedElements()[0],
      key = el.textBox ? 'textBox' : E.isLineLike(el) ? 'line' : 'shape';
    S.mutate('Set as default', function (d) {
      var def = {
        fill: U.clone(styles.effFill(el)),
        line: U.clone(styles.effLine(el)),
        effects: U.clone(el.effects)
      };
      if (el.text) {
        def.text = U.clone(el.text);
        delete def.text.paras;
        var p = el.text.paras[0];
        if (p) {
          def.para = U.clone(p);
          delete def.para.runs;
          def.run = U.clone(p.runs[0] || {});
          delete def.run.t;
        }
      }
      d.defaults[key] = def;
    });
  });
  [
    ['width', 'w'],
    ['height', 'h'],
    ['horizontal', 'x'],
    ['vertical', 'y'],
    ['rotation', 'rot']
  ].forEach(function (k) {
    reg('size.' + k[0], k[0][0].toUpperCase() + k[0].slice(1), function (v) {
      v = Number(v);
      if (!Number.isFinite(v)) return;
      E.changeSelected('Change ' + k[0], function (el) {
        var g = E.geomOf(el);
        if (k[1] === 'w' || k[1] === 'h') {
          v = U.clamp(v, 0.01, 5376);
          if (el.lockAspect) {
            var other = k[1] === 'w' ? 'h' : 'w';
            g[other] *= v / (g[k[1]] || 1);
          }
        }
        g[k[1]] = v;
        E.setBox(el, g);
      });
    });
  });
  function selected() {
    return S.selectedElements()[0];
  }
  reg('shape.linePatch', 'Format Outline', function (patch) {
    E.changeSelected('Format outline', function (el) {
      el.line = U.merge(Object.assign({ type: 'solid' }, styles.effLine(el)), patch);
      if (el.line.type === 'none') el.line.type = 'solid';
    });
  });
  reg('shape.texture', 'Texture Fill', function (name) {
    var ids = S.state.selection.slice();
    return styles.textureFill(name).then(function (fill) {
      if (U.deepEqual(ids, S.state.selection)) SW.cmd.run('shape.fill', fill);
    });
  });
  reg('shape.pictureFill', 'Picture Fill', async function () {
    var ids = S.state.selection.slice(),
      files = await U.pickFiles('image/*');
    if (!files.length) return;
    var src = await SW.media.add(files[0]);
    if (U.deepEqual(ids, S.state.selection))
      SW.cmd.run('shape.fill', { type: 'image', src: src, mode: 'stretch' });
  });
  SW.cmd.register('eyedrop', {
    label: 'Eyedropper',
    isEnabled: function () {
      return can() && !!window.EyeDropper;
    },
    run: async function (target) {
      try {
        var picked = await new EyeDropper().open();
        SW.cmd.run(target === 'outline' ? 'shape.outline' : 'shape.fill', picked.sRGBHex);
      } catch (e) {
        if (e.name !== 'AbortError') SW.ui.toast(e.message);
      }
    }
  });
  function extraFill() {
    var variations = [false, true].map(function (dark) {
      return {
        label: dark ? 'Dark Variations' : 'Light Variations',
        submenu: styles.gradientVariations(1, dark).map(function (it) {
          return { label: it.name, cmd: 'shape.fill', args: it.fill };
        })
      };
    });
    return [
      { label: 'Picture…', cmd: 'shape.pictureFill' },
      { label: 'Gradient', submenu: variations },
      {
        label: 'Texture',
        submenu: styles.textures.map(function (t) {
          return { label: t, cmd: 'shape.texture', args: t };
        })
      },
      { label: 'More Fill Options…', cmd: 'pane.formatFill' }
    ];
  }
  function extraLine() {
    function submenu(label, key, list, property) {
      return {
        label: label,
        submenu: list.map(function (it) {
          return {
            label: it.l,
            cmd: 'shape.linePatch',
            args: { [key]: property ? { type: it.v, w: 'med', len: 'med' } : it.v }
          };
        })
      };
    }
    return [
      submenu(
        'Weight',
        'w',
        styles.weights.map(function (w) {
          return { v: w, l: w + ' pt' };
        })
      ),
      submenu('Dashes', 'dash', styles.dashTypes),
      submenu('Begin Arrow', 'head', styles.arrowTypes, true),
      submenu('End Arrow', 'tail', styles.arrowTypes, true),
      { label: 'More Line Options…', cmd: 'pane.formatFill' }
    ];
  }
  function colorCtl(id, label, icon) {
    return {
      type: 'color',
      label: label,
      icon: icon,
      cmd: id,
      extra: id === 'shape.fill' ? extraFill : extraLine,
      size: 'small',
      none: id === 'shape.fill' ? 'No Fill' : 'No Outline',
      get: function () {
        var el = selected();
        return (
          (el && (id === 'shape.fill' ? styles.effFill(el) : styles.effLine(el)).color) || {
            scheme: 'accent1'
          }
        );
      }
    };
  }
  var effectKinds = [
    [
      'shadow',
      'Shadow',
      function () {
        return styles.shadowPresets().all;
      }
    ],
    ['reflection', 'Reflection', styles.reflectionPresets],
    ['glow', 'Glow', styles.glowPresets],
    ['softEdge', 'Soft Edges', styles.softEdgePresets],
    ['bevel', 'Bevel', styles.bevelPresets],
    ['rot3d', '3-D Rotation', styles.rot3dPresets]
  ];
  styles.effectKinds = effectKinds;
  function effectsMenu() {
    return [
      {
        label: 'Preset',
        submenu: styles.effectPresets().map(function (it) {
          return { label: it.name, cmd: 'shape.effectPreset', args: it.effects };
        })
      }
    ].concat(
      effectKinds.map(function (v) {
        return {
          label: v[1],
          submenu: [{ label: 'No ' + v[1], cmd: 'shape.effects', args: { [v[0]]: undefined } }].concat(
            v[2]().map(function (item) {
              return { label: item.name, cmd: 'shape.effects', args: { [v[0]]: item[v[0]] } };
            })
          )
        };
      })
    );
  }
  shapeProp('shape.effectPreset', 'Effect Preset', 'effects', function (effects) {
    return effects || {};
  });
  SW.onReady(function () {
    if (!SW.ribbon) return;
    var controls = [
      colorCtl('shape.fill', 'Shape Fill', 'shape-fill'),
      colorCtl('shape.outline', 'Shape Outline', 'shape-outline'),
      { type: 'menu', label: 'Shape Effects', icon: 'shape-effects', menu: effectsMenu }
    ];
    SW.ribbon.addGroup('home', {
      id: 'home-drawing-shapes',
      label: 'Drawing',
      order: 50,
      controls: [
        {
          type: 'menu',
          order: 30,
          label: 'Quick Styles',
          icon: 'shape-styles',
          size: 'large',
          menu: function () {
            return [
              {
                gallery: {
                  columns: 7,
                  items: styles
                    .shapeStyles()
                    .concat(styles.themeFills())
                    .map(function (st) {
                      return {
                        id: st.id,
                        label: st.name,
                        cmd: 'shape.style',
                        args: st.id,
                        node: function () {
                          return styles.stylePreview(st, 25, 15, SW.model.currentTheme());
                        }
                      };
                    })
                }
              }
            ];
          }
        },
        { type: 'col', order: 40, controls: controls }
      ]
    });
    SW.ribbon.addGroup('shapeformat', {
      id: 'shape-styles',
      label: 'Shape Styles',
      order: 20,
      launcher: 'pane.format',
      controls: [
        {
          type: 'gallery',
          title: 'Shape Styles',
          columns: 7,
          rows: 2,
          itemW: 35,
          itemH: 23,
          items: function () {
            return styles.shapeStyles().map(function (st) {
              return {
                id: st.id,
                label: st.name,
                cmd: 'shape.style',
                args: st.id,
                node: function () {
                  return styles.stylePreview(st, 25, 15, SW.model.currentTheme());
                }
              };
            });
          }
        },
        { type: 'col', controls: controls }
      ]
    });
    SW.ribbon.addGroup('shapeformat', {
      id: 'shape-size',
      label: 'Size',
      order: 90,
      launcher: 'pane.formatSize',
      controls: [
        {
          type: 'col',
          controls: [
            ['Height', 'h'],
            ['Width', 'w']
          ].map(function (v) {
            return {
              type: 'number',
              label: v[0],
              unit: 'px',
              min: 0.01,
              max: 5376,
              step: 1,
              cmd: 'size.' + v[0].toLowerCase(),
              get: function () {
                return selected() ? U.round(E.geomOf(selected())[v[1]]) : 0;
              }
            };
          })
        }
      ]
    });
  }, 72);
})();
