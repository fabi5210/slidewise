/* Slidewise core: boot. OWNER: core (orchestrator). */
(function () {
  'use strict';
  var SW = window.SW;

  /* collected runtime errors (used by automated tests: SW.errors) */
  SW.errors = [];
  window.addEventListener('error', function (e) { SW.errors.push({ type: 'error', msg: e.message, src: (e.filename || '').split('/').slice(-2).join('/'), line: e.lineno, col: e.colno }); });
  window.addEventListener('unhandledrejection', function (e) { SW.errors.push({ type: 'rejection', msg: String(e.reason && e.reason.stack || e.reason) }); });

  SW.app = {
    /* the app is "ready" once modules are initialised and the first deck loaded */
    ready: false,
    /* Start a fresh blank deck (used at boot and by file.new). */
    newBlankDeck: function () { return SW.model.newDeck(); }
  };

  function boot() {
    SW._runReady();
    var done = function () { SW.app.ready = true; SW.bus.emit('ready'); document.documentElement.setAttribute('data-sw-ready', '1'); };
    var fresh = function () { if (!SW.store.state.deck) SW.store.load(SW.app.newBlankDeck(), { fileName: 'Presentation1' }); done(); };
    // io/autosave may offer to restore the last session: SW.io.restoreSession() -> Promise<boolean loaded>
    if (SW.io && typeof SW.io.restoreSession === 'function') {
      Promise.resolve().then(function () { return SW.io.restoreSession(); }).then(function (loaded) { if (!loaded) fresh(); else done(); }, fresh);
    } else fresh();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
