/* Model: Attendance, course attendance, registrations, and the sync with employee training records. */
(function (App) {
  'use strict';
  const { ATT_STATUSES, ATTENDED } = App.core.constants;
  const { str, norm, uid, dateKey, validDateOrYear, sortRows, byName } = App.core.utils;
  const db = () => App.models.store.db;
  const Emp = () => App.models.employee;
  const Course = () => App.models.course;

  const Attendance = {
    marksFor(courseId) { return db().attendance[courseId] || {}; },

    /**
     * Make employee training records match the course's Present/Late marks. A cancelled course gives no training records;
     * its marks, and any note written on a record, are kept so they return if the course is no longer cancelled.
     */
    syncCourse(courseId) {
      const c = Course().byId(courseId);
      if (!c) return;
      const data = db();
      const att = data.attendance[courseId] || (data.attendance[courseId] = {});
      const cancelled = c.status === 'Cancelled';
      data.employees.forEach(emp => {
        const status = !cancelled && c.registered.includes(emp.id) ? att[emp.id] : undefined;
        const linked = emp.trainings.filter(t => t.courseId === courseId);
        if (ATTENDED.includes(status)) {
          let rec = linked[0];
          if (!rec) {
            rec = { id: uid('tr'), courseId, notes: c.keptNotes[emp.id] ?? (c.notes || ''), createdAt: Date.now() };
            delete c.keptNotes[emp.id];
            emp.trainings.push(rec);
          }
          rec.title = c.title; rec.date = c.date; rec.category = c.category; rec.attendance = status;
          if (linked.length > 1) emp.trainings = emp.trainings.filter(t => t.courseId !== courseId || t === rec);
        } else if (linked.length) {
          if (cancelled && linked[0].notes !== c.notes) c.keptNotes[emp.id] = linked[0].notes;
          emp.trainings = emp.trainings.filter(t => t.courseId !== courseId);
        }
      });
    },
    syncAll() {
      const data = db();
      const ids = new Set(data.courses.map(c => c.id));
      data.employees.forEach(e => e.trainings.forEach(t => {
        if (t.courseId && !ids.has(t.courseId)) { t.courseId = null; delete t.attendance; }
      }));
      data.courses.forEach(c => Attendance.syncCourse(c.id));
    },

    /** Set (or clear with '') one employee's mark; registers them if needed. */
    setMark(courseId, empId, status) {
      const c = Course().byId(courseId);
      if (!c) return;
      const att = db().attendance[courseId] || (db().attendance[courseId] = {});
      if (status) { if (!c.registered.includes(empId)) c.registered.push(empId); att[empId] = status; } else delete att[empId];
      Attendance.syncCourse(courseId);
    },

    /** Differences between an unsaved draft map and the saved marks. */
    changes(c, draftMap) {
      if (!draftMap) return [];
      const saved = db().attendance[c.id] || {};
      return c.registered.filter(id => (draftMap[id] || '') !== (saved[id] || '')).map(id => ({ id, from: saved[id] || '', to: draftMap[id] || '' }));
    },
    /** Summarise a change list for the save confirmation. */
    changeImpact(ch, c) {
      const counts = c.status !== 'Cancelled';
      const toAttended = !counts ? 0 : ch.filter(x => ATTENDED.includes(x.to) && !ATTENDED.includes(x.from)).length;
      const fromAttended = !counts ? 0 : ch.filter(x => ATTENDED.includes(x.from) && !ATTENDED.includes(x.to)).length;
      const tally = ATT_STATUSES.map(s => [s, ch.filter(x => x.to === s).length]).filter(x => x[1]).map(([s, n]) => `${n} ${s}`);
      const cleared = ch.filter(x => !x.to).length;
      if (cleared) tally.push(`${cleared} cleared`);
      return { toAttended, fromAttended, tally };
    },
    saveCourseMarks(c, draftMap) {
      const clean = {};
      c.registered.forEach(id => { if (ATT_STATUSES.includes(draftMap[id])) clean[id] = draftMap[id]; });
      db().attendance[c.id] = clean;
      Attendance.syncCourse(c.id);
    },

    /* ---------- Registrations ---------- */
    removedWithMarks(c, selectedIds) {
      const att = db().attendance[c.id] || {};
      return c.registered.filter(id => !selectedIds.has(id) && att[id]);
    },
    setRegistrants(c, selectedIds) {
      const removed = c.registered.filter(id => !selectedIds.has(id));
      const att = db().attendance[c.id] || {};
      c.registered = db().employees.filter(e => selectedIds.has(e.id)).map(e => e.id);
      removed.forEach(id => { delete att[id]; });
      Attendance.syncCourse(c.id);
      return removed;
    },
    registrantCandidates({ q = '', pos = '' } = {}) {
      const s = norm(q);
      return db().employees.filter(e => (!s || norm(e.name).includes(s) || norm(e.position).includes(s)) && (!pos || e.position === pos))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    /** Registered employees of a course, filtered for the attendance checklist. */
    checklist(c, af, draftMap) {
      const q = norm(af.q), saved = Attendance.marksFor(c.id);
      // Status sorts by the saved marks, so a row stays in place while attendance is being marked.
      const value = { position: e => e.position, status: e => { const i = ATT_STATUSES.indexOf(saved[e.id]); return i < 0 ? '' : i; } }[af.sort] || (e => e.name);
      return sortRows(c.registered.map(id => Emp().byId(id)).filter(Boolean)
        .filter(e => (!q || norm(e.name).includes(q) || norm(e.position).includes(q)) &&
          (!af.pos || e.position === af.pos) &&
          (!af.status || (af.status === 'none' ? !draftMap[e.id] : draftMap[e.id] === af.status))), value, af.dir, byName);
    },

    /* ---------- History ---------- */
    rows() {
      const rows = [];
      db().courses.forEach(c => {
        const att = db().attendance[c.id] || {};
        c.registered.forEach(empId => {
          const st = att[empId];
          if (!st) return;
          const e = Emp().byId(empId);
          if (!e) return;
          const rec = e.trainings.find(t => t.courseId === c.id);
          rows.push({ emp: e, course: c, status: st, notes: rec ? rec.notes : '' });
        });
      });
      return rows;
    },
    filter(rows, s) {
      const q = norm(s.q);
      return rows.filter(r =>
        (!q || norm(r.emp.name).includes(q)) &&
        (!s.status || r.status === s.status) && (!s.cat || r.course.category === s.cat) &&
        (!s.period || str(r.course.date).startsWith(s.period)) &&
        (!s.pos || r.emp.position === s.pos) && (!s.empId || r.emp.id === s.empId) && (!s.courseId || r.course.id === s.courseId));
    },
    sort(rows, s) {
      const key = { name: r => r.emp.name, position: r => r.emp.position, course: r => r.course.title, date: r => dateKey(r.course.date), category: r => r.course.category, status: r => r.status }[s.sort] || (r => dateKey(r.course.date));
      return sortRows(rows, key, s.dir, (a, b) => byName(a.emp, b.emp));
    },
    historyHeaders: ['Employee Name', 'Position', 'Training Course', 'Training Category', 'Date', 'Attendance Status', 'Notes'],
    historyRow: r => [r.emp.name, r.emp.position, r.course.title, r.course.category, r.course.date, r.status, r.notes],

    /* ---------- Employee training records (manual or linked to a course) ---------- */
    /** Number of other attendees whose records change if a linked course is edited from a training record. */
    otherAttendees(c, emp) {
      const mine = c.registered.includes(emp.id) && ATTENDED.includes((db().attendance[c.id] || {})[emp.id]) ? 1 : 0;
      return Math.max(0, Course().stats(c).attended - mine);
    },
    linkedCourseDiffers(c, d) { return c.title !== d.title || c.date !== d.date || c.category !== d.category; },

    /**
     * Save a training record. Returns { ok, msg?, key?, existed?, unlinked? }.
     * `updateCourse` must be true when the linked course's details differ and the user agreed to update it.
     */
    saveTrainingRecord(emp, rec, d, updateCourse) {
      const prevCourse = rec ? rec.courseId : null;
      if (d.courseId) {
        const c = Course().byId(d.courseId);
        if (!c) return { ok: false, msg: 'That training course no longer exists.' };
        if (c.status === 'Cancelled') return { ok: false, key: 'courseId', msg: 'That training course was cancelled, so it cannot be added as completed training.' };
        if (updateCourse) {
          if (!validDateOrYear(d.date)) return { ok: false, key: 'date', msg: 'Enter a valid date.' };
          Object.assign(c, { title: d.title, date: d.date, category: d.category });
        }
        if (prevCourse && prevCourse !== d.courseId) Attendance.setMark(prevCourse, emp.id, '');
        if (rec && !prevCourse) emp.trainings = emp.trainings.filter(t => t !== rec);
        const existed = emp.trainings.some(t => t.courseId === c.id);
        Attendance.setMark(c.id, emp.id, d.attendance || 'Present');
        Attendance.syncCourse(c.id);
        const linked = emp.trainings.find(t => t.courseId === c.id);
        if (linked) linked.notes = d.notes;
        return { ok: true, linked: true, existed: !rec && existed, changedCourses: [prevCourse, c.id].filter(Boolean) };
      }
      if (emp.trainings.some(t => t !== rec && norm(t.title) === norm(d.title) && t.date === d.date))
        return { ok: false, key: 'title', msg: 'A training record with this title and date already exists for this employee.' };
      if (prevCourse) Attendance.setMark(prevCourse, emp.id, '');
      if (rec && !prevCourse) Object.assign(rec, { title: d.title, date: d.date, category: d.category, notes: d.notes });
      else emp.trainings.push({ id: uid('tr'), courseId: null, title: d.title, date: d.date, category: d.category, notes: d.notes, createdAt: Date.now() });
      return { ok: true, linked: false, unlinked: !!prevCourse, changedCourses: prevCourse ? [prevCourse] : [] };
    },
    deleteTrainingRecord(emp, rec) {
      const courseId = rec.courseId && Course().byId(rec.courseId) ? rec.courseId : null;
      if (courseId) Attendance.setMark(courseId, emp.id, '');
      emp.trainings = emp.trainings.filter(t => t !== rec);
      return courseId;
    }
  };

  App.models.attendance = Attendance;
})(window.App);
