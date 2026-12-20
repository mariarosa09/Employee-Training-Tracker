/* View: Data & Sample Records dialog. */
(function (App) {
  'use strict';
  const { fmtBytes } = App.core.utils;
  const { icon } = App.views.components;

  /** vm: { employees, courses, sampleEmployees, sampleCourses, bytes } */
  function body(vm) {
    const act = (a, label, ic, more = '') => `<button type="button" class="btn btn-secondary" data-a="${a}"${more}>${ic ? icon(ic) : ''}<span>${label}</span></button>`;
    return `<p>Records are encrypted with your password and kept in this browser only. Other browsers, devices and people cannot see them.</p>
      <dl class="mini-dl data-dl"><div><dt>Employees</dt><dd>${vm.employees} (${vm.sampleEmployees} sample)</dd></div><div><dt>Training courses</dt><dd>${vm.courses} (${vm.sampleCourses} sample)</dd></div>
        <div><dt>Storage used</dt><dd>${fmtBytes(vm.bytes)}</dd></div></dl>
      <h3 class="data-h">Password</h3>
      <div class="data-actions">${act('lock', 'Lock now', 'lock')}${act('password', 'Change password', 'key')}${act('recovery', 'New recovery key', 'key')}</div>
      <h3 class="data-h">Backup</h3>
      <p class="muted small">Browsers can clear their storage, so download a backup regularly. Backups are encrypted. Excel, CSV and PDF exports are not, so keep those private.</p>
      <div class="data-actions">${act('backup', 'Download backup', 'download')}
        <label class="btn btn-secondary file-btn">${icon('upload')}<span>Restore from backup</span><input type="file" accept=".json,application/json" data-a-file class="visually-hidden-input"></label></div>
      <h3 class="data-h">Sample Records</h3>
      <p class="muted small">Sample records are fictional. Remove them before you use the app for real employees.</p>
      <div class="data-actions">${act('rm-sample', 'Remove all sample data', '', vm.sampleEmployees + vm.sampleCourses ? '' : ' disabled')}${act('restore-sample', 'Restore sample data')}
        <button type="button" class="btn btn-danger" data-a="reset">Reset everything</button></div>`;
  }

  App.views.data = { body };
})(window.App);
