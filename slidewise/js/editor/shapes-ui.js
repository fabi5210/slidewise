/* js/editor/shapes-ui.js — OWNER: S agent. shape galleries, insert.shape, shape.change, ribbon groups (Home>Drawing, Insert>Shapes, Shape Format>Insert Shapes)
   Classic script (no modules). Attach to window.SW. See /SPEC.md.
   Commands: insert.shape {key|prst, x,y,w,h, adj, text, name}   (no geometry -> sets the draw tool; geometry -> inserts at once)
             shape.change {prst}
   API: SW.shapes.insertShape(opts) -> id ; SW.shapes.selectedShapes() ; SW.shapes.setTool(tool) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;

  /* ---------------------------------------------------------------- helpers */
  function store() { return SW.store; }
  function selected() { return store().selectedElements(); }
  function selectedShapes() { return selected().filter(function (e) { return e.type === 'shape'; }); }
  SW.shapes.selectedShapes = selectedShapes;
  function setTool(t) {
    if (SW.editor && SW.editor.setTool) SW.editor.setTool(t); else store().setState({ tool: t || null });
  }
  SW.shapes.setTool = setTool;
  function deckDefaults(kind) { var d = store().deck(); return (d && d.defaults && d.defaults[kind]) ? U.clone(d.defaults[kind]) : null; }

  /* create + insert a shape element into the current container. opts: {prst,x,y,w,h,adj,text,name,rot,props,line,fill,kind('shape'|'line'),head,tail,select}
     returns the new element id */
  function insertShape(opts) {
    var deck = store().deck(), c = store().container();
    if (!deck || !c) return null;
    var prst = opts.prst || 'rect', isLine = SW.shapes.isLine(prst);
    var sz = SW.shapes.defaultSize(prst);
    var w = opts.w != null ? opts.w : sz.w, h = opts.h != null ? opts.h : sz.h;
    var x = opts.x != null ? opts.x : (deck.size.w - w) / 2, y = opts.y != null ? opts.y : (deck.size.h - h) / 2;
    var props = { prst: prst, x: x, y: y, w: w, h: h };
    if (opts.rot) props.rot = opts.rot;
    if (opts.flipH) props.flipH = true;
    if (opts.flipV) props.flipV = true;
    if (opts.adj) props.adj = U.clone(opts.adj);
    if (opts.name) props.name = opts.name;
    var kind = isLine ? 'line' : 'shape';
    var def = deckDefaults(isLine ? 'line' : 'shape');
    var el;
    var id = null;
    store().mutate('Insert ' + SW.shapes.friendlyName(prst), function (d) {
      el = SW.model.newElement(kind, props);
      el.type = 'shape';
      if (def && SW.styles) SW.styles.applyDefaults(el, kind);
      el.prst = prst; el.x = x; el.y = y; el.w = w; el.h = h;
      if (!isLine) { var ds = SW.shapes.defaultStyle(prst); if (ds.fill && !def) el.fill = ds.fill; }
      if (opts.fill) el.fill = U.clone(opts.fill);
      if (opts.line) el.line = U.merge(el.line || {}, opts.line);
      if (opts.head || opts.tail) {
        el.line = el.line || { type: 'solid', color: { scheme: 'accent1' }, w: 1.5 };
        if (opts.head) el.line.head = { type: opts.head, w: 'med', len: 'med' };
        if (opts.tail) el.line.tail = { type: opts.tail, w: 'med', len: 'med' };
      }
      if (opts.text) el.text = typeof opts.text === 'string' ? SW.model.textBodyFromString(opts.text, { algn: 'ctr' }) : opts.text;
      if (opts.conn) el.conn = U.clone(opts.conn);
      if (opts.custGeom) el.custGeom = U.clone(opts.custGeom);
      if (opts.props) U.merge(el, opts.props);
      c.elements.push(el);
      id = el.id;
    });
    if (id && opts.select !== false) store().select([id]);
    return id;
  }
  SW.shapes.insertShape = insertShape;

  /* ---------------------------------------------------------------- commands */
  function runItem(item, args) {
    // dispatch a catalog item (gallery click)
    SW.shapes.recent.push(item.key);
    if (args && (args.w != null || args.x != null)) return insertShape(Object.assign({}, item, args));
    switch (item.kind) {
      case 'textbox':
        if (SW.cmd.has('text.textbox')) SW.cmd.run('text.textbox'); else setTool({ kind: 'textbox' });
        return;
      case 'connector':
        setTool({ kind: 'connector', prst: item.prst, head: item.head || null, tail: item.tail || null, key: item.key });
        return;
      case 'curve': case 'freeform': case 'scribble':
        setTool({ kind: item.kind, key: item.key });
        return;
      default:
        if (args && (args.w != null || args.x != null)) { insertShape(Object.assign({}, args, { prst: item.prst })); return; }
        setTool({ kind: 'shape', prst: item.prst, key: item.key });
    }
  }
  SW.cmd.register('insert.shape', {
    label: 'Shapes', icon: 'shapes',
    run: function (args) {
      args = typeof args === 'string' ? { prst: args } : (args || {});
      var item = args.key ? SW.shapes.item(args.key) : null;
      if (!item && args.prst) item = SW.shapes.item(args.prst) || { key: args.prst, prst: args.prst, kind: 'shape', name: SW.shapes.friendlyName(args.prst) };
      if (!item) return;
      if (item.kind === 'shape' && (args.immediate || (args.w != null && args.h != null) || args.x != null)) {
        SW.shapes.recent.push(item.key);
        return insertShape(Object.assign({}, args, { prst: item.prst }));
      }
      if (item.kind === 'connector' && args.from && args.to && SW.connectors) { SW.shapes.recent.push(item.key); return SW.connectors.insert({ prst: item.prst, from: args.from, to: args.to, head: item.head, tail: item.tail }); }
      runItem(item, args);
    }
  });

  SW.cmd.register('shape.change', {
    label: 'Change Shape', icon: 'change-shape',
    isEnabled: function () { return selectedShapes().length > 0; },
    run: function (args) {
      var prst = typeof args === 'string' ? args : args && args.prst;
      if (!prst || !SW.shapes.has(prst)) return;
      var ids = selectedShapes().map(function (e) { return e.id; });
      store().mutate('Change Shape', function (d) {
        ids.forEach(function (id) {
          var h = SW.model.findElement(d, id); if (!h) return;
          var el = h.el;
          if (SW.shapes.isLine(el.prst) !== SW.shapes.isLine(prst) && !el.custGeom) { /* allow, formatting kept */ }
          el.prst = prst; delete el.adj; delete el.custGeom; delete el.conn;
          if (el.textBox && prst !== 'rect') delete el.textBox;
        });
      });
      SW.shapes.recent.push(prst);
    }
  });

  /* ---------------------------------------------------------------- gallery builders */
  function galleryItem(it, size) {
    return { id: it.key, label: it.name, svg: SW.shapes.previewItem(it, size || 28), cmd: 'insert.shape', args: { key: it.key }, tooltip: it.name };
  }
  function flatItems(size) {
    var out = [];
    SW.shapes.catalog().forEach(function (c) { if (c.cat === 'Recently Used') return; c.items.forEach(function (it) { out.push(it); }); });
    var rec = SW.shapes.catalog()[0].items;
    var seen = {};
    return rec.concat(out).filter(function (it) { if (seen[it.key]) return false; seen[it.key] = 1; return true; }).map(function (it) { return galleryItem(it, size); });
  }
  function categoryMenu(opts) {
    // opts.cmd / opts.argsFor(item) / opts.skipKinds
    var menu = [];
    SW.shapes.catalog().forEach(function (c) {
      var items = c.items.filter(function (it) { return !(opts.skipKinds && opts.skipKinds.indexOf(it.kind) >= 0); });
      if (!items.length) return;
      menu.push({ header: c.cat });
      menu.push({ gallery: { columns: 8, itemW: 30, itemH: 30, items: items.map(function (it) {
        return { id: it.key, label: it.name, tooltip: it.name, svg: SW.shapes.previewItem(it, 26), cmd: opts.cmd, args: opts.argsFor(it) };
      }) } });
    });
    return menu;
  }
  var insertMenu = function () { return categoryMenu({ cmd: 'insert.shape', argsFor: function (it) { return { key: it.key }; } }); };
  var changeMenu = function () { return categoryMenu({ cmd: 'shape.change', argsFor: function (it) { return { prst: it.prst }; }, skipKinds: ['textbox', 'curve', 'freeform', 'scribble'] }); };
  function changeMenuNoLines() {
    var m = changeMenu(), out = [], skip = false;
    m.forEach(function (it) { if (it.header) skip = it.header === 'Lines' || it.header === 'Recently Used'; if (!skip) out.push(it); });
    return out;
  }
  SW.shapes.galleryMenu = insertMenu;

  /* ---------------------------------------------------------------- icons */
  function registerIcons() {
    if (!SW.icons) return;
    var R = SW.icons.register;
    R('shp-union', '<path d="M4 4h10v4h6v12H10v-4H4z"/>');
    R('shp-combine', '<path d="M4 4h10v4h-4v4H4zM10 12h4V8h6v12H10z"/>');
    R('shp-fragment', '<path d="M4 4h10v4h6v12H10v-4H4z"/><path d="M10 8v4M10 12h4M14 8v8" class="soft"/>');
    R('shp-intersect', '<path d="M4 4h10v4h6v12H10v-4H4z" class="soft"/><path d="M10 8h4v8h-4z" fill="currentColor" fill-opacity=".35"/>');
    R('shp-subtract', '<path d="M4 4h10v4h-4v8H4z"/><path d="M10 8h4v8h-4zM14 8h6v12H10v-4" class="soft" stroke-dasharray="2 2"/>');
    R('shp-reroute', '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h5a3 3 0 013 3v6a3 3 0 003 3"/>');
    R('shp-edit-shape', '<path d="M4 18l4-12 6 6-10 6z" class="soft"/><rect x="3" y="17" width="3" height="3" fill="currentColor"/><rect x="7" y="5" width="3" height="3" fill="currentColor"/><rect x="13" y="11" width="3" height="3" fill="currentColor"/><path d="M15 21l5-5"/>');
    R('shp-convert-freeform', '<path d="M5 18c2-8 5-12 8-8s3 5 6-2" /><rect x="3.5" y="16.5" width="3" height="3" fill="currentColor"/><rect x="17.5" y="6.5" width="3" height="3" fill="currentColor"/>');
    R('shp-textbox', '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="2.5 2"/><path d="M8.5 8.5h7M12 8.5V16"/>');
  }

  /* ---------------------------------------------------------------- ribbon */
  var shapesCtl = function () {
    var c = {
      type: 'gallery', order: 10, id: 'shapes-gallery', title: 'Shapes', tooltip: 'Shapes', icon: 'shapes', columns: 8, rows: 2, itemW: 28, itemH: 28,
      items: function () { return flatItems(24); }
    };
    Object.defineProperty(c, 'more', { enumerable: true, get: function () { return insertMenu(); } });
    return c;
  };
  var hasShape = function () { return selectedShapes().length > 0; };
  var mergeMenu = function () {
    return [
      { label: 'Union', cmd: 'shape.merge.union', icon: 'shp-union', disabled: function () { return !SW.cmd.isEnabled('shape.merge.union'); } },
      { label: 'Combine', cmd: 'shape.merge.combine', icon: 'shp-combine', disabled: function () { return !SW.cmd.isEnabled('shape.merge.combine'); } },
      { label: 'Fragment', cmd: 'shape.merge.fragment', icon: 'shp-fragment', disabled: function () { return !SW.cmd.isEnabled('shape.merge.fragment'); } },
      { label: 'Intersect', cmd: 'shape.merge.intersect', icon: 'shp-intersect', disabled: function () { return !SW.cmd.isEnabled('shape.merge.intersect'); } },
      { label: 'Subtract', cmd: 'shape.merge.subtract', icon: 'shp-subtract', disabled: function () { return !SW.cmd.isEnabled('shape.merge.subtract'); } }
    ];
  };
  var editShapeMenu = function () {
    return [
      { label: 'Change Shape', icon: 'change-shape', submenu: changeMenuNoLines, disabled: function () { return !hasShape(); } },
      { label: 'Edit Points', cmd: 'shape.edit.points', icon: 'edit-points', disabled: function () { return !SW.cmd.isEnabled('shape.edit.points'); } },
      { label: 'Convert to Freeform', cmd: 'shape.convertToFreeform', icon: 'shp-convert-freeform', disabled: function () { return !SW.cmd.isEnabled('shape.convertToFreeform'); } },
      { label: 'Reroute Connectors', cmd: 'shape.reroute', icon: 'shp-reroute', disabled: function () { return !SW.cmd.isEnabled('shape.reroute'); } }
    ];
  };
  SW.shapes.editShapeMenu = editShapeMenu;
  SW.shapes.mergeMenu = mergeMenu;

  function registerRibbon() {
    var R = SW.ribbon;
    if (!R || !R.addGroup) return false;
    R.addGroup('home', { id: 'home-drawing-shapes', label: 'Drawing', order: 50, controls: [shapesCtl()] });
    R.addGroup('insert', { id: 'insert-shapes', label: 'Shapes', order: 40, controls: [
      { type: 'menu', id: 'insert-shapes-menu', label: 'Shapes', tooltip: 'Insert shapes', icon: 'shapes', size: 'large', menu: insertMenu }
    ] });
    R.addGroup('shapeformat', { id: 'shapeformat-insert-shapes', label: 'Insert Shapes', order: 10, controls: [
      shapesCtl(),
      { type: 'col', controls: [
        { type: 'menu', id: 'sf-edit-shape', label: 'Edit Shape', tooltip: 'Edit Shape', icon: 'shp-edit-shape', size: 'small', menu: editShapeMenu },
        { type: 'button', id: 'sf-textbox', label: 'Text Box', tooltip: 'Draw Text Box', icon: 'textbox', size: 'small', cmd: 'text.textbox' },
        { type: 'menu', id: 'sf-merge', label: 'Merge Shapes', tooltip: 'Merge Shapes', icon: 'merge-shapes', size: 'small', menu: mergeMenu }
      ] }
    ] });
    return true;
  }

  function registerContextMenus() {
    var E = SW.editor;
    if (!E || !E.registerContextMenu) return;
    E.registerContextMenu('shape', function (el) {
      var items = [];
      if (!el || el.textBox) return items;
      items.push({ separator: true });
      items.push({ label: 'Edit Points', icon: 'edit-points', cmd: 'shape.edit.points', disabled: function () { return !SW.cmd.isEnabled('shape.edit.points'); } });
      if (!SW.shapes.isLine(el.prst)) items.push({ label: 'Change Shape', icon: 'change-shape', submenu: changeMenuNoLines });
      if (selected().length > 1) items.push({ label: 'Merge Shapes', icon: 'merge-shapes', submenu: mergeMenu });
      if (el.conn) items.push({ label: 'Reroute Connectors', icon: 'shp-reroute', cmd: 'shape.reroute' });
      return items;
    });
  }

  SW.onReady(function () {
    registerIcons();
    // keep recently-used galleries fresh (ribbon re-reads items() on its refresh events)
    SW.bus.on('shapes:recent', function () { SW.bus.emit('state:change', { keys: ['shapesRecent'] }); });
    registerRibbon();
    registerContextMenus();
  }, 72);
})();
