/* Controller: UI state shared across pages (filters, unsaved attendance drafts). */
(function (App) {
  'use strict';
  const { PAGE_SIZE } = App.core.constants;
  const db = () => App.models.store.db;

  const ui = {
    home: { q: '', pos: '', sort: 'name-asc', limit: PAGE_SIZE },
    sections: {},
    timeline: 'All',
    training: { q: '', cat: '', status: '', year: '', from: '', to: '', sort: 'date-desc' },
    history: { q: '', courseQ: '', status: '', cat: '', year: '', pos: '', empId: '', courseId: '', sort: 'date', dir: 'desc', limit: 100 },
    reports: { tab: 'training', year: '', empId: '', pos: '' },
    drafts: {},
    attFilters: {}
  };

  const State = {
    ui,
    resetHistoryFilters() {
      Object.assign(ui.history, { q: '', courseQ: '', status: '', cat: '', year: '', pos: '', empId: '', courseId: '', limit: 100 });
    },
    /** Unsaved attendance marks for a course (created from the saved marks on first use). */
    getDraft(c) {
      return ui.drafts[c.id] || (ui.drafts[c.id] = { map: { ...(db().attendance[c.id] || {}) } });
    },
    draftChanges(c) {
      const d = ui.drafts[c.id];
      return d ? App.models.attendance.changes(c, d.map) : [];
    },
    hasUnsavedDrafts() { return db().courses.some(c => State.draftChanges(c).length > 0); },
    /** After a model change, make an existing draft reflect a course's saved mark for one or all employees. */
    syncDraft(courseId, empId) {
      const d = ui.drafts[courseId];
      if (!d) return;
      const saved = db().attendance[courseId] || {};
      const ids = empId ? [empId] : Object.keys({ ...d.map, ...saved });
      ids.forEach(id => { if (saved[id]) d.map[id] = saved[id]; else delete d.map[id]; });
    },
    dropDraft(courseId) { delete ui.drafts[courseId]; },
    dropEmployee(empId) {
      Object.values(ui.drafts).forEach(d => { delete d.map[empId]; });
      if (ui.history.empId === empId) ui.history.empId = '';
      if (ui.reports.empId === empId) ui.reports.empId = '';
    },
    dropCourse(courseId) {
      delete ui.drafts[courseId];
      if (ui.history.courseId === courseId) ui.history.courseId = '';
    },
    resetAll() {
      ui.drafts = {};
      State.resetHistoryFilters();
      ui.reports.empId = '';
    }
  };

  App.controllers.state = State;
})(window.App);
