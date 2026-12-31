/* Model: Employee, employee profiles and their professional development records. */
(function (App) {
  'use strict';
  const { str, norm, uid, uniqSorted, byName, byDateDesc, dateKey, sortRows, splitSort, byText } = App.core.utils;
  const { SKILL_CATEGORY } = App.core.constants;
  const db = () => App.models.store.db;

  function arrOf(a) {
    return Array.isArray(a) ? a.filter(x => x && typeof x === 'object').map(x => ({ ...x, id: str(x.id) || uid('r') })) : [];
  }

  /**
   * Relevant skills live in the resume only; Others shows that same list. Older data could also hold
   * "Relevant Skill" entries in Others, so those move to the resume. A skill already listed there only
   * receives the date and details it lacks.
   */
  function joinSkills(e) {
    const isSkill = o => o.category === SKILL_CATEGORY;
    e.others.filter(isSkill).forEach(o => {
      const same = e.resume.skills.find(s => norm(s.name) === norm(o.title));
      if (!same) return e.resume.skills.push({ id: o.id, type: 'Other Competency', name: str(o.title), level: '', date: str(o.date), details: str(o.details), createdAt: o.createdAt });
      if (!same.date) same.date = str(o.date);
      if (!same.details) same.details = str(o.details);
      else if (o.details && norm(o.details) !== norm(same.details)) same.details += '\n' + o.details;
    });
    e.others = e.others.filter(o => !isSkill(o));
    return e;
  }

  /** Name for comparing people: ignores capitals, accents, punctuation, single initials and word order. */
  const nameKey = v => {
    const words = norm(v).normalize('NFD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const full = words.filter(w => w.length > 1);
    return (full.length ? full : words).sort().join(' ');
  };
  /** Last ten digits of a phone number, so "+63 917..." and "0917..." match. Too short to compare: ''. */
  const phoneKey = v => { const n = str(v).replace(/\D/g, ''); return n.length < 7 ? '' : n.slice(-10); };
  const PERSON_KEYS = [['name', 'name', nameKey], ['email', 'email address', norm], ['phone', 'contact number', phoneKey]];

  const PHOTO_DATA = /^data:image\/(png|jpeg|webp|gif);base64,/;
  const FILE_TYPES = {
    pdf: 'application/pdf', doc: 'application/msword', rtf: 'application/rtf', txt: 'text/plain',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  };
  /**
   * A resume file safe to keep, or null. Only embedded data is accepted (never a web address), and its type comes
   * from the extension, so a web page renamed to .pdf in a tampered backup cannot open as a page inside the app.
   */
  function cleanFile(f) {
    if (!f || typeof f !== 'object') return null;
    const type = FILE_TYPES[(/\.([a-z]+)$/i.exec(str(f.name)) || [])[1]?.toLowerCase()];
    const data = /^data:[^,]*;base64,([A-Za-z0-9+/=]+)$/.exec(str(f.data));
    const ref = App.core.utils.FILE_REF.test(str(f.ref)) && str(f.ref).includes('/files/') ? str(f.ref) : ''; // kept in Supabase Storage
    if (!type || (!data && !ref)) return null;
    const keep = data ? { data: `data:${type};base64,${data[1]}` } : { ref };
    return { name: str(f.name), size: Number(f.size) || 0, type, ...keep, uploadedAt: Number(f.uploadedAt) || 0 };
  }

  const Employee = {
    /** Clean one employee object. Employee ID, department and status are kept for old data but no longer entered. */
    normalize(e) {
      const r = e.resume && typeof e.resume === 'object' ? e.resume : {};
      return joinSkills({
        id: str(e.id) || uid('emp'),
        empId: str(e.empId), name: str(e.name) || 'Unnamed employee',
        position: str(e.position), department: str(e.department),
        status: str(e.status) || 'Regular', dateHired: str(e.dateHired),
        email: str(e.email), phone: str(e.phone), address: str(e.address),
        emergency: str(e.emergency), notes: str(e.notes),
        photo: PHOTO_DATA.test(str(e.photo)) || (App.core.utils.FILE_REF.test(str(e.photo)) && str(e.photo).includes('/photos/')) ? e.photo : '',
        isSample: !!e.isSample, createdAt: Number(e.createdAt) || Date.now(),
        resume: {
          summary: str(r.summary), objective: str(r.objective), background: str(r.background),
          education: arrOf(r.education), employment: arrOf(r.employment), skills: arrOf(r.skills),
          file: cleanFile(r.file)
        },
        conferences: arrOf(e.conferences), certifications: arrOf(e.certifications),
        organizations: arrOf(e.organizations), projects: arrOf(e.projects), experience: arrOf(e.experience),
        others: arrOf(e.others), trainings: arrOf(e.trainings)
      });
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
      const by = splitSort(sort);
      const value = {
        position: e => e.position, trainings: e => e.trainings.length, certifications: e => e.certifications.length, hired: e => dateKey(e.dateHired)
      }[by.sort] || (e => e.name);
      return sortRows(db().employees
        .filter(e => (!s || norm(e.name).includes(s) || norm(e.position).includes(s)) && (!pos || e.position === pos)), value, by.dir, byName);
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
    /**
     * Employees who share a name, email address or contact number with the form data: [{ e, same: [label] }], best match first.
     * When editing `emp`, only the details that were changed are compared.
     */
    findDuplicates(d, emp) {
      const keys = PERSON_KEYS.map(([k, label, key]) => [k, label, key, key(d[k])]).filter(([k, , key, v]) => v && !(emp && key(emp[k]) === v));
      return db().employees.filter(e => e !== emp)
        .map(e => ({ e, same: keys.filter(([k, , key, v]) => key(e[k]) === v).map(x => x[1]) }))
        .filter(x => x.same.length).sort((a, b) => b.same.length - a.same.length || byName(a.e, b.e));
    },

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
    /** Search, filter and sort a record list. o: { q, cat, status, sort:'date-desc'|'title-asc'|'notes-asc'…, searchKeys, titleKey, dateKey } */
    queryRecords(list, o) {
      const q = norm(o.q);
      const items = list.filter(x =>
        (!q || o.searchKeys.some(k => norm(x[k]).includes(q))) &&
        (!o.cat || x.category === o.cat) && (!o.status || x.status === o.status));
      const { sort, dir } = splitSort(o.sort || 'date-desc');
      const value = { date: x => dateKey(x[o.dateKey]), title: x => x[o.titleKey] }[sort] || (x => x[sort]);
      return sortRows(items, value, dir, byText(o.titleKey));
    },
    queryProjects(emp, st) {
      const q = norm(st.q);
      return emp.projects.filter(p =>
        (!q || ['title', 'description', 'category', 'role', 'contributions', 'notes'].some(k => norm(p[k]).includes(q))) &&
        (!st.cat || p.category === st.cat)).sort(byDateDesc('start'));
    },
    /** Others entries by category. The Relevant Skill group is the resume's skill list, in the same shape. */
    otherGroups(emp, categories) {
      return categories.map(cat => ({
        cat,
        items: cat === SKILL_CATEGORY
          ? emp.resume.skills.map(s => ({ id: s.id, category: cat, title: s.name, type: s.type || 'Other Competency', level: s.level, date: s.date, details: s.details }))
          : emp.others.filter(o => (o.category || 'Other') === cat)
      }));
    },
    otherCount(emp) { return emp.others.length + emp.resume.skills.length; },
    /** Add or change an entry from the Others form. Skills are kept in the resume, so changing the category can move it. */
    saveOther(emp, id, d) {
      const { title, category, type, level, date, details } = d, skills = emp.resume.skills;
      const toSkill = category === SKILL_CATEGORY;
      const [to, from] = toSkill ? [skills, emp.others] : [emp.others, skills];
      const data = toSkill ? { name: title, type, level, date, details } : { title, category, date, details };
      const item = id && to.find(x => x.id === id);
      if (item) return Employee.updateRecord(item, data);
      Employee.addRecord(to, data);
      Employee.removeRecord(from, id && from.find(x => x.id === id));
    },
    /** Message when the entry is already listed, otherwise ''. */
    otherDuplicate(emp, id, d) {
      if (d.category === SKILL_CATEGORY) return emp.resume.skills.some(s => s.id !== id && norm(s.name) === norm(d.title)) ? 'This skill is already listed.' : '';
      return emp.others.some(o => o.id !== id && o.category === d.category && norm(o.title) === norm(d.title)) ? 'This entry already exists in that category.' : '';
    },
    /** Attach an uploaded resume file (data URL); returns the previous file so a failed save can be undone. */
    setResumeFile(emp, file) { const prev = emp.resume.file; emp.resume.file = cleanFile(file); return prev; },
    /** Returns a duplicate-check function comparing two keys. */
    dupBy(list, keyA, keyB, msg) {
      return (d, item) => list.some(x => x !== item && norm(x[keyA]) === norm(d[keyA]) && norm(x[keyB]) === norm(d[keyB])) ? msg : '';
    },

    /* ---------- Sample data ---------- */
    sampleCount() { return db().employees.filter(e => e.isSample).length; }
  };

  App.models.employee = Employee;
})(window.App);
