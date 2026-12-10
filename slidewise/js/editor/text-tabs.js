/* js/editor/text-tabs.js — OWNER: X agent. Insert tab ▸ Text / Symbols / Links groups, text context-menu items.
   Classic script (no modules). Attach to window.SW. See /SPEC.md. */
(function () {
  'use strict';
  var SW = window.SW;
  var R = SW.ribbon;
  R.addGroup('insert', { id: 'insert-links', label: 'Links', order: 65, controls: [
    { type: 'button', id: 'x-link', cmd: 'text.link', icon: 'link', label: 'Link', size: 'large' },
    { type: 'button', id: 'x-action', cmd: 'text.action', icon: 'action', label: 'Action', size: 'large' }
  ] });
  R.addGroup('insert', { id: 'insert-text', label: 'Text', order: 70, controls: [
    { type: 'split', id: 'x-textbox', cmd: 'text.textbox', icon: 'textbox', label: 'Text Box', size: 'large', order: 10, menu: [{ label: 'Draw Horizontal Text Box', icon: 'textbox', cmd: 'text.textbox' }, { label: 'Vertical Text Box', icon: 'text-direction', cmd: 'text.verticalTextbox' }] },
    { type: 'button', id: 'x-hf', cmd: 'text.headerFooter', icon: 'header-footer', label: 'Header & Footer', size: 'large', order: 20 },
    { type: 'col', order: 40, controls: [
      { type: 'button', id: 'x-dt', cmd: 'text.datetime', icon: 'datetime', label: 'Date & Time', size: 'small' },
      { type: 'button', id: 'x-sn', cmd: 'text.slidenum', icon: 'slide-number', label: 'Slide Number', size: 'small' }
    ] }
  ] });
  R.addGroup('insert', { id: 'symbols', label: 'Symbols', order: 80, controls: [
    { type: 'button', id: 'x-symbol', cmd: 'text.symbol', icon: 'omega', label: 'Symbol', size: 'large', order: 60 }
  ] });

  /* text items for the element context menu (E calls registered providers) */
  SW.onReady(function () {
    var E = SW.editor; if (!E || !E.registerContextMenu) return;
    var items = function (el) {
      if (!el || !(el.type === 'shape')) return [];
      return [{ separator: true },
        { label: 'Font…', icon: 'font', cmd: 'format.fontDialog' },
        { label: 'Paragraph…', icon: 'line-spacing', cmd: 'format.paragraphDialog' },
        { label: 'Bullets', icon: 'bullets', submenu: function () { return SW.textFormat.menus.bulletMenu(false); } },
        { label: 'Numbering', icon: 'numbering', submenu: function () { return SW.textFormat.menus.bulletMenu(true); } },
        { label: el.link ? 'Edit Link…' : 'Link…', icon: 'link', cmd: 'text.link' }];
    };
    try { E.registerContextMenu('shape', items); } catch (e) { /* E may not support multiple providers */ }
  }, 80);
})();
