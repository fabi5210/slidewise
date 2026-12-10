(function () {
  'use strict';
  var SW = window.SW,
    S = SW.store,
    E = SW.editor,
    U = SW.util,
    clip = null,
    pastes = 0;
  function selected() {
    var paths = E.selectedPaths(),
      ids = new Set(S.state.selection);
    return paths.filter(function (p) {
      return !p.parents.some(function (a) {
        return ids.has(a.id);
      });
    });
  }
  function snapshot() {
    return selected().map(function (p) {
      var el = U.clone(p.el),
        g = E.geomOf(p.el),
        M = E.geo.parentMatrix(p.parents),
        center = E.geo.apply(M, g.x + g.w / 2, g.y + g.h / 2);
      E.setBox(
        el,
        Object.assign(
          {},
          g,
          { x: center.x - g.w / 2, y: center.y - g.h / 2 },
          E.geo.decompose(E.geo.mul(M, E.geo.elemM(g)))
        )
      );
      return el;
    });
  }
  function copy() {
    clip = snapshot();
    pastes = 0;
    var plain = clip
      .map(function (e) {
        return e.text ? SW.model.textOf(e.text) : e.name;
      })
      .join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(plain).catch(function () {});
    return plain;
  }
  function paste(items, delta) {
    if (!items || !items.length) return;
    var ids = {},
      els = U.clone(items);
    function walk(list, fn) {
      list.forEach(function (el) {
        fn(el);
        if (el.children) walk(el.children, fn);
      });
    }
    walk(els, function (el) {
      var old = el.id;
      el.id = U.uid(el.type);
      ids[old] = el.id;
    });
    walk(els, function (el) {
      if (el.conn)
        ['start', 'end'].forEach(function (k) {
          var a = el.conn[k];
          if (a) el.conn[k] = ids[a.id] ? Object.assign({}, a, { id: ids[a.id] }) : null;
        });
    });
    S.mutate('Paste objects', function () {
      els.forEach(function (el) {
        var g = E.geomOf(el);
        g.x += delta;
        g.y += delta;
        E.setBox(el, g);
        S.elements().push(el);
      });
    });
    S.select(
      els.map(function (e) {
        return e.id;
      })
    );
  }
  function remove() {
    S.mutate('Delete objects', function () {
      selected().forEach(function (p) {
        if (
          !p.el.locked &&
          !p.parents.some(function (e) {
            return e.locked;
          })
        )
          p.list.splice(p.list.indexOf(p.el), 1);
      });
      if (E.updateConnectors) E.updateConnectors();
    });
  }
  function textPaste(text) {
    if (!text) return;
    var el = SW.model.newElement('textbox', {
      x: 80,
      y: 80,
      w: 480,
      h: 100,
      text: SW.model.textBodyFromString(text)
    });
    S.mutate('Paste text', function () {
      S.elements().push(el);
    });
    S.select(el.id);
  }
  function enabled() {
    return SW.focusArea !== 'thumbs' && S.state.selection.length > 0;
  }
  function cmd(id, label, run, shortcut, on) {
    function slides(){return SW.focusArea==='thumbs'&&SW.cmd.has('slide.'+id);}
    SW.cmd.register('edit.' + id, { label: label, run:function(args){if(slides())return SW.cmd.run('slide.'+id,args);return run(args);},isEnabled:function(){return slides()?SW.cmd.isEnabled('slide.'+id):!on||on();},shortcut:shortcut });
  }
  cmd('copy', 'Copy', copy, 'Mod+c', enabled);
  cmd(
    'cut',
    'Cut',
    function () {
      copy();
      remove();
    },
    'Mod+x',
    enabled
  );
  cmd('delete', 'Delete', remove, null, enabled);
  cmd(
    'duplicate',
    'Duplicate',
    function () {
      paste(snapshot(), 16);
    },
    'Mod+d',
    enabled
  );
  cmd(
    'paste',
    'Paste',
    function () {
      if (clip && clip.length) paste(clip, 16 * ++pastes);
      else if (navigator.clipboard)
        navigator.clipboard
          .readText()
          .then(textPaste)
          .catch(function () {
            SW.ui.toast('Use the paste shortcut to paste from the clipboard.');
          });
    },
    null,
    function () {
      return !!S.container() && SW.focusArea !== 'thumbs';
    }
  );
  cmd(
    'pasteSpecial',
    'Paste Special',
    function () {
      var body = U.el('select', {}, [
        U.el('option', { value: 'object', text: 'Slidewise objects' }),
        U.el('option', { value: 'text', text: 'Unformatted text' })
      ]);
      SW.ui.dialog({
        title: 'Paste Special',
        body: body,
        buttons: [
          { label: 'Cancel', cancel: true },
          {
            label: 'Paste',
            primary: true,
            onClick: function (close) {
              if (body.value === 'text' && clip)
                textPaste(
                  clip
                    .map(function (e) {
                      return e.text ? SW.model.textOf(e.text) : e.name;
                    })
                    .join('\n')
                );
              else SW.cmd.run('edit.paste');
              close();
            }
          }
        ]
      });
    },
    'Mod+Alt+v',
    function () {
      return !!clip;
    }
  );
  document.addEventListener('paste', function (ev) {
    if (
      ev.defaultPrevented ||
      !E.stageVisible() ||
      S.state.presenting ||
      SW.focusArea === 'thumbs' ||
      ev.target.closest('input,textarea,[contenteditable=true]')
    )
      return;
    var data = ev.clipboardData;
    if (!data) return;
    var file = Array.from(data.files).find(function (f) {
      return /^image\//.test(f.type);
    });
    if (file) {
      ev.preventDefault();
      var container = S.container();
      SW.media.add(file).then(async function (src) {
        var image=await U.loadImage(SW.media.url(src));
        if(container!==S.container())return;
        var size=S.deck().size,scale=Math.min(1,.8*size.w/image.naturalWidth,.8*size.h/image.naturalHeight);
        var w=image.naturalWidth*scale,h=image.naturalHeight*scale;
        var el=SW.model.newElement('image',{src:src,w:w,h:h,x:(size.w-w)/2,y:(size.h-h)/2});
        S.mutate('Paste picture',function(){container.elements.push(el);});S.select(el.id);
      }).catch(function(){SW.ui.toast('The clipboard image could not be opened.');});
      return;
    }
    var text = data.getData('text/plain'),
      ours =
        clip &&
        clip
          .map(function (e) {
            return e.text ? SW.model.textOf(e.text) : e.name;
          })
          .join('\n');
    if (clip && (!text || text === ours)) {
      ev.preventDefault();
      paste(clip, 16 * ++pastes);
    } else if (text) {
      ev.preventDefault();
      textPaste(text);
    }
  });
})();
