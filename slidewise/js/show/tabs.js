/* js/show/tabs.js — OWNER: T agent. Transitions, Animations and Slide Show ribbon tabs. */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;

  var icons = {
    't-preview': '<path d="M7 4l13 8-13 8z"/>',
    't-options': '<circle cx="12" cy="12" r="8"/><path d="M8 12h8M13 9l3 3-3 3"/>',
    't-sound': '<path d="M4 10v4h4l5 4V6l-5 4zM16 9q3 3 0 6M18 7q5 5 0 10"/>',
    't-all': '<rect x="3" y="7" width="13" height="9"/><path d="M7 4h14v10"/>',
    't-add': '<path d="M10 3l2 6h6l-5 4 2 7-5-4-5 4 2-7-5-4h6z"/><path d="M19 15v7M15.5 18.5h7"/>',
    't-pane': '<rect x="3" y="4" width="18" height="16"/><path d="M14 4v16M16 8h3M16 12h3"/>',
    't-trigger': '<path d="M13 2L5 14h6l-1 8 9-13h-6z"/>',
    't-painter': '<path d="M5 4h12v5H5zM17 6h3v6h-8v3M11 15h3v6h-3z"/>',
    't-start': '<rect x="3" y="4" width="18" height="13"/><path d="M10 7l6 3.5-6 3.5zM12 17v4M8 21h8"/>',
    't-current': '<rect x="3" y="4" width="18" height="13"/><path d="M9 7l5 3.5L9 14zM16 7v7M12 17v4M8 21h8"/>',
    't-custom': '<rect x="3" y="7" width="13" height="10"/><path d="M7 4h14v10M8 10l4 2-4 2z"/>',
    't-setup': '<rect x="3" y="4" width="18" height="13"/><circle cx="12" cy="10.5" r="3"/><path d="M12 5.5v2M12 13.5v2M7 10.5h2M15 10.5h2M8 21h8"/>',
    't-hide': '<rect x="3" y="5" width="18" height="14"/><path d="M4 20L20 4"/>',
    't-rehearse': '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
    't-clear': '<circle cx="11" cy="12" r="7"/><path d="M11 8v4l2 2M16 16l6 6M22 16l-6 6"/>',
    't-presenter': '<rect x="2" y="4" width="20" height="14"/><path d="M14 4v14M16 8h4M16 11h4M16 14h3M6 22h12"/>',
    't-up': '<path d="M12 20V5M6 11l6-6 6 6"/>', 't-down': '<path d="M12 4v15M6 13l6 6 6-6"/>'
  };

  function slide() { return SW.store.currentSlide(); }
  function trans() { return SW.transitions.current(); }
  function anim() { return SW.anim.current(); }
  function settings() { var d = SW.store.deck(); return d && d.showSettings || {}; }
  function glyph(cat, symbol) { return '<span class="sw-show-effect-glyph" data-cat="' + cat + '">' + symbol + '</span><span class="sw-show-effect-name">'; }

  var transGlyph = { none: '⃠', morph: '◇', fade: '▒', push: '⇧', wipe: '▶', split: '⇔', reveal: '◧', randomBar: '▥', shape: '◯', uncover: '◰', cover: '◳', dissolve: '░', zoom: '⊕' };
  function transitionItems() {
    var cur = trans().type;
    return SW.transitions.list.map(function (t) {
      return { id: t.id, label: t.label, html: glyph('transition', transGlyph[t.id] || '▣') + U.esc(t.label) + '</span>', cmd: 'trans.select', args: t.id, active: t.id === cur };
    });
  }
  var animGlyph = { entrance: '★', emphasis: '✶', exit: '✦', path: '⤳' };
  var catName = { entrance: 'Entrance', emphasis: 'Emphasis', exit: 'Exit', path: 'Motion Paths' };
  var common = {
    entrance: ['appear', 'fade', 'fly', 'float', 'split', 'wipe', 'shape', 'wheel', 'randomBars', 'growTurn', 'zoom', 'swivel', 'bounce'],
    emphasis: ['pulse', 'colorPulse', 'teeter', 'spin', 'grow', 'desaturate', 'darken', 'lighten', 'transparency', 'objectColor'],
    exit: ['disappear', 'fade', 'fly', 'float', 'split', 'wipe', 'shape', 'zoom'],
    path: ['line', 'arc', 'turn', 'custom']
  };
  function effectItem(e, add) {
    var cur = anim();
    return { id: e.cat + ':' + e.id, label: e.label, html: glyph(e.cat, animGlyph[e.cat]) + U.esc(e.label) + '</span>',
      cmd: e.id === 'custom' ? 'anim.customPath' : add ? 'anim.add' : 'anim.select', args: { effect: e.id, cat: e.cat, add: !!add },
      active: !add && !!cur && cur.effect === e.id && cur.cat === e.cat };
  }
  function animationItems() {
    var list = [{ id: 'none', label: 'None', html: glyph('transition', '⃠') + 'None</span>', cmd: 'anim.select', args: { effect: 'none' } }];
    Object.keys(common).forEach(function (cat) {
      common[cat].forEach(function (id) { var e = SW.anim.get(id, cat); if (e) list.push(effectItem(e)); });
    });
    return list;
  }
  function effectMenu(add) {
    return Object.keys(catName).map(function (cat) {
      return { label: catName[cat], submenu: SW.anim.effects.filter(function (e) { return e.cat === cat; }).map(function (e) {
        var item = effectItem(e, add);
        return { label: e.label, cmd: item.cmd, args: item.args };
      }) };
    });
  }

  function transitionOptions() {
    var t = trans(), item = SW.transitions.get(t.type);
    if (!item.options.length) return [{ label: 'No options for this transition', disabled: true }];
    return item.options.map(function (o) { return { label: o[1], cmd: 'trans.direction', args: o[0], checked: t.dir === o[0] }; });
  }
  function animationOptions() {
    var a = anim();
    if (!a) return [{ label: 'Select an animated object', disabled: true }];
    var out = [], dirs = null;
    if (a.cat === 'path') dirs = [['down', 'Down'], ['left', 'Left'], ['right', 'Right'], ['up', 'Up']];
    else if (a.cat !== 'emphasis' && ['fly', 'float', 'crawl', 'peek', 'bounce', 'wipe', 'split', 'blinds', 'strips', 'randomBars'].includes(a.effect)) {
      dirs = [['bottom', 'From Bottom'], ['left', 'From Left'], ['right', 'From Right'], ['top', 'From Top']];
    }
    if (dirs) {
      out.push({ header: 'Direction' });
      dirs.forEach(function (d) { out.push({ label: d[1], cmd: 'anim.direction', args: d[0], checked: (a.dir || dirs[0][0]) === d[0] }); });
    }
    if (a.cat === 'emphasis' && (a.effect === 'grow' || a.effect === 'pulse')) {
      out.push({ header: 'Amount' });
      [[.5, 'Smaller'], [1.25, 'Larger'], [1.5, 'Huge'], [4, 'Gigantic']].forEach(function (v) { out.push({ label: v[1], cmd: 'anim.option', args: { amount: v[0] } }); });
    }
    if (a.effect === 'spin') {
      out.push({ header: 'Spin' });
      [[90, 'Quarter Spin'], [180, 'Half Spin'], [360, 'Full Spin'], [720, 'Two Spins'], [-360, 'Counterclockwise']].forEach(function (v) { out.push({ label: v[1], cmd: 'anim.option', args: { angle: v[0] } }); });
    }
    if (/color/i.test(a.effect)) {
      out.push({ header: 'Color' });
      [['#c00000', 'Red'], ['#ed7d31', 'Orange'], ['#ffc000', 'Gold'], ['#00b050', 'Green'], ['#0070c0', 'Blue'], ['#7030a0', 'Purple']].forEach(function (v) { out.push({ label: v[1], cmd: 'anim.option', args: { color: v[0] } }); });
    }
    var hit = SW.store.find(a.target);
    if (hit && hit.el.text && (hit.el.text.paras || []).length > 1) {
      out.push({ header: 'Sequence' }, { label: 'As One Object', cmd: 'anim.textBuild', args: 'object' }, { label: 'All at Once', cmd: 'anim.textBuild', args: 'all' },
        { label: 'By Paragraph', cmd: 'anim.textBuild', args: 'paragraph' });
    }
    return out.length ? out : [{ label: 'No options for this effect', disabled: true }];
  }
  function triggerMenu() {
    var a = anim(), s = slide();
    if (!a || !s) return [{ label: 'Select an animated object', disabled: true }];
    var cur = a.opts && a.opts.clickTarget;
    return [{ label: 'In Click Sequence', cmd: 'anim.trigger', args: null, checked: !cur }, { header: 'On Click of' }].concat(s.elements.map(function (el) {
      return { label: el.name || el.type, cmd: 'anim.trigger', args: el.id, checked: cur === el.id };
    }));
  }
  function customShowMenu() {
    var shows = SW.store.deck().customShows || [];
    return shows.map(function (s) { return { label: s.name, cmd: 'customshow.start', args: s.id }; })
      .concat(shows.length ? [{ separator: true }] : [], [{ label: 'Custom Shows…', cmd: 'customshow.manage' }]);
  }
  function soundOptions() {
    return [{ v: '', l: '[No Sound]' }, { v: 'stop', l: '[Stop Previous Sound]' }].concat(SW.transitions.sounds.map(function (n) { return { v: n, l: n }; }), [{ v: 'custom', l: 'Other Sound…' }]);
  }

  SW.onReady(function () {
    Object.keys(icons).forEach(function (name) { SW.icons.register('show-' + name, icons[name]); });
    var R = SW.ribbon;
    function group(tab, id, label, order, controls) { R.addGroup(tab, { id: id, label: label, order: order, controls: controls }); }
    function btn(label, cmd, icon, extra) { return Object.assign({ type: 'button', label: label, cmd: cmd, icon: 'show-' + icon, size: 'large' }, extra); }

    group('transitions', 'trans-preview', 'Preview', 10, [btn('Preview', 'trans.preview', 't-preview')]);
    group('transitions', 'trans-gallery', 'Transition to This Slide', 20, [
      { type: 'gallery', id: 'trans-effects', title: 'Transitions', items: transitionItems, columns: 7, rows: 1, itemW: 66, itemH: 60, menuColumns: 5 },
      { type: 'menu', label: 'Effect Options', icon: 'show-t-options', size: 'large', menu: transitionOptions }
    ]);
    group('transitions', 'trans-timing', 'Timing', 30, [
      { type: 'col', controls: [
        { type: 'select', id: 'trans-sound', label: 'Sound', tooltip: 'Sound', options: soundOptions, editable: false, width: 150,
          get: function () { var s = trans().sound || ''; return /^(m:|data:|blob:)/.test(s) ? 'custom' : s; }, cmd: 'trans.sound' },
        { type: 'number', id: 'trans-duration', label: 'Duration', get: function () { return trans().dur; }, cmd: 'trans.duration', min: .01, max: 59, step: .25, unit: 's' },
        { type: 'button', label: 'Apply To All', cmd: 'trans.applyAll', icon: 'show-t-all', size: 'small' }
      ] },
      { type: 'col', controls: [
        { type: 'check', label: 'On Mouse Click', cmd: 'trans.advanceClick', get: function () { return trans().onClick !== false; } },
        { type: 'check', label: 'Advance After', cmd: 'trans.advanceAfter', get: function () { return trans().after != null; } },
        { type: 'number', id: 'trans-after', label: 'After', get: function () { return trans().after || 0; }, cmd: 'trans.afterTime', min: 0, max: 86400, step: 1, unit: 's' }
      ] }
    ]);

    group('animations', 'anim-preview', 'Preview', 10, [
      { type: 'split', label: 'Preview', cmd: 'anim.preview', icon: 'show-t-preview', size: 'large', menu: [{ label: 'Preview', cmd: 'anim.preview' }, { label: 'AutoPreview', cmd: 'anim.autoPreview', toggle: true }] }
    ]);
    group('animations', 'anim-gallery', 'Animation', 20, [
      { type: 'gallery', id: 'anim-effects', title: 'Animation', items: animationItems, columns: 6, rows: 1, itemW: 66, itemH: 60, menuColumns: 7, more: function () { return effectMenu(false); } },
      { type: 'menu', label: 'Effect Options', icon: 'show-t-options', size: 'large', menu: animationOptions }
    ]);
    group('animations', 'anim-advanced', 'Advanced Animation', 30, [
      { type: 'menu', label: 'Add Animation', icon: 'show-t-add', size: 'large', menu: function () { return effectMenu(true); } },
      btn('Animation Pane', 'anim.pane', 't-pane', { size: 'small', toggle: true }),
      { type: 'menu', label: 'Trigger', icon: 'show-t-trigger', size: 'small', menu: triggerMenu },
      btn('Animation Painter', 'anim.painter', 't-painter', { size: 'small' }),
      btn('Paste Animation', 'anim.painterPaste', 't-painter', { size: 'small' })
    ]);
    group('animations', 'anim-timing', 'Timing', 40, [
      { type: 'col', controls: [
        { type: 'select', id: 'anim-start', label: 'Start', tooltip: 'Start', editable: false, width: 130, options: [{ v: 'click', l: 'On Click' }, { v: 'with', l: 'With Previous' }, { v: 'after', l: 'After Previous' }],
          get: function () { var a = anim(); return a ? a.trigger || 'click' : ''; }, cmd: 'anim.start', disabled: function () { return !anim(); } },
        { type: 'number', id: 'anim-duration', label: 'Duration', get: function () { var a = anim(); return a ? a.dur : null; }, cmd: 'anim.duration', min: .01, max: 59, step: .25, unit: 's', disabled: function () { return !anim(); } },
        { type: 'number', id: 'anim-delay', label: 'Delay', get: function () { var a = anim(); return a ? a.delay || 0 : null; }, cmd: 'anim.delay', min: 0, max: 3600, step: .25, unit: 's', disabled: function () { return !anim(); } }
      ] },
      btn('Move Earlier', 'anim.moveEarlier', 't-up', { size: 'small' }),
      btn('Move Later', 'anim.moveLater', 't-down', { size: 'small' }),
      btn('Remove', 'anim.remove', 't-clear', { size: 'small' })
    ]);

    group('slideshow', 'show-start', 'Start Slide Show', 10, [
      btn('From Beginning', 'show.start', 't-start'), btn('From Current Slide', 'show.startCurrent', 't-current'),
      { type: 'menu', label: 'Custom Slide Show', icon: 'show-t-custom', size: 'large', menu: customShowMenu }
    ]);
    group('slideshow', 'show-setup', 'Set Up', 20, [
      btn('Set Up Slide Show', 'show.setup', 't-setup'),
      btn('Hide Slide', 'show.hide', 't-hide', { toggle: true }),
      btn('Rehearse Timings', 'show.rehearse', 't-rehearse'),
      btn('Clear Timings', 'show.clearTimings', 't-clear'),
      { type: 'col', controls: [
        { type: 'check', label: 'Use Timings', cmd: 'show.useTimings', get: function () { return settings().useTimings !== false && settings().advance !== 'manual'; } },
        { type: 'check', label: 'Show Media Controls', cmd: 'show.mediaControls', get: function () { return settings().mediaControls !== false; } },
        { type: 'check', label: 'Use Presenter View', cmd: 'show.usePresenter', get: function () { return !!settings().presenter; } }
      ] }
    ]);
    group('slideshow', 'show-monitors', 'Presenter', 30, [btn('Presenter View', 'show.presenter', 't-presenter')]);
    R.refresh();
  }, 70);
})();
