(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var families = [
    ['entrance', [
      ['appear', 'Appear', 1], ['fade', 'Fade', 10], ['fly', 'Fly In', 2], ['float', 'Float In', 42], ['split', 'Split', 16],
      ['wipe', 'Wipe', 22], ['shape', 'Shape', 4], ['wheel', 'Wheel', 21], ['randomBars', 'Random Bars', 14],
      ['growTurn', 'Grow & Turn', 31], ['zoom', 'Zoom', 53], ['swivel', 'Swivel', 19], ['bounce', 'Bounce', 26],
      ['blinds', 'Blinds', 3], ['box', 'Box', 4], ['checkerboard', 'Checkerboard', 5], ['circle', 'Circle', 6],
      ['crawl', 'Crawl In', 7], ['diamond', 'Diamond', 8], ['dissolve', 'Dissolve In', 9], ['peek', 'Peek In', 12],
      ['plus', 'Plus', 13], ['strips', 'Strips', 18], ['wedge', 'Wedge', 20], ['random', 'Random Effects', 24],
      ['expand', 'Expand', 50], ['revolve', 'Center Revolve', 51], ['compress', 'Compress', 44], ['spinner', 'Spinner', 49], ['stretch', 'Stretch', 17]
    ]],
    ['emphasis', [
      ['pulse', 'Pulse', 6], ['colorPulse', 'Color Pulse', 3], ['teeter', 'Teeter', 32], ['spin', 'Spin', 8], ['grow', 'Grow/Shrink', 6],
      ['desaturate', 'Desaturate', 20], ['darken', 'Darken', 21], ['lighten', 'Lighten', 23], ['transparency', 'Transparency', 9],
      ['objectColor', 'Object Color', 1], ['complementary', 'Complementary Color', 18], ['lineColor', 'Line Color', 7],
      ['fillColor', 'Fill Color', 1], ['fontColor', 'Font Color', 3], ['boldFlash', 'Bold Flash', 10],
      ['fontSize', 'Change Font Size', 4], ['fontStyle', 'Change Font Style', 5], ['contrasting', 'Contrasting Color', 19]
    ]],
    ['exit', [
      ['disappear', 'Disappear', 1], ['fade', 'Fade', 10], ['fly', 'Fly Out', 2], ['float', 'Float Out', 42], ['split', 'Split', 16],
      ['wipe', 'Wipe', 22], ['shape', 'Shape', 4], ['wheel', 'Wheel', 21], ['randomBars', 'Random Bars', 14],
      ['growTurn', 'Shrink & Turn', 31], ['zoom', 'Zoom', 53], ['swivel', 'Swivel', 19], ['bounce', 'Bounce', 26],
      ['blinds', 'Blinds', 3], ['box', 'Box', 4], ['checkerboard', 'Checkerboard', 5], ['circle', 'Circle', 6],
      ['crawl', 'Crawl Out', 7], ['diamond', 'Diamond', 8], ['dissolve', 'Dissolve Out', 9], ['peek', 'Peek Out', 12],
      ['plus', 'Plus', 13], ['strips', 'Strips', 18], ['wedge', 'Wedge', 20], ['collapse', 'Collapse', 50],
      ['revolve', 'Center Revolve', 51], ['stretch', 'Stretchy', 17], ['spinner', 'Spinner', 49]
    ]],
    ['path', [['line', 'Lines', 1], ['arc', 'Arcs', 2], ['turn', 'Turns', 3], ['custom', 'Custom Path', 0]]]
  ];
  var effects = families.flatMap(function (family) {
    return family[1].map(function (row) {
      return { id: row[0], label: row[1], cat: family[0], dur: row[0] === 'appear' || row[0] === 'disappear' ? .01 : .75,
        ooxml: { presetID: row[2], presetClass: { entrance: 'entr', exit: 'exit', emphasis: 'emph', path: 'path' }[family[0]] } };
    });
  });
  var selectedId, painter = null, autoPreview = false;
  function get(id, category) { return effects.find(function (item) { return item.id === id && (!category || category === item.cat); }); }
  function anims() { var slide = SW.store.currentSlide(); return slide ? slide.anims || [] : []; }
  function selection() {
    var ids = SW.store.state.selection;
    return anims().find(function (anim) { return anim.id === selectedId && (!ids.length || ids.includes(anim.target)); }) ||
      anims().find(function (anim) { return ids.includes(anim.target); });
  }
  function choose(id) {
    var effect = anims().find(function (anim) { return anim.id === id; });
    if (!effect) return;
    selectedId = id;
    SW.store.select([effect.target]);
    SW.bus.emit('anim:selection', { id: id });
  }
  function editable() { return SW.store.state.editing.kind === 'slide' && SW.store.state.selection.length > 0; }
  function targetAnim(args) {
    if (args && args.id) return anims().find(function (anim) { return anim.id === args.id; });
    return selection();
  }
  function patch(label, values, id) {
    var effect = targetAnim(id ? { id: id } : null);
    if (!effect) return;
    var effectId = effect.id;
    SW.store.mutate(label, function () {
      var target = anims().find(function (anim) { return anim.id === effectId; });
      if (target) Object.assign(target, values);
    });
  }
  function add(args, append) {
    if (!editable()) return;
    args = typeof args === 'string' ? { effect: args } : args || {};
    var item = get(args.effect || args.id, args.cat);
    if (!item && args.effect !== 'none') return;
    var ids = new Set(SW.store.state.selection);
    SW.store.mutate(append ? 'Add Animation' : 'Change Animation', function () {
      var slide = SW.store.currentSlide();
      if (!slide) return;
      var list = slide.anims || (slide.anims = []);
      if (!item) { slide.anims = list.filter(function (anim) { return !ids.has(anim.target); }); selectedId = null; return; }
      ids.forEach(function (id) {
        var entry = !append && (list.find(function (anim) { return anim.id === selectedId && anim.target === id; }) ||
          list.find(function (anim) { return anim.target === id; }));
        if (entry) Object.assign(entry, { effect: item.id, cat: item.cat, dur: item.dur, dir: args.dir, path: args.path });
        else {
          entry = { id: U.uid('anim'), target: id, effect: item.id, cat: item.cat, trigger: 'click', dur: item.dur, delay: 0, repeat: 1, dir: args.dir, path: args.path };
          list.push(entry);
        }
        selectedId = entry.id;
      });
    });
    SW.bus.emit('anim:selection', { id: selectedId });
    if (autoPreview && SW.show) SW.show.previewAnimations(selectedId);
  }
  function remove(args) {
    var effect = targetAnim(args);
    if (!effect) return;
    var id = effect.id;
    SW.store.mutate('Remove Animation', function () { SW.store.currentSlide().anims = anims().filter(function (anim) { return anim.id !== id; }); });
  }
  function move(args) {
    var effect = targetAnim(args);
    if (!effect) return;
    var id = effect.id;
    SW.store.mutate('Reorder Animation', function () {
      var list = anims(), from = list.findIndex(function (anim) { return anim.id === id; });
      var to = U.clamp(args.to == null ? from + (args.delta || 0) : args.to, 0, list.length - 1);
      if (to !== from) list.splice(to, 0, list.splice(from, 1)[0]);
    });
  }

  function delay(anim) { return Math.max(0, +anim.delay || 0) * 1000; }
  function duration(anim) { return Math.max(.001, +anim.dur || .01) * 1000; }
  function repeats(anim) { return typeof anim.repeat === 'number' ? U.clamp(anim.repeat, 1, 100) : 1; }
  function span(anim) { return duration(anim) * repeats(anim) * (anim.autoReverse ? 2 : 1); }
  function timeline(slide) {
    var initial = [], steps = [], objectSteps = new Map(), current = initial, last = null;
    (slide.anims || []).forEach(function (anim) {
      var object = anim.opts && anim.opts.clickTarget;
      if (object) {
        var group = objectSteps.get(object) || [];
        group.push({ anim: anim, start: delay(anim) });
        objectSteps.set(object, group);
        return;
      }
      if (anim.trigger === 'click' || !anim.trigger) {
        current = []; steps.push(current); last = null;
      }
      var start = delay(anim);
      if (last) start += last.start + (anim.trigger === 'after' ? span(last.anim) : 0);
      last = { anim: anim, start: start };
      current.push(last);
    });
    return { initial: initial, steps: steps, objects: objectSteps };
  }
  function clipFrames(effect, direction) {
    var horizontal = direction === 'left' || direction === 'right';
    var full = 'inset(0 0 0 0)';
    if (effect === 'split') return [horizontal ? 'inset(0 50%)' : 'inset(50% 0)', full];
    if (effect === 'box' || effect === 'shape') return ['inset(50% 50%)', full];
    if (effect === 'circle' || effect === 'wheel' || effect === 'wedge') return ['circle(0% at center)', 'circle(75% at center)'];
    if (effect === 'diamond') return ['polygon(50% 50%,50% 50%,50% 50%,50% 50%)', 'polygon(50% -50%,150% 50%,50% 150%,-50% 50%)'];
    if (effect === 'plus') return ['polygon(50% 50%,50% 50%,50% 50%,50% 50%,50% 50%,50% 50%)', 'polygon(0 0,100% 0,100% 50%,100% 100%,0 100%,0 50%)'];
    var side = { left: '0 100% 0 0', right: '0 0 0 100%', top: '0 0 100% 0', bottom: '100% 0 0 0' };
    return ['inset(' + (side[direction] || side.left) + ')', full];
  }
  function motionPath(anim, root) {
    var r = root && root.getBoundingClientRect();
    var dx = Math.max(45, (root && root.offsetWidth || r?.width || 600) * .22);
    var dy = Math.max(45, (root && root.offsetHeight || r?.height || 400) * .22);
    var dir = anim.dir || 'down', x = dir === 'left' ? -dx : dir === 'right' ? dx : 0;
    var y = dir === 'up' ? -dy : dir === 'down' ? dy : 0;
    var d = anim.path || (anim.effect === 'arc' ? 'M0 0 Q' + (x ? x / 2 : dx / 2) + ' ' + (y ? y / 2 : -dy) + ' ' + x + ' ' + y :
      anim.effect === 'turn' ? 'M0 0 H' + (x || dx) + ' V' + (y || dy) : 'M0 0 L' + x + ' ' + y);
    var path = U.svgEl('path', { d: d });
    try {
      var length = path.getTotalLength(), start = path.getPointAtLength(anim.opts?.reverse ? length : 0);
      return Array.from({ length: 25 }, function (_, i) {
        var fraction = anim.opts?.reverse ? 1 - i / 24 : i / 24;
        var point = path.getPointAtLength(length * fraction);
        return { translate: (point.x - start.x) + 'px ' + (point.y - start.y) + 'px' };
      });
    } catch (error) { return [{ translate: '0px 0px' }, { translate: x + 'px ' + y + 'px' }]; }
  }
  function frames(anim, root) {
    var effect = anim.effect, dir = anim.dir || 'bottom', opts = anim.opts || {}, base;
    var amount = U.clamp(+opts.amount || 1.25, .05, 10);
    if (anim.cat === 'path') return motionPath(anim, root);
    if (anim.cat === 'emphasis') {
      if (effect === 'spin') return [{ rotate: '0deg' }, { rotate: (opts.angle || 360) + 'deg' }];
      if (effect === 'teeter') return [0, -9, 8, -5, 0].map(function (angle) { return { rotate: angle + 'deg' }; });
      if (effect === 'grow' || effect === 'fontSize') return [{ scale: 1 }, { scale: amount }];
      if (effect === 'transparency') return [{ opacity: 1 }, { opacity: opts.opacity ?? .45 }];
      if (effect === 'boldFlash' || effect === 'fontStyle') return [{ filter: 'contrast(1)' }, { filter: 'contrast(2) drop-shadow(0 0 1px currentColor)' }, { filter: 'contrast(1)' }];
      var filter = { desaturate: 'grayscale(1)', darken: 'brightness(.5)', lighten: 'brightness(1.7)', complementary: 'hue-rotate(180deg)', contrasting: 'hue-rotate(90deg)' }[effect];
      if (filter) return [{ filter: 'none' }, { filter: filter }];
      if (effect === 'pulse') return [{ scale: 1 }, { scale: amount }, { scale: 1 }];
      var property = effect === 'fontColor' ? 'color' : effect === 'lineColor' ? 'outlineColor' : 'backgroundColor';
      var color = SW.color.css(opts.color || '#ef762e', SW.model.currentTheme());
      var change = { [property]: color, filter: 'drop-shadow(0 0 3px ' + color + ')' };
      return effect === 'colorPulse' ? [{ filter: 'none' }, change, { filter: 'none' }] : [{ filter: 'none' }, change];
    }
    if (['appear', 'disappear'].includes(effect)) return [{ opacity: 1 }, { opacity: 1 }];
    if (effect === 'random') effect = 'zoom';
    if (['fly', 'float', 'crawl', 'peek', 'bounce'].includes(effect)) {
      var distance = effect === 'fly' ? (dir === 'left' || dir === 'right' ? (root?.offsetWidth || 1280) : (root?.offsetHeight || 720)) : effect === 'crawl' ? 100 : 65;
      var shift = { left: [-distance, 0], right: [distance, 0], top: [0, -distance], bottom: [0, distance] }[dir] || [0, distance];
      base = [{ translate: shift[0] + 'px ' + shift[1] + 'px', opacity: effect === 'fly' ? 1 : 0 }];
      if (effect === 'bounce') base.push({ translate: '0px -18px', opacity: 1 }, { translate: '0px 6px', opacity: 1 });
      base.push({ translate: '0px 0px', opacity: 1 });
    } else if (['zoom', 'growTurn', 'expand', 'collapse', 'swivel', 'compress', 'stretch', 'spinner', 'revolve'].includes(effect)) {
      base = [{ scale: effect === 'swivel' || effect === 'compress' ? '.02 1' : effect === 'stretch' ? '1 .02' : '.05',
        rotate: ['growTurn', 'spinner', 'revolve'].includes(effect) ? '-180deg' : '0deg', opacity: 0 }, { scale: 1, rotate: '0deg', opacity: 1 }];
    } else if (['split', 'wipe', 'shape', 'wheel', 'randomBars', 'blinds', 'box', 'checkerboard', 'circle', 'diamond', 'plus', 'strips', 'wedge'].includes(effect)) {
      base = clipFrames(effect, dir).map(function (clipPath) { return { clipPath: clipPath }; });
      if (effect === 'blinds' || effect === 'checkerboard' || effect === 'randomBars') base[0].opacity = 0;
    } else if (effect === 'dissolve') {
      base = [{ opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)' }];
    } else base = [{ opacity: 0 }, { opacity: 1 }];
    return anim.cat === 'exit' ? base.reverse() : base;
  }

  function effectNodes(anim, root, nodes) {
    var target = nodes.get(anim.target);
    if (!target) return [];
    var opts = anim.opts || {};
    if (opts.build && SW.charts && SW.charts.groupNodesForAnim) {
      var chart = target.querySelector('svg');
      if (chart) {
        var chartGroups = SW.charts.groupNodesForAnim(chart, opts.build);
        if (Array.isArray(chartGroups) && chartGroups.length && chartGroups.flat().every(function (node) { return node && node.animate; })) return chartGroups.flat();
      }
    }
    if (anim.para != null || opts.text === 'paragraph' || opts.text === 'word' || opts.text === 'letter') {
      var paragraphs = Array.from(target.querySelectorAll('.sw-text p, .sw-text [data-para]')).filter(function (node) {
        return !node.parentElement.closest('p, [data-para]');
      });
      if (typeof anim.para === 'number') return paragraphs[anim.para] ? [paragraphs[anim.para]] : [];
      if (opts.text === 'word' || opts.text === 'letter') {
        var textRoot = target.querySelector('.sw-text');
        if (textRoot && !textRoot.dataset.swAnimTokens) {
          var walker = document.createTreeWalker(textRoot, NodeFilter.SHOW_TEXT), textNodes = [], text;
          while ((text = walker.nextNode())) textNodes.push(text);
          textNodes.forEach(function (node) {
            var tokens = opts.text === 'word' ? node.data.split(/(\s+)/) : Array.from(node.data);
            node.replaceWith.apply(node, tokens.map(function (token) {
              return /\S/.test(token) ? U.el('span', { class: 'sw-anim-token', text: token }) : document.createTextNode(token);
            }));
          });
          textRoot.dataset.swAnimTokens = '1';
        }
        var tokens = target.querySelectorAll('.sw-anim-token');
        if (tokens.length) return Array.from(tokens);
      }
      if (paragraphs.length) return paragraphs;
    }
    if (opts.smartart && opts.smartart !== 'object') {
      var parts = target.querySelectorAll('[data-node-id], [data-smartart-node]');
      if (parts.length) return Array.from(parts);
    }
    return [target];
  }
  function runtime(slide, root, settings) {
    var schedule = timeline(slide), index = 0, timers = new Set(), running = new Set(), held = new Set(), pendingHide = new Set();
    var objectDone = new Set(), nodes = new Map(), originals = new Map(), disposed = false;
    var disabled = settings && settings.showWithoutAnimation;
    root.querySelectorAll('.sw-el[data-id]').forEach(function (el) { nodes.set(el.dataset.id, el); });
    function track(node) {
      if (!originals.has(node)) originals.set(node, { visibility: node.style.visibility, opacity: node.style.opacity, filter: node.style.filter });
      return node;
    }
    function later(fn, ms) {
      if (ms <= 0) { fn(); return; }
      var id = setTimeout(function () { timers.delete(id); if (!disposed) fn(); }, ms);
      timers.add(id);
    }
    function reset() {
      timers.forEach(clearTimeout); timers.clear();
      running.forEach(function (a) { a.cancel(); }); running.clear();
      held.forEach(function (a) { a.cancel(); }); held.clear();
      pendingHide.clear(); objectDone.clear();
      originals.forEach(function (style, node) { Object.assign(node.style, style); });
      var entered = new Set();
      if (!disabled) (slide.anims || []).forEach(function (anim) {
        if (anim.cat !== 'entrance') return;
        effectNodes(anim, root, nodes).forEach(function (node) {
          if (!entered.has(node)) track(node).style.visibility = 'hidden';
          entered.add(node);
        });
      });
    }
    function finalState(node, anim, animation) {
      if (anim.cat === 'exit' || anim.afterAnim === 'hide') node.style.visibility = 'hidden';
      if (anim.afterAnim === 'hideOnClick') pendingHide.add(node);
      if (anim.afterAnim && anim.afterAnim.dim) node.style.filter = 'drop-shadow(0 0 2px ' + SW.color.css(anim.afterAnim.dim) + ') opacity(.45)';
      if (animation && (anim.rewind || anim.cat === 'entrance' || anim.cat === 'exit')) animation.cancel();
      else if (animation) held.add(animation);
    }
    function perform(anim, immediate) {
      var items = effectNodes(anim, root, nodes);
      if (anim.opts?.reverseText) items.reverse();
      var keyframes = frames(anim, root);
      var separate = anim.opts && anim.opts.text && anim.opts.text !== 'object' && anim.para !== 'all';
      items.forEach(function (element, i) {
        var node = track(element);
        function start() {
          if (anim.cat === 'entrance') node.style.visibility = originals.get(node).visibility;
          if (anim.opts?.sound && i === 0 && !immediate && SW.transitions) SW.transitions.sound(anim.opts.sound, false);
          var infinite = anim.repeat === 'untilNextClick' || anim.repeat === 'untilEnd';
          var timing = { duration: immediate ? 1 : duration(anim), iterations: immediate ? 1 : infinite ? Infinity : repeats(anim) * (anim.autoReverse ? 2 : 1),
            direction: anim.autoReverse ? 'alternate' : 'normal', fill: 'both',
            easing: anim.opts?.bounce ? 'cubic-bezier(.15,.85,.35,1.35)' : anim.opts?.smoothStart && anim.opts?.smoothEnd ? 'ease-in-out' :
              anim.opts?.smoothStart ? 'ease-in' : anim.opts?.smoothEnd ? 'ease-out' : ['appear', 'disappear'].includes(anim.effect) ? 'steps(1,end)' : 'linear' };
          var animation = node.animate(keyframes, timing);
          if (immediate) { animation.finish(); finalState(node, anim, animation); return; }
          animation.swUntilClick = anim.repeat === 'untilNextClick';
          animation.swFinish = function () { finalState(node, anim, animation); };
          running.add(animation);
          animation.onfinish = function () { running.delete(animation); finalState(node, anim, animation); };
        }
        later(start, immediate || !separate ? 0 : i * Math.max(20, (anim.opts?.stagger || .12) * 1000));
      });
    }
    function play(section, immediate) { section.forEach(function (entry) { later(function () { perform(entry.anim, immediate); }, immediate ? 0 : entry.start); }); }
    function clickCleanup() {
      pendingHide.forEach(function (node) { node.style.visibility = 'hidden'; }); pendingHide.clear();
      running.forEach(function (animation) {
        if (!animation.swUntilClick) return;
        animation.cancel(); running.delete(animation);
        animation.swFinish();
      });
    }
    reset();
    return {
      start: function () { if (!disabled) play(schedule.initial); },
      next: function () {
        if (disabled) return false;
        clickCleanup();
        if (index >= schedule.steps.length) return false;
        play(schedule.steps[index++]);
        return true;
      },
      previous: function () {
        if (disabled || !index) return false;
        reset(); index--; play(schedule.initial, true);
        for (var i = 0; i < index; i++) { clickCleanup(); play(schedule.steps[i], true); }
        return true;
      },
      objectClick: function (id) {
        if (disabled || objectDone.has(id) || !schedule.objects.has(id)) return false;
        clickCleanup(); play(schedule.objects.get(id)); objectDone.add(id); return true;
      },
      nextEffect: function () { return disabled ? null : schedule.steps[index]?.[0]?.anim || null; },
      revealAll: function () {
        if (disabled) return;
        reset(); play(schedule.initial, true);
        schedule.steps.forEach(function (group) { clickCleanup(); play(group, true); });
        index = schedule.steps.length;
      },
      preview: function (id) {
        if (disabled) return;
        if (id) {
          var effect = (slide.anims || []).find(function (anim) { return anim.id === id; });
          originals.forEach(function (style, node) { Object.assign(node.style, style); });
          if (effect) {
            if (effect.cat === 'entrance') effectNodes(effect, root, nodes).forEach(function (node) { track(node).style.visibility = 'hidden'; });
            play([{ anim: effect, start: delay(effect) }]);
          }
        } else {
          var start = 0;
          [schedule.initial].concat(schedule.steps, Array.from(schedule.objects.values())).forEach(function (group) {
            group.forEach(function (entry) { later(function () { perform(entry.anim, false); }, start + entry.start); });
            start += Math.max(0, ...group.map(function (entry) { return entry.start + span(entry.anim); }));
          });
        }
      },
      dispose: function () { disposed = true; reset(); originals.forEach(function (style, node) { Object.assign(node.style, style); }); }
    };
  }

  function paintCopy() {
    var from = SW.store.state.selection[0] || selection()?.target;
    painter = (anims().filter(function (anim) { return anim.target === from; })).map(U.clone);
    if (painter.length) SW.bus.emit('toast', { msg: 'Animation copied. Select a target and paste the animation.' });
  }
  function paintPaste() {
    if (!painter || !painter.length || !editable()) return;
    var ids = SW.store.state.selection.slice();
    SW.store.mutate('Paste Animation', function () {
      var slide = SW.store.currentSlide();
      slide.anims = anims().filter(function (anim) { return !ids.includes(anim.target); });
      ids.forEach(function (target) {
        painter.forEach(function (source) {
          var anim = Object.assign(U.clone(source), { id: U.uid('anim'), target: target });
          if (anim.opts && anim.opts.clickTarget === source.target) anim.opts.clickTarget = target;
          slide.anims.push(anim);
          selectedId = anim.id;
        });
      });
    });
  }

  SW.anim = { effects: effects, get: get, current: selection, choose: choose, list: anims, patch: patch, timeline: timeline,
    runtime: runtime, duration: duration, span: span, isAutoPreview: function () { return autoPreview; } };
  SW.cmd.registerMany({
    'anim.select': { label: 'Choose Animation', isEnabled: editable, run: function (args) { add(args, false); } },
    'anim.add': { label: 'Add Animation', isEnabled: editable, run: function (args) { add(args, true); } },
    'anim.remove': { label: 'Remove Animation', run: remove },
    'anim.move': { label: 'Reorder Animation', run: move },
    'anim.preview': { label: 'Preview Animations', run: function (args) { if (SW.show) SW.show.previewAnimations(args && args.id); } },
    'anim.autoPreview': { label: 'Auto Preview', isActive: function () { return autoPreview; }, run: function () { autoPreview = !autoPreview; } },
    'anim.start': { label: 'Animation Start', isEnabled: selection, run: function (value) { if (['click', 'with', 'after'].includes(value)) patch('Change Animation Start', { trigger: value }); } },
    'anim.duration': { label: 'Animation Duration', isEnabled: selection, run: function (value) { if (Number.isFinite(+value)) patch('Change Animation Duration', { dur: U.clamp(+value, .01, 59) }); } },
    'anim.delay': { label: 'Animation Delay', isEnabled: selection, run: function (value) { if (Number.isFinite(+value)) patch('Change Animation Delay', { delay: U.clamp(+value, 0, 3600) }); } },
    'anim.direction': { label: 'Animation Direction', isEnabled: selection, run: function (value) { patch('Change Animation Direction', { dir: value }); } },
    'anim.painter': { label: 'Animation Painter', shortcut: 'Alt+Shift+c', run: paintCopy },
    'anim.painterPaste': { label: 'Paste Animation', shortcut: 'Alt+Shift+v', run: paintPaste }
  });
})();
