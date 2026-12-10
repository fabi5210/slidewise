/* Slidewise core: event bus + command registry + keyboard shortcuts. OWNER: core (orchestrator). */
(function () {
  'use strict';
  var SW = window.SW;

  /* ---------- Event bus ----------
     Standard events (payloads):
       'ready'                         app booted
       'deck:loaded'  {deck}           a deck was loaded/replaced (history reset)
       'deck:change'  {label, key}     ANY content mutation committed via SW.store.mutate (also after undo/redo)
       'slide:change' {id}             current slide changed
       'selection:change' {ids}        selected element ids changed
       'state:change' {keys}           any SW.store.state key(s) changed via setState
       'edit:target'  {kind,id}        editing target (slide|layout|master) changed
       'view:change'  {view}           normal|outline|sorter|notes|reading|master
       'zoom:change'  {zoom}           stage zoom changed
       'format:state' {state}          caret/selection format state changed (see SW.text.getFormatState)
       'media:change'                  media library changed
       'toast' {msg, kind}             show a toast
  */
  var handlers = {};
  SW.bus = {
    on: function (ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); return function () { SW.bus.off(ev, fn); }; },
    once: function (ev, fn) { var off = SW.bus.on(ev, function (p) { off(); fn(p); }); return off; },
    off: function (ev, fn) { handlers[ev] = (handlers[ev] || []).filter(function (h) { return h !== fn; }); },
    emit: function (ev, payload) {
      (handlers[ev] || []).slice().forEach(function (h) {
        try { h(payload); } catch (e) { console.error('[bus ' + ev + ']', e); }
      });
    }
  };

  /* ---------- Command registry ----------
     SW.cmd.register(id, { label, run(args), isEnabled(args)->bool, isActive()->bool, shortcut:'Mod+B' | ['Mod+B','Mod+Shift+B'],
                           global:true (fires even when focus is in an input/contenteditable), icon, category })
     SW.cmd.run(id, args)  -> returns whatever run() returns (commands may be async)
     Shortcut syntax: modifiers 'Mod' (Ctrl on Win/Linux, Cmd on Mac), 'Ctrl', 'Alt', 'Shift', joined by '+', then key name
       (single char lower-case, or 'Enter','Escape','Delete','Backspace','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','F5','PageUp','PageDown','Home','End', '=', '-', ',', '.', '[', ']'). */
  var cmds = {};
  var shortcutMap = {};
  SW.cmd = {
    register: function (id, def) {
      if (cmds[id] && window.console) console.warn('[SW.cmd] command re-registered (overrides): ' + id);
      def = def || {}; def.id = id; cmds[id] = def;
      var sc = def.shortcut ? (Array.isArray(def.shortcut) ? def.shortcut : [def.shortcut]) : [];
      sc.forEach(function (s) { shortcutMap[normShortcut(s)] = id; });
      return def;
    },
    registerMany: function (obj) { Object.keys(obj).forEach(function (id) { SW.cmd.register(id, obj[id]); }); },
    get: function (id) { return cmds[id]; },
    has: function (id) { return !!cmds[id]; },
    list: function () { return Object.keys(cmds).map(function (k) { return cmds[k]; }); },
    isEnabled: function (id, args) { var c = cmds[id]; if (!c) return false; try { return c.isEnabled ? !!c.isEnabled(args) : true; } catch (e) { return false; } },
    isActive: function (id, args) { var c = cmds[id]; if (!c || !c.isActive) return false; try { return !!c.isActive(args); } catch (e) { return false; } },
    run: function (id, args) {
      var c = cmds[id];
      if (!c) { console.warn('[SW.cmd] unknown command: ' + id); SW.ui && SW.ui.toast && SW.ui.toast('Not available yet: ' + id); return; }
      if (c.isEnabled && !SW.cmd.isEnabled(id, args)) return;
      try { return c.run(args); } catch (e) { console.error('[SW.cmd.run ' + id + ']', e); SW.bus.emit('toast', { msg: 'Command failed: ' + id + ' (' + e.message + ')', kind: 'error' }); }
    },
    shortcutLabel: function (id) {
      var c = cmds[id]; if (!c || !c.shortcut) return '';
      var s = Array.isArray(c.shortcut) ? c.shortcut[0] : c.shortcut;
      return s.replace(/Mod/g, SW.util.isMac ? '⌘' : 'Ctrl').replace(/Alt/g, SW.util.isMac ? '⌥' : 'Alt').replace(/Shift/g, SW.util.isMac ? '⇧' : 'Shift');
    }
  };

  function normShortcut(s) {
    var parts = s.split('+'), key = parts.pop(), m = { mod: false, alt: false, shift: false };
    parts.forEach(function (p) { p = p.toLowerCase(); if (p === 'mod' || p === 'ctrl' || p === 'cmd') m.mod = true; else if (p === 'alt') m.alt = true; else if (p === 'shift') m.shift = true; });
    return (m.mod ? 'M' : '') + (m.alt ? 'A' : '') + (m.shift ? 'S' : '') + '+' + (key.length === 1 ? key.toLowerCase() : key);
  }
  function eventShortcut(e) {
    var k = e.key;
    if (k === ' ') k = 'Space';
    if (k.length === 1) k = k.toLowerCase();
    // with Shift held, punctuation keys change char; fall back on e.code for letters/digits
    if (e.shiftKey && /^Key[A-Z]$/.test(e.code)) k = e.code.slice(3).toLowerCase();
    if (e.shiftKey && /^Digit[0-9]$/.test(e.code)) k = e.code.slice(5);
    if (e.altKey && /^Key[A-Z]$/.test(e.code)) k = e.code.slice(3).toLowerCase(); // mac Option+key produces symbols
    var mod = SW.util.isMac ? e.metaKey : e.ctrlKey;
    return (mod ? 'M' : '') + (e.altKey ? 'A' : '') + (e.shiftKey ? 'S' : '') + '+' + k;
  }
  function inEditableField(t) {
    if (!t || !t.tagName) return false;
    var tn = t.tagName;
    return tn === 'INPUT' || tn === 'TEXTAREA' || tn === 'SELECT' || t.isContentEditable;
  }
  /* A shortcut handler. Commands without `global` don't fire while typing in inputs/contenteditable,
     EXCEPT format.* / edit.* clipboard & undo shortcuts which the text editor may route itself via its own keydown (it can call SW.cmd.run). */
  SW.shortcutsEnabled = true;
  document.addEventListener('keydown', function (e) {
    if (!SW.shortcutsEnabled || e.defaultPrevented) return;
    var id = shortcutMap[eventShortcut(e)];
    if (!id) return;
    var c = cmds[id];
    if (inEditableField(e.target) && !c.global) return;
    if (SW.cmd.isEnabled(id)) { e.preventDefault(); SW.cmd.run(id); }
  }, false);

  /* core commands */
  SW.cmd.register('edit.undo', { label: 'Undo', shortcut: 'Mod+z', icon: 'undo', isEnabled: function () { return SW.store.canUndo(); }, run: function () { SW.store.undo(); } });
  SW.cmd.register('edit.redo', { label: 'Redo', shortcut: ['Mod+y', 'Mod+Shift+z'], icon: 'redo', isEnabled: function () { return SW.store.canRedo(); }, run: function () { SW.store.redo(); } });
})();
