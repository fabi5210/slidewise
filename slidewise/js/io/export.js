/* js/io/export.js — OWNER: F agent. PDF / PNG / JPEG / standalone HTML export. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, M = SW.model, IO = SW.io = SW.io || {};

  /* ---- rasterising: DOM -> SVG foreignObject with computed styles inlined (stylesheets are unreadable on file://) ---- */
  var urlCache = new Map();
  function dataUrl(url) {
    if (!url || url.indexOf('data:') === 0) return Promise.resolve(url);
    if (!urlCache.has(url)) urlCache.set(url, fetch(url).then(function (r) { return r.blob(); }).then(U.blobToDataUrl).catch(function () { return ''; }));
    return urlCache.get(url);
  }
  async function inline(source, copy, jobs) {
    if (source.nodeType !== 1) return;
    var style = getComputedStyle(source), css = '';
    for (var i = 0; i < style.length; i++) css += style[i] + ':' + style.getPropertyValue(style[i]) + ';';
    copy.setAttribute('style', css);
    var tag = source.localName;
    if (tag === 'img' && source.src) jobs.push(dataUrl(source.src).then(function (u) { copy.setAttribute('src', u); }));
    if (tag === 'image') {
      var href = source.getAttribute('href') || source.getAttribute('xlink:href');
      if (href && href[0] !== '#') jobs.push(dataUrl(href).then(function (u) { copy.setAttribute('href', u); copy.removeAttribute('xlink:href'); }));
    }
    var bg = style.backgroundImage, urls = bg && bg.match(/url\("blob:[^"]+"\)/g);
    if (urls) jobs.push(Promise.all(urls.map(function (u) { return dataUrl(u.slice(5, -2)); })).then(function (list) {
      var value = bg;
      urls.forEach(function (u, k) { value = value.replace(u, 'url("' + list[k] + '")'); });
      copy.style.backgroundImage = value;
    }));
    if (tag === 'video' || tag === 'audio') {
      var box = document.createElement('div');
      box.setAttribute('style', css + 'background:#222;');
      if (source.poster) jobs.push(dataUrl(source.poster).then(function (u) { box.style.background = 'center/contain no-repeat url("' + u + '") #000'; }));
      copy.replaceWith(box);
      return;
    }
    if (tag === 'canvas') {
      var img = document.createElement('img');
      img.setAttribute('style', css);
      try { img.src = source.toDataURL(); } catch (e) {}
      copy.replaceWith(img);
      return;
    }
    var from = Array.from(source.children), to = Array.from(copy.children);
    for (var j = 0; j < from.length; j++) await inline(from[j], to[j], jobs);
    /* ::before text (list bullets) does not survive cloning, so turn it into a real span */
    var before = getComputedStyle(source, '::before'), content = before.content;
    if (content && content.length > 2 && content[0] === '"' && before.display !== 'none') {
      var span = document.createElement('span'), spanCss = '';
      for (var k = 0; k < before.length; k++) if (before[k] !== 'content') spanCss += before[k] + ':' + before.getPropertyValue(before[k]) + ';';
      span.setAttribute('style', spanCss);
      span.textContent = content.slice(1, -1).replace(/\\(["\\])/g, '$1');
      copy.insertBefore(span, copy.firstChild);
    }
  }
  async function domToCanvas(deck, slide, scale) {
    var host = U.el('div', { 'aria-hidden': 'true', style: { position: 'fixed', left: '-100000px', top: '0' } });
    var root = SW.render.slide(deck, slide, { mode: 'print', prompts: false });
    host.append(root);
    document.body.append(host);
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await new Promise(function (r) { requestAnimationFrame(function () { setTimeout(r, 30); }); });
      var copy = root.cloneNode(true), jobs = [];
      await inline(root, copy, jobs);
      await Promise.all(jobs);
      copy.style.margin = '0';
      copy.style.transform = 'none';
      var w = deck.size.w, h = deck.size.h;
      var markup = new XMLSerializer().serializeToString(copy).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.round(w * scale) + '" height="' + Math.round(h * scale) + '" viewBox="0 0 ' + w + ' ' + h + '">' +
        '<foreignObject x="0" y="0" width="' + w + '" height="' + h + '">' + markup + '</foreignObject></svg>';
      var image = await U.loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
      var canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      var g = canvas.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas;
    } finally { host.remove(); }
  }
  IO.slideCanvas = async function (slide, scale, deck) {
    deck = deck || SW.store.deck();
    scale = scale || 1;
    try { return await domToCanvas(deck, slide, scale); }
    catch (error) {
      if (SW.render.toCanvas) return SW.render.toCanvas(slide, { deck: deck, scale: scale });
      throw error;
    }
  };
  function toBlob(canvas, type, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) { if (b) resolve(b); else reject(new Error('The image could not be created.')); }, type, quality);
    });
  }
  function pick(args) {
    var deck = SW.store.deck();
    if (IO.commitEditing) IO.commitEditing();
    if (args && args.slideIds) return deck.slides.filter(function (s) { return args.slideIds.indexOf(s.id) >= 0; });
    if (args && args.current) return [SW.store.currentSlide() || deck.slides[0]];
    var list = deck.slides.filter(function (s) { return !s.hidden || args && args.hidden; });
    return list.length ? list : deck.slides;
  }
  function name(ext) { return IO.baseName(SW.store.state.fileName) + ext; }
  function progress(msg) { SW.bus.emit('toast', { msg: msg }); }

  /* ---- PDF: one JPEG per page ---- */
  function buildPdf(pages) {
    var enc = new TextEncoder(), parts = [], offsets = [], length = 0;
    function push(data) { var bytes = typeof data === 'string' ? enc.encode(data) : data; parts.push(bytes); length += bytes.length; }
    function object(n, head, stream) {
      offsets[n] = length;
      push(n + ' 0 obj\n' + head);
      if (stream) { push('\nstream\n'); push(stream); push('\nendstream'); }
      push('\nendobj\n');
    }
    push('%PDF-1.4\n%âãÏÓ\n');
    var kids = pages.map(function (_, i) { return (3 + i * 3) + ' 0 R'; }).join(' ');
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + kids + '] >>');
    pages.forEach(function (page, i) {
      var n = 3 + i * 3, w = U.round(page.w, 2), h = U.round(page.h, 2);
      object(n, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + w + ' ' + h + '] /Resources << /XObject << /Im0 ' + (n + 2) + ' 0 R >> >> /Contents ' + (n + 1) + ' 0 R >>');
      var content = enc.encode('q ' + w + ' 0 0 ' + h + ' 0 0 cm /Im0 Do Q');
      object(n + 1, '<< /Length ' + content.length + ' >>', content);
      object(n + 2, '<< /Type /XObject /Subtype /Image /Width ' + page.pw + ' /Height ' + page.ph + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + page.jpeg.length + ' >>', page.jpeg);
    });
    var xref = length, count = 3 + pages.length * 3;
    push('xref\n0 ' + count + '\n0000000000 65535 f \n');
    for (var n = 1; n < count; n++) push(String(offsets[n]).padStart(10, '0') + ' 00000 n \n');
    push('trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    return new Blob(parts, { type: 'application/pdf' });
  }
  IO.toPdf = async function (args) {
    var deck = SW.store.deck(), pages = [];
    for (var slide of pick(args)) {
      var canvas = await IO.slideCanvas(slide, 2, deck);
      var jpeg = new Uint8Array(await (await toBlob(canvas, 'image/jpeg', .92)).arrayBuffer());
      pages.push({ w: deck.size.w * .75, h: deck.size.h * .75, pw: canvas.width, ph: canvas.height, jpeg: jpeg });
    }
    return buildPdf(pages);
  };
  async function exportPdf(args) {
    progress('Creating PDF…');
    var blob = await IO.toPdf(args);
    if (!args || args.download !== false) U.download(blob, name('.pdf'));
    return blob;
  }
  async function exportImages(args) {
    args = args || {};
    var type = args.type === 'jpeg' ? 'image/jpeg' : 'image/png', ext = args.type === 'jpeg' ? '.jpg' : '.png';
    var deck = SW.store.deck(), slides = pick(args.all ? args : Object.assign({ current: true }, args)), scale = args.scale || 1.5;
    var blob, file;
    if (slides.length === 1 && !args.all) {
      blob = await toBlob(await IO.slideCanvas(slides[0], scale, deck), type, .93);
      file = name(ext);
    } else {
      var zip = new window.JSZip();
      for (var i = 0; i < slides.length; i++) {
        var image = await toBlob(await IO.slideCanvas(slides[i], scale, deck), type, .93);
        zip.file('Slide' + (i + 1) + ext, await image.arrayBuffer());
      }
      blob = await zip.generateAsync({ type: 'blob' });
      file = name(' images.zip');
    }
    if (args.download !== false) U.download(blob, file);
    return blob;
  }
  IO.toHtml = async function () {
    var deck = SW.store.deck(), slides = pick(), images = [];
    for (var slide of slides) images.push({ src: (await IO.slideCanvas(slide, 1.5, deck)).toDataURL('image/jpeg', .9), title: M.slideTitle(slide) || '', notes: M.textOf(slide.notes) });
    var data = JSON.stringify(images).replace(/</g, '\\u003c');
    var title = U.esc(deck.meta.title || SW.store.state.fileName || 'Presentation');
    return new Blob(['<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title><style>' +
      'html,body{margin:0;height:100%;background:#000;color:#ddd;font:14px system-ui,sans-serif}img{position:fixed;inset:0;width:100%;height:calc(100% - 40px);object-fit:contain}' +
      'nav{position:fixed;left:0;right:0;bottom:0;height:40px;display:flex;gap:12px;align-items:center;justify-content:center}button{background:#222;color:#eee;border:1px solid #555;border-radius:5px;padding:4px 14px}' +
      '#notes{position:fixed;left:10%;right:10%;bottom:48px;max-height:35%;overflow:auto;background:#222e;padding:12px;white-space:pre-wrap}</style></head><body>' +
      '<img id="slide" alt=""><div id="notes" hidden></div><nav><button id="prev">‹ Previous</button><span id="count"></span><button id="next">Next ›</button><button id="n">Notes</button><button id="full">Full Screen</button></nav><script>' +
      'var S=' + data + ',i=0,$=function(id){return document.getElementById(id)};function show(n){i=Math.max(0,Math.min(S.length-1,n));$("slide").src=S[i].src;$("slide").alt=S[i].title||"Slide "+(i+1);$("count").textContent=(i+1)+" / "+S.length;$("notes").textContent=S[i].notes||"No notes"}' +
      '$("prev").onclick=function(){show(i-1)};$("next").onclick=$("slide").onclick=function(){show(i+1)};$("n").onclick=function(){$("notes").hidden=!$("notes").hidden};' +
      '$("full").onclick=function(){document.documentElement.requestFullscreen()};onkeydown=function(e){if(["ArrowRight","PageDown"," ","Enter"].indexOf(e.key)>=0){e.preventDefault();show(i+1)}else if(["ArrowLeft","PageUp","Backspace"].indexOf(e.key)>=0)show(i-1);else if(e.key==="Home")show(0);else if(e.key==="End")show(S.length-1)};show(0)' +
      '<\/script></body></html>'], { type: 'text/html' });
  };
  async function exportHtml(args) {
    progress('Creating web page…');
    var blob = await IO.toHtml();
    if (!args || args.download !== false) U.download(blob, name('.html'));
    return blob;
  }
  function exportOutline(args) {
    var lines = [];
    pick(Object.assign({ hidden: true }, args)).forEach(function (slide, i) {
      lines.push((i + 1) + '. ' + (M.slideTitle(slide) || ''));
      slide.elements.forEach(function (el) {
        if (!el.text || el.placeholder && /title/i.test(el.placeholder.type)) return;
        (el.text.paras || []).forEach(function (para) {
          var text = (para.runs || []).map(function (r) { return r.t || ''; }).join('').trim();
          if (text) lines.push('    '.repeat((para.lvl || 0) + 1) + text);
        });
      });
    });
    var blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain' });
    if (!args || args.download !== false) U.download(blob, name('.txt'));
    return blob;
  }
  function exportDialog() {
    var options = [
      ['PowerPoint Presentation (.pptx)', 'file.exportPptx'], ['Slidewise Presentation (.swp)', 'file.save'], ['PDF Document (.pdf)', 'file.exportPdf'],
      ['Current Slide as PNG', 'file.exportImage'], ['All Slides as PNG (.zip)', 'file.exportPng'], ['All Slides as JPEG (.zip)', 'file.exportJpg'],
      ['Web Page (.html)', 'file.exportHtml'], ['Outline (.txt)', 'file.exportOutline']
    ];
    var dialog;
    var body = U.el('div', { class: 'sw-show-form' }, options.map(function (o) {
      return U.el('button', { type: 'button', class: 'sw-btn', text: o[0], onclick: function () { dialog.close(); SW.cmd.run(o[1]); } });
    }));
    dialog = SW.ui.dialog({ title: 'Export', body: body, width: 380, buttons: [{ label: 'Cancel', cancel: true }] });
  }
  function guard(fn) { return function (args) { return IO.guardCommand ? IO.guardCommand(fn)(args) : fn(args); }; }
  IO.exportPdf = exportPdf;
  IO.exportImages = exportImages;
  IO.exportHtml = exportHtml;
  SW.cmd.registerMany({
    'file.export': { label: 'Export', run: exportDialog },
    'file.share': { label: 'Share a Copy', run: exportDialog },
    'file.exportPdf': { label: 'Export to PDF', run: guard(exportPdf) },
    'file.exportImage': { label: 'Save Slide as Picture', run: guard(function (a) { return exportImages(Object.assign({ type: 'png' }, a)); }) },
    'file.exportPng': { label: 'Export All Slides as PNG', run: guard(function (a) { return exportImages(Object.assign({ type: 'png', all: true }, a)); }) },
    'file.exportJpg': { label: 'Export All Slides as JPEG', run: guard(function (a) { return exportImages(Object.assign({ type: 'jpeg', all: true }, a)); }) },
    'file.exportOutline': { label: 'Export Outline', run: guard(exportOutline) },
    'file.exportHtml': { label: 'Export as Web Page', run: guard(exportHtml) }
  });
})();
