(function () {
  'use strict';
  var SW = window.SW, U = SW.util, M = SW.model;
  var session, previewClose;
  function button(label, fn, title) {
    return U.el('button', { type: 'button', class: 'sw-show-button', text: label, title: title || label, onclick: fn });
  }
  function command(label, id, args, title) {
    return button(label, function () { SW.cmd.run(id, args); }, title);
  }
  function toast(msg, kind) { SW.bus.emit('toast', { msg: msg, kind: kind }); }
  function current() { return session && M.findSlide(SW.store.deck(), session.currentId); }
  function settings(deck) { return deck.showSettings || {}; }
  function sequence(deck, options) {
    var config = settings(deck);
    var custom = options.customShow || (!options.preview && config.customShow);
    var range = !options.preview && config.slideRange;
    var show = custom && (deck.customShows || []).find(function (entry) { return entry.id === custom; });
    var slides = show ? show.slideIds.map(function (id) { return M.findSlide(deck, id); }) :
      range ? deck.slides.slice(Math.max(0, +range.from - 1), +range.to || deck.slides.length) : deck.slides;
    return slides.filter(function (slide) { return slide && !slide.hidden; }).map(function (slide) { return slide.id; });
  }
  function fit() {
    if (!session) return;
    var deck = SW.store.deck(), area = session.area, size = deck.size;
    var scale = Math.min(area.clientWidth / size.w, area.clientHeight / size.h);
    session.frame.style.width = size.w + 'px';
    session.frame.style.height = size.h + 'px';
    session.frame.style.transform = 'translate(-50%, -50%) scale(' + (scale * session.zoom) + ')';
  }
  function newLayer(deck, slide) {
    var layer = U.el('div', { class: 'sw-show-layer' });
    var root = SW.render.slide(deck, slide, { mode: 'view', prompts: false, presenting: true });
    layer.append(root);
    return { layer: layer, root: root };
  }
  function cleanupTransition(s) {
    s.transitionAnimations.forEach(function (anim) { anim.cancel(); });
    s.transitionAnimations = [];
    if (s.outgoing) { s.outgoing.remove(); s.outgoing = null; }
    if (s.layer) {
      s.layer.style.clipPath = '';
      s.layer.style.zIndex = '';
      var defs = s.layer.querySelector('.sw-transition-defs');
      if (defs) defs.remove();
    }
  }
  function timers(s) { clearTimeout(s.advanceTimer); s.advanceTimer = null; }
  function waitTime(slide, config) {
    if (!slide || config.useTimings === false || config.advance === 'manual' && (slide.transition?.opts?.rehearsed || slide.transition?.after == null)) return null;
    var after = slide.transition && slide.transition.after;
    if (after == null && config.advance === 'timings') after = slide.timing && slide.timing.advanceAfter;
    return after == null || !Number.isFinite(+after) ? null : Math.max(50, +after * 1000);
  }
  function arm(s, slide) {
    timers(s);
    var time = waitTime(slide, settings(SW.store.deck()));
    s.remaining = time;
    if (s.rehearsal || s.paused || time === null) return;
    resumeTimer(s);
  }
  function resumeTimer(s) {
    if (s.remaining == null || s.rehearsal) return;
    s.deadline = performance.now() + s.remaining;
    s.advanceTimer = setTimeout(function () { if (session === s && !s.paused) navigate(1, true); }, s.remaining);
  }
  function publish() {
    if (!session) return;
    var s = session, deck = SW.store.deck();
    var index = M.slideIndex(deck, s.currentId);
    s.counter.textContent = (index + 1) + ' / ' + deck.slides.length;
    s.pause.textContent = s.paused ? 'Resume' : 'Pause';
    s.pause.setAttribute('aria-pressed', String(s.paused));
    s.blackout.hidden = !s.blank;
    s.blackout.style.background = s.blank === 'white' ? '#fff' : '#000';
    SW.bus.emit('show:change', {
      slideId: s.currentId, nextId: s.ids[s.index + 1], index: index, length: deck.slides.length,
      nextEffect: s.runtime && s.runtime.nextEffect(), blank: s.blank, paused: s.paused, started: s.started
    });
  }
  function display(id, opts) {
    if (!session || !id) return false;
    var s = session, deck = SW.store.deck(), slide = M.findSlide(deck, id);
    if (!slide) return false;
    opts = opts || {};
    timers(s);
    cleanupTransition(s);
    if (s.runtime) s.runtime.dispose();
    if (s.rehearsal && !opts.initial && s.currentId) s.rehearsal.leave(s.currentId);
    if (s.currentId && s.currentId !== id) s.lastId = s.currentId;
    s.currentId = id;
    var newIndex = s.ids.indexOf(id);
    if (newIndex >= 0) s.index = newIndex;
    s.blank = null;
    s.zoom = 1;
    var previous = s.layer;
    var view = newLayer(deck, slide);
    s.layer = view.layer;
    s.frame.append(view.layer);
    s.runtime = SW.anim && SW.anim.runtime(slide, view.root, settings(deck));
    if (s.ink) s.ink.attach(id);
    if (s.rehearsal) s.rehearsal.enter(id);
    var transition = !opts.noTransition && slide.transition;
    if (transition && !settings(deck).showWithoutNarration) SW.transitions.sound(transition.sound, transition.opts?.loopSound);
    var animations = transition && SW.transitions.play(view.layer, previous, transition) || [];
    s.outgoing = previous;
    s.transitionAnimations = animations;
    function settled() {
      if (session !== s || s.layer !== view.layer) return;
      cleanupTransition(s);
      if (s.runtime) {
        if (opts.reveal) s.runtime.revealAll();
        else s.runtime.start();
      }
      Array.from(view.root.querySelectorAll('audio,video')).forEach(function (media) {
        media.controls = settings(deck).mediaControls !== false && media.controls;
        var hit = SW.store.find(media.closest('.sw-el[data-id]')?.dataset.id);
        var play = hit && hit.el.play;
        if (!play) return;
        try {
          if (Number.isFinite(play.start) && play.start > 0) media.currentTime = play.start;
          if (Number.isFinite(play.end)) media.addEventListener('timeupdate', function () {
            if (media.currentTime >= play.end) {
              if (play.loop) media.currentTime = play.start || 0;
              else { media.pause(); if (play.rewind) media.currentTime = play.start || 0; }
            }
          });
          if (play.auto && !settings(deck).showWithoutNarration) media.play().catch(function () {});
        } catch (error) {}
      });
      arm(s, slide);
      publish();
    }
    fit();
    publish();
    if (animations.length) Promise.allSettled(animations.map(function (animation) { return animation.finished; })).then(settled);
    else settled();
    return true;
  }
  function navigate(delta, skipAnimations) {
    var s = session;
    if (!s) return false;
    if (s.blank) { s.blank = null; publish(); return true; }
    if (!skipAnimations && s.runtime && !s.transitionAnimations.length) {
      if (delta > 0 ? s.runtime.next() : s.runtime.previous()) { publish(); return true; }
    }
    if (!s.ids.length) { exit(); return false; }
    var index = s.index + delta, config = settings(SW.store.deck());
    if (s.ids[s.index] !== s.currentId) {
      var real = M.slideIndex(SW.store.deck(), s.currentId);
      var indexes = s.ids.map(function (id) { return M.slideIndex(SW.store.deck(), id); });
      index = delta > 0 ? indexes.findIndex(function (n) { return n > real; }) : indexes.findLastIndex(function (n) { return n < real; });
      if (index < 0 && delta > 0) index = s.ids.length;
    }
    if (index >= s.ids.length) {
      if (config.loop || config.type === 'kiosk') index = 0;
      else { exit(); return false; }
    }
    if (index < 0) { if (config.loop || config.type === 'kiosk') index = s.ids.length - 1; else return false; }
    s.index = index;
    return display(s.ids[index], { reveal: delta < 0 });
  }
  function jump(index) {
    var deck = SW.store.deck();
    if (!session || !Number.isInteger(index) || index < 0 || index >= deck.slides.length) return false;
    closeMenu();
    return display(deck.slides[index].id);
  }
  function blackout(color) { if (session) { session.blank = session.blank === color ? null : color; closeMenu(); publish(); } }
  function pause() {
    var s = session;
    if (!s) return;
    s.paused = !s.paused;
    if (s.paused && s.advanceTimer) {
      s.remaining = Math.max(0, s.deadline - performance.now());
      timers(s);
    } else if (!s.paused) resumeTimer(s);
    if (s.rehearsal) s.rehearsal.pause(s.paused);
    publish();
  }
  function zoom() { if (session) { session.zoom = session.zoom === 1 ? 1.6 : 1; fit(); } }
  function changeCustom(id) {
    if (!session) return;
    var ids = sequence(SW.store.deck(), { customShow: id });
    if (!ids.length) return;
    closeMenu(); session.ids = ids; session.index = 0; display(ids[0]);
  }
  function closedLink(link, event) {
    if (!link || !session) return false;
    if (link.slide) return display(link.slide);
    var action = link.action || '';
    if (action.startsWith('show:')) { changeCustom(action.slice(5)); return true; }
    if (action === 'end') { exit(); return true; }
    if (action === 'next' || action === 'prev') return navigate(action === 'next' ? 1 : -1, true);
    if (action === 'first' || action === 'last') return display(session.ids[action === 'first' ? 0 : session.ids.length - 1]);
    if (link.url && /^(https?:|mailto:|tel:)/i.test(link.url)) {
      if (event) event.preventDefault();
      window.open(link.url, '_blank', 'noopener,noreferrer');
      return true;
    }
    return false;
  }
  function onClick(event) {
    var s = session;
    if (!s || event.target.closest('.sw-show-toolbar,.sw-show-popup,.sw-presenter-panel,.sw-show-rehearsal,audio,video')) return;
    if (s.ink && s.ink.consumeClick()) return;
    if (s.blank) { s.blank = null; publish(); return; }
    var node = event.target.closest('.sw-el[data-id]');
    var link = event.target.closest('a, [data-slide], [data-action]');
    if (link) {
      event.preventDefault();
      var info = { slide: link.dataset.slide, action: link.dataset.action, url: link.getAttribute('href') };
      if (info.url && info.url[0] === '#') info.slide = info.slide || info.url.slice(1);
      if (closedLink(info, event)) return;
    }
    if (node) {
      if (s.runtime?.objectClick(node.dataset.id)) { publish(); return; }
      var object = SW.store.find(node.dataset.id);
      if (object && closedLink(object.el.link, event)) return;
    }
    var slide = current();
    if (settings(SW.store.deck()).type !== 'kiosk' && slide && slide.transition?.onClick !== false) navigate(1);
  }
  function closeMenu() {
    if (session && session.menu) { session.menu.remove(); session.menu = null; }
  }
  function menu(build, x, y, label) {
    if (!session) return;
    closeMenu();
    var s = session;
    var popup = U.el('div', { class: 'sw-show-popup', role: 'dialog', 'aria-label': label });
    s.menu = popup;
    build(popup);
    s.overlay.append(popup);
    popup.style.left = U.clamp(x == null ? 18 : x, 8, Math.max(8, s.overlay.clientWidth - popup.offsetWidth - 8)) + 'px';
    popup.style.top = U.clamp(y == null ? (s.overlay.clientHeight - popup.offsetHeight - 55) : y, 8, Math.max(8, s.overlay.clientHeight - popup.offsetHeight - 8)) + 'px';
    popup.querySelector('button')?.focus({ preventScroll: true });
    return popup;
  }
  function menuAction(root, label, action) {
    root.append(button(label, function () { closeMenu(); action(); }));
  }
  function pointerMenu() {
    if (!session || !session.ink) return;
    menu(function (root) {
      [['arrow', 'Arrow'], ['pen', 'Pen'], ['laser', 'Laser Pointer'], ['highlighter', 'Highlighter'], ['eraser', 'Eraser']].forEach(function (tool) {
        menuAction(root, tool[1], function () { SW.cmd.run('show.pointer', tool[0]); });
      });
      menuAction(root, 'Erase All Ink on Slide', function () { SW.cmd.run('show.eraseInk'); });
      menuAction(root, 'Show or Hide Ink', function () { SW.cmd.run('show.toggleInk'); });
      var color = U.el('input', { type: 'color', value: session.ink.color(), 'aria-label': 'Ink Color', oninput: function (event) { session.ink.color(event.target.value); } });
      root.append(U.el('label', { class: 'sw-show-menu-color' }, ['Ink Color', color]));
      menuAction(root, 'Show Pointer', function () { session.overlay.dataset.cursor = ''; });
      menuAction(root, 'Hide Pointer', function () { session.overlay.dataset.cursor = 'hidden'; });
    }, null, null, 'Pointer Options');
  }
  function navigator() {
    menu(function (root) {
      root.classList.add('sw-show-navigator');
      root.append(U.el('h2', { text: 'All Slides' }));
      var grid = U.el('div', { class: 'sw-show-slide-grid' });
      var deck = SW.store.deck();
      deck.slides.forEach(function (slide, i) {
        var label = (slide.hidden ? '(' + (i + 1) + ')' : (i + 1)) + ' · ' + (M.slideTitle(slide) || slide.name || 'Slide ' + (i + 1));
        var item = button('', function () { jump(i); }, label);
        item.setAttribute('aria-label', label);
        if (slide.id === session.currentId) item.setAttribute('aria-current', 'true');
        if (SW.render.thumbnail) item.append(SW.render.thumbnail(slide, 132, { mode: 'thumb', prompts: false }));
        item.append(U.el('span', { text: label }));
        grid.append(item);
      });
      root.append(grid, button('Close', closeMenu));
    }, null, null, 'All Slides');
  }
  function showMenu(x, y) {
    if (!session) return;
    menu(function (root) {
      menuAction(root, 'Next', function () { SW.cmd.run('show.next'); });
      menuAction(root, 'Previous', function () { SW.cmd.run('show.previous'); });
      if (session.lastId) menuAction(root, 'Last Viewed', function () { display(session.lastId); });
      menuAction(root, 'Go to Slide', navigator);
      var custom = SW.store.deck().customShows || [];
      if (custom.length) menuAction(root, 'Custom Show', function () {
        menu(function (list) { custom.forEach(function (entry) { menuAction(list, entry.name, function () { changeCustom(entry.id); }); }); }, x, y, 'Custom Show');
      });
      menuAction(root, 'Black Screen', function () { blackout('black'); });
      menuAction(root, 'White Screen', function () { blackout('white'); });
      menuAction(root, 'Show Presenter View', function () { SW.cmd.run('show.presenter'); });
      menuAction(root, 'Pointer Options', pointerMenu);
      menuAction(root, session.paused ? 'Resume Timings' : 'Pause Timings', pause);
      menuAction(root, 'Help', function () { SW.cmd.run('show.help'); });
      menuAction(root, 'End Show', function () { SW.cmd.run('show.exit'); });
    }, x, y, 'Slide Show Menu');
  }
  function help() {
    menu(function (root) {
      root.append(U.el('h2', { text: 'Slide Show Shortcuts' }));
      var shortcuts = [['Next or previous', '→ / ←'], ['Jump to slide', 'Number + Enter'], ['First or last', 'Home / End'],
        ['Black or white screen', 'B / W'], ['Pause timings', 'S'], ['Erase ink', 'E'], ['All slides', 'Ctrl+S'], ['End show', 'Esc']];
      root.append(U.el('dl', { class: 'sw-show-shortcuts' }, shortcuts.flatMap(function (row) {
        return [U.el('dt', { text: row[0] }), U.el('dd', { text: row[1] })];
      })), button('Close', closeMenu));
    }, null, null, 'Slide Show Shortcuts');
  }
  function key(event) {
    var s = session;
    if (!s) { if (previewClose && event.key === 'Escape') previewClose(); return; }
    if (event.target.closest && event.target.closest('input,textarea,select') && event.key !== 'Escape') return;
    var k = event.key.toLowerCase(), mod = event.ctrlKey || event.metaKey, handled = true;
    if (k === 'escape' && s.menu) closeMenu();
    else if (['escape', '-'].includes(k)) exit();
    else if (event.target.closest?.('button') && ['enter', ' '].includes(k) && !s.digits) return;
    else if (mod) {
      var action = { s: 'show.slides', p: 'show.pen', a: 'show.arrow', e: 'show.eraser', i: 'show.highlighter', m: 'show.toggleInk' }[k];
      if (action) SW.cmd.run(action);
      else if (k === 't' && document.fullscreenElement === s.overlay) { s.fullscreenRequested = false; document.exitFullscreen().catch(function () {}); }
      else handled = false;
    } else if (/^\d$/.test(k)) s.digits = (s.digits + k).slice(-6);
    else if (k === 'enter' && s.digits) { jump(+s.digits - 1); s.digits = ''; }
    else if (['arrowright', 'arrowdown', 'pagedown', 'enter', ' ', 'n'].includes(k)) navigate(1);
    else if (['arrowleft', 'arrowup', 'pageup', 'backspace', 'p'].includes(k)) navigate(-1);
    else if (k === 'home' || k === 'end') display(s.ids[k === 'home' ? 0 : s.ids.length - 1]);
    else if (k === 'b' || k === '.') blackout('black');
    else if (k === 'w' || k === ',') blackout('white');
    else if (k === 's' || k === '+') pause();
    else if (k === 'e') SW.cmd.run('show.eraseInk');
    else if (k === 'h') {
      var deck = SW.store.deck(), after = M.slideIndex(deck, s.currentId);
      if (deck.slides[after + 1]?.hidden) jump(after + 1);
    } else if (k === 'f1' || k === '?') help();
    else if (k === 'z') zoom();
    else if (k === 'contextmenu' || (k === 'f10' && event.shiftKey)) showMenu();
    else handled = false;
    if (handled) { event.preventDefault(); event.stopImmediatePropagation(); }
  }
  function start(options) {
    options = options || {};
    if (session) exit({ discard: true });
    if (previewClose) previewClose();
    var deck = SW.store.deck();
    if (!deck || !SW.render || !SW.render.slide) return false;
    if (SW.text?.isEditing && SW.text.isEditing()) SW.text.endEdit(true);
    var ids = sequence(deck, options);
    var explicit = Number.isInteger(options.slideIndex) ? deck.slides[options.slideIndex] : null;
    if (!ids.length && !explicit) { toast('There are no visible slides to present.'); return false; }
    var wanted = explicit || (options.from === 'current' ? SW.store.currentSlide() : null);
    var startId = wanted && (explicit || ids.includes(wanted.id)) ? wanted.id : ids[0];
    if (wanted && !explicit && !ids.includes(wanted.id)) {
      var after = M.slideIndex(deck, wanted.id);
      startId = ids.find(function (id) { return M.slideIndex(deck, id) > after; }) || ids[0];
    }
    var presenter = options.presenter == null ? settings(deck).presenter : options.presenter;
    var overlay = U.el('div', { class: 'sw-show', tabindex: '-1', role: 'region', 'aria-label': 'Slide Show' });
    var area = U.el('div', { class: 'sw-show-area' });
    var frame = U.el('div', { class: 'sw-show-frame' });
    var toolbar = U.el('div', { class: 'sw-show-toolbar' });
    var counter = U.el('span', { class: 'sw-show-counter', 'aria-live': 'polite' });
    var pauseButton = command('Pause', 'show.pause');
    var black = U.el('div', { class: 'sw-show-blackout', hidden: true });
    toolbar.append(command('‹', 'show.previous', undefined, 'Previous'), command('Pointer', 'show.pointerMenu'),
      command('Slides', 'show.slides'), command('Zoom', 'show.zoom'), pauseButton, command('More', 'show.menu'),
      command('›', 'show.next', undefined, 'Next'), counter, command('End Show', 'show.exit'));
    area.append(frame, black);
    overlay.append(area, toolbar);
    document.body.append(overlay);
    var previousFocus = document.activeElement;
    var s = session = { ids: ids, index: Math.max(0, ids.indexOf(startId)), overlay: overlay, area: area, frame: frame,
      pause: pauseButton, blackout: black, counter: counter, started: Date.now(), paused: false, zoom: 1, digits: '',
      previousFocus: previousFocus, transitionAnimations: [], rehearsal: options.rehearsal, fullscreenRequested: false };
    SW.store.setState({ presenting: true });
    if (SW.showInk) s.ink = SW.showInk.create(frame, deck.size, settings(deck));
    if (s.rehearsal) overlay.append(s.rehearsal.toolbar);
    overlay.addEventListener('click', onClick);
    overlay.addEventListener('contextmenu', function (event) { event.preventDefault(); showMenu(event.clientX, event.clientY); });
    overlay.addEventListener('pointerdown', function (event) {
      if (s.menu && !event.target.closest('.sw-show-popup,.sw-show-toolbar,.sw-presenter-panel')) {
        closeMenu(); event.stopPropagation();
      }
    });
    overlay.addEventListener('touchstart', function (event) {
      if (event.touches.length === 1 && (!s.ink || s.ink.tool() === 'arrow')) s.touchX = event.touches[0].clientX;
    }, { passive: true });
    overlay.addEventListener('touchend', function (event) {
      if (s.touchX == null) return;
      var diff = event.changedTouches[0].clientX - s.touchX;
      s.touchX = null;
      if (Math.abs(diff) > 85 && settings(deck).type !== 'kiosk') { event.preventDefault(); navigate(diff < 0 ? 1 : -1); }
    });
    if (typeof ResizeObserver !== 'undefined') { s.observer = new ResizeObserver(fit); s.observer.observe(area); }
    if (presenter && SW.presenter) s.presenter = SW.presenter.create(overlay);
    display(startId, { initial: true, noTransition: options.noTransition });
    overlay.focus({ preventScroll: true });
    if (!presenter && !s.rehearsal && options.fullscreen !== false && settings(deck).type !== 'individual' && overlay.requestFullscreen) {
      s.fullscreenRequested = true;
      overlay.requestFullscreen().catch(function () { s.fullscreenRequested = false; });
    }
    SW.bus.emit('show:start', { slideId: startId });
    return true;
  }
  function exit(options) {
    if (!session) return;
    var s = session;
    session = null;
    timers(s);
    cleanupTransition(s);
    if (s.runtime) s.runtime.dispose();
    if (s.presenter) s.presenter.dispose();
    if (s.observer) s.observer.disconnect();
    var annotations = s.ink && s.ink.dispose();
    if (s.rehearsal && !options?.discard) s.rehearsal.finish(s.currentId);
    if (document.fullscreenElement === s.overlay) document.exitFullscreen().catch(function () {});
    s.overlay.remove();
    SW.transitions.stopSound();
    SW.store.setState({ presenting: false });
    if (s.previousFocus && s.previousFocus.isConnected) s.previousFocus.focus({ preventScroll: true });
    if (annotations && !options?.discard) SW.showInk.offerKeep(annotations);
    SW.bus.emit('show:end', { slideId: s.currentId });
  }
  function presenter() {
    if (!session) return start({ from: 'current', presenter: true });
    if (session.presenter) { session.presenter.dispose(); session.presenter = null; }
    else if (SW.presenter) session.presenter = SW.presenter.create(session.overlay);
    fit(); publish();
  }
  function preview(transition, id) {
    if (session) return;
    if (previewClose) previewClose();
    var deck = SW.store.deck(), slide = SW.store.currentSlide();
    if (!slide || !SW.render?.slide) return;
    if (transition && (!slide.transition || slide.transition.type === 'none')) return;
    if (!transition && !slide.anims?.length) return;
    var overlay = U.el('div', { class: 'sw-show sw-show-preview', role: 'region', 'aria-label': 'Preview' });
    var frame = U.el('div', { class: 'sw-show-frame' });
    var box = document.getElementById('sw-stage-wrap')?.getBoundingClientRect();
    if (box && box.width > 20 && box.height > 20) Object.assign(overlay.style, { inset: 'auto', left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px' });
    overlay.append(frame, button('Close Preview', function () { previewClose?.(); }));
    document.body.append(overlay);
    var scale = Math.min(overlay.clientWidth / deck.size.w, overlay.clientHeight / deck.size.h);
    Object.assign(frame.style, { width: deck.size.w + 'px', height: deck.size.h + 'px', transform: 'translate(-50%,-50%) scale(' + scale + ')' });
    var view = newLayer(deck, slide), previous = transition && deck.slides[M.slideIndex(deck, slide.id) - 1];
    var old = previous ? newLayer(deck, previous).layer : null;
    if (old) frame.append(old);
    frame.append(view.layer);
    var runtime = !transition && SW.anim.runtime(slide, view.root, {});
    var anims = transition ? SW.transitions.play(view.layer, old, slide.transition, { sound: true }) : [];
    var timeout = setTimeout(function () { previewClose?.(); }, transition ? (slide.transition.dur + .45) * 1000 :
      Math.max(1600, Math.min(18000, (slide.anims || []).reduce(function (n, anim) { return n + SW.anim.span(anim) + (+anim.delay || 0) * 1000; }, 700))));
    previewClose = function () {
      clearTimeout(timeout);
      if (runtime) runtime.dispose();
      anims.forEach(function (animation) { animation.cancel(); });
      if (transition) SW.transitions.stopSound();
      overlay.remove(); previewClose = null;
    };
    if (runtime) runtime.preview(id);
  }

  SW.show = { start: start, exit: exit, next: function () { return navigate(1); }, previous: function () { return navigate(-1); },
    jump: jump, current: current, active: function () { return !!session; }, button: button, command: command,
    snapshot: function () { return session && { currentId: session.currentId, nextId: session.ids[session.index + 1],
      nextEffect: session.runtime?.nextEffect(), blank: session.blank, started: session.started, paused: session.paused }; },
    previewTransition: function () { preview(true); }, previewAnimations: function (id) { preview(false, id); },
    menu: menu, closeMenu: closeMenu, useCustom: changeCustom };
  SW.cmd.registerMany({
    'show.start': { label: 'From Beginning', shortcut: 'F5', global: true, run: function (args) { return start(Object.assign({ from: 'beginning' }, args)); } },
    'show.startCurrent': { label: 'From Current Slide', shortcut: 'Shift+F5', global: true, run: function () { return start({ from: 'current' }); } },
    'show.exit': { label: 'End Show', run: exit }, 'show.presenter': { label: 'Presenter View', run: presenter },
    'show.next': { label: 'Next', run: SW.show.next }, 'show.previous': { label: 'Previous', run: SW.show.previous },
    'show.black': { label: 'Black Screen', run: function () { blackout('black'); } },
    'show.white': { label: 'White Screen', run: function () { blackout('white'); } },
    'show.pause': { label: 'Pause or Resume Timings', run: pause }, 'show.zoom': { label: 'Zoom Into Slide', run: zoom },
    'show.slides': { label: 'See All Slides', run: navigator }, 'show.help': { label: 'Slide Show Help', run: help },
    'show.menu': { label: 'Slide Show Menu', run: function () { showMenu(); } }, 'show.pointerMenu': { label: 'Pointer Options', run: pointerMenu },
    'show.pointer': { label: 'Change Pointer', run: function (tool) { session?.ink?.tool(tool); } },
    'show.pen': { label: 'Pen', run: function () { session?.ink?.tool('pen'); } },
    'show.arrow': { label: 'Arrow', run: function () { session?.ink?.tool('arrow'); } },
    'show.eraser': { label: 'Eraser', run: function () { session?.ink?.tool('eraser'); } },
    'show.highlighter': { label: 'Highlighter', run: function () { session?.ink?.tool('highlighter'); } },
    'show.eraseInk': { label: 'Erase Ink', run: function () { session?.ink?.erase(); } },
    'show.toggleInk': { label: 'Show or Hide Ink', run: function () { session?.ink?.toggle(); } }
  });
  SW.onReady(function () {
    document.addEventListener('keydown', key, true);
    document.addEventListener('fullscreenchange', function () {
      if (session && session.fullscreenRequested && !document.fullscreenElement) exit();
    });
    window.addEventListener('resize', fit);
    SW.bus.on('deck:loaded', function () { if (session) exit({ discard: true }); if (previewClose) previewClose(); });
  });
})();
