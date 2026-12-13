/* View: Data & Sample Records dialog. */
(function (App) {
  'use strict';
  const { fmtBytes } = App.core.utils;
  const { icon, sampleTag } = App.views.components;

  /** vm: { employees, courses, sampleEmployees, sampleCourses, bytes } */
  function body(vm) {
    return `<p>All records are saved in this browser using LocalStorage. They stay after refreshing or reopening, but they are not shared with other browsers or devices.</p>
      <dl class="mini-dl data-dl"><div><dt>Employees</dt><dd>${vm.employees} (${vm.sampleEmployees} sample)</dd></div><div><dt>Training courses</dt><dd>${vm.courses} (${vm.sampleCourses} sample)</dd></div>
        <div><dt>Storage used</dt><dd>${fmtBytes(vm.bytes)} of about 5 MB</dd></div></dl>
      <p class="muted small">Fictional sample records are marked with a ${sampleTag(true)} tag. You can edit or delete any of them individually, or remove them all here.</p>
      <div class="data-actions">
        <button type="button" class="btn btn-secondary" data-a="rm-sample" ${vm.sampleEmployees + vm.sampleCourses ? '' : 'disabled'}>Remove all sample data</button>
        <button type="button" class="btn btn-secondary" data-a="restore-sample">Restore sample data</button>
        <button type="button" class="btn btn-secondary" data-a="backup">${icon('download')}<span>Download backup (JSON)</span></button>
        <label class="btn btn-secondary file-btn">${icon('upload')}<span>Restore from backup</span><input type="file" accept=".json,application/json" data-a-file class="visually-hidden-input"></label>
        <button type="button" class="btn btn-danger" data-a="reset">Reset everything</button>
      </div>
      <p class="muted small">For real deployment with several users and uploaded files, use a backend database and file storage instead of LocalStorage.</p>`;
  }

  App.views.data = { body };
})(window.App);
