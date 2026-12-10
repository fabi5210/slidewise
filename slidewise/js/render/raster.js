/* js/render/raster.js — OWNER: R agent. Slide -> SVG string / canvas / PNG|JPEG blob (SVG foreignObject; images inlined as data URLs).
   Classic script (no modules). Attach to window.SW. See /SPEC.md §8.
   SW.render.toSvgString(slide, opts) -> Promise<string>   (self-contained SVG document)
   SW.render.toCanvas(slide, {scale, background}) -> Promise<HTMLCanvasElement>
   SW.render.toBlob(slide, {type:'image/png'|'image/jpeg', scale, quality}) -> Promise<Blob>
   SW.render.toDataUrl(slide, opts) -> Promise<string> */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var R = SW.render = SW.render || {};

  var cssCache = null;
  /* CSS needed to render slides outside the app: rules from slide.css / text.css (+ fallback copy when cssRules are not readable on file://) */
  function slideCss() {
    if (cssCache) return cssCache;
    var out = [];
    Array.prototype.forEach.call(document.styleSheets, function (sh) {
      var href = sh.href || '';
      if (!/(slide|text|charts|table-media)\.css/.test(href)) return;
      try { Array.prototype.forEach.call(sh.cssRules || [], function (r) { out.push(r.cssText); }); } catch (e) { /* not readable */ }
    });
    if (!out.length) out.push(FALLBACK);
    cssCache = out.join('\n');
    return cssCache;
  }
  var FALLBACK = [
    '.sw-slide{position:relative;overflow:hidden;background:#fff;color:#000;text-align:left;line-height:normal;font-size:18px}',
    '.sw-slide-bg,.sw-master-shapes{position:absolute;inset:0}', '.sw-el{position:absolute;box-sizing:border-box;transform-origin:50% 50%}', '.sw-el>.sw-content,.sw-shape,.sw-image,.sw-group,.sw-ink,.sw-media,.sw-fallback{position:absolute;inset:0}',
    '.sw-shape-svg,.sw-ink-svg{position:absolute;left:0;top:0;overflow:visible}', '.sw-text-box{position:absolute;display:flex;flex-direction:column;box-sizing:border-box}', '.sw-image-clip{position:absolute;inset:0;overflow:hidden}', '.sw-image-clip>img{position:absolute;max-width:none;display:block}', '.sw-image-border{position:absolute;inset:0;box-sizing:border-box}',
    '.sw-text{position:relative;flex:1 1 auto;display:flex;flex-direction:column;box-sizing:border-box;width:100%;height:100%;white-space:pre-wrap;overflow-wrap:break-word;tab-size:48px}', '.sw-text.sw-nowrap{white-space:pre}', '.sw-p{margin:0;min-height:1px;position:relative}',
    '.sw-p.sw-has-bullet::before{content:attr(data-bullet);display:inline-block;min-width:var(--sw-bw,0);box-sizing:border-box;padding-right:.25em;text-indent:0;color:var(--sw-bc);font-family:var(--sw-bf);font-size:var(--sw-bs);font-weight:400;font-style:normal;text-decoration:none;white-space:pre}',
    '.sw-text[data-vert="vert"],.sw-text[data-vert="eaVert"]{writing-mode:vertical-rl}', '.sw-text[data-vert="vert270"]{writing-mode:vertical-rl;transform:rotate(180deg)}', '.sw-text[data-vert="wordArtVert"]{writing-mode:vertical-rl;text-orientation:upright}',
    '.sw-media{background:#000;overflow:hidden}', '.sw-media-badge,.sw-ph-empty::after{display:none}'
  ].join('\n');

  var dataCache = {};
  function toDataUrl(url) {
    if (!url || /^data:/.test(url)) return Promise.resolve(url);
    if (dataCache[url]) return Promise.resolve(dataCache[url]);
    return fetch(url).then(function (r) { return r.blob(); }).then(U.blobToDataUrl).then(function (d) { dataCache[url] = d; return d; }).catch(function () { return url; });
  }
  /* replace blob:/http: image references inside a DOM subtree with data URLs */
  function inlineMedia(root) {
    var jobs = [];
    U.$$('img', root).forEach(function (img) { var s = img.getAttribute('src'); if (s && !/^data:/.test(s)) jobs.push(toDataUrl(s).then(function (d) { img.setAttribute('src', d); })); });
    U.$$('image', root).forEach(function (im) { var s = im.getAttribute('href') || im.getAttribute('xlink:href'); if (s && !/^data:/.test(s)) jobs.push(toDataUrl(s).then(function (d) { im.setAttribute('href', d); })); });
    U.$$('video', root).forEach(function (v) {
      // replace video with its poster (or a black box) — videos cannot be rasterised from markup
      var p = v.getAttribute('poster'), d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:0;background:#000';
      if (p) jobs.push(toDataUrl(p).then(function (u) { d.style.background = 'url("' + u + '") center/cover #000'; }));
      v.replaceWith(d);
    });
    U.$$('audio', root).forEach(function (a) { a.remove(); });
    [root].concat(U.$$('*', root)).forEach(function (n) {
      if (!n.style) return;
      ['background', 'backgroundImage', 'webkitMaskImage', 'maskImage'].forEach(function (k) {
        var v = n.style[k]; if (!v || v.indexOf('url(') < 0) return;
        var urls = []; v.replace(/url\(["']?([^"')]+)["']?\)/g, function (m, u) { if (!/^data:/.test(u)) urls.push(u); return m; });
        urls.forEach(function (u) { jobs.push(toDataUrl(u).then(function (d) { n.style[k] = n.style[k].split(u).join(d); })); });
      });
    });
    return Promise.all(jobs);
  }
  function resolveSlide(slide) {
    var deck = SW.store.deck();
    if (typeof slide === 'string') slide = SW.model.findSlide(deck, slide) || (function () { var f = SW.model.findLayout(deck, slide); return f ? f.layout : SW.model.findMaster(deck, slide); })();
    return slide || SW.store.currentSlide();
  }
  R.toSvgString = function (slide, opts) {
    opts = opts || {};
    var deck = opts.deck || SW.store.deck(); slide = resolveSlide(slide);
    if (!deck || !slide) return Promise.reject(new Error('No slide'));
    var node = SW.model.kindOf(slide) === 'slide' ? R.slide(deck, slide, { mode: 'print', prompts: false, slideNumber: opts.slideNumber }) : R.container(deck, slide, { mode: 'print', prompts: false });
    // attach offscreen so layout-dependent bits (images) are realised
    var holder = document.createElement('div');
    holder.style.cssText = 'position:fixed;left:-100000px;top:0;width:' + deck.size.w + 'px;height:' + deck.size.h + 'px;overflow:hidden;';
    holder.appendChild(node); document.body.appendChild(holder);
    return inlineMedia(node).then(function () {
      var w = deck.size.w, h = deck.size.h;
      var xhtml = new XMLSerializer().serializeToString(node);
      holder.remove();
      return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
        '<foreignObject x="0" y="0" width="' + w + '" height="' + h + '"><div xmlns="http://www.w3.org/1999/xhtml" style="width:' + w + 'px;height:' + h + 'px;margin:0;padding:0">' +
        '<style>' + slideCss().replace(/</g, '\\3c ') + '</style>' + xhtml + '</div></foreignObject></svg>';
    }, function (e) { holder.remove(); throw e; });
  };
  R.toCanvas = function (slide, opts) {
    opts = opts || {};
    var deck = opts.deck || SW.store.deck(), scale = opts.scale || 1;
    return R.toSvgString(slide, opts).then(function (svg) {
      return new Promise(function (res, rej) {
        var img = new Image();
        img.onload = function () {
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(deck.size.w * scale)); c.height = Math.max(1, Math.round(deck.size.h * scale));
          var g = c.getContext('2d');
          if (opts.background !== false) { g.fillStyle = opts.background || '#ffffff'; g.fillRect(0, 0, c.width, c.height); }
          g.drawImage(img, 0, 0, c.width, c.height);
          res(c);
        };
        img.onerror = function () { rej(new Error('Slide rasterisation failed')); };
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      });
    });
  };
  R.toBlob = function (slide, opts) {
    opts = opts || {};
    var type = opts.type || 'image/png';
    return R.toCanvas(slide, opts).then(function (c) {
      return new Promise(function (res, rej) {
        try { c.toBlob(function (b) { if (b) res(b); else rej(new Error('toBlob failed')); }, type, opts.quality == null ? 0.92 : opts.quality); } catch (e) { rej(e); }
      });
    });
  };
  R.toDataUrl = function (slide, opts) { return R.toCanvas(slide, opts).then(function (c) { return c.toDataURL((opts && opts.type) || 'image/png', opts && opts.quality); }); };
})();
