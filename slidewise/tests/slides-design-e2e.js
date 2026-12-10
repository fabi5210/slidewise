// Slide management + design end-to-end:  node tests/slides-design-e2e.js [screenshot-dir]
const path = require('path');
const { open } = require(path.resolve(__dirname, '../../tools/harness.js'));
const OUT = process.argv[2];
(async () => {
  const h = await open({ width: 1500, height: 900 });
  const p = h.page;
  let fail = 0;
  const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const ev = f => p.evaluate(f);
  const frame = () => p.waitForTimeout(150);
  const shot = async n => { if (OUT) { await p.waitForTimeout(300); await h.shot(path.join(OUT, n + '.png')); } };

  await ev(() => SW.templates.use('pitch')); await frame();
  ok(await ev(() => SW.store.state.deck.slides.length === 7), 'template loads 7 slides');
  ok(await p.locator('.sw-thumb').count() === 7, 'thumbnail panel lists 7');
  await shot('normal');

  await ev(() => SW.cmd.run('slide.new')); await ev(() => SW.cmd.run('slide.duplicate'));
  ok(await ev(() => SW.store.state.deck.slides.length === 9), 'new + duplicate');
  await ev(() => SW.cmd.run('slide.delete')); await ev(() => SW.store.undo()); await ev(() => SW.store.redo());
  ok(await ev(() => SW.store.state.deck.slides.length === 8), 'delete + undo/redo');
  await ev(() => SW.cmd.run('slide.hide'));
  ok(await ev(() => SW.store.currentSlide().hidden), 'hide slide');

  // drag reorder: first thumbnail below the third
  await ev(() => { document.querySelector('#sw-thumbs').scrollTop = 0; }); await frame();
  const first = await ev(() => SW.store.state.deck.slides[0].id);
  const a = await p.locator('.sw-thumb').nth(0).boundingBox(), c = await p.locator('.sw-thumb').nth(2).boundingBox();
  await p.mouse.move(a.x + 60, a.y + 30); await p.mouse.down(); await p.mouse.move(c.x + 60, c.y + c.height - 6, { steps: 8 }); await p.mouse.up(); await frame();
  ok(await ev(() => SW.store.state.deck.slides.map(s => s.id)).then(ids => ids.indexOf(first) === 2), 'drag reorder');

  await ev(() => { SW.sections.add(SW.store.state.deck.slides[3].id, 'Details'); });
  ok(await ev(() => SW.store.state.deck.sections.length === 2), 'add section');
  await frame(); ok(await p.locator('.sw-sec-head').count() === 2, 'section headers shown');
  await shot('sections');
  await ev(() => SW.sections.toggle(SW.store.state.deck.sections[1].id)); await frame();
  ok(await p.locator('.sw-thumb').count() === 3, 'collapse section');
  await ev(() => SW.sections.toggle(SW.store.state.deck.sections[1].id));

  await ev(() => SW.cmd.run('view.sorter')); await frame();
  ok(await p.locator('.sw-sort-item').count() === 8, 'sorter shows all');
  await shot('sorter');
  await ev(() => SW.cmd.run('view.outline')); await frame();
  await p.locator('.sw-ol-title').nth(0).fill('Edited in outline');
  ok(await ev(() => SW.model.slideTitle(SW.store.state.deck.slides[0]) === 'Edited in outline'), 'outline edits title');
  await shot('outline');
  ok(await ev(() => SW.outline.insertFromText('Alpha\n\tone\n\ttwo\nBeta').length === 2), 'slides from outline');
  await ev(() => SW.cmd.run('view.notes')); await frame(); await p.locator('.sw-npage-text').fill('page notes'); await shot('notespage');
  await ev(() => SW.cmd.run('view.reading')); await frame(); await shot('reading');
  await p.keyboard.press('Escape'); await frame();
  ok(await ev(() => SW.store.state.view === 'normal'), 'Esc leaves reading view');
  await p.locator('.sw-notes-text').fill('hello notes');
  ok(await ev(() => SW.model.textOf(SW.store.currentSlide().notes) === 'hello notes'), 'notes pane writes');

  await ev(() => SW.comments.add('Check this number')); await ev(() => SW.cmd.run('comment.pane')); await frame();
  ok(await p.locator('.sw-cm-card').count() === 1, 'comment pane shows comment');
  await ev(() => { const c = SW.store.currentSlide().comments[0]; SW.comments.reply(c.id, 'Done'); SW.comments.resolve(c.id, true); });
  ok(await ev(() => { const c = SW.store.currentSlide().comments[0]; return c.resolved && c.replies.length === 1; }), 'reply + resolve');
  await shot('comments');

  await ev(() => SW.outline.insertFromText('Teh the results\n\twe recieve alot'));
  ok(await ev(() => SW.spell.check().length >= 3), 'spelling finds misspellings');
  await ev(() => SW.cmd.run('spell.check')); await shot('spelling');
  await ev(() => { let i; let n = 0; while ((i = SW.spell.check()[0]) && n++ < 20) SW.spell.fix(i, i.suggestion, false); });
  ok(await ev(() => SW.spell.check().length === 0), 'spelling fixes all');
  await ev(() => SW.cmd.run('a11y.check')); await frame(); await shot('a11y');
  await ev(() => SW.ui.pane.hide());

  // design
  const before = await ev(() => SW.store.state.deck.slides.map(s => SW.model.slideTitle(s)).join('|'));
  const bad = await ev(() => SW.design.themeDefs.filter(t => { SW.design.applyTheme(t.id); const d = SW.store.state.deck; return !d.slides.every(s => SW.model.findLayout(d, s.layoutId)) || d.masters.length !== 1; }).map(t => t.id));
  ok(!bad.length, 'every theme applies and keeps layouts ' + bad);
  ok(await ev(() => SW.store.state.deck.slides.map(s => SW.model.slideTitle(s)).join('|')) === before, 'titles survive theme changes');
  await ev(() => { SW.design.applyTheme('facet'); SW.cmd.run('design.variant', 2); SW.cmd.run('theme.colors', 'blue-warm'); SW.cmd.run('theme.fonts', 'arial'); SW.cmd.run('bg.style', 3); });
  ok(await ev(() => SW.store.state.deck.masters[0].theme.fonts.major === 'Arial'), 'variant, colors, fonts, bg style');
  await ev(() => { SW.design.applyTheme('berlin', { slides: [SW.store.state.deck.slides[1].id] }); });
  ok(await ev(() => SW.store.state.deck.masters.length === 2), 'theme on selected slides adds a master');
  await ev(() => SW.design.applyTheme('integral'));

  await ev(() => { SW.slides.select([SW.store.state.deck.slides[1].id]); const d = SW.store.state.deck; SW.cmd.run('slide.layout', d.masters[0].layouts.find(l => l.type === 'twoObj').id); });
  ok(await ev(() => SW.store.currentSlide().elements.length === 3 && !!SW.model.slideTitle(SW.store.currentSlide())), 'change layout keeps content, adds slot');
  await ev(() => SW.store.mutate('x', () => { const e = SW.store.currentSlide().elements[0]; e.x = 5; e.y = 5; e.w = 50; e.h = 50; }));
  await ev(() => SW.cmd.run('slide.reset'));
  ok(await ev(() => SW.store.currentSlide().elements[0].x === undefined), 'reset slide');

  await ev(() => SW.cmd.run('bg.format')); await frame();
  await p.locator('input[name=sw-bg-type][value=gradient]').check(); await frame();
  ok(await ev(() => SW.store.currentSlide().background.type === 'gradient'), 'gradient background');
  await shot('background');
  await p.locator('.sw-bg-foot button').first().click();
  ok(await ev(() => SW.store.state.deck.masters[0].background.type === 'gradient'), 'apply to all');
  await ev(() => SW.design.resetBackground());

  await ev(() => SW.cmd.run('designer.pane')); await frame();
  const ideas = await ev(() => SW.designer.ideas().map(i => i.id));
  ok(ideas.length >= 5, 'designer ideas ' + ideas);
  for (const id of ideas) await p.evaluate(i => SW.designer.apply(i), id);
  await ev(() => SW.designer.apply('sidebar')); await shot('designer');
  ok(await ev(() => SW.store.currentSlide().elements.filter(e => e.designerDecor).length === 2), 'designer ideas replace each other');
  await ev(() => SW.ui.pane.hide());

  await ev(() => SW.cmd.run('slidesize.set', '4:3'));
  ok(await ev(() => SW.store.state.deck.size.w === 960), 'slide size 4:3');
  await ev(() => SW.cmd.run('slidesize.custom')); await shot('sizedialog'); await p.keyboard.press('Escape');
  await ev(() => SW.store.undo());

  await ev(() => SW.cmd.run('master.open')); await frame();
  ok(await p.locator('.sw-master-item').count() === 12, 'master view lists master + 11 layouts');
  await ev(() => SW.cmd.run('master.insertLayout')); await ev(() => SW.cmd.run('master.placeholder', 'pic'));
  ok(await ev(() => SW.store.container().elements.some(e => e.placeholder && e.placeholder.type === 'pic')), 'insert layout + placeholder');
  await shot('master');
  await ev(() => SW.cmd.run('master.deleteLayout'));
  ok(await ev(() => SW.store.state.deck.masters[0].layouts.length === 11), 'delete layout');
  await ev(() => SW.cmd.run('master.close')); await frame();
  ok(await ev(() => SW.store.state.view === 'normal' && SW.store.state.editing.kind === 'slide'), 'close master');

  const all = await ev(() => SW.templates.list().map(t => { const d = t.create(); return d.slides.length > 0; }).every(Boolean));
  ok(all, 'all templates build');
  const errs = await h.errors();
  ok(!errs.length, 'no console errors');
  errs.slice(0, 15).forEach(e => console.log(e));
  console.log(fail ? fail + ' FAILED' : 'ALL PASSED');
  await h.close();
  process.exit(fail ? 1 : 0);
})();
