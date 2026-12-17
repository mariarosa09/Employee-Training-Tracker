/* Model: Employee, employee profiles and their professional development records. */
(function (App) {
  'use strict';
  const { str, norm, uid, uniqSorted, byName, byDateDesc, dateKey } = App.core.utils;
  const db = () => App.models.store.db;

  function arrOf(a) {
    return Array.isArray(a) ? a.filter(x => x && typeof x === 'object').map(x => ({ ...x, id: str(x.id) || uid('r') })) : [];
  }

  const Employee = {
    /** Clean one employee object. Employee ID, department and status are kept for old data but no longer entered. */
    normalize(e) {
      const r = e.resume && typeof e.resume === 'object' ? e.resume : {};
      return {
        id: str(e.id) || uid('emp'),
        empId: str(e.empId), name: str(e.name) || 'Unnamed employee',
        position: str(e.position), department: str(e.department),
        status: str(e.status) || 'Regular', dateHired: str(e.dateHired),
        email: str(e.email), phone: str(e.phone), address: str(e.address),
        emergency: str(e.emergency), notes: str(e.notes),
        photo: typeof e.photo === 'string' && e.photo.startsWith('data:image') ? e.photo : '',
        isSample: !!e.isSample, createdAt: Number(e.createdAt) || Date.now(),
        resume: {
          summary: str(r.summary), objective: str(r.objective), background: str(r.background),
          education: arrOf(r.education), employment: arrOf(r.employment), skills: arrOf(r.skills),
          file: r.file && r.file.name ? r.file : null
        },
        conferences: arrOf(e.conferences), certifications: arrOf(e.certifications),
        organizations: arrOf(e.organizations), projects: arrOf(e.projects), experience: arrOf(e.experience),
        others: arrOf(e.others), trainings: arrOf(e.trainings)
      };
    },

    all() { return db().employees; },
    sorted() { return [...db().employees].sort(byName); },
    byId(id) { return db().employees.find(e => e.id === id); },
    positions() { return uniqSorted(db().employees.map(e => e.position)); },
    countByPosition(p) { return db().employees.filter(e => e.position === p).length; },

    /** Internal reference number, generated automatically (no longer typed in). */
    nextEmpId() {
      let max = 0;
      db().employees.forEach(e => { const m = e.empId.match(/(\d+)\s*$/); if (m) max = Math.max(max, +m[1]); });
      return 'EMP-' + String(max + 1).padStart(4, '0');
    },

    /** Directory listing: search by name or position, filter by position, then sort (ties go A–Z by name). */
    directory({ q = '', pos = '', sort = 'name-asc' } = {}) {
      const s = norm(q);
      const most = key => (a, b) => b[key].length - a[key].length;
      const sorters = {
        'name-asc': byName, 'name-desc': (a, b) => byName(b, a),
        // Employees without a position go last.
        position: (a, b) => !a.position - !b.position || a.position.localeCompare(b.position),
        trainings: most('trainings'), certifications: most('certifications'), hired: byDateDesc('dateHired')
      };
      const by = sorters[sort] || byName;
      return db().employees
        .filter(e => (!s || norm(e.name).includes(s) || norm(e.position).includes(s)) && (!pos || e.position === pos))
        .sort((a, b) => by(a, b) || byName(a, b));
    },

    /** Profile fields from the employee form; `summary` goes to the resume. */
    applyForm(emp, d) {
      const { summary, ...rest } = d;
      Object.assign(emp, rest);
      if (summary !== undefined) emp.resume.summary = summary;
    },
    create(d) {
      const e = Employee.normalize({ id: uid('emp'), empId: Employee.nextEmpId(), status: 'Regular', createdAt: Date.now() });
      Employee.applyForm(e, d);
      db().employees.push(e);
      return e;
    },
    update(emp, d) { Employee.applyForm(emp, d); },

    /** Remove an employee and every reference to them in courses and attendance. */
    remove(emp) {
      const data = db();
      data.employees = data.employees.filter(e => e !== emp);
      data.courses.forEach(c => {
        c.registered = c.registered.filter(id => id !== emp.id);
        if (data.attendance[c.id]) delete data.attendance[c.id][emp.id];
      });
    },
    coursesOf(emp) { return db().courses.filter(c => c.registered.includes(emp.id)); },

    devSummary(emp) {
      const latest = [...emp.trainings].sort(byDateDesc('date'))[0];
      return {
        trainings: emp.trainings.length, certifications: emp.certifications.length,
        conferences: emp.conferences.length, organizations: emp.organizations.length,
        projects: emp.projects.length, latest
      };
    },
    trainingCategoryCounts(emp) {
      const counts = {};
      emp.trainings.forEach(t => { const k = t.category || 'Uncategorized'; counts[k] = (counts[k] || 0) + 1; });
      return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }));
    },
    timelineItems(emp) {
      const it = [];
      emp.trainings.forEach(t => it.push({ type: 'Training', date: t.date, title: t.title, sub: [t.category, t.courseId ? `Attendance: ${t.attendance}` : 'Manual entry'].filter(Boolean).join(' · ') }));
      emp.certifications.forEach(c => it.push({ type: 'Certification', date: c.date, title: c.name, sub: c.provider }));
      emp.conferences.forEach(c => it.push({ type: 'Conference', date: c.date, title: c.title, sub: c.category }));
      emp.organizations.forEach(o => it.push({ type: 'Organization', date: o.joined, title: `Joined ${o.name}`, sub: o.status }));
      emp.projects.forEach(p => it.push({ type: 'Project', date: p.start, title: p.title, sub: p.role }));
      return it.sort((a, b) => dateKey(b.date).localeCompare(dateKey(a.date)));
    },

    /* ---------- Generic sub-records (conferences, certifications, resume entries, …) ---------- */
    addRecord(list, d) { const item = { id: uid('r'), ...d, createdAt: Date.now() }; list.push(item); return item; },
    updateRecord(item, d) { Object.assign(item, d); },
    removeRecord(list, item) { const i = list.indexOf(item); if (i >= 0) list.splice(i, 1); },
    /** Search, filter and sort a record list. o: { q, cat, status, sort:'date-desc'|'title-asc'…, searchKeys, titleKey, dateKey } */
    queryRecords(list, o) {
      const q = norm(o.q);
      const items = list.filter(x =>
        (!q || o.searchKeys.some(k => norm(x[k]).includes(q))) &&
        (!o.cat || x.category === o.cat) && (!o.status || x.status === o.status));
      const [field, dir] = String(o.sort || 'date-desc').split('-');
      items.sort((a, b) => {
        const r = field === 'date'
          ? dateKey(a[o.dateKey]).localeCompare(dateKey(b[o.dateKey])) || str(a[o.titleKey]).localeCompare(str(b[o.titleKey]))
          : str(a[o.titleKey]).localeCompare(str(b[o.titleKey]));
        return dir === 'desc' ? -r : r;
      });
      return items;
    },
    queryProjects(emp, st) {
      const q = norm(st.q);
      return emp.projects.filter(p =>
        (!q || ['title', 'description', 'category', 'role', 'contributions', 'notes'].some(k => norm(p[k]).includes(q))) &&
        (!st.cat || p.category === st.cat)).sort(byDateDesc('start'));
    },
    otherGroups(emp, categories) {
      return categories.map(cat => ({ cat, items: emp.others.filter(o => (o.category || 'Other') === cat) }));
    },
    /** Attach an uploaded resume file (data URL); returns the previous file so a failed save can be undone. */
    setResumeFile(emp, file) { const prev = emp.resume.file; emp.resume.file = file; return prev; },
    /** Returns a duplicate-check function comparing two keys. */
    dupBy(list, keyA, keyB, msg) {
      return (d, item) => list.some(x => x !== item && norm(x[keyA]) === norm(d[keyA]) && norm(x[keyB]) === norm(d[keyB])) ? msg : '';
    },

    /* ---------- Sample data ---------- */
    sampleCount() { return db().employees.filter(e => e.isSample).length; }
  };

  App.models.employee = Employee;
})(window.App);
