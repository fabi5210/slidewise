/* js/show/rehearse.js — OWNER: T agent. Rehearse timings, set up show, hide slide, custom shows. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;

  function deck() { return SW.store.deck(); }
  function config(label, patch) {
    SW.store.mutate(label, function (d) { d.showSettings = Object.assign({}, d.showSettings, patch); });
  }
  function rehearsal() {
    var times = {}, enteredAt = 0, currentId = null, paused = false, slideTime = 0, total = 0, interval;
    var slideClock = U.el('output', { class: 'sw-presenter-timer', 'aria-label': 'Slide time', text: '0:00' });
    var totalClock = U.el('span', { class: 'sw-show-counter', text: 'Total 0:00' });
    function elapsed() { return slideTime + (paused || !currentId ? 0 : (performance.now() - enteredAt) / 1000); }
    function tick() { slideClock.value = U.formatTime(elapsed()); totalClock.textContent = 'Total ' + U.formatTime(total + elapsed()); }
    var toolbar = U.el('div', { class: 'sw-show-rehearsal', role: 'toolbar', 'aria-label': 'Recording' }, [
      SW.show.button('Next', function () { SW.cmd.run('show.next'); }),
      SW.show.button('Pause', function () { SW.cmd.run('show.pause'); }, 'Pause Recording'),
      slideClock,
      SW.show.button('Repeat', function () { slideTime = 0; enteredAt = performance.now(); tick(); }, 'Repeat Slide'),
      totalClock
    ]);
    interval = setInterval(tick, 250);
    function leave(id) {
      if (!currentId || id !== currentId) return;
      var t = elapsed();
      times[id] = (times[id] || 0) + t; total += t; currentId = null; slideTime = 0;
    }
    return {
      toolbar: toolbar, leave: leave,
      enter: function (id) { currentId = id; slideTime = 0; enteredAt = performance.now(); tick(); },
      pause: function (value) {
        if (value === paused) return;
        if (value) slideTime = elapsed();
        paused = value; enteredAt = performance.now();
      },
      finish: async function (id) {
        leave(id);
        clearInterval(interval);
        if (!Object.keys(times).length) return;
        var msg = 'The total time for your slide show was ' + U.formatTime(total) + '. Do you want to save the new slide timings?';
        var keep = SW.ui.confirm ? await SW.ui.confirm(msg, { title: 'Rehearse Timings', okLabel: 'Yes', cancelLabel: 'No' }) : window.confirm(msg);
        if (!keep) return;
        SW.store.mutate('Save Rehearsed Timings', function (d) {
          d.slides.forEach(function (s) {
            if (times[s.id] == null) return;
            var t = s.transition || SW.transitions.defaults('none');
            s.transition = Object.assign({}, t, { after: Math.max(.1, U.round(times[s.id], 2)) });
          });
          d.showSettings = Object.assign({}, d.showSettings, { useTimings: true, advance: 'timings' });
        });
      }
    };
  }

  function select(options, value, onChange) {
    var s = U.el('select', { class: 'sw-select' }, options.map(function (o) { return U.el('option', { value: o[0], text: o[1] }); }));
    s.value = value;
    if (onChange) s.addEventListener('change', onChange);
    return s;
  }
  function checkbox(label, checked) {
    var input = U.el('input', { type: 'checkbox' });
    input.checked = !!checked;
    return { input: input, node: U.el('label', { class: 'sw-show-form-row', style: { justifyContent: 'flex-start' } }, [input, label]) };
  }
  function setup() {
    var d = deck(), c = d.showSettings || {};
    var type = select([['speaker', 'Presented by a speaker (full screen)'], ['individual', 'Browsed by an individual (window)'], ['kiosk', 'Browsed at a kiosk (full screen)']], c.type || 'speaker');
    var loop = checkbox('Loop continuously until ‘Esc’', c.loop);
    var noAnim = checkbox('Show without animation', c.showWithoutAnimation);
    var noSound = checkbox('Show without narration', c.showWithoutNarration);
    var scope = select([['all', 'All slides'], ['range', 'Slide range']].concat((d.customShows || []).map(function (s) { return [s.id, 'Custom show: ' + s.name]; })),
      c.customShow || (c.slideRange ? 'range' : 'all'));
    function number(v) { return U.el('input', { type: 'number', class: 'sw-input', min: 1, max: d.slides.length, value: v }); }
    var from = number(c.slideRange && c.slideRange.from || 1), to = number(c.slideRange && c.slideRange.to || d.slides.length);
    var advance = select([['manual', 'Manually'], ['timings', 'Using timings, if present']], c.useTimings === false || c.advance === 'manual' ? 'manual' : 'timings');
    var pen = U.el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(c.penColor) ? c.penColor : '#ff0000' });
    var laser = U.el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(c.laserColor) ? c.laserColor : '#ff3131' });
    var presenter = checkbox('Use Presenter View', c.presenter);
    function field(label, control) { return U.el('label', {}, [label, control]); }
    function set(title, nodes) { return U.el('fieldset', {}, [U.el('legend', { text: title })].concat(nodes)); }
    var body = U.el('div', { class: 'sw-show-form' }, [
      set('Show type', [type]), set('Show options', [loop.node, noSound.node, noAnim.node, field('Pen color', pen), field('Laser pointer color', laser)]),
      set('Show slides', [scope, U.el('div', { class: 'sw-show-form-row' }, ['From', from, 'To', to])]),
      set('Advance slides', [advance, presenter.node])
    ]);
    SW.ui.dialog({ title: 'Set Up Show', body: body, width: 460, buttons: [
      { label: 'Cancel', cancel: true },
      { label: 'OK', primary: true, onClick: function () {
        var a = U.clamp(Math.round(+from.value) || 1, 1, d.slides.length), b = U.clamp(Math.round(+to.value) || d.slides.length, a, d.slides.length);
        config('Set Up Slide Show', { type: type.value, loop: loop.input.checked, showWithoutAnimation: noAnim.input.checked, showWithoutNarration: noSound.input.checked,
          penColor: pen.value, laserColor: laser.value, presenter: presenter.input.checked,
          slideRange: scope.value === 'range' ? { from: a, to: b } : null,
          customShow: scope.value !== 'all' && scope.value !== 'range' ? scope.value : null,
          advance: advance.value, useTimings: advance.value === 'timings' });
      } }
    ] });
  }

  function editShow(id, done) {
    var d = deck(), existing = (d.customShows || []).find(function (s) { return s.id === id; });
    var ids = existing ? existing.slideIds.slice() : [];
    function title(slideId) {
      var i = SW.model.slideIndex(d, slideId);
      return (i + 1) + '. ' + (SW.model.slideTitle(d.slides[i]) || 'Slide ' + (i + 1));
    }
    var name = U.el('input', { type: 'text', class: 'sw-input', value: existing ? existing.name : 'Custom Show ' + ((d.customShows || []).length + 1) });
    var all = U.el('select', { multiple: true }, d.slides.map(function (s) { return U.el('option', { value: s.id, text: title(s.id) }); }));
    var chosen = U.el('select', { multiple: true });
    function paint() {
      chosen.replaceChildren.apply(chosen, ids.filter(function (x) { return SW.model.findSlide(d, x); }).map(function (x) { return U.el('option', { value: x, text: title(x) }); }));
    }
    function button(label, fn) { return U.el('button', { type: 'button', class: 'sw-btn', text: label, onclick: fn }); }
    function shift(delta) {
      var i = chosen.selectedIndex, j = i + delta;
      if (i < 0 || j < 0 || j >= ids.length) return;
      ids.splice(j, 0, ids.splice(i, 1)[0]); paint(); chosen.selectedIndex = j;
    }
    paint();
    var body = U.el('div', { class: 'sw-show-form' }, [
      U.el('label', {}, ['Slide show name', name]),
      U.el('div', { class: 'sw-show-custom-columns' }, [
        U.el('label', {}, ['Slides in presentation', all]),
        U.el('div', { class: 'sw-show-form' }, [
          button('Add »', function () { Array.from(all.selectedOptions).forEach(function (o) { ids.push(o.value); }); paint(); }),
          button('Remove', function () { var gone = Array.from(chosen.options).map(function (o, i) { return o.selected ? i : -1; }); ids = ids.filter(function (_, i) { return gone.indexOf(i) < 0; }); paint(); }),
          button('Up', function () { shift(-1); }), button('Down', function () { shift(1); })
        ]),
        U.el('label', {}, ['Slides in custom show', chosen])
      ])
    ]);
    SW.ui.dialog({ title: 'Define Custom Show', body: body, width: 620, buttons: [
      { label: 'Cancel', cancel: true },
      { label: 'OK', primary: true, onClick: function () {
        if (!ids.length) { SW.bus.emit('toast', { msg: 'Add at least one slide to the custom show.', kind: 'error' }); return false; }
        var value = { id: existing ? existing.id : U.uid('custom'), name: name.value.trim() || 'Custom Show', slideIds: ids };
        SW.store.mutate('Edit Custom Show', function (target) {
          var list = target.customShows || (target.customShows = []);
          var i = list.findIndex(function (s) { return s.id === value.id; });
          if (i < 0) list.push(value); else list[i] = value;
        });
        if (done) setTimeout(done, 0);
      } }
    ] });
  }
  function manage() {
    var dialog;
    function reopen() { manage(); }
    function button(label, fn) { return U.el('button', { type: 'button', class: 'sw-btn', text: label, onclick: function () { dialog.close(); fn(); } }); }
    var shows = deck().customShows || [];
    var body = U.el('div', { class: 'sw-show-form' }, shows.length ? shows.map(function (s) {
      return U.el('div', { class: 'sw-show-form-row' }, [U.el('strong', { text: s.name, style: { flex: '1' } }),
        button('Show', function () { SW.cmd.run('customshow.start', s.id); }),
        button('Edit', function () { editShow(s.id, reopen); }),
        button('Copy', function () {
          SW.store.mutate('Copy Custom Show', function (d) {
            var source = d.customShows.find(function (x) { return x.id === s.id; });
            d.customShows.push({ id: U.uid('custom'), name: 'Copy of ' + source.name, slideIds: source.slideIds.slice() });
          });
          reopen();
        }),
        button('Remove', function () {
          SW.store.mutate('Remove Custom Show', function (d) {
            d.customShows = d.customShows.filter(function (x) { return x.id !== s.id; });
            if (d.showSettings && d.showSettings.customShow === s.id) d.showSettings.customShow = null;
          });
          reopen();
        })
      ]);
    }) : [U.el('p', { text: 'There are no custom shows yet.' })]);
    dialog = SW.ui.dialog({ title: 'Custom Shows', body: body, width: 520, buttons: [
      { label: 'New…', onClick: function () { setTimeout(function () { editShow(null, reopen); }, 0); } },
      { label: 'Close', primary: true, cancel: true }
    ] });
  }

  function selectedIds() {
    var st = SW.store.state;
    return st.selectedSlides.length ? st.selectedSlides : [st.currentSlideId];
  }
  SW.cmd.registerMany({
    'show.rehearse': { label: 'Rehearse Timings', run: function () { return SW.show.start({ from: 'beginning', presenter: false, rehearsal: rehearsal() }); } },
    'show.clearTimings': { label: 'Clear Timings',
      isEnabled: function () { var d = deck(); return !!d && d.slides.some(function (s) { return s.transition && s.transition.after != null; }); },
      run: function () { SW.store.mutate('Clear Timings', function (d) { d.slides.forEach(function (s) { if (s.transition) s.transition.after = null; }); }); } },
    'show.setup': { label: 'Set Up Slide Show', run: setup },
    'show.hide': { label: 'Hide Slide',
      isActive: function () { var s = SW.store.currentSlide(); return !!s && !!s.hidden; },
      run: function () {
        var ids = selectedIds(), hide = !(SW.store.currentSlide() || {}).hidden;
        SW.store.mutate(hide ? 'Hide Slide' : 'Unhide Slide', function (d) { d.slides.forEach(function (s) { if (ids.indexOf(s.id) >= 0) s.hidden = hide; }); });
      } },
    'show.useTimings': { label: 'Use Timings', run: function (v) { config('Use Timings', { useTimings: !!v, advance: v ? 'timings' : 'manual' }); } },
    'show.mediaControls': { label: 'Show Media Controls', run: function (v) { config('Show Media Controls', { mediaControls: !!v }); } },
    'show.usePresenter': { label: 'Use Presenter View', run: function (v) { config('Use Presenter View', { presenter: !!v }); } },
    'customshow.manage': { label: 'Custom Shows', run: manage },
    'customshow.new': { label: 'New Custom Show', run: function () { editShow(); } },
    'customshow.start': { label: 'Start Custom Show', run: function (id) { return SW.show.start({ from: 'beginning', customShow: id }); } }
  });
  SW.rehearse = { create: rehearsal };
})();
