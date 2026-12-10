(function () {
  'use strict';
  var SW = window.SW, U = SW.util, IO = SW.io = SW.io || {};
  var openSequence = 0;
  function notify(msg, kind) { SW.bus.emit('toast', { msg: msg, kind: kind }); }
  function baseName(name) { return String(name || 'Presentation1').trim().replace(/\.(swp|pptx|ppsx|potx|pdf)$/i, '') || 'Presentation1'; }

  function validate(doc) {
    var deck = doc && doc.deck;
    if (!doc || doc.format !== 'slidewise' || doc.version !== 1 || !deck || deck.version !== 1 ||
        !deck.meta || !deck.size || ![deck.size.w, deck.size.h].every(function (n) { return Number.isFinite(n) && n > 0; }) ||
        !Array.isArray(deck.slides) || !deck.slides.length || !Array.isArray(deck.masters) || !deck.masters.length) {
      throw new Error('This file is not a supported Slidewise presentation.');
    }
    function elements(container) {
      if (!container || !Array.isArray(container.elements)) throw new Error('The presentation is missing shape data.');
      container.elements.forEach(function (el) {
        if (!el || typeof el.id !== 'string' || typeof el.type !== 'string') throw new Error('Invalid shape data.');
        if (el.type === 'group') elements({ elements: el.children });
      });
    }
    var layouts = new Set();
    deck.masters.forEach(function (master) {
      elements(master);
      if (!Array.isArray(master.layouts)) throw new Error('The presentation is missing layout data.');
      master.layouts.forEach(function (layout) { elements(layout); layouts.add(layout.id); });
    });
    deck.slides.forEach(function (slide) {
      elements(slide);
      if (typeof slide.id !== 'string' || !layouts.has(slide.layoutId)) throw new Error('Invalid slide layout.');
    });
    var media = doc.media || {};
    Object.keys(media).forEach(function (id) {
      var asset = media[id];
      if (id in Object.prototype || !asset || typeof asset.dataUrl !== 'string' ||
          !/^data:[^;,]*;base64,/i.test(asset.dataUrl)) throw new Error('Invalid embedded media.');
      U.dataUrlToBlob(asset.dataUrl);
    });
    return { deck: deck, media: media };
  }

  IO.serializeNative = async function (deck) {
    deck = U.clone(deck || SW.store.deck());
    return { format: 'slidewise', version: 1, deck: deck, media: await SW.media.exportFor(deck) };
  };
  IO.openNative = async function (source, meta) {
    if (source instanceof Blob) source = await source.text();
    var doc = typeof source === 'string' ? JSON.parse(source.replace(/^\uFEFF/, ''), function (key, value) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') return undefined;
      return value;
    }) : source;
    var payload = validate(doc);
    if (!meta || meta.load !== false) {
      SW.media.importAll(payload.media);
      SW.store.load(payload.deck, { fileName: baseName((meta && meta.fileName) || (source && source.name) || payload.deck.meta.title), dirty: meta && meta.dirty });
      if (meta && meta.slideId) SW.store.setCurrentSlide(meta.slideId);
    }
    return payload.deck;
  };

  function finishEditing() {
    if (SW.text && SW.text.isEditing && SW.text.isEditing() && SW.text.endEdit) SW.text.endEdit(true);
  }
  IO.saveNative = async function (deck, options) {
    options = typeof options === 'string' ? { name: options } : options || {};
    finishEditing();
    var current = SW.store.deck();
    deck = deck || current;
    var name = baseName(options.name || (deck === current ? SW.store.state.fileName : deck.meta.title));
    var snapshot = JSON.stringify(deck);
    var doc = await IO.serializeNative(deck);
    var blob = new Blob([JSON.stringify(doc)], { type: 'application/vnd.slidewise+json' });
    if (options.download === false) return blob;
    U.download(blob, name + '.swp');
    if (!options.copy && deck === current && current === SW.store.deck()) {
      SW.store.setState({ fileName: name, dirty: JSON.stringify(current) !== snapshot });
      if (IO.storeSession) IO.storeSession();
    }
    notify('Saved ' + name + '.swp');
    return blob;
  };

  async function allowReplace() {
    finishEditing();
    if (!SW.store.state.dirty) return true;
    if (SW.ui && SW.ui.confirm) return SW.ui.confirm('Discard unsaved changes?', { title: 'Replace presentation', okLabel: 'Discard' });
    return window.confirm('Discard unsaved changes?');
  }
  function hideFileView() {
    if (SW.backstage && SW.backstage.close) SW.backstage.close();
  }
  async function newDeck() {
    if (!await allowReplace()) return;
    openSequence++;
    var deck = SW.app.newBlankDeck();
    SW.store.load(deck, { fileName: deck.meta.title });
    hideFileView();
    return deck;
  }
  async function openFile(input) {
    var ticket = ++openSequence;
    var file = input instanceof Blob ? input : input && input.file;
    if (!file) file = (await U.pickFiles('.swp,.pptx,.ppsx,.potx', false))[0];
    if (!file || ticket !== openSequence) return;
    if (!await allowReplace() || ticket !== openSequence) return;
    var name = file.name || 'Presentation1';
    if (/\.(pptx|ppsx|potx)$/i.test(name)) {
      var deck = await IO.importPptx(await file.arrayBuffer());
      if (ticket !== openSequence) return;
      SW.store.load(deck, { fileName: baseName(name) });
    } else {
      var nativeText = await file.text();
      if (ticket !== openSequence) return;
      await IO.openNative(nativeText, { fileName: name });
    }
    hideFileView();
    notify('Opened ' + name);
    return SW.store.deck();
  }

  function guarded(fn) {
    return function (args) {
      return Promise.resolve().then(function () { return fn(args); }).catch(function (error) {
        notify(error.message || 'The file operation failed.', 'error');
      });
    };
  }
  async function nameDialog(title) {
    var name = SW.store.state.fileName;
    return SW.ui && SW.ui.prompt ? SW.ui.prompt('File name', name, { title: title }) : window.prompt('File name', name);
  }
  async function saveAs(args, copy) {
    var name = (typeof args === 'string' ? args : args && args.name) || await nameDialog(copy ? 'Save a Copy' : 'Save As');
    if (!name || !String(name).trim()) return;
    return /\.pptx$/i.test(name) || (args && args.format === 'pptx') ?
      exportPptx({ name: name }) : IO.saveNative(null, { name: name, copy: copy });
  }
  async function exportPptx(args) {
    finishEditing();
    var blob = await IO.exportPptx(SW.store.deck());
    U.download(blob, baseName((args && args.name) || SW.store.state.fileName) + '.pptx');
    return blob;
  }
  async function rename(args) {
    var name = (typeof args === 'string' ? args : args && args.name) || await nameDialog('Rename Presentation');
    if (!name || !String(name).trim()) return;
    name = baseName(name);
    SW.store.mutate('Rename Presentation', function (deck) { deck.meta.title = name; });
    SW.store.setState({ fileName: name });
  }
  function properties() {
    var deck = SW.store.deck();
    var fields = ['title', 'author', 'subject', 'keywords'].map(function (key) {
      return [key, U.el('input', { value: deck.meta[key] || '', type: 'text' })];
    });
    var body = U.el('div', { class: 'sw-show-form' }, fields.map(function (entry) {
      return U.el('label', {}, [entry[0][0].toUpperCase() + entry[0].slice(1), entry[1]]);
    }));
    body.append(U.el('p', { text: deck.slides.length + ' slides · ' + deck.slides.filter(function (slide) { return slide.hidden; }).length + ' hidden' }));
    if (SW.ui && SW.ui.dialog) SW.ui.dialog({ title: 'Presentation Properties', body: body, buttons: [
      { label: 'Cancel', cancel: true },
      { label: 'Save', primary: true, onClick: function (close) {
        SW.store.mutate('Change Properties', function (target) {
          fields.forEach(function (field) { target.meta[field[0]] = field[1].value; });
        });
        close();
      } }
    ] });
  }

  IO.baseName = baseName;
  IO.openFile = openFile;
  IO.commitEditing = finishEditing;
  IO.guardCommand = guarded;
  SW.cmd.registerMany({
    'file.new': { label: 'New Presentation', shortcut: 'Mod+n', run: guarded(newDeck) },
    'file.close': { label: 'Close Presentation', run: guarded(newDeck) },
    'file.open': { label: 'Open Presentation', shortcut: 'Mod+o', run: guarded(openFile) },
    'file.save': { label: 'Save', shortcut: 'Mod+s', global: true, run: guarded(function () { return IO.saveNative(); }) },
    'file.saveAs': { label: 'Save As', shortcut: ['Mod+Shift+s', 'F12'], run: guarded(saveAs) },
    'file.saveCopy': { label: 'Save a Copy', run: guarded(function (args) { return saveAs(args, true); }) },
    'file.rename': { label: 'Rename Presentation', run: guarded(rename) },
    'file.exportPptx': { label: 'Export PowerPoint (.pptx)', run: guarded(exportPptx) },
    'file.properties': { label: 'Presentation Properties', run: properties },
    'import.pptx': { label: 'Open PowerPoint Presentation', run: guarded(openFile) }
  });

  SW.onReady(function () {
    function presentation(files) {
      return Array.from(files || []).find(function (file) { return /\.(swp|pptx|ppsx|potx)$/i.test(file.name); });
    }
    document.addEventListener('dragover', function (event) {
      if (presentation(event.dataTransfer && event.dataTransfer.items && Array.from(event.dataTransfer.items).filter(function (item) { return item.kind === 'file'; }).map(function (item) {
        return { name: /(?:presentationml|slidewise)/.test(item.type) ? 'drop.pptx' : '' };
      }))) event.preventDefault();
    });
    document.addEventListener('drop', function (event) {
      var file = presentation(event.dataTransfer && event.dataTransfer.files);
      if (file) { event.preventDefault(); event.stopPropagation(); SW.cmd.run('file.open', file); }
    }, true);
  }, 90);
})();
