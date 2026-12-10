(function () {
  'use strict';
  var SW = window.SW,
    S = SW.store,
    E = SW.editor,
    U = SW.util,
    tab = 'Fill & Line',
    opened = {},
    root;
  function run(id, v) {
    SW.cmd.run(id, v);
  }
  function render(host) {
    root = host;
    host.replaceChildren();
    var els = S.selectedElements(),
      el = els[0],
      F = SW.ui.field,
      styles = SW.styles;
    if (!el) {
      host.appendChild(U.el('p', { class: 'sw-format-empty', text: 'Select an object to format.' }));
      return;
    }
    var tabs = U.el('div', { class: 'sw-format-tabs', role: 'tablist' });
    host.appendChild(tabs);
    ['Fill & Line', 'Effects', 'Size & Properties', 'Text Options'].forEach(function (t) {
      tabs.appendChild(
        U.el('button', {
          class: 'sw-format-tab',
          role: 'tab',
          'aria-selected': String(t === tab),
          text: t,
          onclick: function () {
            tab = t;
            render(host);
          }
        })
      );
    });
    function section(name, fields, collapsed) {
      host.appendChild(
        F.section(name, fields, {
          collapsed: opened[name] == null ? collapsed : !opened[name],
          onToggle: function (open) {
            opened[name] = open;
          }
        })
      );
    }
    function num(label, value, cb, opts) {
      return F.row(
        label,
        F.numberInput(Object.assign({ label: label, value: value, step: 1, onChange: cb }, opts))
      );
    }
    function prop(k, v) {
      E.changeSelected('Format object', function (o) {
        o[k] = U.clone(v);
      });
    }
    function effect(k, v) {
      run('shape.effects', { [k]: v || undefined });
    }
    function select(label, opts, value, cb) {
      return F.row(label, F.select({ options: opts, value: value, onChange: cb }));
    }
    var g = E.geomOf(el),
      theme = SW.model.currentTheme(),
      fx = el.effects || {};
    if (tab === 'Fill & Line') {
      var fill = styles.effFill(el),
        line = styles.effLine(el);
      section('Fill', [
        F.fillEditor(
          fill,
          function (v) {
            run('shape.fill', v);
          },
          { theme: theme }
        ),
        select(
          'Texture',
          [{ v: '', l: 'Choose texture' }].concat(
            styles.textures.map(function (t) {
              return { v: t, l: t };
            })
          ),
          fill.texture || '',
          function (t) {
            var ids = S.state.selection.slice();
            if (t)
              styles.textureFill(t).then(function (v) {
                if (U.deepEqual(ids, S.state.selection)) run('shape.fill', v);
              });
          }
        )
      ]);
      var lineFields = [
        F.lineEditor(
          line,
          function (v) {
            run('shape.outline', v);
          },
          { theme: theme, arrows: true }
        )
      ];
      if (line.type === 'gradient')
        lineFields.push(
          F.gradientEditor({
            fill: { type: 'gradient', stops: line.stops, angle: line.angle || 0, kind: 'linear' },
            theme: theme,
            onChange: function (v) {
              run('shape.outline', Object.assign({}, line, { stops: v.stops, angle: v.angle }));
            }
          })
        );
      section('Line', lineFields, true);
    } else if (tab === 'Effects') {
      styles.effectKinds.forEach(function (v) {
        var k = v[0],
          list = v[2](),
          fields = [
            select(
              'Preset',
              [{ v: '', l: 'None' }].concat(
                list.map(function (it) {
                  return { v: it.id, l: it.name };
                })
              ),
              (
                list.find(function (it) {
                  return U.deepEqual(it[k], fx[k]);
                }) || {}
              ).id || '',
              function (id) {
                var it = list.find(function (i) {
                  return i.id === id;
                });
                effect(k, it && it[k]);
              }
            )
          ];
        if (k === 'shadow')
          fields.push(
            F.shadowEditor(
              fx.shadow,
              function (value) {
                effect(k, value);
              },
              { theme: theme }
            )
          );
        else if (k === 'glow')
          fields.push(
            F.glowEditor(
              fx.glow,
              function (value) {
                effect(k, value);
              },
              { theme: theme }
            )
          );
        else if (k === 'softEdge')
          fields.push(
            num(
              'Size',
              fx[k] || 0,
              function (value) {
                effect(k, value);
              },
              { min: 0, unit: 'pt' }
            )
          );
        else if (fx[k])
          Object.keys(fx[k])
            .filter(function (key) {
              return typeof fx[k][key] === 'number';
            })
            .forEach(function (key) {
              fields.push(
                num(
                  key,
                  fx[k][key],
                  function (n) {
                    effect(k, Object.assign({}, fx[k], { [key]: n }));
                  },
                  { step: 0.1 }
                )
              );
            });
        section(v[1], fields, k !== 'shadow');
      });
    } else if (tab === 'Size & Properties') {
      function dim(label, k, id) {
        return num(
          label,
          els.every(function (o) {
            return E.geomOf(o)[k] === g[k];
          })
            ? g[k]
            : null,
          function (n) {
            run('size.' + id, n);
          },
          { length: k !== 'rot', unit: k === 'rot' ? '°' : 'px', decimals: 2, step: k === 'rot' ? 1 : 0.1 }
        );
      }
      section('Size', [
        dim('Height', 'h', 'height'),
        dim('Width', 'w', 'width'),
        dim('Rotation', 'rot', 'rotation'),
        F.checkbox({
          label: 'Lock aspect ratio',
          checked: el.lockAspect,
          onChange: function (v) {
            prop('lockAspect', v);
          }
        })
      ]);
      section('Position', [dim('Horizontal', 'x', 'horizontal'), dim('Vertical', 'y', 'vertical')]);
      section(
        'Alt Text',
        ['altTitle', 'alt'].map(function (k) {
          return F.row(
            k === 'alt' ? 'Description' : 'Title',
            U.el('textarea', {
              class: 'sw-format-alt',
              text: el[k] || '',
              onchange: function (ev) {
                prop(k, ev.target.value);
              }
            })
          );
        }),
        true
      );
    } else {
      var tx = el.text || SW.model.textBodyFromString('');
      function patch(k, v) {
        E.changeSelected('Format text box', function (o) {
          if (E.isTextCapable(o)) {
            o.text = o.text || SW.model.textBodyFromString('');
            o.text[k] = U.clone(v);
          }
        });
      }
      function txSelect(label, key, opts) {
        return select(
          label,
          opts.map(function (v) {
            return { v: v[0], l: v[1] };
          }),
          tx[key] || (key === 'anchor' && el.type === 'shape' && !el.textBox && !el.ph ? 'ctr' : opts[0][0]),
          function (v) {
            patch(key, v);
          }
        );
      }
      var fields = [
        txSelect('Vertical alignment', 'anchor', [
          ['t', 'Top'],
          ['ctr', 'Middle'],
          ['b', 'Bottom']
        ]),
        txSelect('Text direction', 'vert', [
          ['horz', 'Horizontal'],
          ['vert', 'Rotate 90°'],
          ['vert270', 'Rotate 270°'],
          ['wordArtVert', 'Stacked']
        ]),
        txSelect('Autofit', 'autofit', [
          ['none', 'Do not Autofit'],
          ['norm', 'Shrink text on overflow'],
          ['shape', 'Resize shape to fit text']
        ]),
        F.checkbox({
          label: 'Wrap text in shape',
          checked: tx.wrap !== false,
          onChange: function (v) {
            patch('wrap', v);
          }
        }),
        num(
          'Columns',
          tx.cols || 1,
          function (n) {
            patch('cols', Math.round(n));
          },
          { min: 1, max: 16 }
        )
      ];
      var insets = tx.insets || [9.6, 4.8, 9.6, 4.8];
      ['Left', 'Top', 'Right', 'Bottom'].forEach(function (label, i) {
        fields.push(
          num(
            label + ' margin',
            insets[i],
            function (n) {
              var a = insets.slice();
              a[i] = n;
              patch('insets', a);
            },
            { min: 0, length: true, decimals: 2 }
          )
        );
      });
      var run0 = ((tx.paras || [])[0] || { runs: [] }).runs[0] || {},
        tfx = run0.fx || {};
      function textFx(key, value) {
        if (!SW.text || !SW.text.applyRun) return;
        SW.text.applyRun(
          {
            fx: function (cur) {
              var f = U.clone(cur || {});
              if (value) f[key] = U.clone(value);
              else delete f[key];
              return Object.keys(f).length ? f : undefined;
            }
          },
          { label: 'Text effects' }
        );
      }
      section('Text Fill', [
        F.fillEditor(
          tfx.fill || { type: 'solid', color: run0.color || { scheme: 'tx1' } },
          function (v) {
            textFx('fill', v);
          },
          { theme: theme, kinds: ['none', 'solid', 'gradient'] }
        )
      ]);
      var outline = tfx.outline || {};
      section(
        'Text Outline',
        [
          F.row(
            'Color',
            F.colorButton({
              value: outline.color || null,
              theme: theme,
              none: 'No Outline',
              onChange: function (c) {
                textFx('outline', c && { color: c, w: outline.w || 0.75 });
              }
            })
          ),
          num(
            'Width',
            outline.w || 0.75,
            function (n) {
              textFx('outline', { color: outline.color || { scheme: 'tx1' }, w: n });
            },
            { min: 0, step: 0.25, unit: 'pt', decimals: 2 }
          )
        ],
        true
      );
      section(
        'Text Effects',
        [
          ['shadow', 'Shadow', { color: '#000000', alpha: 0.45, blur: 3, dist: 3, angle: 45 }],
          ['glow', 'Glow', { color: { scheme: 'accent1' }, radius: 5 }],
          ['reflection', 'Reflection', {}]
        ].map(function (v) {
          return U.el('div', null, [
            F.checkbox({
              label: v[1],
              checked: !!tfx[v[0]],
              onChange: function (on) {
                textFx(v[0], on ? v[2] : null);
              }
            })
          ]);
        }),
        true
      );
      section('Text Box', fields);
    }
  }
  [
    ['pane.format', null],
    ['pane.formatFill', 'Fill & Line'],
    ['pane.formatSize', 'Size & Properties'],
    ['pane.formatEffects', 'Effects'],
    ['pane.formatText', 'Text Options']
  ].forEach(function (v) {
    SW.cmd.register(v[0], {
      label: v[1] || 'Format Shape',
      run: function () {
        if (v[1]) tab = v[1];
        SW.ui.pane.show('format', { rerender: true });
      }
    });
  });
  SW.onReady(function () {
    if (!SW.ui.pane) return;
    SW.ui.pane.register({ id: 'format', title: 'Format Shape', render: render });
    var refresh = U.debounce(function () {
      if (root && root.isConnected && SW.ui.pane.current() === 'format') render(root);
    }, 35);
    ['selection:change', 'deck:change'].forEach(function (ev) {
      SW.bus.on(ev, refresh);
    });
  }, 70);
})();
