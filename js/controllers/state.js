/* Controller: UI state shared across pages (filters, unsaved attendance drafts). */
(function (App) {
  'use strict';
  const { PAGE_SIZE, ATT_STATUSES } = App.core.constants;
  const db = () => App.models.store.db;

  const ui = {
    home: { q: '', pos: '', sort: 'name-asc', limit: PAGE_SIZE },
    sections: {},
    timeline: 'All',
    training: { q: '', cat: '', status: '', year: '', from: '', to: '', sort: 'date', dir: 'desc', calMonth: '', calDay: '', openLists: {} },
    // dateBy: '', 'date', 'month' or 'year'; period: the chosen YYYY-MM-DD, YYYY-MM or YYYY
    history: { q: '', status: '', cat: '', pos: '', dateBy: '', period: '', empId: '', courseId: '', sort: 'date', dir: 'desc' },
    reports: { tab: 'training', training: { year: '', cat: '', status: '', provider: '', pos: '' }, views: { trend: 'month', courses: 'most', employees: 'most' }, empId: '', pos: '', sort: 'name', dir: 'asc' },
    drafts: {},
    attFilters: {}
  };

  const State = {
    ui,
    resetHistoryFilters() {
      Object.assign(ui.history, { q: '', status: '', cat: '', pos: '', dateBy: '', period: '', empId: '', courseId: '' });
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
    /** Run a change to the saved data, then put this page's own unsaved marks back on top of the new saved ones. */
    async keepDrafts(change) {
      const mine = Object.keys(ui.drafts).map(id => { const c = App.models.course.byId(id); return [id, c ? State.draftChanges(c) : []]; });
      await change();
      mine.forEach(([id, changes]) => {
        const c = App.models.course.byId(id);
        if (!c) return State.dropCourse(id);
        const map = { ...(db().attendance[id] || {}) };
        changes.forEach(x => { if (!c.registered.includes(x.id)) return; if (x.to) map[x.id] = x.to; else delete map[x.id]; });
        ui.drafts[id].map = map;
      });
    },
    /** Put unsaved marks into the records before locking. */
    holdDrafts() {
      const held = { ...db().prefs.heldDrafts };
      db().courses.forEach(c => { const ch = State.draftChanges(c); if (ch.length) held[c.id] = { ...held[c.id], ...Object.fromEntries(ch.map(x => [x.id, x.to || ''])) }; });
      db().prefs.heldDrafts = held;
    },
    /** Bring back marks kept by holdDrafts. Returns true if there were any. */
    restoreDrafts() {
      const held = db().prefs.heldDrafts;
      if (!held) return false;
      delete db().prefs.heldDrafts;
      Object.entries(held).forEach(([id, marks]) => {
        const c = App.models.course.byId(id);
        if (!c) return;
        const { map } = State.getDraft(c);
        Object.entries(marks || {}).forEach(([emp, st]) => {
          if (!c.registered.includes(emp)) return;
          if (ATT_STATUSES.includes(st)) map[emp] = st; else delete map[emp];
        });
      });
      return true;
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
