(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var sides = [['r', 'From Left'], ['l', 'From Right'], ['d', 'From Top'], ['u', 'From Bottom']];
  var diagonals = sides.concat([['rd', 'From Top Left'], ['ld', 'From Top Right'], ['ru', 'From Bottom Left'], ['lu', 'From Bottom Right']]);
  var list = [
    ['none', 'None', 0], ['morph', 'Morph', 2, [['objects', 'Objects'], ['words', 'Words'], ['characters', 'Characters']]],
    ['fade', 'Fade', .7, [['smooth', 'Smoothly'], ['black', 'Through Black']]],
    ['push', 'Push', 1, sides], ['wipe', 'Wipe', 1, diagonals],
    ['split', 'Split', 1, [['vert-in', 'Vertical In'], ['vert-out', 'Vertical Out'], ['horz-in', 'Horizontal In'], ['horz-out', 'Horizontal Out']]],
    ['reveal', 'Reveal', 1, sides.slice(0, 2)], ['randomBar', 'Random Bars', 1, [['vert', 'Vertical'], ['horz', 'Horizontal']]],
    ['shape', 'Shape', 1, [['circle', 'Circle'], ['diamond', 'Diamond'], ['plus', 'Plus']]],
    ['uncover', 'Uncover', 1, diagonals, 'pull'], ['cover', 'Cover', 1, diagonals],
    ['dissolve', 'Dissolve', 1], ['zoom', 'Zoom', 1, [['in', 'In'], ['out', 'Out']]]
  ].map(function (row) { return { id: row[0], label: row[1], dur: row[2], options: row[3] || [], ooxml: row[4] || row[0] }; });
  var activeSound, soundTimer;
  var sounds = { Applause: [140, 180, 125, 190], Arrow: [900, 420], Bomb: [185, 65], Breeze: [620, 550], Camera: [870, 120],
    'Cash Register': [650, 825, 1250], Chime: [630, 790, 945], Click: [1400], Coin: [880, 1320],
    'Drum Roll': [160, 140, 160, 145], Explosion: [220, 95, 55], Hammer: [160, 90], Laser: [1500, 500, 140],
    Push: [280, 580], Suction: [290, 420, 810], Throw: [760, 220], Typewriter: [750, 150, 810], Vacuum: [180, 205, 190],
    Voltage: [115, 160, 120], Whoosh: [620, 220, 75], Wind: [300, 240, 260] };
  var audioContext;

  function get(id) { return list.find(function (item) { return item.id === id; }) || list[0]; }
  function defaults(type) {
    var item = get(type);
    return { type: item.id, dir: item.options.length ? item.options[0][0] : undefined, dur: item.dur, onClick: true, after: null, sound: null };
  }
  function selectedSlides(deck) {
    var state = SW.store.state;
    var ids = new Set(state.selectedSlides.length ? state.selectedSlides : [state.currentSlideId]);
    return deck.slides.filter(function (slide) { return ids.has(slide.id); });
  }
  function change(label, patch) {
    SW.store.mutate(label, function (deck) {
      selectedSlides(deck).forEach(function (slide) {
        var current = slide.transition || defaults('none');
        slide.transition = Object.assign({}, current, patch);
      });
    });
  }
  function select(type) {
    var template = defaults(type);
    SW.store.mutate('Change Transition', function (deck) {
      selectedSlides(deck).forEach(function (slide) {
        var old = slide.transition || defaults('none');
        slide.transition = Object.assign({}, old, { type: template.type, dur: template.dur, dir: template.dir });
      });
    });
  }
  function current() {
    var slide = SW.store.currentSlide();
    return slide && slide.transition || defaults('none');
  }
  function stopSound() {
    clearTimeout(soundTimer);
    if (activeSound) { activeSound.pause(); activeSound = null; }
  }
  function sound(value, loop) {
    if (!value) return;
    stopSound();
    if (value === 'stop') return;
    if (!sounds[value]) {
      var url = SW.media.url(value);
      if (!/^(blob:|data:audio\/)/.test(url)) return;
      var audio = activeSound = new Audio(url);
      audio.loop = !!loop;
      audio.play().catch(function () {});
      return;
    }
    try {
      var Context = window.AudioContext || window.webkitAudioContext;
      audioContext = audioContext || new Context();
      var ctx = audioContext;
      var notes = sounds[value];
      function play() {
        ctx.resume().catch(function () {});
        notes.forEach(function (freq, i) {
          var osc = ctx.createOscillator(), gain = ctx.createGain(), start = ctx.currentTime + i * .085;
          osc.type = freq < 300 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.exponentialRampToValueAtTime(.14, start + .015);
          gain.gain.exponentialRampToValueAtTime(.001, start + .22);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(start); osc.stop(start + .23);
        });
        if (loop) soundTimer = setTimeout(play, notes.length * 85 + 260);
      }
      play();
    } catch (error) {}
  }
  function direction(dir, amount) {
    return [(dir && dir.includes('l') ? -amount : dir && dir.includes('r') ? amount : 0),
      (dir && dir.includes('u') ? -amount : dir && dir.includes('d') ? amount : 0)];
  }
  function animate(node, frames, options, motion) {
    return node && node.animate(frames.map(function (frame) {
      return motion ? frame : Object.assign({ opacity: 1 }, frame);
    }), options);
  }
  function morph(incoming, outgoing, options, mode) {
    var old = new Map(), animations = [];
    function key(node) {
      var name = node.dataset.name || node.getAttribute('aria-label') || '';
      var words = node.textContent.trim();
      if (mode === 'words' && words) return 'w:' + (words.match(/\S+/g) || []).sort().join(' ');
      if (mode === 'characters' && words) return 'c:' + Array.from(words.replace(/\s/g, '')).sort().join('');
      return name.startsWith('!!') ? name : name + ':' + (node.dataset.type || '') + ':' + words;
    }
    outgoing.querySelectorAll('.sw-el[data-id]').forEach(function (node) {
      var k = key(node);
      if (!old.has(k)) old.set(k, []);
      old.get(k).push(node);
    });
    outgoing.hidden = true;
    incoming.querySelectorAll('.sw-el[data-id]').forEach(function (node) {
      if (node.parentElement.closest('.sw-el')) return;
      var candidates = old.get(key(node));
      var previous = candidates && candidates.shift();
      if (!previous) { animations.push(node.animate([{ opacity: 0 }, { opacity: 1 }], options)); return; }
      var x = parseFloat(previous.style.left) - parseFloat(node.style.left);
      var y = parseFloat(previous.style.top) - parseFloat(node.style.top);
      var sx = parseFloat(previous.style.width) / Math.max(1, parseFloat(node.style.width));
      var sy = parseFloat(previous.style.height) / Math.max(1, parseFloat(node.style.height));
      var transform = node.style.transform === 'none' ? '' : node.style.transform;
      var from = previous.style.transform === 'none' ? '' : previous.style.transform;
      animations.push(node.animate([
        { transformOrigin: 'top left', transform: 'translate(' + (x || 0) + 'px,' + (y || 0) + 'px) scale(' + (sx || 1) + ',' + (sy || 1) + ') ' + from },
        { transformOrigin: 'top left', transform: 'translate(0px,0px) scale(1,1) ' + transform }
      ], options));
    });
    return animations;
  }
  function play(incoming, outgoing, transition, opts) {
    var t = transition || defaults('none'), type = t.type, dir = t.dir || get(type).options[0]?.[0];
    if (!incoming || type === 'none') return [];
    if (opts && opts.sound) sound(t.sound, t.opts && t.opts.loopSound);
    var timing = { duration: Math.max(0, Number(t.dur) || get(type).dur) * 1000, easing: 'ease-in-out', fill: 'both' };
    var shift = direction(dir, 100), offset = 'translate(' + -shift[0] + '%,' + -shift[1] + '%)';
    var dest = 'translate(' + shift[0] + '%,' + shift[1] + '%)';
    var full = 'inset(0 0 0 0)', frames, oldFrames, listOut = [];
    if (type === 'morph' && outgoing) return morph(incoming, outgoing, timing, dir);
    if (['push', 'cover', 'uncover', 'reveal'].includes(type)) {
      if (type === 'uncover' || type === 'reveal') {
        if (outgoing) outgoing.style.zIndex = '2';
        oldFrames = [{ transform: 'translate(0,0)' }, { transform: dest, opacity: type === 'reveal' ? 0 : 1 }];
      } else {
        frames = [{ transform: offset }, { transform: 'translate(0,0)' }];
        if (type === 'push') oldFrames = [{ transform: 'translate(0,0)' }, { transform: dest }];
      }
    } else if (type === 'wipe') {
      frames = [{ clipPath: 'inset(' + [shift[1] < 0, shift[0] > 0, shift[1] > 0, shift[0] < 0].map(function (on) { return on ? '100%' : '0'; }).join(' ') + ')' }, { clipPath: full }];
    } else if (type === 'split') {
      var horizontal = dir.startsWith('horz'), inside = dir.endsWith('in');
      var center = horizontal ? 'inset(50% 0)' : 'inset(0 50%)';
      if (inside && outgoing) {
        outgoing.style.zIndex = '2';
        oldFrames = [{ clipPath: full }, { clipPath: center }];
      } else frames = [{ clipPath: center }, { clipPath: full }];
    } else if (type === 'shape') {
      var points = dir === 'diamond' ? [[0, -1], [1, 0], [0, 1], [-1, 0]] : [[-.35,-1],[.35,-1],[.35,-.35],[1,-.35],[1,.35],[.35,.35],[.35,1],[-.35,1],[-.35,.35],[-1,.35],[-1,-.35],[-.35,-.35]];
      function polygon(size) { return 'polygon(' + points.map(function (pt) { return (50 + pt[0] * size) + '% ' + (50 + pt[1] * size) + '%'; }).join(',') + ')'; }
      frames = dir === 'circle' ? [{ clipPath: 'circle(0% at center)' }, { clipPath: 'circle(75% at center)' }] : [{ clipPath: polygon(0) }, { clipPath: polygon(150) }];
    } else if (type === 'zoom') {
      frames = [{ transform: 'scale(' + (dir === 'out' ? 1.65 : .18) + ')', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }];
    } else if (type === 'randomBar' || type === 'dissolve') {
      var tiles = [], count = type === 'dissolve' ? 12 : 14;
      for (var i = 0; i < count; i++) {
        for (var j = 0; j < (type === 'dissolve' ? count : 1); j++) {
          tiles.push({ x: type === 'dissolve' ? i / count : dir === 'vert' ? i / count : 0,
            y: type === 'dissolve' ? j / count : dir === 'vert' ? 0 : i / count,
            w: type === 'dissolve' || dir === 'vert' ? 1 / count : 1,
            h: type === 'dissolve' || dir !== 'vert' ? 1 / count : 1, order: Math.random() });
        }
      }
      tiles.sort(function (a, b) { return a.order - b.order; });
      var svg = U.svgEl('svg', { class: 'sw-transition-defs', width: 0, height: 0 });
      var clip = U.svgEl('clipPath', { id: U.uid('clip'), clipPathUnits: 'objectBoundingBox' });
      svg.append(clip); incoming.append(svg);
      incoming.style.clipPath = 'url(#' + clip.id + ')';
      tiles.forEach(function (tile, index) {
        var rect = U.svgEl('rect', { x: tile.x, y: tile.y, width: tile.w, height: tile.h });
        clip.append(rect);
        listOut.push(rect.animate([{ opacity: 0, transform: 'scaleY(0)' }, { opacity: 1, transform: 'scaleY(1)' }],
          { duration: timing.duration * .25, delay: timing.duration * .75 * index / tiles.length, fill: 'both', easing: 'steps(1,end)' }));
      });
    } else if (type === 'fade' && dir === 'black' && outgoing) {
      frames = [{ opacity: 0, offset: 0 }, { opacity: 0, offset: .5 }, { opacity: 1, offset: 1 }];
      oldFrames = [{ opacity: 1, offset: 0 }, { opacity: 0, offset: .5 }, { opacity: 0, offset: 1 }];
    } else frames = [{ opacity: 0 }, { opacity: 1 }];
    if (frames) listOut.push(animate(incoming, frames, timing, true));
    if (oldFrames && outgoing) listOut.push(animate(outgoing, oldFrames, timing, true));
    return listOut;
  }

  SW.transitions = { list: list, get: get, defaults: defaults, current: current, play: play, stopSound: stopSound, sound: sound, sounds: Object.keys(sounds) };
  SW.cmd.registerMany({
    'trans.select': { label: 'Choose Transition', run: select },
    'trans.preview': { label: 'Preview Transition', run: function () { if (SW.show) SW.show.previewTransition(); } },
    'trans.direction': { label: 'Transition Effect Options', run: function (dir) { change('Change Effect Options', { dir: dir }); } },
    'trans.duration': { label: 'Transition Duration', run: function (n) { if (Number.isFinite(+n)) change('Change Transition Duration', { dur: U.clamp(+n, .01, 59) }); } },
    'trans.advanceClick': { label: 'On Mouse Click', run: function () { change('Change Mouse Advance', { onClick: current().onClick === false }); } },
    'trans.advanceAfter': { label: 'Advance After', run: function () { change('Change Automatic Advance', { after: current().after == null ? 5 : null }); } },
    'trans.afterTime': { label: 'Advance After Seconds', run: function (n) { if (Number.isFinite(+n)) change('Change Advance Time', { after: U.clamp(+n, 0, 86400) }); } },
    'trans.sound': { label: 'Transition Sound', run: async function (value) {
      if (value === 'custom') {
        var file = (await U.pickFiles('audio/*', false))[0];
        if (!file) return;
        value = await SW.media.add(file);
      }
      change('Change Transition Sound', { sound: value || null });
    } },
    'trans.loopSound': { label: 'Loop Until Next Sound', run: function () {
      var opts = current().opts || {};
      change('Loop Transition Sound', { opts: Object.assign({}, opts, { loopSound: !opts.loopSound }) });
    } },
    'trans.applyAll': { label: 'Apply Transition To All', run: function () {
      var source = U.clone(current());
      SW.store.mutate('Apply Transition To All', function (deck) {
        deck.slides.forEach(function (slide) { slide.transition = U.clone(source); });
      });
    } }
  });
})();
