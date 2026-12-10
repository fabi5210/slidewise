/* js/editor/media-ui.js — OWNER: M agent. Insert ▸ Video / Audio, Video Format and Playback tabs.
   (Video/audio are drawn by the core renderer; the slide show reads el.play.) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;

  function current() { return SW.objects.selected(['video', 'audio']); }
  function enabled() { return !!current(); }
  function reg(id, label, run, extra) { SW.cmd.register(id, Object.assign({ label: label, run: run, isEnabled: enabled }, extra)); }
  function setPlay(patch) {
    SW.objects.change(['video', 'audio'], 'Playback options', function (el) { el.play = Object.assign({}, el.play, patch); });
  }
  function toggle(key) { var e = current(); var patch = {}; patch[key] = !(e && e.play && e.play[key]); setPlay(patch); }
  function flag(key) { var e = current(); return !!(e && e.play && e.play[key]); }

  /* reads dimensions and grabs a poster frame; resolves with defaults if the browser can't decode the file */
  function probeVideo(url) {
    return new Promise(function (resolve) {
      var v = document.createElement('video'), done = false;
      function finish(poster) {
        if (done) return;
        done = true;
        resolve({ w: v.videoWidth || 640, h: v.videoHeight || 360, poster: poster });
      }
      v.muted = true; v.preload = 'auto';
      v.onloadeddata = function () { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); };
      v.onseeked = function () { finish(frameOf(v)); };
      v.onerror = function () { finish(null); };
      setTimeout(function () { finish(null); }, 3000);
      v.src = url;
    });
  }
  function frameOf(video) {
    if (!video.videoWidth) return null;
    var c = document.createElement('canvas');
    c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0);
    try { return c.toDataURL('image/jpeg', 0.85); } catch (e) { return null; }
  }
  function insert(type, file) {
    return SW.media.add(file).then(function (src) {
      var name = (file.name || '').replace(/\.[^.]+$/, '');
      if (type === 'audio') {
        return SW.objectInsert('audio', { w: 72, h: 72, src: src, name: name || 'Audio', play: { auto: false, loop: false, volume: 1, controls: true } }, 'Insert audio');
      }
      return probeVideo(SW.media.url(src)).then(function (info) {
        var deck = SW.store.deck(), k = Math.min(deck.size.w * 0.7 / info.w, deck.size.h * 0.7 / info.h);
        var poster = info.poster ? SW.media.add(info.poster) : Promise.resolve(null);
        return poster.then(function (ref) {
          return SW.objectInsert('video', { w: info.w * k, h: info.h * k, src: src, poster: ref, name: name || 'Video', play: { auto: false, loop: false, volume: 1, controls: true } }, 'Insert video');
        });
      });
    });
  }

  var preview = null;
  function stopPreview() { if (preview) { preview.pause(); preview.remove(); preview = null; SW.bus.emit('format:state'); } }
  function play() {
    if (preview) return stopPreview();
    var el = current(), node = SW.editor.elementNode(el.id);
    if (!node) return;
    var m = document.createElement(el.type);
    m.src = SW.media.url(el.src); m.controls = true; m.autoplay = true;
    m.loop = flag('loop');
    m.volume = el.play && el.play.volume != null ? el.play.volume : 1;
    m.className = 'sw-media-preview sw-media-preview-' + el.type;
    m.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    m.addEventListener('ended', function () { if (!m.loop) stopPreview(); });
    node.appendChild(m);
    preview = m;
    var p = m.play();
    if (p) p.catch(function () { });
    SW.bus.emit('format:state');
  }

  function register() {
    ['video', 'audio'].forEach(function (type) {
      SW.cmd.register('insert.' + type, {
        label: type === 'video' ? 'Video' : 'Audio', icon: 'obj-' + type,
        run: function (a) {
          var pick = a && a.file ? Promise.resolve([a.file]) : U.pickFiles(type + '/*', false);
          return pick.then(function (files) { if (files[0]) return insert(type, files[0]); });
        }
      });
    });
    reg('media.play', 'Play', play, { isActive: function () { return !!preview; } });
    reg('media.start', 'Start', function (v) { setPlay({ auto: v === 'auto' }); });
    reg('media.volume', 'Volume', function (v) { setPlay({ volume: v }); });
    reg('media.loop', 'Loop until Stopped', function () { toggle('loop'); }, { isActive: function () { return flag('loop'); } });
    reg('media.rewind', 'Rewind after Playing', function () { toggle('rewind'); }, { isActive: function () { return flag('rewind'); } });
    reg('media.hide', 'Hide During Show', function () { toggle('hideInShow'); }, {
      isActive: function () { return flag('hideInShow'); },
      isEnabled: function () { return !!SW.objects.selected('audio'); }
    });
    reg('media.posterFrame', 'Poster Frame', function (mode) {
      var el = current(), id = el.id;
      function apply(ref) { SW.store.mutate('Poster frame', function () { var h = SW.store.find(id); if (h) h.el.poster = ref; }); }
      if (mode === 'reset') return apply(null);
      if (mode === 'current') {
        var frame = preview && frameOf(preview);
        if (!frame) return SW.ui.toast('Press Play and pause on the frame you want first.', 'info');
        return SW.media.add(frame).then(apply);
      }
      return U.pickFiles('image/*', false).then(function (f) { if (f[0]) return SW.media.add(f[0]).then(apply); });
    });
    reg('media.border', 'Video Border', function (color) {
      SW.objects.change('video', 'Video border', function (x) { x.line = color ? { type: 'solid', color: color, w: 3 } : { type: 'none' }; });
    });
    reg('media.shadow', 'Video Shadow', function () {
      SW.objects.change('video', 'Video effects', function (x) {
        x.effects = x.effects && x.effects.shadow ? null : { shadow: { type: 'outer', color: '#000000', alpha: 0.45, blur: 14, dist: 6, angle: 60 } };
      });
    });

    SW.icons.register('obj-video', '<path d="M3 6h13v12H3zM16 10l5-3v10l-5-3z" fill="none" stroke="currentColor" stroke-width="1.6"/>');
    SW.icons.register('obj-audio', '<path d="M3 9h4l5-4v14l-5-4H3zM15 9a4 4 0 010 6M17.5 6.5a8 8 0 010 11" fill="none" stroke="currentColor" stroke-width="1.6"/>');
    SW.icons.register('obj-play', '<path d="M7 4l13 8-13 8z" fill="currentColor"/>');

    var R = SW.ribbon;
    R.addGroup('insert', { id: 'insert-media', label: 'Media', order: 90, controls: [
      { type: 'button', id: 'ins-video', label: 'Video', cmd: 'insert.video', icon: 'obj-video', size: 'large' },
      { type: 'button', id: 'ins-audio', label: 'Audio', cmd: 'insert.audio', icon: 'obj-audio', size: 'large' }
    ] });
    R.addGroup('playback', { id: 'pb-preview', label: 'Preview', order: 10, controls: [
      { type: 'button', id: 'pb-play', label: 'Play', cmd: 'media.play', icon: 'obj-play', size: 'large', toggle: true }
    ] });
    function check(label, cmd) { return { type: 'check', id: 'pb-' + cmd, label: label, cmd: cmd, get: function () { return SW.cmd.isActive(cmd); } }; }
    R.addGroup('playback', { id: 'pb-options', label: 'Video / Audio Options', order: 20, controls: [
      { type: 'col', controls: [
        { type: 'select', id: 'pb-start', label: 'Start', cmd: 'media.start', width: 150, options: [{ v: 'click', l: 'On Click' }, { v: 'auto', l: 'Automatically' }], get: function () { return flag('auto') ? 'auto' : 'click'; } },
        { type: 'menu', id: 'pb-volume', label: 'Volume', icon: 'obj-audio', size: 'small', menu: [['Low', 0.25], ['Medium', 0.5], ['High', 1], ['Mute', 0]].map(function (v) {
          return { label: v[0], cmd: 'media.volume', args: v[1], checked: function () { var e = current(); return !!e && (e.play && e.play.volume != null ? e.play.volume : 1) === v[1]; } };
        }) }
      ] },
      { type: 'col', controls: [check('Loop until Stopped', 'media.loop'), check('Rewind after Playing', 'media.rewind'),
        Object.assign(check('Hide During Show', 'media.hide'), { visible: function () { return !!SW.objects.selected('audio'); } })] }
    ] });
    R.addGroup('mediaformat', { id: 'mf-preview', label: 'Preview', order: 10, controls: [
      { type: 'button', id: 'mf-play', label: 'Play', cmd: 'media.play', icon: 'obj-play', size: 'large', toggle: true }
    ] });
    R.addGroup('mediaformat', { id: 'mf-adjust', label: 'Adjust', order: 20, controls: [
      { type: 'menu', id: 'mf-poster', label: 'Poster Frame', icon: 'obj-video', size: 'large', menu: [
        { label: 'Current Frame', cmd: 'media.posterFrame', args: 'current' }, { label: 'Image from File…', cmd: 'media.posterFrame', args: 'file' }, { label: 'Reset', cmd: 'media.posterFrame', args: 'reset' }
      ] }
    ] });
    R.addGroup('mediaformat', { id: 'mf-styles', label: 'Video Styles', order: 30, controls: [
      { type: 'color', id: 'mf-border', label: 'Video Border', cmd: 'media.border', none: 'No Outline', size: 'small', get: function () { return { scheme: 'accent1' }; } },
      { type: 'button', id: 'mf-shadow', label: 'Shadow', cmd: 'media.shadow', size: 'small' }
    ] });

    /* apply the saved volume wherever the clip plays (the core audio renderer doesn't set it) */
    document.addEventListener('play', function (ev) {
      var host = ev.target.closest && ev.target.closest('.sw-el[data-id]');
      var hit = host && SW.store.find(host.getAttribute('data-id'));
      if (hit && hit.el.play && hit.el.play.volume != null) ev.target.volume = U.clamp(hit.el.play.volume, 0, 1);
    }, true);

    SW.editor.registerDoubleClick('video', function () { play(); return true; });
    SW.editor.registerDoubleClick('audio', function () { play(); return true; });
    SW.bus.on('selection:change', stopPreview);
    SW.bus.on('slide:change', stopPreview);
  }

  SW.onReady(register, 70);
})();
