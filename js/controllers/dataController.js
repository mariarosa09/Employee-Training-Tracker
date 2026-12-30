/* Controller: Data & Backup dialog (backup, restore, delete all records). */
(function (App) {
  'use strict';
  const { $, plural, todayISO } = App.core.utils;

  const DataController = {
    open() {
      const Store = App.models.store, V = App.views, C = App.controllers;
      const toast = (...a) => V.components.toast(...a);
      const m = V.modal.open({
        title: 'Data & Backup', size: 'md',
        body: V.data.body({ employees: Store.db.employees.length, courses: Store.db.courses.length, bytes: Store.sizeBytes() }),
        footer: '<button type="button" class="btn btn-primary" data-close>Done</button>'
      });
      m.el.addEventListener('click', async ev => {
        const b = ev.target.closest('[data-a]');
        if (!b) return;
        const a = b.dataset.a;
        if (a === 'backup') {
          const B = App.models.backend, file = `training-tracker-backup-${todayISO()}.json`;
          if (B.cloud && !B.passwordKnown()) { // logged in with Google: the file gets a password of its own
            return C.account.backupPassword(async pw => {
              V.print.download(file, await B.makeBackup(Store.toJSON(), pw), 'application/json');
              toast('Encrypted backup downloaded. It opens with the password you just chose.', 'success', 6000);
            });
          }
          V.print.download(file, await B.makeBackup(Store.toJSON()), 'application/json');
          toast(B.cloud ? 'Encrypted backup downloaded. It opens with your current password.' : 'Encrypted backup downloaded. It opens with your current password or recovery key.', 'success', 6000);
        } else if (a === 'reset') {
          if (!await V.modal.confirm({ title: 'Delete all records?', danger: true, confirmLabel: 'Delete all records', message: `<p>This deletes <strong>all</strong> employees, courses and attendance records ${App.models.backend.cloud ? 'for everyone in your team' : 'in this browser'}. It cannot be undone, except by restoring a backup.</p>` })) return;
          Store.replace(Store.normalize({ employees: [], courses: [] })); // if saving fails, the last saved records come back
          if (!await Store.save()) return;
          C.state.resetAll(); m.close(); toast('All records deleted.'); C.router.go('#/home');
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
