(function () {
  'use strict';
  var SW = window.SW,
    S = SW.store,
    E = SW.editor,
    U = SW.util;
  function sample() {
    var el = S.selectedElements()[0];
    if (!el) return null;
    var p = el.text && el.text.paras[0],
      run = (p && p.runs[0]) || {},
      text = {};
    ['sz', 'font', 'b', 'i', 'u', 's', 'color', 'hl', 'caps', 'spc', 'fx'].forEach(function (k) {
      if (run[k] !== undefined || (p && p[k] !== undefined))
        text[k] = U.clone(run[k] !== undefined ? run[k] : p[k]);
    });
    return {
      fill: U.clone(SW.styles.effFill(el)),
      line: U.clone(SW.styles.effLine(el)),
      effects: U.clone(el.effects || {}),
      text: text
    };
  }
  function apply(style) {
    if (!style) return;
    E.changeSelected('Apply formatting', function (el) {
      ['fill', 'line', 'effects'].forEach(function (k) {
        el[k] = U.clone(style[k]);
      });
      if (el.text)
        el.text.paras.forEach(function (p) {
          Object.assign(p, U.clone(style.text));
          p.runs.forEach(function (r) {
            Object.assign(r, U.clone(style.text));
          });
        });
    });
  }
  SW.cmd.register('format.painter', {
    label: 'Format Painter',
    isEnabled: function () {
      return S.selectedElements().length > 0 || (S.state.tool && S.state.tool.kind === 'painter');
    },
    run: function (a) {
      if (S.state.tool && S.state.tool.kind === 'painter') {
        E.setTool(null);
        return;
      }
      var fmt = sample();
      if (fmt) {
        S.setState({ clipboardFormat: fmt });
        E.setTool({ kind: 'painter', lock: !!(a && a.lock) });
      }
    }
  });
  SW.cmd.register('format.copyStyle', {
    label: 'Copy Formatting',
    shortcut: 'Mod+Shift+c',
    run: function () {
      S.setState({ clipboardFormat: sample() });
    }
  });
  SW.cmd.register('format.pasteStyle', {
    label: 'Paste Formatting',
    shortcut: 'Mod+Shift+v',
    run: function () {
      apply(S.state.clipboardFormat);
    }
  });
  E.registerTool('painter', {
    onUp: function (p) {
      var hit = E.hitTest(p.x, p.y);
      if (!hit) return;
      var el = hit.at(-1),
        tool = S.state.tool;
      if (el.locked) return;
      if (!tool.lock) E.setTool(null);
      S.select(el.id);
      apply(S.state.clipboardFormat);
    }
  });
  SW.onReady(function () {
    if (!SW.ribbon) return;
    SW.ribbon.addGroup('home', {
      id: 'home-clipboard',
      label: 'Clipboard',
      order: 10,
      controls: [
        {
          type: 'split',
          label: 'Paste',
          icon: 'paste',
          size: 'large',
          cmd: 'edit.paste',
          menu: [
            { label: 'Paste', cmd: 'edit.paste' },
            { label: 'Paste Special', cmd: 'edit.pasteSpecial' }
          ]
        },
        {
          type: 'col',
          controls: [
            ['edit.cut', 'Cut', 'cut'],
            ['edit.copy', 'Copy', 'copy'],
            ['format.painter', 'Format Painter', 'format-painter']
          ].map(function (v) {
            return { type: 'button', label: v[1], icon: v[2], cmd: v[0], size: 'small' };
          })
        }
      ]
    });
  }, 71);
})();
