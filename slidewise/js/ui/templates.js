/* js/ui/templates.js — OWNER: D agent. Starter presentations.
   Public: SW.templates.list() -> [{id, name, category, description, themeId, create()->Deck, preview(width)->Node}]
           SW.templates.create(id) -> Deck, SW.templates.use(id) (loads it, asking first when there are unsaved changes) */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util, el = U.el, M = SW.model;

  /* slide spec: [layoutType, title, bodies..., {notes}] ; a body is an array of lines, leading '>' = indent */
  var DECKS = [
    { id: 'blank', name: 'Blank Presentation', category: 'Basic', description: 'A single title slide', themeId: 'office', slides: [['title']] },
    { id: 'pitch', name: 'Pitch Deck', category: 'Business', description: 'Problem, solution, market, traction and ask', themeId: 'ion', slides: [
      ['title', 'Company Name', ['One line that says what you do']],
      ['obj', 'The Problem', ['Who has this problem', 'What it costs them today', 'Why current options fall short']],
      ['obj', 'Our Solution', ['What the product does', 'Why it is ten times better', '>Faster to set up', '>Cheaper to run']],
      ['twoTxTwoObj', 'Market', ['Today'], ['Size of the segment you serve now', 'How you reach it'], ['Next'], ['Adjacent segments', 'Why you can win them']],
      ['obj', 'Traction', ['Customers and revenue', 'Growth rate', 'Notable wins']],
      ['obj', 'Team', ['Founder: relevant experience', 'Engineering lead: relevant experience', 'Advisors']],
      ['secHead', 'The Ask', ['Amount raising and what it will fund']]] },
    { id: 'status', name: 'Project Status Report', category: 'Business', description: 'Summary, milestones, risks and next steps', themeId: 'retrospect', slides: [
      ['title', 'Project Status Report', ['Project name  ·  Reporting period']],
      ['obj', 'Summary', ['Overall status: on track', 'Key accomplishment this period', 'Biggest open question']],
      ['twoObj', 'Progress', ['Completed', '>First deliverable', '>Second deliverable'], ['In progress', '>Third deliverable', '>Fourth deliverable']],
      ['obj', 'Risks and Issues', ['Risk, owner and mitigation', 'Issue, owner and due date']],
      ['obj', 'Next Steps', ['Action, owner, date', 'Decision needed from the audience']]] },
    { id: 'lesson', name: 'Lesson Plan', category: 'Education', description: 'Objectives, lesson, activity and review', themeId: 'wood-type', slides: [
      ['title', 'Lesson Title', ['Course  ·  Instructor']],
      ['obj', 'Learning Objectives', ['Explain the main idea', 'Apply it to an example', 'Compare it with what you already know']],
      ['secHead', 'Today’s Topic', ['Background and key terms']],
      ['obj', 'Key Concepts', ['Concept one', '>Supporting detail', 'Concept two', '>Supporting detail']],
      ['obj', 'Activity', ['Work in pairs for ten minutes', 'Share one finding with the class']],
      ['obj', 'Review', ['What did we learn?', 'Homework']]] },
    { id: 'review', name: 'Quarterly Review', category: 'Business', description: 'Results against goals and the plan ahead', themeId: 'integral', slides: [
      ['title', 'Quarterly Business Review', ['Team name  ·  Quarter and year']],
      ['obj', 'Agenda', ['Results', 'What worked', 'What did not', 'Plan for next quarter']],
      ['twoTxTwoObj', 'Retrospective', ['What worked'], ['First win', 'Second win'], ['What did not'], ['First lesson', 'Second lesson']],
      ['obj', 'Goals for Next Quarter', ['Goal and how it will be measured', 'Goal and how it will be measured']],
      ['secHead', 'Questions?', ['Thank you']]] },
    { id: 'portfolio', name: 'Portfolio', category: 'Creative', description: 'Introduce yourself and show selected work', themeId: 'droplet', slides: [
      ['title', 'Your Name', ['Selected work']],
      ['obj', 'About Me', ['What you do', 'What you care about', 'Where to reach you']],
      ['picTx', 'Project One', null, ['The brief, your role and the result']],
      ['picTx', 'Project Two', null, ['The brief, your role and the result']]] }
  ];

  function build(t) {
    var deck = M.newDeck({ empty: true });
    deck.masters = [SW.design.buildMaster(t.themeId, deck.size)];
    deck.meta.title = t.id === 'blank' ? 'Presentation1' : t.name;
    t.slides.forEach(function (spec) {
      var layout = deck.masters[0].layouts.filter(function (l) { return l.type === spec[0]; })[0] || deck.masters[0].layouts[0];
      var s = M.newSlide(deck, layout.id);
      var title = s.elements.filter(function (e) { return /^(title|ctrTitle)$/.test(e.placeholder.type); })[0];
      if (title && spec[1]) title.text = M.textBodyFromString(spec[1]);
      var rest = s.elements.filter(function (e) { return e !== title; }).sort(function (a, b) { return a.placeholder.idx - b.placeholder.idx; });
      spec.slice(2).forEach(function (lines, i) {
        if (!lines || !rest[i]) return;
        rest[i].text = { paras: lines.map(function (l) { var lvl = /^>*/.exec(l)[0].length; return { lvl: lvl, runs: [{ t: l.slice(lvl) }] }; }) };
      });
      deck.slides.push(s);
    });
    return deck;
  }
  function preview(t, width) {
    var w = width || 200;
    var frame = el('div', { class: 'sw-tpl-preview', style: { width: w + 'px', height: Math.round(w * 9 / 16) + 'px', overflow: 'hidden', position: 'relative' } });
    try {
      if (SW.render && SW.render.slide) {
        var d = build(t), n = SW.render.slide(d, d.slides[0], { mode: 'thumb' });
        n.style.position = 'absolute'; n.style.transformOrigin = '0 0'; n.style.transform = 'scale(' + (w / d.size.w) + ')';
        frame.appendChild(n);
      } else frame.innerHTML = SW.design.themeSwatch(t.themeId, 0, w);
    } catch (e) { console.error('[template preview]', e); }
    return frame;
  }
  function list() {
    var themed = SW.design.themeDefs.filter(function (d) { return d.id !== 'office'; }).map(function (d) {
      return { id: 'theme-' + d.id, name: d.name, category: 'Themes', description: 'Blank presentation with the ' + d.name + ' theme', themeId: d.id, slides: [['title']] };
    });
    return DECKS.concat(themed).map(function (t) {
      return { id: t.id, name: t.name, category: t.category, description: t.description, themeId: t.themeId, create: function () { return build(t); }, preview: function (w) { return preview(t, w); } };
    });
  }
  function create(id) { var t = list().filter(function (x) { return x.id === id; })[0] || list()[0]; return t.create(); }
  function use(id) {
    function go() { var d = create(id); SW.store.load(d, { fileName: d.meta.title }); if (SW.views) SW.views.set('normal'); }
    if (SW.store.state.dirty && SW.ui && SW.ui.confirm) SW.ui.confirm('You have unsaved changes. Replace the current presentation?', { title: 'New from Template', okLabel: 'Replace' }).then(function (ok) { if (ok) go(); });
    else go();
  }
  SW.templates = { list: list, create: create, use: use };
  SW.onReady(function () {
    SW.cmd.register('template.new', { label: 'New from Template', run: function (id) { use(typeof id === 'string' ? id : id && id.id); } });
  }, 70);
})();
