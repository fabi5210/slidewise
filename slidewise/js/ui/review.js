/* js/ui/review.js — OWNER: P agent. Review tab: spelling (common misspellings + repeated words; the browser underlines the rest
   while typing), accessibility checker, alt text, comment controls.
   Public: SW.spell.check() -> [issue], SW.spell.fix(issue, word), SW.a11y.check() -> [{level, title, detail, slideId, elId, fix}] */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el;
  function st() { return SW.store.state; }
  function deck() { return st().deck; }

  var PAIRS = ('teh:the adn:and hte:the thier:their recieve:receive recieved:received seperate:separate seperately:separately definately:definitely occured:occurred occurence:occurrence untill:until wich:which becuase:because beacuse:because ' +
    'acheive:achieve accross:across agressive:aggressive apparantly:apparently arguement:argument assesment:assessment begining:beginning beleive:believe calender:calendar catagory:category collegue:colleague comming:coming commitee:committee ' +
    'completly:completely concious:conscious curiousity:curiosity dissapoint:disappoint embarass:embarrass enviroment:environment existance:existence experiance:experience familar:familiar finaly:finally foriegn:foreign fourty:forty foward:forward ' +
    'freind:friend goverment:government gaurd:guard happend:happened harrass:harass immediatly:immediately independant:independent interupt:interrupt knowlege:knowledge liason:liaison libary:library maintainance:maintenance millenium:millennium ' +
    'neccessary:necessary necesary:necessary noticable:noticeable occassion:occasion oppurtunity:opportunity paralell:parallel persistant:persistent posession:possession prefered:preferred presense:presence priviledge:privilege probaly:probably ' +
    'proffesional:professional publically:publicly realy:really reccomend:recommend recomend:recommend refered:referred relevent:relevant religous:religious remeber:remember resistence:resistance responsability:responsibility rythm:rhythm ' +
    'scedule:schedule sieze:seize succesful:successful successfull:successful suprise:surprise tommorow:tomorrow tommorrow:tomorrow truely:truly unfortunatly:unfortunately wierd:weird writting:writing acomplish:accomplish adress:address ' +
    'analisys:analysis anual:annual apear:appear busines:business buisness:business charachter:character comparision:comparison consistant:consistent critisism:criticism decison:decision develope:develop diffrent:different excellant:excellent ' +
    'exercize:exercise febuary:February garantee:guarantee heirarchy:hierarchy improvment:improvement managment:management marketting:marketing performence:performance presentaion:presentation presantation:presentation proccess:process ' +
    'quater:quarter reciept:receipt stratagy:strategy sucess:success sumary:summary summery:summary targetted:targeted technicaly:technically usualy:usually visable:visible wether:whether alot:a lot dont:don\'t doesnt:doesn\'t cant:can\'t wont:won\'t isnt:isn\'t').split(' ');
  var MISS = {};
  PAIRS.forEach(function (p, i) { var k = p.split(':'); if (k.length === 2) MISS[k[0]] = k[1] + (k[1] === 'a' && PAIRS[i + 1] === 'lot' ? ' lot' : ''); });

  /* every text body on the slides (incl. groups, table cells, notes) -> fn(textBody, slide, el|null) */
  function eachBody(d, fn) {
    d.slides.forEach(function (s) {
      SW.model.walk(s.elements || [], function (e) {
        if (e.text) fn(e.text, s, e);
        if (e.table) e.table.rows.forEach(function (r) { r.cells.forEach(function (c) { if (c.text) fn(c.text, s, e); }); });
      });
      if (s.notes) fn(s.notes, s, null);
    });
  }
  var ignored = {};
  function custom() { return (SW.settings && SW.settings.get('spellWords', [])) || []; }
  function match(a, b) { if (a.charAt(0) === a.charAt(0).toUpperCase()) b = b.charAt(0).toUpperCase() + b.slice(1); return b; }
  function check() {
    var out = [], words = custom();
    eachBody(deck(), function (tb, s, e) {
      var text = SW.model.textOf(tb), re = /[A-Za-z']+/g, m, prev = null, prevEnd = 0;
      while ((m = re.exec(text))) {
        var w = m[0], k = w.toLowerCase();
        if (ignored[k] || words.indexOf(k) >= 0) { prev = null; continue; }
        if (MISS[k]) out.push({ word: w, suggestion: match(w, MISS[k]), kind: 'spelling', slideId: s.id, elId: e ? e.id : null, context: text.slice(Math.max(0, m.index - 30), m.index + w.length + 30) });
        else if (prev === k && /^[ \t]+$/.test(text.slice(prevEnd, m.index)) && k.length > 1) out.push({ word: w + ' ' + w, suggestion: w, kind: 'repeat', slideId: s.id, elId: e ? e.id : null, context: text.slice(Math.max(0, m.index - 30), m.index + w.length + 30) });
        prev = k; prevEnd = m.index + w.length;
      }
    });
    return out;
  }
  /* replace within runs; all=true replaces every occurrence in the deck, else the first one on the issue's slide */
  function fix(issue, word, all) {
    SW.store.mutate('Correct Spelling', function (d) {
      var done = false, esc = issue.word.split(' ')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var pat = issue.kind === 'repeat' ? '\\b' + esc + '[ \\t]+' + esc + '\\b' : '\\b' + esc + '\\b';
      eachBody(d, function (tb, s, e) {
        if (!all && (done || s.id !== issue.slideId || (e ? e.id : null) !== issue.elId)) return;
        tb.paras.forEach(function (p) {
          (p.runs || []).forEach(function (r) {
            if (!r.t || (!all && done)) return;
            var re = new RegExp(pat, all ? 'gi' : 'i');
            if (re.test(r.t)) { re.lastIndex = 0; r.t = r.t.replace(re, function (x) { return match(x, word); }); done = true; }
          });
        });
      });
    });
  }

  /* ---------------- accessibility ---------------- */
  var VISUAL = { image: 1, chart: 1, smartart: 1, video: 1, table: 1, icon: 1, group: 1 };
  function contrast(a, b) { var x = SW.color.luminance(a), y = SW.color.luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function a11yCheck() {
    var d = deck(), out = [], titles = {};
    if (!d) return out;
    d.slides.forEach(function (s, i) {
      var n = 'Slide ' + (i + 1), title = SW.model.slideTitle(s), theme = SW.model.themeOf(d, s);
      if (!title) out.push({ level: 'Error', title: 'Missing slide title', detail: n, slideId: s.id, elId: null });
      else if (titles[title.toLowerCase()]) out.push({ level: 'Warning', title: 'Duplicate slide title', detail: n + ': "' + title + '"', slideId: s.id, elId: null });
      titles[title.toLowerCase()] = 1;
      SW.model.walk(s.elements || [], function (e) {
        if (VISUAL[e.type] && e.type !== 'group' && !e.alt && !e.decorative) out.push({ level: 'Error', title: 'Missing alternative text', detail: n + ': ' + (e.name || e.type), slideId: s.id, elId: e.id, fix: 'alt' });
        if (e.table && e.table.flags && !e.table.flags.firstRow) out.push({ level: 'Error', title: 'Table has no header row', detail: n + ': ' + (e.name || 'Table'), slideId: s.id, elId: e.id, fix: 'header' });
        if (e.text) {
          var bg = e.fill && e.fill.type === 'solid' ? e.fill.color : null;
          var lay = SW.model.layoutOfSlide(d, s), mas = SW.model.masterOfSlide(d, s), f = s.background || (lay && lay.background) || mas.background;
          if (!bg && (e.fill == null || e.fill.type === 'none') && f && f.type === 'solid') bg = f.color;
          if (bg && SW.color.alpha(bg, theme) > 0.9) {
            var low = e.text.paras.some(function (p) { return (p.runs || []).some(function (r) { var c = r.color || p.color; return r.t && r.t.trim() && c && contrast(SW.color.hex(c, theme), SW.color.hex(bg, theme)) < 3; }); });
            if (low) out.push({ level: 'Warning', title: 'Hard-to-read text contrast', detail: n + ': ' + (e.name || 'Text'), slideId: s.id, elId: e.id });
          }
        }
        if (e.type === 'video') out.push({ level: 'Tip', title: 'Check video for captions', detail: n + ': ' + (e.name || 'Video'), slideId: s.id, elId: e.id });
      });
    });
    return out;
  }

  function goTo(issue) {
    if (st().view !== 'normal') SW.views.set('normal');
    SW.store.setCurrentSlide(issue.slideId);
    if (issue.elId && SW.model.findElement(deck(), issue.elId)) SW.store.select([issue.elId]);
  }
  function altDialog(id) {
    var h = SW.store.find(id || st().selection[0]); if (!h) return;
    var eid = h.el.id;
    var ta = el('textarea', { class: 'sw-input sw-alt-text', rows: '4', 'aria-label': 'Alt text', placeholder: 'Describe this object for someone who cannot see it' });
    ta.value = h.el.alt || '';
    var dec = el('input', { type: 'checkbox' }); dec.checked = !!h.el.decorative;
    SW.ui.dialog({ title: 'Alt Text', width: 420, body: el('div', {}, [ta, el('label', { class: 'sw-alt-dec' }, [dec, ' Mark as decorative'])]), buttons: [
      { label: 'OK', primary: true, onClick: function () { SW.store.mutate('Edit Alt Text', function (d) { var f = SW.model.findElement(d, eid); if (!f) return; f.el.alt = dec.checked ? '' : ta.value.trim(); if (dec.checked) f.el.decorative = true; else delete f.el.decorative; }); } },
      { label: 'Cancel', cancel: true }] });
  }

  function paneWith(draw) {
    return function (box) {
      var redraw = U.debounce(function () { draw(box); }, 120);
      draw(box);
      var off = SW.bus.on('deck:change', redraw);
      return off;
    };
  }
  function btn(label, fn, primary) { return el('button', { class: 'sw-btn' + (primary ? ' primary' : ''), type: 'button', text: label, onclick: fn }); }
  function drawSpell(box) {
    box.textContent = ''; box.classList.add('sw-review-pane');
    var list = check();
    if (!list.length) { box.appendChild(el('div', { class: 'sw-pane-empty', text: 'Spelling check complete. No common misspellings or repeated words found.' })); return; }
    var it = list[0];
    var inp = el('input', { class: 'sw-input', type: 'text', 'aria-label': 'Replacement' }); inp.value = it.suggestion;
    box.appendChild(el('div', { class: 'sw-review-count', text: list.length + ' item(s) to review' }));
    box.appendChild(el('h4', { text: it.kind === 'repeat' ? 'Repeated word' : 'Not in dictionary' }));
    box.appendChild(el('div', { class: 'sw-review-context' }, ['…' + it.context + '…']));
    box.appendChild(el('div', { class: 'sw-review-word', text: it.word }));
    box.appendChild(inp);
    var key = it.word.toLowerCase().split(' ')[0];
    box.appendChild(el('div', { class: 'sw-review-btns' }, [
      btn('Change', function () { goTo(it); fix(it, inp.value, false); }, true),
      btn('Change All', function () { fix(it, inp.value, true); }),
      btn('Ignore All', function () { ignored[key] = 1; drawSpell(box); }),
      btn('Add to Dictionary', function () { SW.settings.set('spellWords', custom().concat([key])); drawSpell(box); }),
      btn('Show on Slide', function () { goTo(it); })]));
  }
  function drawA11y(box) {
    box.textContent = ''; box.classList.add('sw-review-pane');
    var list = a11yCheck();
    if (!list.length) { box.appendChild(el('div', { class: 'sw-pane-empty', text: 'No accessibility issues found. People with disabilities should not have difficulty reading this presentation.' })); return; }
    ['Error', 'Warning', 'Tip'].forEach(function (level) {
      var items = list.filter(function (x) { return x.level === level; }); if (!items.length) return;
      box.appendChild(el('h4', { text: level + 's (' + items.length + ')' }));
      items.forEach(function (x) {
        var row = el('div', { class: 'sw-a11y-item ' + level.toLowerCase() }, [el('button', { class: 'sw-a11y-main', type: 'button', onclick: function () { goTo(x); } }, [el('b', { text: x.title }), el('span', { text: x.detail })])]);
        if (x.fix === 'alt') row.appendChild(btn('Add alt text', function () { goTo(x); altDialog(x.elId); }));
        if (x.fix === 'header') row.appendChild(btn('Add header', function () { SW.store.mutate('Add Header Row', function (d) { var f = SW.model.findElement(d, x.elId); if (f) f.el.table.flags.firstRow = true; }); }));
        box.appendChild(row);
      });
    });
  }

  SW.spell = { check: check, fix: fix };
  SW.a11y = { check: a11yCheck, altText: altDialog };

  SW.onReady(function () {
    if (SW.ui && SW.ui.pane) {
      SW.ui.pane.register({ id: 'spelling', title: 'Spelling', render: paneWith(drawSpell) });
      SW.ui.pane.register({ id: 'accessibility', title: 'Accessibility', render: paneWith(drawA11y) });
    }
    SW.cmd.register('spell.check', { label: 'Spelling', icon: 'p-spell', shortcut: 'F7', global: true, run: function () { SW.ui.pane.show('spelling', { rerender: true }); } });
    SW.cmd.register('a11y.check', { label: 'Check Accessibility', icon: 'p-a11y', run: function () { SW.ui.pane.show('accessibility', { rerender: true }); } });
    SW.cmd.register('a11y.altText', { label: 'Alt Text', icon: 'p-alt', isEnabled: function () { return st().selection.length === 1; }, run: function () { altDialog(); } });
    if (!SW.ribbon) return;
    SW.ribbon.addGroup('review', { id: 'proofing', label: 'Proofing', order: 10, controls: [{ type: 'button', id: 'p-spell', label: 'Spelling', icon: 'p-spell', size: 'large', cmd: 'spell.check' }] });
    SW.ribbon.addGroup('review', { id: 'accessibility', label: 'Accessibility', order: 20, controls: [
      { type: 'button', id: 'p-a11y', label: 'Check Accessibility', icon: 'p-a11y', size: 'large', cmd: 'a11y.check' },
      { type: 'button', id: 'p-alt', label: 'Alt Text', icon: 'p-alt', size: 'large', cmd: 'a11y.altText' }] });
    SW.ribbon.addGroup('review', { id: 'comments', label: 'Comments', order: 30, controls: [
      { type: 'button', id: 'p-cm-new', label: 'New Comment', icon: 'p-comment', size: 'large', cmd: 'comment.new' },
      { type: 'split', id: 'p-cm-del', label: 'Delete', icon: 'delete', size: 'large', cmd: 'comment.delete', menu: [{ label: 'Delete', cmd: 'comment.delete' }, { label: 'Delete All Comments on This Slide', cmd: 'comment.deleteSlide' }, { label: 'Delete All Comments in This Presentation', cmd: 'comment.deleteAll' }] },
      { type: 'button', id: 'p-cm-prev', label: 'Previous', icon: 'p-prev', size: 'large', cmd: 'comment.prev' },
      { type: 'button', id: 'p-cm-next', label: 'Next', icon: 'p-next', size: 'large', cmd: 'comment.next' },
      { type: 'button', id: 'p-cm-show', label: 'Show Comments', icon: 'p-comment', size: 'large', cmd: 'comment.pane', toggle: true }] });
    SW.ribbon.addGroup('insert', { id: 'insert-comments', label: 'Comments', order: 80, controls: [{ type: 'button', id: 'p-cm-ins', label: 'Comment', icon: 'p-comment', size: 'large', cmd: 'comment.new' }] });
  }, 75);

  if (SW.icons) {
    SW.icons.register('p-spell', '<path d="M4 13L8 4l4 9M5.500 10h5M12 17l3 3 6-7"/>');
    SW.icons.register('p-a11y', '<circle cx="12" cy="5" r="2"/><path d="M5 9h14M12 9v6l-4 6M12 15l4 6"/>');
    SW.icons.register('p-alt', '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M6 15l3-7 3 7M7 12.500h4M15 9h4M17 9v6"/>');
  }
})();
