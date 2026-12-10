/* js/ui/icons.js — OWNER: UI agent. SW.icons registry + base icon set
   Classic script (no modules). Attach to window.SW. See /SPEC.md.

   API
     SW.icons.register(name, svg)   svg = inner markup (paths/circles; drawn on a 24x24 grid, stroke=currentColor, fill=none by default)
                                    OR a full "<svg ...>...</svg>" string (used as-is; it should use currentColor).
     SW.icons.get(name) -> '<svg ...>' string. Unknown names return a neutral fallback glyph (never throws).
     SW.icons.el(name, size=16) -> <span class="sw-icon"> containing the svg (a Node).
     SW.icons.has(name), SW.icons.names(), SW.icons.alias(newName, existingName)
     SW.icons.resolve(iconSpec, size) -> Node   iconSpec may be a registered name, an "<svg…>" string, a Node (cloned) or a short text glyph
                                                (anything unknown that is <= 2 chars is rendered as text).
   Names are normalised: 'alignLeft', 'align_left', 'Align Left' all resolve to 'align-left'.
   Inner markup conventions: put filled shapes as fill="currentColor"; use class="acc" for an accent-colour part
   (accent colour = var(--sw-icon-acc), set in ui.css), class="soft" for a low-opacity part. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var reg = {};
  var WRAP = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="{s}" height="{s}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">';
  var FALLBACK = '<rect x="5" y="5" width="14" height="14" rx="3" stroke-dasharray="2.5 2.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>';

  function norm(n) {
    return String(n == null ? '' : n).replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[\s_.:/]+/g, '-').toLowerCase();
  }
  var I = SW.icons = {
    register: function (name, svg) {
      if (!name || !svg) return;
      reg[norm(name)] = String(svg);
    },
    alias: function (name, target) { if (reg[norm(target)]) reg[norm(name)] = reg[norm(target)]; },
    has: function (name) { return !!reg[norm(name)]; },
    names: function () { return Object.keys(reg).sort(); },
    get: function (name, size) {
      var s = reg[norm(name)];
      if (s == null) s = FALLBACK;
      size = size || 16;
      if (/^\s*<svg/i.test(s)) {
        // full svg: force size, keep content
        return s.replace(/<svg\b([^>]*)>/i, function (m, attrs) {
          attrs = attrs.replace(/\s(width|height)="[^"]*"/g, '');
          if (!/viewBox/i.test(attrs)) attrs += ' viewBox="0 0 24 24"';
          if (!/xmlns=/i.test(attrs)) attrs += ' xmlns="http://www.w3.org/2000/svg"';
          return '<svg' + attrs + ' width="' + size + '" height="' + size + '" focusable="false" aria-hidden="true">';
        });
      }
      return WRAP.replace(/\{s\}/g, size) + s + '</svg>';
    },
    el: function (name, size) {
      var span = document.createElement('span');
      span.className = 'sw-icon';
      span.style.width = span.style.height = (size || 16) + 'px';
      span.innerHTML = I.get(name, size || 16);
      return span;
    },
    resolve: function (spec, size) {
      size = size || 16;
      if (spec == null || spec === '') return I.el('', size);
      if (typeof spec === 'object' && spec.nodeType) { var c = spec.cloneNode(true); return c; }
      if (typeof spec === 'string') {
        if (/^\s*<svg/i.test(spec)) { var sp = document.createElement('span'); sp.className = 'sw-icon'; sp.style.width = sp.style.height = size + 'px'; sp.innerHTML = spec.replace(/<svg\b([^>]*)>/i, function (m, a) { return '<svg' + a.replace(/\s(width|height)="[^"]*"/g, '') + ' width="' + size + '" height="' + size + '">'; }); return sp; }
        if (!reg[norm(spec)] && spec.length <= 2) { var t = document.createElement('span'); t.className = 'sw-icon sw-icon-text'; t.textContent = spec; t.style.fontSize = Math.round(size * 0.85) + 'px'; return t; }
      }
      return I.el(spec, size);
    },
    fallback: FALLBACK
  };

  var ACC = ' class="acc"';
  var d = {

    /* ---------- file / app ---------- */
    'save': '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    'save-as': '<path d="M5 4h9l4 4v3M5 4v16h6"/><path d="M8 4v5h5V4"/><path d="M13 20l.7-3 5.6-5.6a1.4 1.4 0 012 2L15.7 19z"/>',
    'open': '<path d="M3 19V6h6l2 2h7v3"/><path d="M3 19l3-8h16l-3 8z"/>',
    'new': '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M12 11v6M9 14h6"/>',
    'file': '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
    'folder': '<path d="M3 6a1 1 0 011-1h5l2 2h9a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1z"/>',
    'print': '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="1"/><path d="M7 14h10v6H7z"/>',
    'export': '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v7h14v-7"/>',
    'download': '<path d="M12 4v11M8 11l4 4 4-4"/><path d="M5 19h14"/>',
    'upload': '<path d="M12 16V5M8 9l4-4 4 4"/><path d="M5 19h14"/>',
    'share': '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
    'close': '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9l6 6M15 9l-6 6"/>',
    'x': '<path d="M6 6l12 12M18 6L6 18"/>',
    'undo': '<path d="M8 5L3.5 9.5 8 14"/><path d="M4 9.5h9a6 6 0 010 12h-3"/>',
    'redo': '<path d="M16 5l4.5 4.5L16 14"/><path d="M20 9.5h-9a6 6 0 000 12h3"/>',
    'info': '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    'settings': '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1"/>',
    'back': '<path d="M20 12H5M11 6l-6 6 6 6"/>',
    'forward': '<path d="M4 12h15M13 6l6 6-6 6"/>',
    'search': '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    'help': '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 16.6v.4"/>',
    'keyboard': '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10"/>',
    'about': '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 7h4.5a2.7 2.7 0 010 5.4H9zM9 7v10"/>',
    'moon': '<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>',
    'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
    'user': '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-4 3-6 7-6s7 2 7 6"/>',
    'cloud': '<path d="M7 18a4 4 0 01-.5-8 5.5 5.5 0 0110.6 1A3.5 3.5 0 0117 18z"/>',
    'mail': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5L12 13l8.5-6.5"/>',
    'pdf': '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M8.5 17v-4h1.5a1.2 1.2 0 010 2.4H8.5M13 17v-4h1.2a2 2 0 010 4z"/>',
    'file-pptx': '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 17v-5h2a1.6 1.6 0 010 3.2H9"/>',
    'file-image': '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M8 18l3-3.5 2 2 2-2.5 2 4"/>',
    'file-code': '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M10 12l-2 2.5 2 2.5M14 12l2 2.5-2 2.5"/>',
    'file-zip': '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M10 4v2M10 8v2M10 12h2v4h-2z"/>',
    'recent': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    'home': '<path d="M4 11l8-7 8 7M6 10v10h12V10"/>',
    'lock': '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>',
    'unlock': '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 017.5-1.9"/>',
    'check': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    'check-circle': '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
    'warning': '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.3v.2"/>',
    'error': '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    'lightbulb': '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.8c.7.6 1 1.3 1 2.2h5c0-.9.3-1.6 1-2.2A6 6 0 0012 3z"/>',
    'sparkles': '<path d="M10 4l1.6 4.4L16 10l-4.4 1.6L10 16l-1.6-4.4L4 10l4.4-1.6zM18 14l.8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8z"/>',
    'star': '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>',
    'trash': '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    'eye': '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M3 3l18 18M10 6a9 9 0 012-.5c6 0 9.5 6.5 9.5 6.5a16 16 0 01-3 3.8M6.5 7.5A16 16 0 002.5 12S6 18.5 12 18.5c1.4 0 2.700-.3 3.800-.8"/><path d="M9.900 9.900a3 3 0 004.200 4.200"/>',
    'pin': '<path d="M9 3h6l-1 6 3 3v2H7v-2l3-3zM12 14v7"/>',
    'unpin': '<path d="M9 3h6l-1 6 3 3v2H7v-2l3-3zM12 14v7M4 4l16 16"/>',
    'more': '<circle cx="5.5" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
    'plus': '<path d="M12 5v14M5 12h14"/>',
    'minus': '<path d="M5 12h14"/>',
    'chevron-down': '<path d="M6 9.500l6 6 6-6"/>',
    'chevron-up': '<path d="M6 14.500l6-6 6 6"/>',
    'chevron-left': '<path d="M14.500 6l-6 6 6 6"/>',
    'chevron-right': '<path d="M9.500 6l6 6-6 6"/>',
    'collapse-ribbon': '<path d="M6 15l6-6 6 6"/>',
    'expand-ribbon': '<path d="M6 9l6 6 6-6"/>',
    'fullscreen': '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    'grip': '<circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none"/>',
    'refresh': '<path d="M20 5v5h-5M4 19v-5h5"/><path d="M19 10A7.500 7.500 0 006 7.500M5 14a7.500 7.500 0 0013 2.500"/>',
    'swap': '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
    'copy-link': '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',

    /* ---------- clipboard ---------- */
    'cut': '<circle cx="6.500" cy="17.500" r="2.500"/><circle cx="17.500" cy="17.500" r="2.500"/><path d="M8 15.500L18 4M16 15.500L6 4"/>',
    'copy': '<rect x="8.500" y="8.500" width="11" height="12" rx="1.500"/><path d="M15.500 8.500v-3a1.500 1.500 0 00-1.500-1.500H6A1.500 1.500 0 004.500 5.500v10A1.500 1.500 0 006 17h2.500"/>',
    'paste': '<path d="M9 5H6.500A1.500 1.500 0 005 6.500v13A1.500 1.500 0 006.500 21h11a1.500 1.500 0 001.500-1.500v-13A1.500 1.500 0 0017.500 5H15"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M8.500 12h7M8.500 16h5"/>',
    'paste-special': '<path d="M9 5H6.500A1.500 1.500 0 005 6.500v13A1.500 1.500 0 006.500 21H11"/><path d="M15 5h2.500A1.500 1.500 0 0119 6.500V10"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M16.500 13l1 2.200 2.300.3-1.700 1.600.4 2.300-2-1.100-2 1.100.4-2.300-1.700-1.600 2.300-.3z"' + ACC + '/>',
    'format-painter': '<rect x="4" y="3.500" width="13" height="6" rx="1.500"/><path d="M17 6.500h2.500V12H11v3"/><rect x="9.500" y="15" width="3" height="6" rx="1"' + ACC + '/>',
    'duplicate': '<rect x="4" y="4" width="11" height="11" rx="1.500"/><rect x="9" y="9" width="11" height="11" rx="1.500" fill="var(--sw-surface,#fff)"/>',
    'delete': '<path d="M5 6h14M9 6V4h6v2M7 6l1 14h8l1-14M10.500 10v7M13.500 10v7"/>',
    'select-all': '<rect x="3.500" y="3.500" width="17" height="17" rx="2" stroke-dasharray="3 2"/><path d="M8 12.500l3 3 5-6"/>',
    'select-objects': '<path d="M5 4l5 15 2.500-6.500L19 10z"/>',
    'clipboard': '<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/>',

    /* ---------- font ---------- */
    'bold': '<path d="M7 4.500h6a3.500 3.500 0 010 7H7zM7 11.500h7a3.500 3.500 0 010 7H7z" stroke-width="1.900"/>',
    'italic': '<path d="M10 5h7M7 19h7M14.500 5l-5 14"/>',
    'underline': '<path d="M7 4v7a5 5 0 0010 0V4M5 20.500h14"/>',
    'strikethrough': '<path d="M4 12h16M16.500 7A4.500 3.200 0 0012 5c-2.600 0-4.500 1.200-4.500 3.200 0 1.700 1.200 2.500 4.500 3.800M8 17.300A4.700 3.300 0 0012 19c2.700 0 4.500-1.300 4.500-3.200"/>',
    'shadow': '<path d="M6 5h9v9H6z"/><path d="M9 17v2h9v-9h-2" stroke-opacity=".5"/><text x="8" y="12.500" font-size="8" font-weight="700" fill="currentColor" stroke="none" font-family="Arial">S</text>',
    'font-color': '<path d="M7 15L12 4l5 11M8.700 11.500h6.600"/><rect x="5" y="18" width="14" height="3" rx=".5" fill="currentColor" stroke="none"' + ACC + '/>',
    'highlight': '<path d="M14.500 4.500l5 5-8 8H7.500l-2-2v-3.500z"/><path d="M12.500 6.500l5 5"/><rect x="4" y="19" width="16" height="2.500" rx=".5" fill="currentColor" stroke="none"' + ACC + '/>',
    'font-grow': '<path d="M4 18L9 6l5 12M5.800 14h6.400"/><path d="M17.500 12V5.500M14.800 8.200l2.700-2.700 2.700 2.700"/>',
    'font-shrink': '<path d="M4 18L9 6l5 12M5.800 14h6.400"/><path d="M17.500 5.500V12M14.800 9.300l2.700 2.700 2.700-2.700"/>',
    'clear-format': '<path d="M6 5h11M11.500 5l-2 6M8 20l1.500-6M14 14l5 5M19 14l-5 5"/>',
    'clear-formatting': '<path d="M6 5h11M11.500 5l-2 6M8 20l1.500-6M14 14l5 5M19 14l-5 5"/>',
    'case': '<path d="M3 17L7 6l4 11M4.500 13h5M14.500 17v-5.500a2 2 0 013.600-1.200M14.500 14.200c0-1 1-1.700 2.200-1.700h1.400v4.500"/>',
    'change-case': '<path d="M3 17L7 6l4 11M4.500 13h5M14.500 17v-5.500a2 2 0 013.600-1.200M14.500 14.200c0-1 1-1.700 2.200-1.700h1.400v4.500"/>',
    'superscript': '<path d="M4 19l7-9M11 19L4 10M16 8.500c0-1.200.9-2 2-2s2 .7 2 1.700c0 1.500-4 2.300-4 4.300h4"/>',
    'subscript': '<path d="M4 6l7 9M11 6l-7 9M16 20c0-1.200.9-2 2-2s2 .7 2 1.700c0 1.500-4 2.300-4 4.300h4" transform="translate(0 -3)"/>',
    'char-spacing': '<path d="M3.500 6v12M20.500 6v12M7 15l3-7 3 7M7.900 13h4.200M15 12h3M16.500 10.500L18 12l-1.500 1.500"/>',
    'text-effects': '<path d="M5 18L10 5l5 13M6.800 14h6.400"/><path d="M18 4l.7 1.800 1.800.7-1.800.7L18 9l-.7-1.800-1.800-.7 1.800-.7z"' + ACC + '/>',
    'eyedropper': '<path d="M15.500 4.500a2.100 2.100 0 013 3l-2 2 .7.7-1.400 1.400-4.300-4.300 1.400-1.400.7.700zM13 9l-7.500 7.500L4 20l3.500-1.500L15 11"/>',
    'font': '<path d="M4 19L10 5l6 14M6.200 14.500h7.600M17 9h4M19 9v10"/>',
    'text-fill': '<path d="M7 15L12 4l5 11M8.700 11.500h6.600"/><rect x="5" y="18" width="14" height="3" rx=".5" fill="currentColor" stroke="none"' + ACC + '/>',
    'text-outline': '<path d="M7 15L12 4l5 11M8.700 11.500h6.600"/><path d="M5 19.500h14" stroke-dasharray="2 1.500"' + ACC + '/>',
    'double-strikethrough': '<path d="M4 10h16M4 14h16M8 6.500C8.800 5.600 10.200 5 12 5c2.500 0 4.500 1 4.500 3M8 17.500c.8.900 2.200 1.500 4 1.500 2.500 0 4.500-1 4.500-3"/>',

    /* ---------- paragraph ---------- */
    'align-left': '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',
    'align-center': '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
    'align-right': '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
    'align-justify': '<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>',
    'align-distribute': '<path d="M4 6h16M4 10h16M4 14h16M4 18h16" stroke-dasharray="3 1.500"/>',
    'bullets': '<circle cx="5" cy="7" r="1.200" fill="currentColor" stroke="none"/><circle cx="5" cy="12" r="1.200" fill="currentColor" stroke="none"/><circle cx="5" cy="17" r="1.200" fill="currentColor" stroke="none"/><path d="M9.500 7H20M9.500 12H20M9.500 17H20"/>',
    'numbering': '<path d="M9.500 7H20M9.500 12H20M9.500 17H20"/><path d="M4 5.500l1.300-.8v4M4 11.500c0-1 1.800-1.100 1.800 0S4 13 4 13.800h2M4 16.200h1.500a.7.700 0 010 1.500H4.800h.7a.8.800 0 010 1.600H4"/>',
    'indent-more': '<path d="M11 6h9M11 10h9M11 14h9M4 18h16"/><path d="M4 8l3 2.500L4 13z" fill="currentColor"/>',
    'indent-less': '<path d="M11 6h9M11 10h9M11 14h9M4 18h16"/><path d="M7 8l-3 2.500L7 13z" fill="currentColor"/>',
    'line-spacing': '<path d="M11 6h9M11 12h9M11 18h9"/><path d="M6 4v16M3.500 6.500L6 4l2.500 2.500M3.500 17.500L6 20l2.500-2.500"/>',
    'columns': '<rect x="3.500" y="4" width="17" height="16" rx="1.500"/><path d="M12 4v16M6.500 8h2.500M6.500 12h2.500M15 8h2.500M15 12h2.500"/>',
    'text-direction': '<path d="M5 7h10M5 11h10M5 15h6"/><path d="M18 5v13M15.500 15.500L18 18l2.500-2.500"/>',
    'valign-top': '<path d="M4 4h16M12 8v12M8.500 11.500L12 8l3.500 3.500"/>',
    'valign-middle': '<path d="M4 12h16M12 4v5M9 7l3 3 3-3M12 20v-5M9 17l3-3 3 3"/>',
    'valign-bottom': '<path d="M4 20h16M12 16V4M8.500 12.500L12 16l3.500-3.500"/>',
    'convert-smartart': '<rect x="3.500" y="4" width="7" height="5" rx="1"/><rect x="13.500" y="4" width="7" height="5" rx="1"/><rect x="8.500" y="15" width="7" height="5" rx="1"/><path d="M7 9v3h10V9M12 12v3"/>',
    'autofit': '<rect x="4" y="4" width="16" height="16" rx="1.500"/><path d="M8 9h8M12 9v7M9 16h6"/>',
    'text-align': '<path d="M4 5h16M4 9h10M4 13h16M4 17h10M4 21h16" stroke-width="1.200"/>',
    'rtl': '<path d="M14 4h4M16 4v14M11 4a3.500 3.500 0 000 7h5M4 16h9M10 13.500L13 16l-3 2.500"/>',
    'ltr': '<path d="M14 4h4M16 4v14M11 4a3.500 3.500 0 000 7h5M20 16h-9M14 13.500L11 16l3 2.500"/>',

    /* ---------- slides ---------- */
    'new-slide': '<rect x="3.500" y="5" width="14" height="10" rx="1.200"/><path d="M6.500 8.500h8M6.500 11.500h5"/><circle cx="18" cy="17" r="4.500" fill="var(--sw-surface,#fff)"/><path d="M18 14.500v5M15.500 17h5"' + ACC + '/>',
    'slide': '<rect x="3.500" y="5" width="17" height="12" rx="1.500"/><path d="M8 20.500h8"/>',
    'slides': '<rect x="3" y="7" width="14" height="10" rx="1.200"/><path d="M7 4h13a1 1 0 011 1v10"/>',
    'duplicate-slide': '<rect x="3.500" y="4.500" width="12" height="9" rx="1.200"/><rect x="8.500" y="10.500" width="12" height="9" rx="1.200" fill="var(--sw-surface,#fff)"/>',
    'delete-slide': '<rect x="3.500" y="5" width="14" height="10" rx="1.200"/><path d="M15 15l5 5M20 15l-5 5"/>',
    'hide-slide': '<rect x="3.500" y="5" width="17" height="12" rx="1.500"/><path d="M5 20L19 3" /><path d="M8 20.500h8"/>',
    'layout': '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><path d="M3.500 9h17M10 9v10.500"/>',
    'reset': '<path d="M4 12a8 8 0 108-8 8 8 0 00-6 2.700L4 9"/><path d="M4 4v5h5"/>',
    'section': '<path d="M4 6h5l1.500 2H20v10H4z"/><path d="M8 12h8M8 15h5"/>',
    'slide-size': '<rect x="3.500" y="6" width="17" height="12" rx="1"/><path d="M3.500 3v1.500M20.500 3v1.500M3.500 3h17M12 20.500v1M9 21.500h6"/>',
    'slide-master': '<rect x="3.500" y="4" width="17" height="13" rx="1.500"/><path d="M7 8h6M7 11h10M7 14h8"/><path d="M12 20.500h5"' + ACC + '/>',
    'slide-number': '<rect x="3.500" y="5" width="17" height="12" rx="1.500"/><path d="M10 8.500l-1 6M14 8.500l-1 6M8 10.200h7M7.800 12.800h7"/>',
    'notes': '<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4M8 8.500h8M8 12h5"/>',
    'comment': '<path d="M4 5.500A1.500 1.500 0 015.500 4h13A1.500 1.500 0 0120 5.500v9a1.500 1.500 0 01-1.500 1.500H11l-4.500 4v-4h-1A1.500 1.500 0 014 14.500z"/>',
    'comment-pane': '<path d="M4 5.500A1.500 1.500 0 015.500 4h13A1.500 1.500 0 0120 5.500v9a1.500 1.500 0 01-1.500 1.500H11l-4.500 4v-4h-1A1.500 1.500 0 014 14.500z"/><path d="M8 8.500h8M8 11.500h5"/>',
    'comment-new': '<path d="M4 5.500A1.500 1.500 0 015.500 4h13A1.500 1.500 0 0120 5.500v9a1.500 1.500 0 01-1.500 1.500H11l-4.500 4v-4h-1A1.500 1.500 0 014 14.500z"/><path d="M12 7v6M9 10h6"/>',
    'comment-delete': '<path d="M4 5.500A1.500 1.500 0 015.500 4h13A1.500 1.500 0 0120 5.500v9a1.500 1.500 0 01-1.500 1.500H11l-4.500 4v-4h-1A1.500 1.500 0 014 14.500z"/><path d="M9.500 7.500l5 5M14.500 7.500l-5 5"/>',
    'comment-prev': '<path d="M4 5.500A1.500 1.500 0 015.500 4h13A1.500 1.500 0 0120 5.500v9a1.500 1.500 0 01-1.500 1.500H11l-4.500 4v-4h-1A1.500 1.500 0 014 14.500z"/><path d="M13.500 7.500L10.500 10l3 2.500"/>',
    'comment-next': '<path d="M4 5.500A1.500 1.500 0 015.500 4h13A1.500 1.500 0 0120 5.500v9a1.500 1.500 0 01-1.500 1.500H11l-4.500 4v-4h-1A1.500 1.500 0 014 14.500z"/><path d="M10.500 7.500l3 2.500-3 2.500"/>',

    /* ---------- insert ---------- */
    'shapes': '<rect x="3.500" y="12" width="8" height="8" rx="1"/><circle cx="16.500" cy="7.500" r="4"/><path d="M14 20l3.500-6 3.500 6z"/>',
    'textbox': '<rect x="3.500" y="4.500" width="17" height="15" rx="1" stroke-dasharray="2.500 1.500"/><path d="M8.500 9V8h7v1M12 8v8M10.500 16h3"/>',
    'picture': '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><circle cx="9" cy="10" r="1.700"/><path d="M4 18l5-4.500 3.500 3L16 12l4.500 5"/>',
    'screenshot': '<path d="M4 8V5.500A1.500 1.500 0 015.500 4H8M16 4h2.500A1.500 1.500 0 0120 5.500V8M20 16v2.500a1.500 1.500 0 01-1.500 1.500H16M8 20H5.500A1.500 1.500 0 014 18.500V16"/><rect x="8" y="8.500" width="8" height="7" rx="1"/>',
    'album': '<rect x="3" y="6" width="13" height="11" rx="1.500"/><path d="M7 3.500h12a2 2 0 012 2V14"/><circle cx="7.500" cy="10" r="1.200"/><path d="M4 16l4-3.500 3 2.500 2.500-2.500L16 15"/>',
    'table': '<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M3.500 9.700h17M3.500 14.300h17M9.200 5v14M14.800 5v14"/>',
    'chart': '<path d="M4 4v16h16"/><rect x="7.500" y="11" width="3" height="6" fill="currentColor" stroke="none"/><rect x="12" y="7" width="3" height="10" fill="currentColor" stroke="none"' + ACC + '/><rect x="16.500" y="13" width="3" height="4" fill="currentColor" stroke="none"/>',
    'chart-bar': '<path d="M4 4v16h16"/><path d="M7.500 8h8M7.500 12h11M7.500 16h5"/>',
    'chart-column': '<path d="M4 4v16h16"/><rect x="7" y="11" width="3" height="6" fill="currentColor" stroke="none"/><rect x="12" y="7" width="3" height="10" fill="currentColor" stroke="none"/><rect x="17" y="13" width="2.500" height="4" fill="currentColor" stroke="none"/>',
    'chart-line': '<path d="M4 4v16h16"/><path d="M7 15l4-5 3 3 5-7"/>',
    'chart-pie': '<path d="M12 3.500v8.500h8.500A8.500 8.500 0 0012 3.500z"/><path d="M10.500 5.500a8.500 8.500 0 108 8h-8z"/>',
    'chart-doughnut': '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="3.500"/><path d="M12 3.500V8.500M20.500 12h-5"/>',
    'chart-area': '<path d="M4 4v16h16"/><path d="M5 17l5-6 3 3 6-7v13z" fill="currentColor" fill-opacity=".25"/>',
    'chart-scatter': '<path d="M4 4v16h16"/><circle cx="8.500" cy="14" r="1.200" fill="currentColor" stroke="none"/><circle cx="12" cy="9.500" r="1.200" fill="currentColor" stroke="none"/><circle cx="15" cy="13" r="1.200" fill="currentColor" stroke="none"/><circle cx="18" cy="7.500" r="1.200" fill="currentColor" stroke="none"/>',
    'chart-radar': '<path d="M12 3.500l8 6-3 9.500H7L4 9.500z"/><path d="M12 8l4 3-1.500 4.500h-5L8 11z"/>',
    'chart-add-element': '<path d="M4 4v16h16"/><rect x="7.500" y="12" width="3" height="5" fill="currentColor" stroke="none"/><rect x="12" y="9" width="3" height="8" fill="currentColor" stroke="none"/><path d="M18.500 3v6M15.500 6h6"' + ACC + '/>',
    'quick-layout': '<rect x="3.500" y="4" width="17" height="16" rx="1.500"/><path d="M3.500 9h17M9 9v11M15 14h5.500"/>',
    'edit-data': '<rect x="3.500" y="4" width="17" height="16" rx="1.500"/><path d="M3.500 9.300h17M3.500 14.700h17M9.200 4v16"/><path d="M13 17.500l.7-2.700 4.500-4.500a1.200 1.200 0 011.700 1.700l-4.500 4.500z"' + ACC + '/>',
    'select-data': '<rect x="3.500" y="4" width="17" height="16" rx="1.500"/><path d="M3.500 9.300h17M9.200 4v16" stroke-dasharray="2 1.500"/>',
    'smartart': '<rect x="9" y="3.500" width="6" height="5" rx="1"/><rect x="3" y="15.500" width="6" height="5" rx="1"/><rect x="15" y="15.500" width="6" height="5" rx="1"/><path d="M12 8.500v3.500M6 15.500V12h12v3.500"/>',
    'icons': '<circle cx="8" cy="8" r="3.500"/><path d="M14 4.500l1.600 3.200 3.600.5-2.600 2.500.6 3.500L14 12.500l-3.200 1.700.6-3.500-2.600-2.500 3.600-.5z" transform="translate(2.500 3.500) scale(.75)"/><path d="M5 20l3-5 3 5z"/>',
    '3d-model': '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9z"/><path d="M12 12l8-4.500M12 12L4 7.500M12 12v9"/>',
    'video': '<rect x="3" y="6" width="14" height="12" rx="2"/><path d="M17 10.500l4-2.500v8l-4-2.500z"/>',
    'audio': '<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500zM15.500 9a4 4 0 010 6M18 6.500a7.500 7.500 0 010 11"/>',
    'screen-recording': '<rect x="3" y="4.500" width="18" height="12" rx="1.500"/><circle cx="12" cy="10.500" r="2.500" fill="var(--sw-icon-acc,#c43e1c)" stroke="none"/><path d="M8 20h8"/>',
    'link': '<path d="M10 14a4 4 0 005.700 0l3-3a4 4 0 00-5.700-5.700l-1 1M14 10a4 4 0 00-5.700 0l-3 3A4 4 0 0011 18.700l1-1"/>',
    'link-break': '<path d="M10 14a4 4 0 005.700 0l3-3a4 4 0 00-5.700-5.700M14 10a4 4 0 00-5.700 0l-3 3A4 4 0 0011 18.700M9 4V2M4 9H2M15 22v-2M22 15h-2"/>',
    'action': '<rect x="3.500" y="6" width="17" height="12" rx="2"/><path d="M10.500 9.500v5l4-2.500z" fill="currentColor"/>',
    'header-footer': '<rect x="4" y="3.500" width="16" height="17" rx="1.500"/><path d="M4 8h16M4 16h16"/>',
    'wordart': '<path d="M4 17L8 5l4 12M5.500 13h5M14 5h6l-6 7h6"/><path d="M5 20.500h14" stroke-dasharray="1.500 1.500"' + ACC + '/>',
    'datetime': '<rect x="4" y="5" width="16" height="15" rx="1.500"/><path d="M4 10h16M8 3v4M16 3v4"/><circle cx="12" cy="15" r="2.500"/>',
    'object': '<rect x="4" y="4" width="16" height="16" rx="1.500"/><circle cx="12" cy="12" r="3.500"/><path d="M4 8h3M17 8h3M4 16h3M17 16h3"/>',
    'equation': '<path d="M4 12h6M7 9v6M13 10h7M13 15h7"/><path d="M4.500 5h4M16.500 4v5" stroke-opacity="0"/>',
    'pi': '<path d="M4 7h16M8 7v10M16 7v8.500a1.500 1.500 0 001.500 1.500H18.500"/>',
    'symbol': '<path d="M6 19h4v-1.500a6 6 0 112 0V19h4"/>',
    'omega': '<path d="M6 19h4v-1.500a6 6 0 112 0V19h4" transform="translate(2 0)"/>',
    'table-insert': '<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M3.500 9.700h17M3.500 14.300h17M9.200 5v14M14.800 5v14"/>',
    'form': '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h4"/>',
    'shape-rect': '<rect x="4" y="6" width="16" height="12" rx="1"/>',
    'shape-round-rect': '<rect x="4" y="6" width="16" height="12" rx="4"/>',
    'shape-oval': '<ellipse cx="12" cy="12" rx="8.500" ry="6.500"/>',
    'shape-triangle': '<path d="M12 4.500l8.500 15h-17z"/>',
    'shape-line': '<path d="M5 19L19 5"/>',
    'shape-arrow': '<path d="M4 12h13M12 6l6 6-6 6"/>',
    'shape-star': '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>',
    'shape-callout': '<path d="M4 5h16v10h-8l-4 4v-4H4z"/>',
    'shape-diamond': '<path d="M12 3.500l8.500 8.500-8.500 8.500L3.500 12z"/>',
    'shape-heart': '<path d="M12 20S4 14.500 4 9a4.200 4.200 0 018-2 4.200 4.200 0 018 2c0 5.500-8 11-8 11z"/>',
    'connector': '<circle cx="5.500" cy="6.500" r="2"/><circle cx="18.500" cy="17.500" r="2"/><path d="M7.500 6.500H12v11h4.500"/>',
    'edit-points': '<path d="M5 17c2-8 6-12 14-11"/><rect x="3.500" y="15.500" width="3" height="3" fill="currentColor"/><rect x="17.500" y="4.500" width="3" height="3" fill="currentColor"/><circle cx="11" cy="9.500" r="1.200"/>',
    'freeform': '<path d="M4 17c3-9 5 2 8-4s4-7 8-6"/>',
    'merge-shapes': '<circle cx="9.500" cy="12" r="5.500"/><rect x="11" y="6.500" width="9.500" height="11" rx="1" fill="currentColor" fill-opacity=".2"/>',
    'change-shape': '<path d="M4 16.500l4-8 4 8z"/><circle cx="16.500" cy="8.500" r="3.500"/><path d="M13 20h7"/>',

    /* ---------- draw ---------- */
    'pen': '<path d="M4 20l1-4L16.500 4.500a2 2 0 013 3L8 19z"/><path d="M14.500 6.500l3 3"/>',
    'pencil': '<path d="M4 20l.8-3.500L17 4.500a2 2 0 012.800 2.800L7.500 19.200z"/><path d="M5 19l2-.5"/>',
    'highlighter': '<path d="M14 4.500l5.500 5.500-8 8H7.500l-1.500-1.500v-3.500z"/><path d="M4 21h8"' + ACC + '/>',
    'eraser': '<path d="M9 19.500L4.500 15a1.500 1.500 0 010-2.100L13 4.500a1.500 1.500 0 012.100 0l4.400 4.400a1.500 1.500 0 010 2.100L11 19.500zM9 19.500h11M8.500 8.500l7 7"/>',
    'lasso': '<ellipse cx="11" cy="9" rx="7.500" ry="5"/><path d="M5 12.500c-.5 3 1.500 4.500 4 4.500s2 3 .5 4"/>',
    'ink-shape': '<path d="M4 17c3-9 5 2 8-4"/><rect x="14" y="4.500" width="6" height="6" rx="1"/><path d="M15.500 14.500l4 4M19.500 14.500l-4 4"' + ACC + '/>',
    'ink-math': '<path d="M5 8l4 4-4 4M13 16h6"/><path d="M14.500 5l3 3M17.500 5l-3 3"' + ACC + '/>',
    'ink-replay': '<path d="M5 12a7 7 0 107-7"/><path d="M5 5v4h4M10.500 9.500l4 2.500-4 2.500z" fill="currentColor"/>',
    'ruler-tool': '<path d="M3 15L15 3l6 6L9 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
    'touch-draw': '<path d="M9 11V5.500a1.500 1.500 0 013 0V11l5.500 1.500a2 2 0 011.500 2V17l-1.500 4H10l-4-5 1.500-1.200L9 16z"/>',

    /* ---------- design ---------- */
    'theme': '<rect x="3.500" y="4" width="17" height="12" rx="1.500"/><path d="M3.500 8h17M9 8v8" /><circle cx="15.500" cy="12" r="1.500"' + ACC + '/><path d="M8 20h8"/>',
    'variants': '<rect x="3.500" y="4" width="7" height="6" rx="1"/><rect x="13.500" y="4" width="7" height="6" rx="1"' + ACC + '/><rect x="3.500" y="14" width="7" height="6" rx="1"/><rect x="13.500" y="14" width="7" height="6" rx="1"/>',
    'background': '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><path d="M3.500 15l4.500-4 4 3.500 3-2.500 5.500 4.500" /><circle cx="16" cy="9" r="1.500"/>',
    'format-background': '<path d="M5 20v-3M3.500 11l7-7 8 8-7 7z"/><path d="M19.500 15.500s2 2.300 2 3.500a2 2 0 11-4 0c0-1.200 2-3.500 2-3.500z" fill="currentColor"' + ACC + '/>',
    'designer': '<rect x="3.500" y="4" width="17" height="16" rx="1.500"/><path d="M8 8l1 2.200 2.200 1L9 12.200 8 14.400 7 12.200 4.800 11.200 7 10.200zM15.500 12l.7 1.600 1.600.7-1.600.7-.7 1.600-.7-1.600-1.600-.7 1.600-.7z"/>',
    'theme-colors': '<circle cx="12" cy="12" r="8.500"/><circle cx="8.500" cy="10" r="1.200" fill="currentColor" stroke="none"/><circle cx="12" cy="7.500" r="1.200" fill="currentColor" stroke="none"' + ACC + '/><circle cx="15.500" cy="10" r="1.200" fill="currentColor" stroke="none"/><path d="M12 20.500c-2 0-2-2.500 0-2.500h2.500a2 2 0 002-2"/>',
    'theme-fonts': '<path d="M4 19L9.500 5l5.500 14M6 14.500h7M17 10h3.500M19 10v9" /><path d="M4 21h8" stroke-opacity=".0"/>',
    'theme-effects': '<path d="M12 3l2.200 6.300 6.300.4-5 4 1.800 6.300L12 16.300 6.700 20l1.800-6.300-5-4 6.300-.4z"/>',
    'slide-size-dialog': '<rect x="3.500" y="6" width="17" height="12" rx="1"/><path d="M7 9.500h3M7 9.500v3"/>',
    'paint-bucket': '<path d="M5 12l7-7 7 7-6.500 6.500a2 2 0 01-2.800 0z"/><path d="M12 5L9 2.500M4.500 12h14.500"/><path d="M20.500 15s1.500 1.800 1.500 2.800a1.500 1.500 0 01-3 0c0-1 1.500-2.800 1.500-2.800z" fill="currentColor"' + ACC + '/>',
    'shape-fill': '<path d="M5 11.500l6.500-6.500L18 11.500 12 17.500a2 2 0 01-2.800 0z"/><path d="M11.500 5L9 2.500"/><path d="M19.500 13.500s1.700 2 1.700 3.200a1.700 1.700 0 01-3.400 0c0-1.200 1.700-3.200 1.700-3.200z" fill="currentColor"/><rect x="4" y="19.500" width="16" height="2" fill="currentColor" stroke="none"' + ACC + '/>',
    'shape-outline': '<path d="M4 20l1-4L16.500 4.500a2 2 0 013 3L8 19z"/><rect x="4" y="21" width="16" height="1.500" fill="currentColor" stroke="none"' + ACC + '/>',
    'shape-effects': '<rect x="4" y="4.500" width="11" height="11" rx="1.500"/><path d="M8 19.500h11.500V9" stroke-opacity=".5"/><path d="M18.500 3.500l.6 1.600 1.600.6-1.600.6-.6 1.600-.6-1.600-1.600-.6 1.600-.6z"' + ACC + '/>',
    'shape-styles': '<rect x="3.500" y="4" width="8" height="6" rx="1"/><rect x="12.500" y="4" width="8" height="6" rx="1" fill="currentColor" fill-opacity=".25"/><rect x="3.500" y="13" width="8" height="6" rx="1"' + ACC + '/><rect x="12.500" y="13" width="8" height="6" rx="1" fill="currentColor"/>',
    'gradient': '<rect x="4" y="5" width="16" height="14" rx="1.500"/><path d="M8 5v14M12 5v14M16 5v14" stroke-opacity=".5"/>',
    'texture': '<rect x="4" y="4" width="16" height="16" rx="1.500"/><path d="M4 9l5-5M4 14l10-10M4 19l15-15M9 20l11-11M14 20l6-6"/>',
    'pattern': '<rect x="4" y="4" width="16" height="16" rx="1.500"/><path d="M4 12l8-8M4 20L20 4M12 20l8-8"/>',
    'transparency': '<rect x="4" y="4" width="16" height="16" rx="1.500"/><path d="M4 12h8V4M12 20h8v-8M12 12H4" fill="currentColor" fill-opacity=".3"/>',

    /* ---------- transitions / animations ---------- */
    'transitions': '<rect x="3" y="5" width="11" height="9" rx="1"/><rect x="10" y="10" width="11" height="9" rx="1" fill="var(--sw-surface,#fff)"/><path d="M16.500 13v3M15 14.500h3"' + ACC + '/>',
    'preview': '<rect x="3.500" y="5" width="17" height="12" rx="1.500"/><path d="M10 8.500v5l4.500-2.500z" fill="currentColor" stroke="none"' + ACC + '/><path d="M8 20.500h8"/>',
    'sound': '<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500zM15.500 9a4 4 0 010 6"/>',
    'duration': '<circle cx="12" cy="13" r="7.500"/><path d="M12 9v4.500l3 1.500M9.500 3h5"/>',
    'advance-slide': '<rect x="3.500" y="5" width="17" height="12" rx="1.500"/><path d="M8 11h6M11.500 8.500L14 11l-2.500 2.500"/><path d="M8 20.500h8"/>',
    'apply-all': '<rect x="3" y="7" width="12" height="9" rx="1"/><path d="M7 4h12a2 2 0 012 2v8"/><path d="M6.500 11.500l2 2 3.500-4"/>',
    'animations': '<circle cx="12" cy="12" r="3.500" fill="currentColor" fill-opacity=".25"/><path d="M5 12a7 7 0 0112-5M19 12a7 7 0 01-12 5"/><path d="M17.500 3.500v4h-4M6.500 20.500v-4h4"/>',
    'add-animation': '<circle cx="10" cy="12" r="3" fill="currentColor" fill-opacity=".25"/><path d="M4 12a6 6 0 0110-4.500M16 12a6 6 0 01-10 4.500"/><path d="M19 3v6M16 6h6"' + ACC + '/>',
    'animation-pane': '<rect x="3.500" y="4" width="17" height="16" rx="1.500"/><path d="M8 8.500h8M8 12h6M8 15.500h4"/><path d="M5.500 8.500h.01M5.500 12h.01M5.500 15.500h.01"/>',
    'animation-trigger': '<path d="M13 3L5 13.500h6L10 21l8-10.500h-6z"/>',
    'animation-painter': '<rect x="4" y="3.500" width="13" height="6" rx="1.500"/><path d="M17 6.500h2.500V12H11v3"/><circle cx="11" cy="18" r="2.500"' + ACC + '/>',
    'move-earlier': '<path d="M12 19V6M7 11l5-5 5 5"/><path d="M5 21h14"/>',
    'move-later': '<path d="M12 5v13M7 13l5 5 5-5"/><path d="M5 3h14"/>',
    'motion-path': '<path d="M4 18c3-2 4-10 8-9s5 7 8 3" stroke-dasharray="2.500 2"/><circle cx="4.500" cy="18" r="1.800" fill="currentColor"/><path d="M18 9.500l2.500 2.500-3 1" />',
    'timeline': '<path d="M4 7h10M8 12h12M6 17h8"/>',
    'delay': '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l-3 2"/>',

    /* ---------- slide show ---------- */
    'from-beginning': '<path d="M5 4v16"/><path d="M9.500 5v14L20 12z" fill="currentColor" stroke="none"/>',
    'from-current': '<rect x="3.500" y="5" width="9" height="7" rx="1"/><path d="M12.500 13.500v6.500l8-3.250z" fill="currentColor" stroke="none"/>',
    'presenter-view': '<rect x="3" y="4" width="18" height="12" rx="1.500"/><circle cx="12" cy="9" r="2"/><path d="M8.500 14c.6-2.200 6.400-2.200 7 0M12 16v4M8 20h8"/>',
    'online-present': '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    'custom-show': '<rect x="3" y="4" width="12" height="9" rx="1"/><path d="M7 17h12a2 2 0 002-2V8"/><path d="M6.500 9l2 2 3.500-4" />',
    'setup-show': '<rect x="3.500" y="4" width="17" height="12" rx="1.500"/><circle cx="12" cy="10" r="2.200"/><path d="M12 7v-1M12 14v-1M9 10H8M16 10h-1M12 20h0M8 20h8"/>',
    'hide-slide-show': '<rect x="3.500" y="5" width="17" height="12" rx="1.500"/><path d="M5 19.500L19 3.500"/>',
    'rehearse': '<rect x="3" y="4.500" width="13" height="10" rx="1.500"/><circle cx="17.500" cy="16" r="4"/><path d="M17.500 14v2.200l1.500.8"/>',
    'record': '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4" fill="var(--sw-icon-acc,#c43e1c)" stroke="none"/>',
    'monitor': '<rect x="3" y="4" width="18" height="12" rx="1.500"/><path d="M12 16v4M8 20h8"/>',
    'laser-pointer': '<circle cx="14" cy="10" r="3.500" fill="var(--sw-icon-acc,#c43e1c)" fill-opacity=".4"/><path d="M14 10L4 20M14 4.500V3M14 17v-1.500M20.500 10H22M7 10H5.500"/>',
    'subtitles': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 11h3M13 11h4M7 15h5M15 15h2"/>',
    'play-circle': '<circle cx="12" cy="12" r="9"/><path d="M10 8.500v7l6-3.500z" fill="currentColor" stroke="none"/>',
    'play': '<path d="M7 4.500v15l12-7.500z" fill="currentColor" stroke="none"/>',
    'pause': '<path d="M8 5v14M16 5v14" stroke-width="2.500"/>',
    'stop': '<rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor" stroke="none"/>',
    'next': '<path d="M5 5v14l10-7z" fill="currentColor" stroke="none"/><path d="M18 5v14"/>',
    'previous': '<path d="M19 5v14L9 12z" fill="currentColor" stroke="none"/><path d="M6 5v14"/>',
    'present': '<rect x="3" y="4" width="18" height="12" rx="1.500"/><path d="M10 7.500v5l4.500-2.500z" fill="currentColor" stroke="none"/><path d="M12 16v4M8 20h8"/>',

    /* ---------- review ---------- */
    'spelling': '<path d="M4 15l3.500-9L11 15M5.200 12h4.600"/><path d="M13.500 16.500l2.500 2.500 5-6"' + ACC + '/>',
    'thesaurus': '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M5 17a3 3 0 013-3h11M9 8h6M9 11h4"/>',
    'accessibility': '<circle cx="12" cy="5" r="1.800"/><path d="M5 8.500l7 1.500 7-1.500M12 10v4.500M12 14.500l-3 6M12 14.500l3 6"/>',
    'translate': '<path d="M4 6h9M8.500 4v2M6 6c.5 3.500 3.500 6.500 7 8M12 6c-.5 3-3 6-7 8.500"/><path d="M12.500 20l3.500-9 3.500 9M13.700 17.500h4.600"/>',
    'language': '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c2.500 2.500 2.500 14.500 0 17M12 3.500c-2.500 2.500-2.500 14.500 0 17"/>',
    'show-comments': '<path d="M4 5.500A1.500 1.500 0 015.500 4h13A1.500 1.500 0 0120 5.500v9a1.500 1.500 0 01-1.500 1.500H11l-4.500 4v-4h-1A1.500 1.500 0 014 14.500z"/><path d="M8 8.500h8M8 11.500h5"/>',
    'compare': '<rect x="3.500" y="4.500" width="7.500" height="15" rx="1"/><rect x="13" y="4.500" width="7.500" height="15" rx="1"/><path d="M5.500 9h3.500M5.500 12h3.500M15 9h3.500M15 12h2"/>',
    'accept': '<circle cx="12" cy="12" r="9"/><path d="M8 12.500l3 3 5-6"/>',
    'reject': '<circle cx="12" cy="12" r="9"/><path d="M8.500 8.500l7 7M15.500 8.500l-7 7"/>',
    'ink-annotations': '<path d="M4 20l1-4L16.500 4.500a2 2 0 013 3L8 19z"/><path d="M12 21h8"/>',
    'protect': '<path d="M12 3l7.500 3v5.500c0 4.500-3 7.500-7.500 9.500-4.500-2-7.500-5-7.500-9.500V6z"/><path d="M9 12l2.200 2.200L15.500 10"/>',
    'inspect': '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5.500 5.500M8 10.500l2 2 3-3.500"/>',
    'alt-text': '<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M7 15l2.500-6 2.500 6M7.800 13h3.400M15 15v-4"/>',
    'reading-order': '<path d="M5 6h10M5 12h10M5 18h10"/><path d="M18 5v14M15.500 16.500L18 19l2.500-2.500"/>',
    'dictate': '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0013 0M12 18v3M8.500 21h7"/>',

    /* ---------- view ---------- */
    'view-normal': '<rect x="3" y="4" width="18" height="16" rx="1.500"/><path d="M8.500 4v16M8.500 15.500H21"/>',
    'view-outline': '<rect x="3" y="4" width="18" height="16" rx="1.500"/><path d="M7 8h2M11.500 8H18M9.500 12h8M9.500 16h6"/>',
    'view-sorter': '<rect x="3.500" y="4" width="7" height="6" rx="1"/><rect x="13.500" y="4" width="7" height="6" rx="1"/><rect x="3.500" y="14" width="7" height="6" rx="1"/><rect x="13.500" y="14" width="7" height="6" rx="1"/>',
    'view-notes': '<rect x="5" y="3.500" width="14" height="17" rx="1.500"/><rect x="7.500" y="6" width="9" height="5.500" rx=".5"/><path d="M8 14.500h8M8 17.500h5"/>',
    'view-reading': '<path d="M3 6a1 1 0 011-1h6a2 2 0 012 2v12a2 2 0 00-2-2H3zM21 6a1 1 0 00-1-1h-6a2 2 0 00-2 2v12a2 2 0 012-2h7z"/>',
    'handout-master': '<rect x="4.500" y="3.500" width="15" height="17" rx="1.500"/><path d="M8 8h3M13 8h3M8 12h3M13 12h3M8 16h3M13 16h3"/>',
    'notes-master': '<rect x="4.500" y="3.500" width="15" height="17" rx="1.500"/><rect x="7.500" y="6" width="9" height="5" rx=".5"/><path d="M8 14h8M8 17h4"/>',
    'ruler': '<rect x="2.500" y="8" width="19" height="8" rx="1"/><path d="M6 8v3M9.500 8v4.500M13 8v3M16.500 8v4.500M20 8v3" />',
    'gridlines': '<rect x="3.500" y="3.500" width="17" height="17" rx="1"/><path d="M9.200 3.500v17M14.800 3.500v17M3.500 9.200h17M3.500 14.800h17"/>',
    'guides': '<path d="M3 8h18M3 16h18M8 3v18M16 3v18" stroke-dasharray="3 2"/>',
    'snap': '<path d="M5 19V9a7 7 0 0114 0v10"/><path d="M5 14.500h4M15 14.500h4M5 19h4M15 19h4"/>',
    'zoom': '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500l5 5M8 10.500h5M10.500 8v5"/>',
    'zoom-in': '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500l5 5M8 10.500h5M10.500 8v5"/>',
    'zoom-out': '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500l5 5M8 10.500h5"/>',
    'fit-window': '<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M8 9.500V8h1.500M14.500 8H16v1.500M16 14.500V16h-1.500M9.500 16H8v-1.500"/>',
    'zoom-100': '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500l5 5M8.500 8.500l1.500-1v7"/>',
    'color-view': '<circle cx="9.500" cy="9.500" r="5.500" fill="currentColor" fill-opacity=".15"' + ACC + '/><circle cx="14.500" cy="9.500" r="5.500"/><circle cx="12" cy="14.500" r="5.500"/>',
    'grayscale': '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500v17" /><path d="M12 3.500a8.500 8.500 0 010 17z" fill="currentColor"/>',
    'new-window': '<rect x="3" y="5" width="14" height="12" rx="1.500"/><path d="M17 8.500h2.500A1.500 1.500 0 0121 10v8.500a1.500 1.500 0 01-1.500 1.500H9"/><path d="M10 11v4M8 13h4"/>',
    'arrange-all': '<rect x="3.500" y="4" width="7.500" height="7" rx="1"/><rect x="13" y="4" width="7.500" height="7" rx="1"/><rect x="3.500" y="13.500" width="17" height="6.500" rx="1"/>',
    'cascade': '<rect x="3.500" y="3.500" width="12" height="10" rx="1"/><rect x="8.500" y="8" width="12" height="10" rx="1" fill="var(--sw-surface,#fff)"/><path d="M8.500 11h12"/>',
    'switch-window': '<rect x="3" y="5" width="12" height="10" rx="1"/><rect x="9" y="9" width="12" height="10" rx="1" fill="var(--sw-surface,#fff)"/><path d="M12 14h6M16 12l2 2-2 2"/>',
    'macros': '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 8l-3 4 3 4M15 8l3 4-3 4M13 7l-2 10"/>',
    'selection-pane': '<rect x="3.500" y="4" width="17" height="16" rx="1.500"/><path d="M9 8h7M9 12h7M9 16h7"/><circle cx="6.500" cy="8" r=".6" fill="currentColor"/><circle cx="6.500" cy="12" r=".6" fill="currentColor"/><circle cx="6.500" cy="16" r=".6" fill="currentColor"/>',
    'pane-right': '<rect x="3.500" y="4" width="17" height="16" rx="1.500"/><path d="M14.500 4v16"/>',
    'pane-left': '<rect x="3.500" y="4" width="17" height="16" rx="1.500"/><path d="M9.500 4v16"/>',
    'thumbnails': '<rect x="3.500" y="4" width="17" height="16" rx="1.500"/><path d="M9 4v16M5.500 8h1.500M5.500 12h1.500M5.500 16h1.500"/>',

    /* ---------- arrange / format ---------- */
    'bring-front': '<rect x="3.500" y="3.500" width="10" height="10" rx="1" fill="currentColor" fill-opacity=".2"/><rect x="9.500" y="9.500" width="10" height="10" rx="1" fill="var(--sw-surface,#fff)"/><path d="M14 21h6M17 18v3" stroke-opacity="0"/>',
    'send-back': '<rect x="9.500" y="9.500" width="10" height="10" rx="1" fill="currentColor" fill-opacity=".2"/><rect x="3.500" y="3.500" width="10" height="10" rx="1" fill="var(--sw-surface,#fff)"/>',
    'bring-forward': '<rect x="3.500" y="3.500" width="10" height="10" rx="1"/><rect x="9.500" y="9.500" width="10" height="10" rx="1" fill="var(--sw-surface,#fff)"/><path d="M14.500 18v-5M12.500 15l2-2 2 2"/>',
    'send-backward': '<rect x="9.500" y="9.500" width="10" height="10" rx="1"/><rect x="3.500" y="3.500" width="10" height="10" rx="1" fill="var(--sw-surface,#fff)"/><path d="M8.500 6v5M6.500 9l2 2 2-2"/>',
    'arrange': '<rect x="3.500" y="3.500" width="10" height="10" rx="1"/><rect x="10.500" y="10.500" width="10" height="10" rx="1" fill="var(--sw-surface,#fff)"/>',
    'group': '<rect x="3.500" y="3.500" width="17" height="17" rx="1.500" stroke-dasharray="2.500 1.800"/><rect x="6.500" y="6.500" width="6" height="6" rx="1"/><rect x="11.500" y="11.500" width="6" height="6" rx="1"/>',
    'ungroup': '<rect x="3.500" y="3.500" width="8" height="8" rx="1"/><rect x="12.500" y="12.500" width="8" height="8" rx="1"/><path d="M14 5l5 0M19 5v5" stroke-dasharray="1.500 1.500"/>',
    'regroup': '<rect x="3.500" y="3.500" width="17" height="17" rx="1.500" stroke-dasharray="2.500 1.800"/><path d="M8 12a4 4 0 017-2.500M16 12a4 4 0 01-7 2.500M15 7v3h-3M9 17v-3h3"/>',
    'rotate': '<path d="M19 12a7 7 0 11-2.100-5"/><path d="M17.500 3v4h-4"/>',
    'rotate-right': '<path d="M12 4.500a7.500 7.500 0 11-7.500 7.500"/><path d="M12 1.500L15 4.500 12 7.500"/>',
    'rotate-left': '<path d="M12 4.500A7.500 7.500 0 1119.500 12"/><path d="M12 1.500L9 4.500l3 3"/>',
    'flip-h': '<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9 6.500L3.500 18H9zM15 6.500L20.500 18H15z" />',
    'flip-v': '<path d="M3 12h18" stroke-dasharray="2 2"/><path d="M6.500 9L18 3.500V9zM6.500 15L18 20.500V15z"/>',
    'align': '<path d="M4 4v16M8 7h12v4H8zM8 14h7v4H8z"/>',
    'align-obj-left': '<path d="M4 4v16"/><rect x="7" y="6" width="13" height="4" rx=".5"/><rect x="7" y="14" width="8" height="4" rx=".5"/>',
    'align-obj-center': '<path d="M12 3v18"/><rect x="5" y="6" width="14" height="4" rx=".5"/><rect x="8" y="14" width="8" height="4" rx=".5"/>',
    'align-obj-right': '<path d="M20 4v16"/><rect x="4" y="6" width="13" height="4" rx=".5"/><rect x="9" y="14" width="8" height="4" rx=".5"/>',
    'align-obj-top': '<path d="M4 4h16"/><rect x="6" y="7" width="4" height="13" rx=".5"/><rect x="14" y="7" width="4" height="8" rx=".5"/>',
    'align-obj-middle': '<path d="M3 12h18"/><rect x="6" y="5" width="4" height="14" rx=".5"/><rect x="14" y="8" width="4" height="8" rx=".5"/>',
    'align-obj-bottom': '<path d="M4 20h16"/><rect x="6" y="4" width="4" height="13" rx=".5"/><rect x="14" y="9" width="4" height="8" rx=".5"/>',
    'distribute-h': '<path d="M4 4v16M20 4v16"/><rect x="9.500" y="7" width="5" height="10" rx=".5"/>',
    'distribute-v': '<path d="M4 4h16M4 20h16"/><rect x="7" y="9.500" width="10" height="5" rx=".5"/>',
    'crop': '<path d="M7 3v14h14M3 7h14v14"/>',
    'size': '<rect x="6" y="6" width="12" height="12" rx="1"/><path d="M3 3l4 4M21 3l-4 4M3 21l4-4M21 21l-4-4"/>',
    'width': '<path d="M3 12h18M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
    'height': '<path d="M12 3v18M9 6l3-3 3 3M9 18l3 3 3-3"/>',
    'remove-bg': '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500" stroke-dasharray="2 2"/><circle cx="12" cy="10" r="2.500"/><path d="M7.500 18c.5-3.500 8.500-3.500 9 0"/>',
    'corrections': '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500v17M12 3.500a8.500 8.500 0 010 17z" fill="currentColor" fill-opacity=".3"/>',
    'brightness': '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/>',
    'contrast': '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500a8.500 8.500 0 010 17z" fill="currentColor"/>',
    'recolor': '<circle cx="9" cy="9" r="5"/><circle cx="15" cy="9" r="5"' + ACC + '/><circle cx="12" cy="15" r="5"/>',
    'artistic': '<path d="M12 3.500c-5 0-8.500 3.500-8.500 7.500 0 3 2.500 4 4.500 4h1.500c1 0 1.500.7 1.500 1.500 0 1.500-1 2 0 3 .5.500 1 .5 1 .5 5 0 8.500-3.500 8.500-8.500S17 3.500 12 3.500z"/><circle cx="8" cy="10" r="1" fill="currentColor"/><circle cx="12" cy="7.500" r="1" fill="currentColor"/><circle cx="16" cy="10" r="1" fill="currentColor"/>',
    'compress': '<path d="M9 3.500v5.500H3.500M15 3.500V9h5.500M9 20.500V15H3.500M15 20.500V15h5.500"/>',
    'change-picture': '<rect x="3.500" y="4.500" width="13" height="11" rx="1.500"/><path d="M4 14l4-3.500 3 2.500 2-2 3 3"/><path d="M20 10.500v6.500h-6M17 14.500l-3 2.500 3 2.500"/>',
    'reset-picture': '<rect x="3.500" y="4.500" width="13" height="11" rx="1.500"/><path d="M4 14l4-3.500 3 2.500 2-2 3 3"/><path d="M21 12a4.500 4.500 0 11-1.500-3.300M21 6v3.500h-3.500"/>',
    'picture-border': '<rect x="4.500" y="4.500" width="15" height="15" rx="1.500" stroke-dasharray="3 1.500"/>',
    'picture-effects': '<rect x="3.500" y="4.500" width="14" height="14" rx="1.500"/><path d="M4 16l4.500-4 3 2.500L14 12l3 3.500"/><path d="M20 3l.7 1.800 1.800.7-1.800.7L20 8l-.7-1.800-1.800-.7 1.800-.7z"' + ACC + '/>',
    'picture-layout': '<rect x="3.500" y="4" width="17" height="16" rx="1.500"/><rect x="6" y="7" width="6" height="5" rx=".5"/><rect x="13.500" y="7" width="4.500" height="5" rx=".5"/><path d="M6 15h12"/>',
    'text-wrap': '<rect x="3.500" y="4" width="6.500" height="6.500" rx="1"/><path d="M13 5h7.500M13 8.500h7.500M3.500 14h17M3.500 18h12"/>',
    'position': '<rect x="3.500" y="3.500" width="17" height="17" rx="1.500"/><rect x="12" y="12" width="6" height="6" rx="1" fill="currentColor" fill-opacity=".3"/>',
    'lock-aspect': '<rect x="5.500" y="9" width="13" height="11" rx="1.500"/><path d="M9 9V7a3 3 0 016 0v2"/>',
    'object-lock': '<rect x="4.500" y="4.500" width="15" height="15" rx="1.500"/><rect x="9" y="11" width="6" height="5" rx="1" fill="currentColor"/><path d="M10 11V9.500a2 2 0 014 0V11"/>',
    'selection-box': '<rect x="5" y="5" width="14" height="14" rx="1" stroke-dasharray="3 2"/><rect x="3.500" y="3.500" width="3" height="3" fill="currentColor"/><rect x="17.500" y="3.500" width="3" height="3" fill="currentColor"/><rect x="3.500" y="17.500" width="3" height="3" fill="currentColor"/><rect x="17.500" y="17.500" width="3" height="3" fill="currentColor"/>',

    /* ---------- table ---------- */
    'row-above': '<rect x="3.500" y="10" width="17" height="10" rx="1"/><path d="M3.500 15h17M9 10v10M15 10v10M12 3.500v4.500M9.700 5.800h4.600"/>',
    'row-below': '<rect x="3.500" y="4" width="17" height="10" rx="1"/><path d="M3.500 9h17M9 4v10M15 4v10M12 16v4.500M9.700 18.200h4.600"/>',
    'col-left': '<rect x="10" y="3.500" width="10.500" height="17" rx="1"/><path d="M10 9.200h10.500M10 14.800h10.500M15.200 3.500v17M3.500 12h4.500M5.700 9.700v4.600"/>',
    'col-right': '<rect x="3.500" y="3.500" width="10.500" height="17" rx="1"/><path d="M3.500 9.200H14M3.500 14.800H14M8.800 3.500v17M16 12h4.500M18.200 9.700v4.600"/>',
    'delete-row': '<rect x="3.500" y="4" width="17" height="11" rx="1"/><path d="M3.500 9.500h17M9 4v11M15 4v11M9 19l6 0M17 18l4 4M21 18l-4 4" stroke-opacity="0"/><path d="M9.500 19.500h5"/>',
    'delete-col': '<rect x="4" y="3.500" width="11" height="17" rx="1"/><path d="M4 9.200h11M4 14.800h11M9.500 3.500v17"/><path d="M19.500 9.500v5"/>',
    'delete-table': '<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M3.500 9.700h17M9.200 5v14M8 13.500l6 4M14 13.500l-6 4"/>',
    'merge-cells': '<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M3.500 12h5M15.500 12h5M9 9l3 3-3 3M15 9l-3 3 3 3"/>',
    'split-cells': '<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M12 5v14M3.500 12h17" stroke-dasharray="2 2"/>',
    'table-style': '<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M3.500 9.700h17" stroke-width="3"/><path d="M3.500 14.300h17M9.200 9.700v9.300M14.800 9.700v9.300"/>',
    'borders': '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="2 2"/><path d="M4 20h16" stroke-width="2.500"/>',
    'cell-shading': '<rect x="4" y="5" width="16" height="12" rx="1"/><path d="M4 11h16M12 5v12"/><rect x="12" y="11" width="8" height="6" fill="currentColor" fill-opacity=".35" stroke="none"/><rect x="4" y="19.500" width="16" height="2" fill="currentColor" stroke="none"' + ACC + '/>',
    'cell-align': '<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M8 10h8M9.500 14h5"/>',
    'distribute-rows': '<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 9.300h16M4 14.700h16M12 6.500v1M12 11.500v1M12 16.500v1"/>',
    'distribute-cols': '<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M9.300 4v16M14.700 4v16"/>',
    'table-draw': '<rect x="3.500" y="5" width="13" height="11" rx="1"/><path d="M3.500 10h13M10 5v11"/><path d="M14 21l.8-3 5-5a1.300 1.300 0 011.900 1.900l-5 5z"/>',
    'table-eraser': '<rect x="3.500" y="5" width="13" height="11" rx="1"/><path d="M3.500 10h13M10 5v11"/><path d="M15 21l-2-2 4.500-4.500 2 2L16 21z"/>',
    'table-banded': '<rect x="3.500" y="5" width="17" height="14" rx="1"/><path d="M3.500 9.700h17M3.500 14.300h17" /><rect x="3.500" y="9.700" width="17" height="4.600" fill="currentColor" fill-opacity=".25" stroke="none"/>',
    'table-header': '<rect x="3.500" y="5" width="17" height="14" rx="1"/><rect x="3.500" y="5" width="17" height="4.700" fill="currentColor" stroke="none"/><path d="M3.500 14.300h17M9.200 9.700v9.300M14.800 9.700v9.300"/>',
    'table-layout': '<rect x="3.500" y="5" width="17" height="14" rx="1"/><path d="M3.500 12h17M12 5v14" /><path d="M7 8.500h2M15 15.500h2"' + ACC + '/>',

    /* ---------- smartart / graphics / media / equation tabs ---------- */
    'add-shape': '<rect x="4" y="4" width="8" height="6" rx="1"/><rect x="4" y="14" width="8" height="6" rx="1"/><path d="M12 7h4M8 10v4M18 8v6M15 11h6"' + ACC + '/>',
    'promote': '<path d="M4 18h16M12 14V5M8 9l4-4 4 4"/>',
    'demote': '<path d="M4 6h16M12 10v9M8 15l4 4 4-4"/>',
    'text-pane': '<rect x="3.500" y="4" width="17" height="16" rx="1.500"/><path d="M8 8.500h8M10.500 12h5.500M10.500 15.500h4"/><circle cx="6.200" cy="8.500" r=".7" fill="currentColor"/><circle cx="8.700" cy="12" r=".7" fill="currentColor"/>',
    'graphics-fill': '<path d="M5 11.500l6.500-6.500L18 11.500 12 17.500a2 2 0 01-2.800 0z"/><path d="M19.500 13.500s1.700 2 1.700 3.200a1.700 1.700 0 01-3.400 0c0-1.200 1.700-3.200 1.700-3.200z" fill="currentColor"/>',
    'convert-shape': '<path d="M4 17l4-8 4 8zM15 8.500a3.500 3.500 0 107 0 3.500 3.500 0 00-7 0z" transform="translate(-1.500 1)"/>',
    'trim-video': '<rect x="3" y="7" width="18" height="10" rx="1.500"/><path d="M8 7v10M16 7v10"/><path d="M8 12h8" stroke-dasharray="1.500 1.500"/>',
    'volume': '<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500zM15.500 9a4 4 0 010 6M18 6.500a7.500 7.500 0 010 11"/>',
    'mute': '<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>',
    'loop': '<path d="M17 4l3 3-3 3M20 7H8a4 4 0 00-4 4M7 20l-3-3 3-3M4 17h12a4 4 0 004-4"/>',
    'bookmark': '<path d="M6.500 3.500h11v17L12 16l-5.500 4.500z"/>',
    'fade-in': '<path d="M4 18h16M6 18V8M10 18V6M14 18V9M18 18V12" stroke-opacity=".8"/>',
    'caption': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 12h3M7 15.500h8M13 12h4"/>',
    'chevron-double-left': '<path d="M11 6l-6 6 6 6M19 6l-6 6 6 6"/>',
    'chevron-double-right': '<path d="M13 6l6 6-6 6M5 6l6 6-6 6"/>',
    'list': '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    'grid-view': '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    'image': '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><circle cx="9" cy="10" r="1.700"/><path d="M4 18l5-4.500 3.500 3L16 12l4.500 5"/>',
    'tag': '<path d="M3.500 12.500V4.500h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.200" fill="currentColor" stroke="none"/>',
    'calendar': '<rect x="4" y="5" width="16" height="15" rx="1.500"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    'text': '<path d="M5 6V4.500h14V6M12 4.500V19.500M9 19.500h6"/>',
    'bug': '<rect x="8" y="8" width="8" height="11" rx="4"/><path d="M12 8V5M9.500 6.500L8 4.500M14.500 6.500L16 4.500M8 12H4M16 12h4M8 16l-3 2M16 16l3 2"/>',
    'clone': '<rect x="4" y="4" width="11" height="11" rx="1.500"/><rect x="9" y="9" width="11" height="11" rx="1.500"/>'
  };
  Object.keys(d).forEach(function (k) { reg[k] = d[k]; });

  /* friendly aliases (names other agents are likely to guess) */
  var al = {
    strike: 'strikethrough', 'font-colour': 'font-color', 'text-color': 'font-color', 'text-highlight': 'highlight',
    'copy-format': 'format-painter', painter: 'format-painter', 'clear-all-formatting': 'clear-format',
    'bullet': 'bullets', 'bullet-list': 'bullets', 'numbered-list': 'numbering', 'number-list': 'numbering',
    'list-bullets': 'bullets', 'list-numbers': 'numbering', 'increase-indent': 'indent-more', 'decrease-indent': 'indent-less',
    'increase-font': 'font-grow', 'decrease-font': 'font-shrink', 'font-increase': 'font-grow', 'font-decrease': 'font-shrink',
    'align-top': 'valign-top', 'align-middle': 'valign-middle', 'align-bottom': 'valign-bottom', 'anchor-top': 'valign-top', 'anchor-middle': 'valign-middle', 'anchor-bottom': 'valign-bottom',
    'align-text': 'text-align', 'textbox-insert': 'textbox', 'text-box': 'textbox', 'insert-textbox': 'textbox',
    'insert-picture': 'picture', 'pictures': 'picture', 'insert-shape': 'shapes', 'shape': 'shapes', 'insert-table': 'table', 'insert-chart': 'chart',
    'insert-video': 'video', 'insert-audio': 'audio', 'hyperlink': 'link', 'new-comment': 'comment-new', 'comments': 'comment',
    'slide-new': 'new-slide', 'add-slide': 'new-slide', 'layouts': 'layout', 'sections': 'section', 'slide-layout': 'layout',
    'start': 'from-beginning', 'start-from-beginning': 'from-beginning', 'slideshow': 'present', 'slide-show': 'present', 'present-from-current': 'from-current',
    'presenter': 'presenter-view', 'from-start': 'from-beginning', 'show': 'present',
    'rotate-90': 'rotate-right', 'flip-horizontal': 'flip-h', 'flip-vertical': 'flip-v', 'to-front': 'bring-front', 'to-back': 'send-back',
    'bring-to-front': 'bring-front', 'send-to-back': 'send-back', 'order': 'arrange', 'arrange-objects': 'arrange',
    'distribute-horizontally': 'distribute-h', 'distribute-vertically': 'distribute-v', 'align-left-objects': 'align-obj-left',
    'fill': 'shape-fill', 'outline': 'shape-outline', 'effects': 'shape-effects', 'quick-styles': 'shape-styles', 'styles': 'shape-styles',
    'fill-color': 'shape-fill', 'line-color': 'shape-outline', 'line': 'shape-line', 'rectangle': 'shape-rect', 'ellipse': 'shape-oval', 'arrow': 'shape-arrow',
    'dark-mode': 'moon', 'light-mode': 'sun', 'gear': 'settings', 'cog': 'settings', 'options': 'settings', 'question': 'help', 'shortcuts': 'keyboard',
    'new-file': 'new', 'save-copy': 'save-as', 'open-file': 'open', 'sorter': 'view-sorter', 'slide-sorter': 'view-sorter', 'outline': 'view-outline', 'normal': 'view-normal', 'reading': 'view-reading', 'reading-view': 'view-reading',
    'notes-page': 'view-notes', 'grid': 'gridlines', 'zoom-fit': 'fit-window', 'fit': 'fit-window', 'magnify': 'zoom', 'spellcheck': 'spelling', 'spell': 'spelling',
    'a11y': 'accessibility', 'accessibility-checker': 'accessibility', 'design-ideas': 'designer', 'themes': 'theme', 'colors': 'theme-colors', 'fonts': 'theme-fonts',
    'slide-background': 'background', 'format-bg': 'format-background', 'transition': 'transitions', 'animation': 'animations',
    'pane': 'pane-right', 'format-pane': 'pane-right', 'task-pane': 'pane-right', 'copy-slide': 'duplicate-slide', 'trash-can': 'trash', 'remove': 'delete',
    'text-fx': 'text-effects', 'crop-picture': 'crop', 'smart-art': 'smartart', 'icon': 'icons', 'object-insert': 'object', 'date-time': 'datetime', 'headerfooter': 'header-footer',
    'chart-bars': 'chart-column', 'column-chart': 'chart-column', 'bar-chart': 'chart-bar', 'line-chart': 'chart-line', 'pie-chart': 'chart-pie', 'area-chart': 'chart-area', 'scatter-chart': 'chart-scatter',
    'insert-row-above': 'row-above', 'insert-row-below': 'row-below', 'insert-col-left': 'col-left', 'insert-col-right': 'col-right', 'insert-column-left': 'col-left', 'insert-column-right': 'col-right',
    'delete-column': 'delete-col', 'merge': 'merge-cells', 'split': 'split-cells', 'shading': 'cell-shading', 'width-icon': 'width', 'resize': 'size', 'eyedrop': 'eyedropper', 'pipette': 'eyedropper'
  };
  Object.keys(al).forEach(function (k) { if (!reg[k] && reg[al[k]]) reg[k] = reg[al[k]]; });
})();
