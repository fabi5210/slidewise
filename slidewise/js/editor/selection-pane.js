(function () {
  'use strict';
  var SW = window.SW,
    E = SW.editor,
    S = SW.store,
    U = SW.util,
    host,
    dragged;
  function render(container) {
    host = container;
    host.replaceChildren();
    function walk(list, depth) {
      list
        .slice()
        .reverse()
        .forEach(function (el) {
          var row = U.el('div', {
              class: 'sw-selection-row',
              role: 'option',
              dataset: { objectId: el.id },
              'aria-selected': String(S.isSelected(el.id)),
              style: { paddingLeft: 6 + depth * 14 + 'px' }
            }),
            name = U.el('input', { 'aria-label': 'Object name', value: el.name || el.type, readonly: true });
          row.draggable = true;
          row.ondragstart = function (ev) {
            dragged = el.id;
            ev.dataTransfer.effectAllowed = 'move';
            ev.dataTransfer.setData('text/plain', el.name || el.type);
          };
          row.ondragover = function (ev) {
            var src = E.pathOf(dragged),
              target = E.pathOf(el.id);
            if (src && target && src.list === target.list && !src.el.locked) {
              ev.preventDefault();
              ev.dataTransfer.dropEffect = 'move';
            }
          };
          row.ondrop = function (ev) {
            ev.preventDefault();
            var src = E.pathOf(dragged),
              target = E.pathOf(el.id);
            if (!src || !target || src.list !== target.list || src.el.locked || src.el.id === el.id) return;
            var rect = row.getBoundingClientRect(),
              above = ev.clientY < rect.y + rect.height / 2;
            S.mutate('Reorder objects', function () {
              src.list.splice(src.index, 1);
              src.list.splice(src.list.indexOf(target.el) + (above ? 1 : 0), 0, src.el);
            });
          };
          row.ondragend = function () {
            dragged = null;
          };
          row.appendChild(name);
          name.ondblclick = function () {
            name.readOnly = false;
            name.select();
          };
          name.onchange = function () {
            S.mutate('Rename object', function () {
              el.name = name.value.trim() || el.name;
            });
          };
          name.onblur = function () {
            name.readOnly = true;
          };
          name.onkeydown = function (e) {
            if (e.key === 'Enter') name.blur();
            if (e.key === 'F2') {
              e.preventDefault();
              name.readOnly = false;
              name.select();
            }
          };
          row.onclick = function (e) {
            if (!name.readOnly) return;
            if (e.shiftKey || e.ctrlKey || e.metaKey) S.toggleSelect(el.id);
            else S.select(el.id);
          };
          [
            ['hidden', 'Hide', 'Show', '◉', '○'],
            ['locked', 'Lock', 'Unlock', '◇', '▣']
          ].forEach(function (def) {
            var active = !!el[def[0]],
              btn = U.el('button', { title: active ? def[2] : def[1], text: active ? def[4] : def[3] });
            btn.setAttribute('aria-label',active ? def[2] : def[1]);
            btn.onclick = function (ev) {
              ev.stopPropagation();
              S.mutate(active ? def[2] : def[1], function () {
                el[def[0]] = !active;
              });
            };
            row.appendChild(btn);
          });
          host.appendChild(row);
          if (el.children) walk(el.children, depth + 1);
        });
    }
    walk(S.elements(), 0);
  }
  SW.cmd.register('selpane.show', {
    label: 'Selection Pane',
    shortcut: 'Alt+F10',
    run: function () {
      if (SW.ui.pane) SW.ui.pane.toggle('selection');
    }
  });
  SW.onReady(function () {
    if (!SW.ui || !SW.ui.pane) return;
    if (SW.ribbon)
      SW.ribbon.addGroup('home', {
        id: 'home-editing',
        label: 'Editing',
        order: 90,
        controls: [
          {
            type: 'menu',
            label: 'Select',
            icon: 'select',
            menu: ['edit.selectAll', 'select.objects', 'selpane.show'].map(function (id) {
              return { label: SW.cmd.get(id).label, cmd: id };
            })
          }
        ]
      });
    SW.ui.pane.register({ id: 'selection', title: 'Selection', render: render });
    ['deck:change', 'slide:change', 'selection:change'].forEach(function (ev) {
      SW.bus.on(ev, function () {
        if (host && host.isConnected) {
          if (ev === 'selection:change') {
            Array.from(host.children).forEach(function (row) {
              var input = row.querySelector('input');
              if (input) row.setAttribute('aria-selected', String(S.isSelected(row.dataset.objectId)));
            });
          } else render(host);
        }
      });
    });
  }, 70);
})();
