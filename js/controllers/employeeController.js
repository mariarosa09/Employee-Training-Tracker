/* Controller: add, edit and delete employees (used by Home and the profile page). */
(function (App) {
  'use strict';
  const { esc, plural } = App.core.utils;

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
        { key: 'emergency', label: 'Emergency contact', full: true, placeholder: 'Name, relationship, contact number' },
        { key: 'notes', label: 'Other relevant information', type: 'textarea', full: true }
      ];
    },

    openForm(emp) {
      const { modal, components } = App.views;
      const Store = App.models.store, Emp = App.models.employee, Router = App.controllers.router;
      const isNew = !emp;
      modal.form({
        title: isNew ? 'Add Employee' : 'Edit Employee', fields: EmployeeController.fields(), size: 'lg',
        values: emp ? { ...emp, summary: emp.resume.summary } : {},
        submitLabel: isNew ? 'Add Employee' : 'Save Changes',
        onSubmit(d) {
          if (isNew) {
            const e = Emp.create(d);
            Store.save();
            components.toast(`${e.name} was added to the directory.`);
            Router.go('#/employee/' + e.id);
          } else {
            Emp.update(emp, d);
            Store.save();
            components.toast('Employee information updated.');
            Router.route();
          }
        }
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
      App.controllers.state.dropEmployee(emp.id);
      App.models.store.save();
      components.toast(`${emp.name} was deleted.`);
      const Router = App.controllers.router;
      if (location.hash.startsWith('#/employee/')) Router.go('#/home'); else Router.route();
    }
  };

  App.controllers.employee = EmployeeController;
})(window.App);
