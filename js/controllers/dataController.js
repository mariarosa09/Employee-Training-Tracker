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
          if (!await Store.save()) return;
          C.state.resetAll(); m.close(); toast('Sample data removed.'); C.router.go('#/home');
        } else if (a === 'restore-sample') {
          const n = Store.restoreSamples();
          if (!n.employees && !n.courses) return toast('All sample records are already present.', 'info');
          if (!await Store.save()) return;
          m.close(); toast(`Restored ${plural(n.employees, 'sample employee')} and ${plural(n.courses, 'sample course')}.`); C.router.route();
        } else if (a === 'backup') {
          V.print.download(`training-tracker-backup-${todayISO()}.json`, await App.models.backend.makeBackup(Store.toJSON()), 'application/json');
          toast(App.models.backend.accessCode ? 'Encrypted backup downloaded. It opens with the current access code.' : App.models.backend.cloud ? 'Encrypted backup downloaded. It opens with your current password.' : 'Encrypted backup downloaded. It opens with your current password or recovery key.', 'success', 6000);
        } else if (a === 'reset') {
          if (!await V.modal.confirm({ title: 'Reset everything?', danger: true, confirmLabel: 'Reset all data', message: `<p>This deletes <strong>all</strong> employees, courses, and attendance records ${App.models.backend.cloud ? 'for everyone in this workspace' : 'in this browser'} and reloads the sample data. Download a backup first if you need your data.</p>` })) return;
          Store.resetToSample();
          if (!await Store.save()) return;
          C.state.resetAll(); m.close(); toast('All data was reset to the sample records.'); C.router.go('#/home');
        }
      });
      $('[data-a-file]', m.el).addEventListener('change', ev => {
        const f = ev.target.files[0];
        ev.target.value = ''; // the same file can be chosen again
        if (!f) return;
        if (f.size > 100 * 1024 * 1024) return toast('That file is too large to be a backup from this application.', 'error');
        const fr = new FileReader();
        fr.onerror = () => toast('The file could not be read.', 'error');
        const notBackup = () => toast('That file is not a valid backup from this application.', 'error');
        const restore = async content => {
          let data;
          try { data = Store.normalize(content); } catch (e) { return notBackup(); }
          if (!await V.modal.confirm({ title: 'Restore backup?', danger: true, confirmLabel: 'Replace with backup', message: `<p>Replace all current data with the backup (${plural(data.employees.length, 'employee')}, ${plural(data.courses.length, 'course')})?</p>` })) return;
          Store.replace(data);
          if (!await Store.save()) return;
          C.state.resetAll(); toast('Backup restored.');
          m.close(); C.router.go('#/home');
        };
        fr.onload = () => {
          let file;
          try { file = Store.parse(fr.result); } catch (e) { return notBackup(); }
          if (App.models.backend.isBackup(file)) C.account.openBackup(file, text => restore(Store.parse(text)));
          else restore(file); // backups made before passwords were added are not encrypted
        };
        fr.readAsText(f);
      });
    }
  };

  App.controllers.data = DataController;
})(window.App);
