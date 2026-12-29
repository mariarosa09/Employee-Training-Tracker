/* View: Data & Backup dialog. */
(function (App) {
  'use strict';
  const { fmtBytes } = App.core.utils;
  const { icon } = App.views.components;

  /** vm: { employees, courses, bytes } */
  function body(vm) {
    const cloud = !!App.models.backend.cloud;
    return `<div class="data-dlg"><dl class="mini-dl data-dl"><div><dt>Employees</dt><dd>${vm.employees}</dd></div><div><dt>Training courses</dt><dd>${vm.courses}</dd></div>
        <div><dt>Storage used</dt><dd>${fmtBytes(vm.bytes)}</dd></div></dl>
      <h3 class="data-h">Backup</h3>
      <p class="muted small">An encrypted copy of all records that you keep yourself. It opens with your password.${cloud ? '' : ' Browsers can clear their storage, so download one regularly.'}</p>
      <div class="data-actions"><button type="button" class="btn btn-secondary" data-a="backup">${icon('download')}<span>Download backup</span></button>
        <label class="btn btn-secondary file-btn">${icon('upload')}<span>Restore from backup</span><input type="file" accept=".json,application/json" data-a-file class="visually-hidden-input"></label></div>
      <h3 class="data-h">Delete Records</h3>
      <p class="muted small">Deletes every employee, course and attendance record${cloud ? ' for everyone in your team' : ''}. Download a backup first.</p>
      <div class="data-actions"><button type="button" class="btn btn-danger" data-a="reset">Delete all records</button></div></div>`;
  }

  App.views.data = { body };
})(window.App);
