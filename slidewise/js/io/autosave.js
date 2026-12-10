(function () {
  'use strict';
  var SW = window.SW, U = SW.util, IO = SW.io = SW.io || {};
  var key = 'slidewise.session.v1', database, revision = 0, queue = Promise.resolve();
  var enabled = true, restoring = false;
  try { enabled = localStorage.getItem('slidewise.autosave') !== 'off'; } catch (error) {}

  function db() {
    if (!database) database = new Promise(function (resolve, reject) {
      var request = indexedDB.open('slidewise-sessions', 1);
      request.onupgradeneeded = function () { request.result.createObjectStore('sessions'); };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
      request.onblocked = function () { reject(new Error('Session storage is blocked.')); };
    });
    return database;
  }
  async function transaction(mode, action) {
    var connection = await db();
    return new Promise(function (resolve, reject) {
      var tx = connection.transaction('sessions', mode);
      var request = action(tx.objectStore('sessions'));
      tx.oncomplete = function () { resolve(request.result); };
      tx.onabort = tx.onerror = function () { reject(tx.error); };
    });
  }
  IO.storeSession = function () {
    if (!enabled || restoring || !SW.store.deck()) return Promise.resolve(false);
    var id = ++revision, state = SW.store.state;
    var meta = { fileName: state.fileName, slideId: state.currentSlideId, dirty: state.dirty };
    var payload = IO.serializeNative(state.deck);
    payload.catch(function () {});
    queue = queue.then(async function () {
      var doc = await payload;
      if (id !== revision || !enabled) return false;
      var session = { doc: doc, meta: meta };
      try {
        await transaction('readwrite', function (store) { return store.put(session, key); });
        try { localStorage.removeItem(key); } catch (error) {}
      } catch (error) {
        localStorage.setItem(key, JSON.stringify(session));
      }
      return true;
    }).catch(function () { return false; });
    return queue;
  };
  IO.restoreSession = async function () {
    if (!enabled) return false;
    var timer;
    var local = function () { try { return JSON.parse(localStorage.getItem(key)); } catch (error) { return null; } };
    try {
      restoring = true;
      var session = await Promise.race([
        transaction('readonly', function (store) { return store.get(key); }).then(function (value) { return local() || value; }, local),
        new Promise(function (resolve) { timer = setTimeout(function () { resolve(local()); }, 350); })
      ]);
      if (!session || SW.store.deck()) return false;
      await IO.openNative(JSON.stringify(session.doc), session.meta || {});
      return true;
    } catch (error) { return false; }
    finally { clearTimeout(timer); restoring = false; }
  };
  IO.autosaveEnabled = function () { return enabled; };
  IO.setAutosave = function (value) {
    enabled = !!value;
    revision++;
    try { localStorage.setItem('slidewise.autosave', enabled ? 'on' : 'off'); } catch (error) {}
    SW.store.setState({ autosave: enabled });
    if (enabled) IO.storeSession();
  };
  SW.cmd.register('file.autosave', {
    label: 'AutoSave', isActive: IO.autosaveEnabled,
    run: function (value) { IO.setAutosave(typeof value === 'boolean' ? value : !enabled); }
  });
  SW.onReady(function () {
    SW.store.setState({ autosave: enabled });
    var schedule = U.debounce(function () { IO.storeSession(); }, 500);
    SW.bus.on('deck:change', function () { if (!restoring) schedule(); });
    SW.bus.on('slide:change', function () { if (!restoring) schedule(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden' && SW.store.state.dirty) IO.storeSession();
    });
  }, 90);
})();
