// node tests/show-e2e.js [shotDir]
const path = require('path');
const { open } = require(path.resolve(__dirname, '../../tools/harness.js'));
const dir = process.argv[2];
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
(async () => {
  const h = await open(), p = h.page;
  const run = (fn, a) => p.evaluate(fn, a);
  const shot = async n => dir && h.shot(path.join(dir, n + '.png'));
  const ids = await run(() => {
    const M = SW.model;
    SW.store.mutate('setup', d => {
      while (d.slides.length < 3) d.slides.push(M.newSlide(d, d.slides[0].layoutId));
      d.slides.forEach((s, i) => {
        s.elements.push(M.newElement('shape', { id: 'box' + i, prst: 'ellipse', x: 100 + i * 200, y: 200, w: 300, h: 200, text: M.textBodyFromString('Slide ' + (i + 1) + '\nsecond line') }));
        s.notes = M.textBodyFromString('Notes for ' + (i + 1));
      });
    });
    return SW.store.deck().slides.map(s => s.id);
  });
  await run(() => { SW.store.setCurrentSlide(SW.store.deck().slides[0].id); SW.store.select(['box0']); });
  for (const tab of ['transitions', 'animations', 'slideshow']) {
    await run(t => SW.ribbon.showTab(t), tab); await p.waitForTimeout(200);
    ok(await p.locator('#sw-ribbon .sw-rb-group').count() >= 3, 'ribbon tab ' + tab); await shot('tab-' + tab);
  }
  await run(() => { SW.cmd.run('trans.select', 'push'); SW.cmd.run('anim.select', { effect: 'fly', cat: 'entrance' }); SW.cmd.run('anim.add', { effect: 'spin', cat: 'emphasis' }); });
  ok(await run(() => SW.store.currentSlide().anims.length === 2 && SW.store.currentSlide().transition.type === 'push'), 'transition + 2 animations added');
  await run(() => SW.cmd.run('anim.textBuild', 'paragraph'));
  ok(await run(() => SW.store.currentSlide().anims.length >= 2), 'text build by paragraph');
  await run(() => { SW.ribbon.showTab('animations'); SW.cmd.run('anim.pane'); }); await p.waitForTimeout(300);
  ok(await p.locator('.sw-anim-row').count() >= 2, 'animation pane rows'); await shot('anim-pane');
  await run(() => SW.cmd.run('anim.pane'));
  await run(() => SW.cmd.run('anim.preview')); await p.waitForTimeout(300);
  ok(await p.locator('.sw-show-preview').count() === 1, 'preview overlay'); await p.keyboard.press('Escape');
  await run(() => SW.cmd.run('show.start', { fullscreen: false })); await p.waitForTimeout(1300);
  ok(await p.locator('.sw-show .sw-slide').count() === 1, 'show started');
  const clicks = await run(() => SW.anim.timeline(SW.store.deck().slides[0]).steps.length);
  ok(await run(() => getComputedStyle(document.querySelector('.sw-show [data-id=box0]')).visibility === 'hidden'), 'entrance target hidden before click');
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(900); await shot('show-step');
  ok(await run(() => SW.show.snapshot().currentId === SW.store.deck().slides[0].id), 'first click animates, stays on slide');
  for (let i = 0; i < clicks; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); }
  await p.waitForTimeout(1200);
  ok(await run(id => SW.show.snapshot().currentId === id, ids[1]), 'advanced to slide 2');
  await p.keyboard.press('b'); ok(await p.locator('.sw-show-blackout').isVisible(), 'black screen'); await p.keyboard.press('b');
  await p.keyboard.press('3'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  ok(await run(id => SW.show.snapshot().currentId === id, ids[2]), 'number + Enter jumps');
  await p.keyboard.press('Home'); await p.waitForTimeout(1300);
  await p.keyboard.press('Escape'); ok(await p.locator('.sw-show').count() === 0, 'Esc exits');
  await run(() => SW.cmd.run('show.presenter')); await p.waitForTimeout(1300);
  ok(await p.locator('.sw-presenter-panel').isVisible(), 'presenter view'); await shot('presenter');
  ok((await p.locator('.sw-presenter-notes').textContent()).includes('Notes for 1'), 'presenter notes');
  await run(() => SW.show.exit());
  await run(() => { SW.store.setCurrentSlide(SW.store.deck().slides[0].id); SW.store.select(['box0']); });
  for (const c of ['show.setup', 'customshow.manage', 'customshow.new', 'anim.customPath']) {
    await run(c => SW.cmd.run(c), c); await p.waitForTimeout(150);
    ok(await p.locator('.sw-dlg').count() > 0, 'dialog ' + c); await shot('dlg-' + c);
    await p.locator('.sw-dlg-x').last().click();
  }
  await run(() => SW.cmd.run('show.rehearse')); await p.waitForTimeout(700);
  ok(await p.locator('.sw-show-rehearsal').isVisible(), 'rehearsal toolbar'); await shot('rehearse');
  await run(() => SW.show.exit()); await p.waitForTimeout(200);
  await p.getByRole('button', { name: 'Yes', exact: true }).click(); await p.waitForTimeout(100);
  ok(await run(() => SW.store.deck().slides[0].transition.after > 0), 'rehearsed timing saved');
  await run(() => SW.cmd.run('show.clearTimings'));
  ok(await run(() => SW.store.deck().slides[0].transition.after == null), 'timings cleared');
  for (const t of await run(() => SW.transitions.list.map(t => t.id))) {
    await run(t => { SW.cmd.run('trans.select', t); SW.cmd.run('show.start', { fullscreen: false }); SW.show.jump(1); SW.show.jump(0); }, t);
    await p.waitForTimeout(80); await run(() => SW.show.exit({ discard: true }));
  }
  const fxErr = await run(() => { const bad = []; for (const e of SW.anim.effects) { try { SW.store.select(['box0']); SW.cmd.run('anim.select', { effect: e.id, cat: e.cat }); SW.cmd.run('show.start', { fullscreen: false }); SW.cmd.run('show.next'); SW.cmd.run('show.next'); SW.show.exit({ discard: true }); } catch (x) { bad.push(e.id + ' ' + x.message); } } return bad; });
  ok(!fxErr.length, 'every transition + animation effect plays ' + fxErr.join());
  const errs = await h.errors(); ok(!errs.length, 'no errors\n' + errs.join('\n'));
  await h.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
