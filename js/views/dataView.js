/* View: Data & Sample Records dialog. */
(function (App) {
  'use strict';
  const { fmtBytes } = App.core.utils;
  const { icon } = App.views.components;

  /** vm: { employees, courses, sampleEmployees, sampleCourses, bytes } */
  function body(vm) {
    return `<p>All records are saved in this browser only. They stay after you refresh or reopen it, but other browsers and devices cannot see them.</p>
      <dl class="mini-dl data-dl"><div><dt>Employees</dt><dd>${vm.employees} (${vm.sampleEmployees} sample)</dd></div><div><dt>Training courses</dt><dd>${vm.courses} (${vm.sampleCourses} sample)</dd></div>
        <div><dt>Storage used</dt><dd>${fmtBytes(vm.bytes)} of about 5 MB</dd></div></dl>
      <p class="muted small">Records are not encrypted and the app has no login, so anyone who uses this browser profile can open them. Backups and exports contain personal information: keep them private, and delete records you no longer need.</p>
      <p class="muted small">Sample records are fictional. You can edit or delete any of them individually, or remove them all here.</p>
      <div class="data-actions">
        <button type="button" class="btn btn-secondary" data-a="rm-sample" ${vm.sampleEmployees + vm.sampleCourses ? '' : 'disabled'}>Remove all sample data</button>
        <button type="button" class="btn btn-secondary" data-a="restore-sample">Restore sample data</button>
        <button type="button" class="btn btn-secondary" data-a="backup">${icon('download')}<span>Download backup (JSON)</span></button>
        <label class="btn btn-secondary file-btn">${icon('upload')}<span>Restore from backup</span><input type="file" accept=".json,application/json" data-a-file class="visually-hidden-input"></label>
        <button type="button" class="btn btn-danger" data-a="reset">Reset everything</button>
      </div>`;
  }

  App.views.data = { body };
})(window.App);
