/* js/editor/icons-lib.js — OWNER: G agent. Library of line icons, Insert ▸ Icons dialog, Graphics Format tab.
   Public API
     SW.iconLibrary -> {id: {id, name, category, keywords, d}}   (d = SVG path in a 24×24 box)
     SW.icons_lib.search(query, category) -> [icon] ; SW.icons_lib.svg(id, colour, strokeWidth) -> svg string */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;

  /* name|search keywords|path.  Shorthand: ocx,cy,r = circle ; Rx,y,w,h = rectangle */
  var DATA = {
    'Arrows': [
      'arrow-right|next forward|M4 12h16M14 6l6 6-6 6', 'arrow-left|back previous|M20 12H4M10 6l-6 6 6 6', 'arrow-up|increase|M12 20V4M6 10l6-6 6 6', 'arrow-down|decrease|M12 4v16M6 14l6 6 6-6',
      'arrow-up-right|growth external|M6 18L18 6M9 6h9v9', 'arrow-down-right|decline|M6 6l12 12M18 9v9H9', 'chevron-right|more|M9 5l7 7-7 7', 'chevrons-right|fast forward|M5 5l7 7-7 7M13 5l7 7-7 7',
      'refresh|reload sync cycle|M20 11a8 8 0 10-2 6M20 4v7h-7', 'repeat|loop|M5 12V9a3 3 0 013-3h11l-3-3M19 12v3a3 3 0 01-3 3H5l3 3', 'shuffle|random|M3 6h4l10 12h4M3 18h4l3-3.5M14 9.500l3-3.500h4M18 3l3 3-3 3M18 15l3 3-3 3',
      'expand|fullscreen maximize|M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', 'move|drag|M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3', 'return|undo reply|M9 7l-5 5 5 5M4 12h11a5 5 0 000-10'
    ],
    'Business': [
      'briefcase|work job|R3,8,18,12M9 8V5h6v3M3 13h18', 'chart-bar|graph statistics|M3 3v18h18M7 17v-6M12 17V7M17 17v-9', 'chart-line|graph trend|M3 3v18h18M6 15l4-5 4 3 6-8', 'chart-pie|graph share|M11 3a9 9 0 1010 10H11zM15 3a7 7 0 016 6h-6z',
      'trending-up|growth profit|M3 17l6-6 4 4 8-9M15 6h6v6', 'trending-down|loss|M3 7l6 6 4-4 8 9M15 18h6v-6', 'dollar|money currency price|M12 2v20M17 6H9.500a3.500 3.500 0 000 7h5a3.500 3.500 0 010 7H6', 'euro|money currency|M18 6a7 7 0 100 12M4 10h10M4 14h10',
      'wallet|money payment|R3,6,18,14M3 10h18M16 15h2', 'credit-card|payment bank|R2,5,20,14M2 10h20M6 15h4', 'bank|finance institution|M3 9l9-6 9 6zM5 10v8M10 10v8M14 10v8M19 10v8M3 21h18', 'building|company office|R5,3,14,18M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2',
      'target|goal aim|o12,12,9o12,12,5o12,12,1', 'trophy|award winner|M7 4h10v5a5 5 0 01-10 0zM7 6H4c0 3 1 5 3 5M17 6h3c0 3-1 5-3 5M12 14v4M8 21h8M10 18h4', 'award|medal ribbon|o12,9,6M9 14l-2 7 5-3 5 3-2-7', 'calendar|date schedule|R4,5,16,16M4 10h16M8 3v4M16 3v4',
      'clock|time|o12,12,9M12 7v5l4 2', 'presentation|slides meeting|M3 4h18M4 4v11h16V4M12 15v3M8 21l4-3 4 3', 'handshake|deal agreement|M2 8l4-2 5 2 3-2 4 1 4-1v9l-4 1-5 5-6-5H4l-2-1zM11 8l-3 4c1 2 3 2 5 0l5 5'
    ],
    'Communication': [
      'mail|email envelope|R3,5,18,14M3 7l9 6 9-6', 'send|paper plane|M21 3L3 11l7 3 3 7zM10 14l11-11', 'message|chat comment|M4 4h16v12H9l-5 4z', 'chat|conversation discussion|M3 4h13v9H8l-5 4zM19 9h2v11l-4-3h-8v-1',
      'phone|call telephone|M6 3h4l2 5-3 2a12 12 0 005 5l2-3 5 2v4c0 2-1 3-3 3C9 21 3 15 3 6c0-2 1-3 3-3z', 'bell|notification alert|M6 16V10a6 6 0 0112 0v6l2 2H4zM10 21h4', 'megaphone|announcement marketing|M3 10v4h4l9 5V5L7 10zM7 14l2 6h3l-2-5M19 9a4 4 0 010 6',
      'share|network connect|o6,12,3o18,5,3o18,19,3M9 11l6-4M9 13l6 4', 'rss|feed broadcast|M5 5a14 14 0 0114 14M5 11a8 8 0 018 8o6,18,1.500', 'link|chain url|M10 14a4 4 0 006 0l4-4a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-4 4a4 4 0 006 6l1-1', 'at-sign|email address|o12,12,4M16 8v6c0 4 5 3 5-2a9 9 0 10-4 7', 'quote|testimonial|M4 7h6v6c0 3-2 4-4 4M14 7h6v6c0 3-2 4-4 4'
    ],
    'Technology': [
      'laptop|computer|R5,5,14,10M2 19h20', 'monitor|desktop screen|R3,4,18,12M9 20h6M12 16v4', 'smartphone|mobile phone|R7,2,10,20M11 19h2', 'tablet|ipad device|R5,2,14,20M11 19h2', 'server|hosting data|R4,3,16,8R4,13,16,8M8 7h.5M8 17h.5',
      'database|storage data|M4 6c0-4 16-4 16 0s-16 4-16 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0', 'cloud|online storage|M7 19a5 5 0 01-1-10 7 7 0 0113 2 4 4 0 01-1 8z', 'wifi|wireless internet|M2 9a15 15 0 0120 0M5 13a10 10 0 0114 0M8.500 16.500a5 5 0 017 0M12 20h.2', 'cpu|chip processor|R6,6,12,12R9,9,6,6M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4',
      'code|programming developer|M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16', 'terminal|command console|R3,4,18,16M7 9l3 3-3 3M13 15h4', 'bug|error debugging|M8 9a4 4 0 018 0v6a4 4 0 01-8 0zM12 9v10M3 13h5M16 13h5M4 7l4 3M20 7l-4 3M4 20l4-3M20 20l-4-3', 'robot|ai automation|R5,8,14,12M12 4v4M9 13h.2M15 13h.2M9 17h6M2 13v3M22 13v3o12,3,1',
      'printer|print|M7 8V3h10v5M7 17H3V8h18v9h-4M7 14h10v7H7z', 'camera|photo picture|M3 7h4l2-3h6l2 3h4v13H3zo12,13,4', 'video-camera|movie film|R3,6,12,12M15 10l6-3v10l-6-3', 'microphone|audio record voice|M9 6a3 3 0 016 0v5a3 3 0 01-6 0zM5 11a7 7 0 0014 0M12 18v3M8 21h8',
      'headphones|music audio|M4 18v-6a8 8 0 0116 0v6M4 14h3v6H4zM17 14h3v6h-3z', 'battery|power charge|R2,7,17,10M22 10v4M5 10v4M9 10v4', 'plug|power connect|M9 3v5M15 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4'
    ],
    'People': [
      'person|user account|o12,7,4M4 21v-2a5 5 0 015-5h6a5 5 0 015 5v2', 'people|team group users|o9,8,3.500M2 20v-1a5 5 0 015-5h4a5 5 0 015 5v1M16 4.500a3.500 3.500 0 010 7M18 14a5 5 0 014 5v1', 'person-add|new user invite|o9,8,4M2 21v-1a5 5 0 015-5h4a5 5 0 015 5v1M19 7v6M16 10h6',
      'smile|happy face|o12,12,9M8 14c2 3 6 3 8 0M9 9h.2M15 9h.2', 'frown|sad face|o12,12,9M8 16c2-3 6-3 8 0M9 9h.2M15 9h.2', 'thumbs-up|like approve|M3 11h4v9H3zM7 11l4-8c3 0 3 2 2 6h6c2 0 2 2 1 3l-2 6c-.5 1-1 2-3 2H7', 'thumbs-down|dislike reject|M3 4h4v9H3zM7 13l4 8c3 0 3-2 2-6h6c2 0 2-2 1-3l-2-6c-.5-1-1-2-3-2H7',
      'hand|stop raise|M8 12V5a1.500 1.500 0 013 0v6-8a1.500 1.500 0 013 0v8-6a1.500 1.500 0 013 0v8c0 6-3 8-6 8s-4-1-7-7c0-2 2-2 4 1', 'walk|pedestrian run|o13,4,2M12 8l-2 6 4 3 1 5M10 14l-3 7M12 9l-4 2v3M12 9l3 4h3'
    ],
    'Education': [
      'book|read library|M12 6C9 3 5 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-2-1-6-2-9 1zv14', 'graduation|school degree|M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5M22 9v6', 'pencil|edit write|M4 20l1-5L16 4l4 4L9 19zM14 6l4 4', 'ruler|measure design|M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2',
      'lightbulb|idea innovation|M9 18h6M10 21h4M12 3a6 6 0 00-4 10.500c1 1 1 2 1 2.500h6c0-.5 0-1.500 1-2.500A6 6 0 0012 3z', 'puzzle|solution piece|M4 8h5V6a2 2 0 014 0v2h5v5h-2a2 2 0 000 4h2v3H4v-3h2a2 2 0 000-4H4z', 'flask|science experiment lab|M9 3h6M10 3v6l-6 10c-.5 1 0 2 1 2h14c1 0 1.500-1 1-2l-6-10V3M7 15h10', 'atom|science physics|o12,12,1.500M12 8c5 0 10 2 10 4s-5 4-10 4S2 14 2 12s5-4 10-4zM8.500 10c2.500-4.500 7-8 9-7s.5 6-2 10-7 8-9 7-.5-6 2-10zM15.500 10c2.500 4 4 9 2 10s-6.500-2.500-9-7-4-9-2-10 6.500 2.500 9 7',
      'clipboard|checklist tasks|M8 5H5v16h14V5h-3M8 3h8v4H8zM9 12h6M9 16h6', 'bookmark|save favorite|M6 3h12v18l-6-4-6 4z'
    ],
    'Nature & Weather': [
      'sun|weather bright day|o12,12,4M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', 'moon|night dark|M20 14A8 8 0 1110 4a7 7 0 0010 10z', 'rain|weather water|M7 15a4.500 4.500 0 01-.5-9 6 6 0 0111.500 2 3.500 3.500 0 01-.5 7M8 18l-1 3M13 18l-1 3M18 18l-1 3', 'snowflake|winter cold|M12 2v20M3 7l18 10M3 17L21 7M9 4l3 3 3-3M9 20l3-3 3 3',
      'lightning|energy fast power|M13 2L4 14h7l-1 8 9-12h-7z', 'fire|hot flame trending|M12 2c1 5 7 7 7 13a7 7 0 01-14 0c0-4 3-5 3-8 2 1 3 3 3 5 2-2 2-6 1-10z', 'drop|water liquid|M12 3c4 5 7 8 7 12a7 7 0 01-14 0c0-4 3-7 7-12z', 'leaf|eco green environment|M5 19C3 9 10 4 21 4c0 11-5 18-14 15M3 21c3-6 7-9 12-11',
      'tree|forest nature|M12 3l6 8h-3l5 7H4l5-7H6zM12 18v4', 'flower|garden spring|o12,9,2.500M12 6.500C10 1 5 5 9.500 9 4 9 6 15 11 11c0 6 6 5 3.500 0 5 3 7-4 .5-3 4-4-1-7-3-1.500M12 12v10', 'mountain|landscape outdoors|M2 20L9 7l4 7 3-4 6 10z', 'globe|world earth international|o12,12,9M3 12h18M12 3c-6 5-6 13 0 18M12 3c6 5 6 13 0 18', 'paw|animal pet|o7,10,2o12,7,2o17,10,2M7 18c0-3 3-5 5-5s5 2 5 5-3 2-5 2-5 1-5-2z'
    ],
    'Food & Travel': [
      'coffee|drink cup break|M4 9h13v6a5 5 0 01-5 5H9a5 5 0 01-5-5zM17 10h2a3 3 0 010 6h-2M8 3v3M12 3v3', 'utensils|restaurant food dining|M6 3v18M3 3v5a3 3 0 006 0V3M18 3c-3 2-4 6-3 10h3v8z', 'apple|fruit food health|M12 7c6-4 10 3 7 9-2 5-5 5-7 4-2 1-5 1-7-4-3-6 1-13 7-9zM12 7c0-3 2-4 4-4', 'cake|birthday celebration|M4 21V11h16v10zM4 15c3 3 5-2 8 0s5 3 8 0M12 7v4M12 3v1',
      'car|vehicle drive transport|M3 17v-5l2-6h14l2 6v5zM3 12h18M6 17v3M18 17v3M7 14.500h.2M17 14.500h.2', 'bus|transport public|R4,3,16,15M4 11h16M7 18v3M17 18v3M8 15h.2M16 15h.2', 'airplane|flight travel plane|M11 3c1-1 2-1 2 1v6l8 5v2l-8-2v4l3 2v1l-4-1-4 1v-1l3-2v-4l-8 2v-2l8-5V4z', 'bicycle|bike cycling|o6,16,4o18,16,4M6 16l4-8h6l2 8M10 8l4 8H6M9 5h3',
      'ship|boat sailing|M3 15h18l-3 5H6zM12 3v12M12 4l7 8h-7', 'rocket|launch startup|M12 2c5 3 6 9 4 15H8C6 11 7 5 12 2zM8 13l-4 4v3l4-2M16 13l4 4v3l-4-2M10 20v2M14 20v2o12,9,2', 'map|location travel|M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15', 'pin|location marker place|M12 22s7-7 7-13a7 7 0 00-14 0c0 6 7 13 7 13zo12,9,2.500', 'compass|navigation direction|o12,12,9M16 8l-2.500 5.500L8 16l2.500-5.500z', 'suitcase|luggage travel|R5,8,14,12M9 8V4h6v4M9 8v12M15 8v12'
    ],
    'Health & Security': [
      'heart|love like health|M12 20C5 15 2 12 2 8.500A5 5 0 0112 6a5 5 0 0110 2.500c0 3.500-3 6.500-10 11.500z', 'pulse|health activity monitor|M2 12h5l3-8 4 16 3-8h5', 'medical|hospital first aid|M9 3h6v6h6v6h-6v6H9v-6H3V9h6z', 'pill|medicine drug|M4 15L15 4a3.500 3.500 0 015 5L9 20a3.500 3.500 0 01-5-5zM9.500 9.500l5 5',
      'lock|secure private password|R5,11,14,10M8 11V7a4 4 0 018 0v4M12 15v2', 'unlock|open access|R5,11,14,10M8 11V7a4 4 0 018-1', 'key|password access|o8,15,5M12 11l9-9M17 6l3 3M14 9l2 2', 'shield|security protection|M12 2l8 3v6c0 6-4 9-8 11-4-2-8-5-8-11V5z', 'shield-check|verified safe|M12 2l8 3v6c0 6-4 9-8 11-4-2-8-5-8-11V5zM8 12l3 3 5-6', 'eye|view visible watch|M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zo12,12,3'
    ],
    'Interface': [
      'check|done yes tick|M4 13l5 5L20 6', 'check-circle|success complete|o12,12,9M7 12l4 4 6-7', 'cross|close no delete|M6 6l12 12M18 6L6 18', 'plus|add new|M12 4v16M4 12h16', 'minus|remove subtract|M4 12h16',
      'info|information help|o12,12,9M12 11v6M12 7h.2', 'question|help faq|o12,12,9M9 9a3 3 0 116 1c-1 1-3 2-3 4M12 17.500h.2', 'warning|alert caution|M12 3l10 18H2zM12 10v5M12 18h.2', 'search|find magnifier|o10,10,7M15 15l6 6', 'settings|gear configure|o12,12,3M12 2l2 3 4-1 .5 4 3.500 2-2 3.500 1.500 3.500-4 1.500-1 4-4-1.500-3 2-2-3.500-4-.5.5-4L1 12l3-2.500L3.500 5.500l4-.5L10 2z',
      'home|house start|M3 11l9-8 9 8M5 10v11h5v-6h4v6h5V10', 'folder|directory files|M3 5h6l2 3h10v12H3z', 'file|document page|M6 2h9l4 4v16H6zM14 2v5h5', 'trash|delete bin|M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6', 'download|save import|M12 3v12M7 10l5 5 5-5M4 20h16',
      'upload|export share|M12 15V3M7 8l5-5 5 5M4 20h16', 'filter|funnel sort|M3 4h18l-7 8v7l-4 2v-9z', 'menu|hamburger list|M4 6h16M4 12h16M4 18h16', 'grid|apps tiles|R4,4,7,7R13,4,7,7R4,13,7,7R13,13,7,7', 'power|on off|M12 3v9M7 6a8 8 0 1010 0',
      'flag|milestone report|M5 22V3h12l-2 4 2 4H5', 'tag|label price|M3 3h8l10 10-8 8L3 11zo7.500,7.500,1.500', 'gift|present reward|R3,8,18,4M5 12v9h14v-9M12 8v13M12 8C7 8 6 3 9 3s3 5 3 5 0-5 3-5 3 5-3 5', 'cart|shopping store buy|M2 3h3l3 12h11l2-9H6o9,20,1.500o18,20,1.500', 'bag|shopping purchase|M5 8h14l1 13H4zM9 10V6a3 3 0 016 0v4'
    ],
    'Shapes & Symbols': [
      'star|favorite rating|M12 2.500l3 6.500 7 .8-5 4.800 1.300 7L12 18l-6.300 3.600 1.300-7-5-4.800L9 9z', 'circle|round dot|o12,12,9', 'square|box|R4,4,16,16', 'triangle|delta|M12 3l10 18H2z', 'diamond|rhombus gem|M12 2l10 10-10 10L2 12z',
      'hexagon|polygon|M7 3h10l5 9-5 9H7l-5-9z', 'infinity|endless loop|M12 12c-2-3-4-4-6-4a4 4 0 000 8c4 0 8-8 12-8a4 4 0 010 8c-2 0-4-1-6-4z', 'recycle|environment reuse|M8 7l3-4h2l4 7M14 9l3 1 1-3M20 13l2 4-2 3h-7M15 17l-2 3 2 2M9 20H4l-2-3 4-7M3 11l3-1 1 3', 'music|note song|M9 18V5l11-2v13o6,18,3o17,16,3', 'play|start media|M6 4l14 8-14 8z'
    ]
  };

  var library = SW.iconLibrary = {};
  function expand(d) {
    var n = '(-?[\\d.]+)';
    return d
      .replace(new RegExp('o' + n + ',' + n + ',' + n, 'g'), function (_, x, y, r) { return 'M' + (x - r) + ' ' + y + 'a' + r + ' ' + r + ' 0 1 0 ' + (2 * r) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + (-2 * r) + ' 0z'; })
      .replace(new RegExp('R' + n + ',' + n + ',' + n + ',' + n, 'g'), function (_, x, y, w, h) { return 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + (-w) + 'z'; });
  }
  Object.keys(DATA).forEach(function (category) {
    DATA[category].forEach(function (line) {
      var p = line.split('|');
      library[p[0]] = { id: p[0], name: p[0].replace(/-/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); }), category: category, keywords: p[1], d: expand(p[2]) };
    });
  });
  var API = SW.icons_lib = {};
  API.categories = Object.keys(DATA);
  API.search = function (query, category) {
    var words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
    return Object.keys(library).map(function (k) { return library[k]; }).filter(function (icon) {
      if (category && category !== 'All' && icon.category !== category) return false;
      var hay = (icon.name + ' ' + icon.keywords + ' ' + icon.category).toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    });
  };
  API.svg = function (id, colour, width) {
    var icon = library[id] || library.star;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="100%" height="100%" preserveAspectRatio="none" fill="none" stroke="' + (colour || 'currentColor') + '" stroke-width="' + (width || 1.8) + '" stroke-linecap="round" stroke-linejoin="round" style="display:block;overflow:visible"><path d="' + icon.d + '"/></svg>';
  };

  function renderIcon(el, ctx) {
    var box = U.el('div', { class: 'sw-icon-object' });
    box.style.cssText = 'position:absolute;inset:0;';
    var fill = el.fill;
    var colour = fill && fill.type === 'none' ? 'transparent'
      : SW.color.css((fill && (fill.color || (fill.stops && fill.stops[0] && fill.stops[0].color))) || { scheme: 'accent1' }, ctx.theme);
    box.innerHTML = API.svg(el.icon && el.icon.id, colour, el.icon && el.icon.weight);
    return box;
  }

  function insert(ids) {
    var size = 144, deck = SW.store.deck(), added = [];
    var perRow = Math.min(ids.length, 6);
    ids.forEach(function (id, i) {
      var props = { w: size, h: size, icon: { id: id }, name: library[id].name, alt: library[id].name, fill: { type: 'solid', color: { scheme: 'accent1' } } };
      if (ids.length > 1) {
        props.x = (deck.size.w - perRow * (size + 24)) / 2 + (i % perRow) * (size + 24);
        props.y = deck.size.h / 2 - size / 2 + Math.floor(i / perRow) * (size + 24);
        var el = SW.model.newElement('icon', props);
        added.push(el);
      } else added.push(SW.objectInsert('icon', props, 'Insert icon'));
    });
    if (ids.length > 1) {
      SW.store.mutate('Insert icons', function () { added.forEach(function (el) { SW.store.container().elements.push(el); }); });
      SW.store.select(added.map(function (e) { return e.id; }));
    }
    return added[0];
  }

  /* replaceId set = "Change Graphic" (single choice) */
  function dialog(replaceId) {
    var chosen = [], category = 'All';
    var search = U.el('input', { class: 'sw-input sw-icons-search', type: 'search', placeholder: 'Search icons…', 'aria-label': 'Search icons' });
    var cats = U.el('div', { class: 'sw-icons-cats' }), grid = U.el('div', { class: 'sw-icons-grid' }), status = U.el('div', { class: 'sw-icons-status' });
    function paint() {
      var found = API.search(search.value, category);
      U.$$('button', cats).forEach(function (b) { b.classList.toggle('active', b.textContent === category); });
      grid.textContent = '';
      found.forEach(function (icon) {
        var b = U.el('button', { type: 'button', class: 'sw-icons-item' + (chosen.indexOf(icon.id) >= 0 ? ' active' : ''), title: icon.name, 'aria-label': icon.name, 'data-icon': icon.id });
        b.innerHTML = API.svg(icon.id);
        b.addEventListener('click', function () {
          var at = chosen.indexOf(icon.id);
          if (replaceId) chosen = [icon.id]; else if (at >= 0) chosen.splice(at, 1); else chosen.push(icon.id);
          U.$$('button', grid).forEach(function (x) { x.classList.toggle('active', chosen.indexOf(x.getAttribute('data-icon')) >= 0); });
          status.textContent = chosen.length + ' selected';
        });
        b.addEventListener('dblclick', function () { chosen = [icon.id]; accept(box.close); });
        grid.appendChild(b);
      });
      if (!found.length) grid.appendChild(U.el('p', { text: 'No icons match your search.' }));
      status.textContent = chosen.length + ' selected';
    }
    function accept(close) {
      close();
      if (!chosen.length) return;
      if (replaceId) SW.store.mutate('Change icon', function () { var h = SW.store.find(replaceId); if (h) h.el.icon = Object.assign({}, h.el.icon, { id: chosen[0] }); });
      else insert(chosen);
    }
    ['All'].concat(API.categories).forEach(function (c) { cats.appendChild(U.el('button', { type: 'button', text: c, onclick: function () { category = c; paint(); } })); });
    search.addEventListener('input', paint);
    var box = SW.ui.dialog({
      title: replaceId ? 'Change Graphic' : 'Insert Icons', width: 640,
      body: U.el('div', {}, [search, cats, grid, status]),
      buttons: [{ label: replaceId ? 'Replace' : 'Insert', primary: true, onClick: function (close) { accept(close); } }, { label: 'Cancel', cancel: true }]
    });
    paint();
    setTimeout(function () { search.focus(); }, 0);
  }

  function register() {
    function current() { return SW.objects.selected('icon'); }
    function enabled() { return !!current(); }
    function reg(id, label, run) { SW.cmd.register(id, { label: label, run: run, isEnabled: enabled }); }
    SW.cmd.register('insert.icon', {
      label: 'Icons', icon: 'obj-icons',
      run: function (a) { var id = typeof a === 'string' ? a : a && a.id; if (id && library[id]) return insert([id]); dialog(null); }
    });
    reg('icon.change', 'Change Graphic', function () { dialog(current().id); });
    reg('icon.color', 'Graphics Fill', function (c) { SW.objects.change('icon', 'Icon color', function (x) { x.fill = c ? { type: 'solid', color: c } : { type: 'none' }; }); });
    reg('icon.weight', 'Line Weight', function (w) { SW.objects.change('icon', 'Icon weight', function (x) { x.icon.weight = w; }); });
    reg('icon.toShape', 'Convert to Shape', function () {
      SW.objects.change('icon', 'Convert icon to shape', function (x) {
        var icon = library[x.icon.id] || library.star;
        var color = (x.fill && x.fill.color) || { scheme: 'accent1' };
        x.type = 'shape';
        x.custGeom = { w: 24, h: 24, paths: [{ d: icon.d, fill: false }] };
        x.line = { type: 'solid', color: color, w: U.round(Math.min(x.w, x.h) / 24 * (x.icon.weight || 1.8) * 0.75, 2), cap: 'round', join: 'round' };
        x.fill = { type: 'none' };
        delete x.icon;
      });
      SW.bus.emit('selection:change');
    });

    SW.icons.register('obj-icons', '<path d="M7 3l4 7H3zM13 13h8v8h-8zM7 13a4 4 0 100 8 4 4 0 000-8zM17 3a4 4 0 100 8 4 4 0 000-8z" fill="none" stroke="currentColor" stroke-width="1.5"/>');
    var R = SW.ribbon;
    R.addGroup('insert', { id: 'insert-illustrations', label: 'Illustrations', order: 45, controls: [
      { type: 'button', id: 'ins-icons', label: 'Icons', cmd: 'insert.icon', icon: 'obj-icons', size: 'large', order: 10 }
    ] });
    R.addGroup('graphicsformat', { id: 'gf-change', label: 'Change', order: 10, controls: [
      { type: 'button', id: 'gf-change-btn', label: 'Change Graphic', cmd: 'icon.change', icon: 'obj-icons', size: 'large' },
      { type: 'button', id: 'gf-shape', label: 'Convert to Shape', cmd: 'icon.toShape', icon: 'obj-icons', size: 'large' }
    ] });
    R.addGroup('graphicsformat', { id: 'gf-styles', label: 'Graphics Styles', order: 20, controls: [
      { type: 'color', id: 'gf-fill', label: 'Graphics Fill', cmd: 'icon.color', none: 'No Fill', size: 'small', get: function () { var e = current(); return (e && e.fill && e.fill.color) || { scheme: 'accent1' }; } },
      { type: 'menu', id: 'gf-weight', label: 'Line Weight', icon: 'obj-borders', size: 'small', menu: [['Thin', 1], ['Regular', 1.8], ['Bold', 2.5], ['Heavy', 3.2]].map(function (w) { return { label: w[0], cmd: 'icon.weight', args: w[1] }; }) }
    ] });
    R.addGroup('graphicsformat', { id: 'gf-size', label: 'Size', order: 90, controls: [
      { type: 'col', controls: [['Height', 'h', 'size.height'], ['Width', 'w', 'size.width']].map(function (v) {
        return { type: 'number', label: v[0], unit: 'px', min: 8, max: 5376, step: 1, cmd: v[2], get: function () { var e = current(); return e ? U.round(e[v[1]]) : 0; } };
      }) }
    ] });
    SW.editor.registerDoubleClick('icon', function (el) { dialog(el.id); return true; });
    SW.editor.registerContextMenu('icon', function () { return [{ separator: true }, { label: 'Change Graphic…', cmd: 'icon.change' }, { label: 'Convert to Shape', cmd: 'icon.toShape' }]; });
  }

  SW.onReady(function () { SW.render.registerType('icon', renderIcon); }, 30);
  SW.onReady(register, 70);
})();
