(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  function create(host) {
    var S = SW.show, started = Date.now(), pausedAt = 0, pausedTotal = 0, fontSize = 19, audience, lastAudienceId, nextRendered;
    var timer = U.el('output', { class: 'sw-presenter-timer', 'aria-label': 'Elapsed Time', text: '0:00' });
    var wallClock = U.el('time', { class: 'sw-presenter-clock' });
    var next = U.el('div', { class: 'sw-presenter-next' });
    var notes = U.el('div', { class: 'sw-presenter-notes', tabindex: '0', 'aria-label': 'Speaker Notes' });
    var upcoming = U.el('div', { class: 'sw-presenter-upcoming' });
    var status = U.el('div', { class: 'sw-presenter-status' });
    var panel = U.el('aside', { class: 'sw-presenter-panel', 'aria-label': 'Presenter View' });
    var clockPause = S.button('Pause Timer', function () {
      if (pausedAt) { pausedTotal += Date.now() - pausedAt; pausedAt = 0; }
      else pausedAt = Date.now();
      clockPause.textContent = pausedAt ? 'Resume Timer' : 'Pause Timer';
      tick();
    });
    function tick() {
      timer.value = U.formatTime(((pausedAt || Date.now()) - started - pausedTotal) / 1000);
      wallClock.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
    function font(delta) { fontSize = U.clamp(fontSize + delta, 12, 44); notes.style.fontSize = fontSize + 'px'; }
    notes.addEventListener('wheel', function (event) { if (event.ctrlKey) { event.preventDefault(); font(event.deltaY < 0 ? 2 : -2); } }, { passive: false });
    function updateAudience(state, slide, deck) {
      if (!audience || audience.closed) { audience = null; return; }
      var doc = audience.document, area = doc.querySelector('.sw-audience-frame');
      if (!area) return;
      if (lastAudienceId !== slide.id) {
        area.replaceChildren(doc.importNode(SW.render.slide(deck, slide, { mode: 'view', prompts: false, presenting: true }), true));
        lastAudienceId = slide.id;
      }
      var live = host.querySelector('.sw-show-layer:last-of-type .sw-slide');
      if (live) {
        var visibility = new Map(Array.from(live.querySelectorAll('.sw-el[data-id]'), function (node) { return [node.dataset.id, getComputedStyle(node).visibility]; }));
        area.querySelectorAll('.sw-el[data-id]').forEach(function (node) {
          if (visibility.has(node.dataset.id)) node.style.visibility = visibility.get(node.dataset.id);
        });
      }
      var cover = doc.querySelector('.sw-audience-blank');
      cover.hidden = !state.blank;
      cover.style.background = state.blank === 'white' ? '#fff' : '#000';
      area.style.transform = 'translate(-50%, -50%) scale(' + Math.min(audience.innerWidth / deck.size.w, audience.innerHeight / deck.size.h) + ')';
    }
    function update() {
      var state = S.snapshot(), deck = SW.store.deck(), slide = state && SW.model.findSlide(deck, state.currentId);
      if (!slide) return;
      var upcomingSlide = SW.model.findSlide(deck, state.nextId);
      var previewSlide = state.nextEffect ? slide : upcomingSlide;
      if (nextRendered !== previewSlide?.id) {
        nextRendered = previewSlide?.id;
        next.replaceChildren();
        if (previewSlide && SW.render.thumbnail) next.append(SW.render.thumbnail(previewSlide, Math.max(100, Math.min(380, panel.clientWidth - 32)), { mode: 'thumb', prompts: false }));
        else next.append(U.el('p', { text: 'End of slide show' }));
      }
      var label = state.nextEffect ? 'Next animation · ' + (SW.anim.get(state.nextEffect.effect, state.nextEffect.cat)?.label || state.nextEffect.effect) : upcomingSlide ? 'Next slide' : 'Next';
      upcoming.textContent = label;
      if (notes.dataset.slide !== slide.id) {
        notes.dataset.slide = slide.id;
        notes.textContent = SW.model.textOf(slide.notes) || 'No speaker notes';
        notes.scrollTop = 0;
      }
      status.textContent = 'Slide ' + (SW.model.slideIndex(deck, slide.id) + 1) + ' of ' + deck.slides.length;
      updateAudience(state, slide, deck);
    }
    function openAudience() {
      if (audience && !audience.closed) { audience.focus(); return; }
      try { audience = window.open('', 'slidewise-audience', 'popup,width=1000,height=620'); } catch (error) {}
      if (!audience) { SW.bus.emit('toast', { msg: 'Allow pop-ups to open the audience window.', kind: 'error' }); return; }
      var doc = audience.document;
      doc.title = 'Slidewise Audience';
      doc.head.replaceChildren();
      document.querySelectorAll('link[rel=stylesheet]').forEach(function (link) {
        var copy = doc.createElement('link'); copy.rel = 'stylesheet'; copy.href = link.href; doc.head.append(copy);
      });
      var style = doc.createElement('style');
      style.textContent = '.sw-audience{margin:0;overflow:hidden;background:#000}.sw-audience-frame{position:absolute;top:50%;left:50%;transform-origin:center}.sw-audience-blank{position:fixed;inset:0}';
      doc.head.append(style);
      doc.body.className = 'sw-audience';
      doc.body.replaceChildren(doc.importNode(U.el('div', { class: 'sw-audience-frame' }), true),
        doc.importNode(U.el('div', { class: 'sw-audience-blank', hidden: true }), true));
      lastAudienceId = null;
      audience.addEventListener('resize', update);
      audience.addEventListener('keydown', function (event) {
        if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(event.key)) SW.cmd.run('show.next');
        else if (['ArrowLeft', 'PageUp'].includes(event.key)) SW.cmd.run('show.previous');
        else if (event.key === 'Escape') audience.close();
      });
      update();
    }
    function divider() {
      var handle = U.el('div', { class: 'sw-presenter-divider', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-label': 'Resize Presenter Panel' });
      function width(px) { host.style.setProperty('--sw-presenter-width', U.clamp(px, 260, Math.max(260, host.clientWidth * .66)) + 'px'); }
      handle.addEventListener('pointerdown', function (event) { handle.setPointerCapture(event.pointerId); });
      handle.addEventListener('pointermove', function (event) { if (handle.hasPointerCapture(event.pointerId)) width(host.clientWidth - event.clientX); });
      handle.addEventListener('keydown', function (event) {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault(); width(panel.clientWidth + (event.key === 'ArrowLeft' ? 20 : -20));
      });
      return handle;
    }
    panel.append(
      divider(),
      U.el('div', { class: 'sw-presenter-header' }, [timer, wallClock, clockPause, S.button('Reset Timer', function () { started = Date.now(); pausedTotal = 0; if (pausedAt) pausedAt = started; tick(); })]),
      upcoming, next,
      U.el('div', { class: 'sw-presenter-notes-head' }, [U.el('strong', { text: 'Speaker Notes' }),
        S.button('A−', function () { font(-2); }, 'Smaller Notes'), S.button('A+', function () { font(2); }, 'Larger Notes')]),
      notes,
      U.el('div', { class: 'sw-presenter-footer' }, [status, S.command('Slides', 'show.slides'),
        S.command('Black Screen', 'show.black'), S.button('Audience Window', openAudience), S.command('Close Presenter View', 'show.presenter')])
    );
    host.classList.add('sw-show-with-presenter');
    host.append(panel);
    var unbind = SW.bus.on('show:change', update);
    var interval = setInterval(function () { tick(); if (audience && !audience.closed) update(); }, 500);
    tick(); update();
    return { dispose: function () {
      clearInterval(interval); unbind();
      panel.remove();
      host.classList.remove('sw-show-with-presenter');
      if (audience && !audience.closed) audience.close();
    } };
  }
  SW.presenter = { create: create };
})();
