/* App entry point: unlock the records, then build the navigation and start routing. */
(function (App) {
  'use strict';
  const Store = App.models.store;
  const { toast } = App.views.components;
  const { router, state, gate } = App.controllers;

  // A failed save undoes the change, so the page is drawn again from the saved data.
  Store.onSaveError = msg => { toast(msg, 'error', 6000); router.route(); };
  Store.onSaved = gate.tellSaved;
  App.views.select.start();
  App.views.combo.start();
  App.views.datepicker.start();
  App.views.timepicker.start();
  // A file dropped outside an upload area must not make the browser navigate away to it.
  ['dragover', 'drop'].forEach(t => window.addEventListener(t, e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); }));
  window.addEventListener('beforeunload', e => {
    if (gate.isLeaving() || !Store.db) return;
    if (Store.pending || state.hasUnsavedDrafts()) { e.preventDefault(); e.returnValue = ''; }
  });
  // The address holds the current page, so the skip link moves focus instead of following its #view target.
  document.querySelector('.skip-link').addEventListener('click', e => {
    e.preventDefault();
    (Store.db ? router.view() : document.querySelector('.gate-card input') || document.body).focus();
  });

  gate.start(() => {
    router.buildNav();
    window.addEventListener('hashchange', router.route);
    if (state.restoreDrafts()) { Store.save(); toast('Your unsaved attendance marks are still here.', 'info', 6000); }
    router.route();
    // Fetch the PDF and Excel writers once the first page is drawn, so exporting later does not wait.
    const later = window.requestIdleCallback || (f => setTimeout(f, 1500));
    later(() => App.loadExports().catch(() => { /* tried again when someone exports */ }));
  });
})(window.App);
