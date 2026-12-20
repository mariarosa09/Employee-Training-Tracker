/* Model: Course, training courses and training categories. */
(function (App) {
  'use strict';
  const { COURSE_STATUSES, ATT_STATUSES } = App.core.constants;
  const { str, norm, uid, pct, todayISO, uniqSorted, yearOf, byDateDesc, dateKey, sortRows, byText } = App.core.utils;
  const db = () => App.models.store.db;
  const byStart = (a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`);

  const Course = {
    normalize(c) {
      return {
        id: str(c.id) || uid('crs'), title: str(c.title) || 'Untitled course',
        category: str(c.category) || 'Other', description: str(c.description),
        provider: str(c.provider), date: str(c.date), start: str(c.start), end: str(c.end),
        venue: str(c.venue), status: COURSE_STATUSES.includes(c.status) ? c.status : 'Upcoming',
        notes: str(c.notes),
        registered: Array.isArray(c.registered) ? [...new Set(c.registered.map(String))] : [],
        keptNotes: Object.fromEntries(Object.entries(c.keptNotes && typeof c.keptNotes === 'object' ? c.keptNotes : {}).map(([id, v]) => [id, str(v)])),
        isSample: !!c.isSample, createdAt: Number(c.createdAt) || Date.now()
      };
    },

    all() { return db().courses; },
    byId(id) { return db().courses.find(c => c.id === id); },
    newestFirst() { return [...db().courses].sort(byDateDesc('date')); },
    years() { return uniqSorted(db().courses.map(c => yearOf(c.date))).reverse(); },
    providers() { return uniqSorted(db().courses.map(x => x.provider)); },
    venues() { return uniqSorted(db().courses.map(x => x.venue)); },
    findDuplicate(d, except) { return db().courses.find(x => x !== except && norm(x.title) === norm(d.title) && x.date === d.date); },

    create(d) {
      const c = Course.normalize({ ...d, id: uid('crs'), registered: [], createdAt: Date.now() });
      db().courses.push(c);
      db().attendance[c.id] = {};
      return c;
    },
    update(c, d) {
      Object.assign(c, d);
      App.models.attendance.syncCourse(c.id);
    },
    /** Delete a course; training records created from it are kept as manual entries. */
    remove(c) {
      const data = db();
      data.courses = data.courses.filter(x => x !== c);
      delete data.attendance[c.id];
      data.employees.forEach(e => e.trainings.forEach(t => { if (t.courseId === c.id) { t.courseId = null; delete t.attendance; } }));
    },

    stats(c, attMap) {
      const att = attMap || db().attendance[c.id] || {};
      const s = { registered: c.registered.length, Present: 0, Absent: 0, Late: 0, Excused: 0, unmarked: 0 };
      c.registered.forEach(id => { const st = att[id]; if (ATT_STATUSES.includes(st)) s[st]++; else s.unmarked++; });
      s.attended = s.Present + s.Late;
      s.marked = s.registered - s.unmarked;
      s.rate = pct(s.attended, s.marked); // of marked records, so employees not marked yet do not lower it
      return s;
    },
    /** Attendance of every course that was not cancelled. */
    totals() {
      return db().courses.filter(c => c.status !== 'Cancelled').reduce((a, c) => { const st = Course.stats(c); a.marked += st.marked; a.attended += st.attended; a.registered += st.registered; return a; }, { marked: 0, attended: 0, registered: 0 });
    },
    suggestStatus(date) {
      if (!date) return 'Upcoming';
      const t = todayISO();
      return date > t ? 'Upcoming' : date === t ? 'Ongoing' : 'Completed';
    },

    /** Courses dated in a month ("YYYY-MM"), earliest first. */
    inMonth(ym) { return db().courses.filter(c => c.date.startsWith(ym)).sort(byStart); },
    /** Courses still marked Ongoing, held today, or coming up. Cancelled and completed courses are left out. */
    todayAndUpcoming() {
      const t = todayISO();
      return db().courses.filter(c => c.status === 'Ongoing' || (c.status === 'Upcoming' && c.date >= t)).sort(byStart);
    },
    /** Finished courses with registered employees who have no attendance mark yet, latest first: [{ c, st }]. */
    awaitingAttendance() {
      const t = todayISO();
      return db().courses.filter(c => c.status === 'Completed' || (c.status === 'Upcoming' && c.date && c.date < t))
        .map(c => ({ c, st: Course.stats(c) })).filter(x => x.st.unmarked).sort((a, b) => byStart(b.c, a.c));
    },

    /**
     * Courses an employee has no training record for (cancelled ones left out), upcoming first, then latest first:
     * [{ c, state }]. A course given several times under one title counts as taken once any of them is, and is listed once.
     */
    untakenBy(emp) {
      const t = todayISO(), taken = new Set(emp.trainings.map(x => norm(x.title)));
      const ahead = c => c.status === 'Ongoing' || (c.status === 'Upcoming' && (!c.date || c.date >= t));
      const open = db().courses.filter(c => c.status !== 'Cancelled' && !taken.has(norm(c.title)));
      const listed = new Set();
      return [...open.filter(ahead).sort(byStart), ...open.filter(c => !ahead(c)).sort((a, b) => byStart(b, a))]
        .filter(c => !listed.has(norm(c.title)) && listed.add(norm(c.title)))
        .map(c => ({ c, state: !c.registered.includes(emp.id) ? 'Not registered' : App.models.attendance.marksFor(c.id)[emp.id] || (ahead(c) ? 'Registered' : 'Not marked') }));
    },

    /** Directory listing with filters and sort. */
    list(s) {
      const q = norm(s.q);
      const value = {
        title: c => c.title, category: c => c.category, venue: c => c.venue, status: c => COURSE_STATUSES.indexOf(c.status),
        registered: c => c.registered.length, attended: c => Course.stats(c).attended,
        rate: c => { const st = Course.stats(c); return st.marked ? st.rate : ''; } // not taken yet: last
      }[s.sort] || (c => dateKey(c.date) && `${dateKey(c.date)} ${c.start}`);
      return sortRows(db().courses.filter(c =>
        (!q || ['title', 'description', 'provider', 'venue', 'category', 'notes'].some(k => norm(c[k]).includes(q))) &&
        (!s.cat || c.category === s.cat) && (!s.status || c.status === s.status) && (!s.year || yearOf(c.date) === s.year) &&
        (!s.from || (c.date && c.date >= s.from)) && (!s.to || (c.date && c.date <= s.to))), value, s.dir, byText('title'));
    },

    /* ---------- Categories ---------- */
    categories() { return db().categories; },
    allCategoryNames() { return uniqSorted([...db().categories, ...db().courses.map(c => c.category)]); },
    ensureCategory(name) {
      const n = str(name).trim();
      if (!n) return '';
      const existing = db().categories.find(c => c.toLowerCase() === n.toLowerCase());
      if (existing) return existing;
      db().categories.push(n);
      return n;
    },
    categoryExists(name, except) { return db().categories.some(c => norm(c) === norm(name) && c !== except); },
    categoryUsage(cat) {
      const data = db();
      return data.courses.filter(c => c.category === cat).length +
        data.employees.reduce((n, e) => n + e.trainings.filter(t => t.category === cat && !t.courseId).length + e.conferences.filter(x => x.category === cat).length, 0);
    },
    addCategory(name) { db().categories.push(name); },
    replaceCategory(from, to) {
      const data = db();
      data.courses.forEach(c => { if (c.category === from) c.category = to; });
      data.employees.forEach(e => { e.trainings.forEach(t => { if (t.category === from) t.category = to; }); e.conferences.forEach(x => { if (x.category === from) x.category = to; }); });
      App.models.attendance.syncAll();
    },
    renameCategory(old, name) {
      const cats = db().categories;
      cats[cats.indexOf(old)] = name;
      Course.replaceCategory(old, name);
    },
    deleteCategory(cat) {
      const inUse = Course.categoryUsage(cat);
      db().categories = db().categories.filter(c => c !== cat);
      if (inUse) { Course.ensureCategory('Other'); Course.replaceCategory(cat, 'Other'); }
    },

    sampleCount() { return db().courses.filter(c => c.isSample).length; }
  };

  App.models.course = Course;
})(window.App);
