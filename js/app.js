/* App entry point: load data, build navigation, start routing. */
(function (App) {
  'use strict';
  const { STORAGE_KEY } = App.core.constants;
  const Store = App.models.store;
  const { toast } = App.views.components;
  const { router, state } = App.controllers;

  Store.onSaveError = msg => toast(msg, 'error', 6000);
  Store.load();
  App.views.select.start();
  App.views.combo.start();
  App.views.datepicker.start();
  router.buildNav();
  window.addEventListener('hashchange', router.route);
  window.addEventListener('beforeunload', e => {
    if (state.hasUnsavedDrafts()) { e.preventDefault(); e.returnValue = ''; }
  });
  // Re-read storage if another tab changes the data
  window.addEventListener('storage', e => {
    if (e.key !== STORAGE_KEY || !e.newValue) return;
    try { Store.replace(Store.normalize(JSON.parse(e.newValue))); router.route(); toast('Data was updated in another tab.', 'info'); } catch (_) { /* ignore */ }
  });
  router.route();
  if (Store.startupNotice) toast(Store.startupNotice, 'warn', 8000);
  if (!Store.storageOK) toast('Browser storage is unavailable, so changes will not be kept after this page closes.', 'warn', 8000);
})(window.App);
