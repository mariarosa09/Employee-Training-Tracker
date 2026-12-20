/* Controller: add, edit and delete employees (used by Home and the profile page). */
(function (App) {
  'use strict';
  const { $, esc, plural, resumeFileError } = App.core.utils;

  const EmployeeController = {
    /** Employee ID, department and employment status are not entered (ID is generated automatically). */
    fields() {
      return [
        { key: 'photo', label: 'Profile picture', type: 'photo', full: true, help: 'Shown on the directory card. JPG, PNG or WebP; resized automatically.' },
        { key: 'name', label: 'Full name', required: true },
        { key: 'position', label: 'Current position', required: true, placeholder: 'e.g. Senior Project Manager', suggestions: App.models.employee.positions() },
        { key: 'summary', label: 'Professional summary', type: 'textarea', rows: 3, full: true, placeholder: 'One or two sentences about this employee’s expertise.', help: 'Shown on the directory card and in the resume.' },
        { key: 'dateHired', label: 'Date hired', type: 'date' },
        { key: 'email', label: 'Email address', type: 'email', placeholder: 'name@company.com' },
        { key: 'phone', label: 'Contact number', type: 'tel', placeholder: '+63 9XX XXX XXXX' },
        { key: 'address', label: 'Address', full: true },
        { key: 'emergency', label: 'Emergency contact', full: true, placeholder: 'Name, relationship, contact number' }
      ];
    },

    /**
     * Optional resume upload inside the Add Employee dialog. Returns a function giving the chosen
     * file ({ name, size, type, data, uploadedAt }) or null.
     */
    wireResumeField(form) {
      const P = App.views.profile, toast = App.views.components.toast;
      const box = $('[data-resume-pick]', form);
      let picked = null, pending = null, turn = 0;
      const draw = () => { box.innerHTML = picked ? P.pickedFile(picked) : P.uploader(null); };
      const pick = file => {
        if (!file) return;
        const bad = resumeFileError(file);
        if (bad) return toast(bad, 'error', 5000);
        const mine = ++turn;
        pending = new Promise(resolve => {
          const fr = new FileReader();
          fr.onerror = () => { if (mine === turn) toast('The file could not be read.', 'error'); resolve(); };
          fr.onload = () => {
            if (mine === turn) {
              picked = { name: file.name, size: file.size, type: file.type, data: fr.result, uploadedAt: Date.now() };
              draw();
              $('[data-resume-file]', box).focus({ preventScroll: true });
            }
            resolve();
          };
          fr.readAsDataURL(file);
        });
      };
      box.addEventListener('change', e => {
        const input = e.target.closest('[data-resume-file]');
        if (input) { pick(input.files[0]); input.value = ''; }
      });
      box.addEventListener('click', e => {
        if (!e.target.closest('[data-act="unpick"]')) return;
        turn++; picked = null; draw();
        $('[data-resume-file]', box).focus({ preventScroll: true });
      });
      const mark = on => { const z = $('[data-dropzone]', box); if (z) z.classList.toggle('drag', on); };
      box.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; mark(true); });
      box.addEventListener('dragleave', e => { if (!box.contains(e.relatedTarget)) mark(false); });
      box.addEventListener('drop', e => {
        e.preventDefault(); mark(false);
        const files = e.dataTransfer.files;
        if (files.length > 1) return toast('Only one resume file can be uploaded. Drop a single file.', 'warn');
        pick(files[0]);
      });
      return async () => { await pending; return picked; };
    },

    openForm(emp) {
      const { modal, components } = App.views;
      const Store = App.models.store, Emp = App.models.employee, Router = App.controllers.router;
      const isNew = !emp;
      const fields = EmployeeController.fields();
      let getResume = null;
      if (isNew) fields.push({ key: 'resumeFile', label: 'Resume (optional)', type: 'custom', full: true, html: `<div class="resume-pick" data-resume-pick>${App.views.profile.uploader(null)}</div>` });
      modal.form({
        title: isNew ? 'Add Employee' : 'Edit Employee', fields, size: 'lg',
        values: emp ? { ...emp, summary: emp.resume.summary } : {},
        submitLabel: isNew ? 'Add Employee' : 'Save Changes',
        exists: isNew ? undefined : () => Emp.all().includes(emp),
        onReady(form) { if (isNew) getResume = EmployeeController.wireResumeField(form); },
        async onSubmit(d) {
          if (!await EmployeeController.confirmNotDuplicate(d, emp)) return false;
          if (isNew) {
            const file = await getResume();
            let e = Emp.create(d);
            if (file) Emp.setResumeFile(e, file);
            if (!await Store.save(!!file)) {
              if (!file) return false;
              // Browser storage is full: add the employee again, without the file.
              e = Emp.create(d);
              if (!await Store.save()) return false;
              components.toast('The resume file was not saved because browser storage is full. The employee was still added.', 'warn', 6000);
            }
            components.toast(`${e.name} was added to the directory.`);
            Router.go('#/employee/' + e.id);
          } else {
            Emp.update(emp, d);
            if (!await Store.save()) return false;
            components.toast('Employee information updated.');
            Router.route();
          }
        }
      });
    },

    /** Ask before saving someone who looks like an employee already listed. Resolves true to go ahead. */
    async confirmNotDuplicate(d, emp) {
      const found = App.models.employee.findDuplicates(d, emp);
      if (!found.length) return true;
      const shown = found.slice(0, 5);
      return App.views.modal.confirm({
        title: 'Possible duplicate employee', confirmLabel: emp ? 'Save anyway' : 'Add anyway',
        message: `<p><strong>${esc(d.name)}</strong> looks like ${found.length === 1 ? 'an employee' : 'employees'} already in the directory:</p>
          <ul>${shown.map(x => `<li><strong>${esc(x.e.name)}</strong>${x.e.position ? `, ${esc(x.e.position)}` : ''}: same ${esc(x.same.join(' and '))}</li>`).join('')}</ul>
          ${found.length > shown.length ? `<p>And ${found.length - shown.length} more.</p>` : ''}
          <p>If this is a different person, you can continue.</p>`
      });
    },

    async remove(emp) {
      if (!emp) return;
      const { modal, components } = App.views;
      const courses = App.models.employee.coursesOf(emp);
      const ok = await modal.confirm({
        title: 'Delete employee?', danger: true, confirmLabel: 'Delete employee',
        message: `<p>Delete <strong>${esc(emp.name)}</strong>${emp.position ? ` (${esc(emp.position)})` : ''}?</p>
          <p>This removes their profile, resume, and all professional development records${courses.length ? `, and removes them from ${plural(courses.length, 'training course attendance list')}` : ''}. This cannot be undone.</p>`
      });
      if (!ok) return;
      App.models.employee.remove(emp);
      if (!await App.models.store.save()) return;
      App.controllers.state.dropEmployee(emp.id);
      components.toast(`${emp.name} was deleted.`);
      const Router = App.controllers.router;
      if (location.hash.startsWith('#/employee/')) Router.go('#/home'); else Router.route();
    }
  };

  App.controllers.employee = EmployeeController;
})(window.App);
