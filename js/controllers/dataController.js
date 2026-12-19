/* Controller: Data & Sample Records dialog (sample data, backup, restore, reset). */
(function (App) {
  'use strict';
  const { $, plural, todayISO } = App.core.utils;

  const DataController = {
    open() {
      const Store = App.models.store, V = App.views, C = App.controllers;
      const toast = (...a) => V.components.toast(...a);
      const sE = App.models.employee.sampleCount(), sC = App.models.course.sampleCount();
      const m = V.modal.open({
        title: 'Data & Sample Records', size: 'md',
        body: V.data.body({ employees: Store.db.employees.length, courses: Store.db.courses.length, sampleEmployees: sE, sampleCourses: sC, bytes: Store.sizeBytes() }),
        footer: '<button type="button" class="btn btn-primary" data-close>Done</button>'
      });
      m.el.addEventListener('click', async ev => {
        const b = ev.target.closest('[data-a]');
        if (!b) return;
        const a = b.dataset.a;
        if (a === 'rm-sample') {
          if (!await V.modal.confirm({ title: 'Remove sample data?', danger: true, confirmLabel: 'Remove sample data', message: `<p>Delete ${plural(sE, 'sample employee')} and ${plural(sC, 'sample training course')}? Your own records are kept.</p><p>Your employees’ training records from sample courses are kept as manual entries.</p>` })) return;
          Store.removeSamples();
          if (!Store.save()) return;
          C.state.resetAll(); m.close(); toast('Sample data removed.'); C.router.go('#/home');
        } else if (a === 'restore-sample') {
          const n = Store.restoreSamples();
          if (!n.employees && !n.courses) return toast('All sample records are already present.', 'info');
          if (!Store.save()) return;
          m.close(); toast(`Restored ${plural(n.employees, 'sample employee')} and ${plural(n.courses, 'sample course')}.`); C.router.route();
        } else if (a === 'backup') {
          V.print.download(`training-tracker-backup-${todayISO()}.json`, Store.toJSON(), 'application/json');
          toast('Backup downloaded. It is not password protected, so keep it somewhere private.', 'success', 6000);
        } else if (a === 'reset') {
          if (!await V.modal.confirm({ title: 'Reset everything?', danger: true, confirmLabel: 'Reset all data', message: '<p>This deletes <strong>all</strong> employees, courses, and attendance records in this browser and reloads the sample data. Download a backup first if you need your data.</p>' })) return;
          Store.resetToSample();
          if (!Store.save()) return;
          Store.dropUnreadableCopy();
          C.state.resetAll(); m.close(); toast('All data was reset to the sample records.'); C.router.go('#/home');
        }
      });
      $('[data-a-file]', m.el).addEventListener('change', ev => {
        const f = ev.target.files[0];
        if (!f) return;
        if (f.size > 20 * 1024 * 1024) return toast('That file is too large to be a backup from this application.', 'error');
        const fr = new FileReader();
        fr.onerror = () => toast('The file could not be read.', 'error');
        fr.onload = async () => {
          let data;
          try { data = Store.normalize(Store.parse(fr.result)); } catch (e) { return toast('That file is not a valid backup from this application.', 'error'); }
          if (!await V.modal.confirm({ title: 'Restore backup?', danger: true, confirmLabel: 'Replace with backup', message: `<p>Replace all current data with the backup (${plural(data.employees.length, 'employee')}, ${plural(data.courses.length, 'course')})?</p>` })) return;
          Store.replace(data);
          if (!Store.save()) return;
          C.state.resetAll(); toast('Backup restored.');
          m.close(); C.router.go('#/home');
        };
        fr.readAsText(f);
      });
    }
  };

  App.controllers.data = DataController;
})(window.App);
