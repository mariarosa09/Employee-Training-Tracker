/* App entry point: load data, build navigation, start routing. */
(function (App) {
  'use strict';
  const { STORAGE_KEY } = App.core.constants;
  const Store = App.models.store;
  const { toast } = App.views.components;
  const { router, state } = App.controllers;

  Store.onSaveError = msg => toast(msg, 'error', 6000);
  Store.load();
  // A failed save undoes the change, so the page is drawn again from the saved data.
  Store.onSaveError = msg => { toast(msg, 'error', 6000); router.route(); };
  App.views.select.start();
  App.views.combo.start();
  App.views.datepicker.start();
  App.views.timepicker.start();
  router.buildNav();
  // A file dropped outside an upload area must not make the browser navigate away to it.
  ['dragover', 'drop'].forEach(t => window.addEventListener(t, e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); }));
  window.addEventListener('hashchange', router.route);
  // The address holds the current page, so the skip link moves focus instead of following its #view target.
  document.querySelector('.skip-link').addEventListener('click', e => { e.preventDefault(); router.view().focus(); });
  window.addEventListener('beforeunload', e => {
    if (state.hasUnsavedDrafts()) { e.preventDefault(); e.returnValue = ''; }
  });
  // Re-read storage if another tab changes the data
  window.addEventListener('storage', e => {
    if (e.key !== STORAGE_KEY || !e.newValue) return;
    try { const data = Store.normalize(Store.parse(e.newValue)); state.keepDrafts(() => Store.adopt(data)); router.route(); toast('Data was updated in another tab.', 'info'); } catch (_) { /* ignore */ }
  });
  router.route();
  if (Store.startupNotice) toast(Store.startupNotice, 'warn', 8000);
  if (!Store.storageOK) toast('Browser storage is unavailable, so changes will not be kept after this page closes.', 'warn', 8000);
})(window.App);
