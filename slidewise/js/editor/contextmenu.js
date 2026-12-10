(function () {
  'use strict';
  var SW = window.SW,
    E = SW.editor,
    S = SW.store;
  function items(ids) {
    return ids.filter(SW.cmd.has).map(function (id) {
      var c = SW.cmd.get(id);
      return {
        label: c.label,
        cmd: id,
        icon: c.icon,
        disabled: function () {
          return !SW.cmd.isEnabled(id);
        }
      };
    });
  }
  SW.onReady(function () {
    E.viewport().addEventListener('contextmenu', function (ev) {
      if (ev.target.closest('[contenteditable=true]')) return;
      ev.preventDefault();
      var p = E.toSlideCoords(ev.clientX, ev.clientY),
        chain = E.hitTest(p.x, p.y),
        el =
          (chain &&
            chain.find(function (e) {
              return S.isSelected(e.id);
            })) ||
          (chain && chain[0]),
        list;
      SW.focusArea = 'stage';
      if (el) {
        if (!S.isSelected(el.id)) S.select(el.id);
        list = items([
          'edit.cut',
          'edit.copy',
          'edit.paste',
          'edit.duplicate',
          'edit.delete',
          'nav.editText'
        ]).concat(
          [{ separator: true }, { label: 'Arrange', submenu: E.arrangeMenu() }],
          items([el.locked ? 'arrange.unlock' : 'arrange.lock'])
        );
        E.contextMenuProvidersFor(el.type).forEach(function (fn) {
          list = list.concat(fn(el) || []);
        });
        list = list.concat([{ separator: true }], items(['pane.format', 'shape.setDefault', 'comment.new']));
      } else {
        S.select([]);
        list = items([
          'edit.paste',
          'slide.new',
          'slide.reset',
          'view.gridSettings',
          'view.grid',
          'view.guides',
          'view.guideV',
          'view.guideH',
          'view.ruler',
          'bg.format',
          'comment.new'
        ]);
      }
      if (SW.ui && SW.ui.contextMenu) SW.ui.contextMenu(ev.clientX, ev.clientY, list);
    });
  }, 70);
})();
