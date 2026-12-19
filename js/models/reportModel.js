/* Model: Report, statistics, report data and export datasets (no HTML). */
(function (App) {
  'use strict';
  const { ATT_STATUSES, ATTENDED, SKILL_TYPES } = App.core.constants;
  const { pct, yearOf, dateKey, byDateDesc, uniqSorted, todayISO, fileSafe, fmtTime, listLines, educationLines, newestEducation, jobPeriod, sortRows, byName } = App.core.utils;
  const db = () => App.models.store.db;
  const Emp = () => App.models.employee;
  const Course = () => App.models.course;
  const Att = () => App.models.attendance;

  /** Entries in each most/least ranking. */
  const TOP = 5;

  const Report = {
    /* ---------- Training report ---------- */
    /**
     * f: { year, cat, status, provider, pos }, all optional. With a position, only its employees are counted.
     * Cancelled courses are left out, unless the status filter asks for them.
     */
    training(f = {}) {
      const data = db(), year = f.year;
      const ofPos = id => { const e = Emp().byId(id); return !!e && e.position === f.pos; };
      const statsOf = c => Course().stats(f.pos ? { id: c.id, registered: c.registered.filter(ofPos) } : c);
      const inYear = c => !year || yearOf(c.date) === year;
      const chosen = data.courses.filter(c => (!f.cat || c.category === f.cat) && (!f.status || c.status === f.status) &&
        (!f.provider || c.provider === f.provider) && (!f.pos || c.registered.some(ofPos)));
      const matching = chosen.filter(c => f.status || c.status !== 'Cancelled');
      const courses = matching.filter(inYear), cancelled = chosen.filter(inYear).length - courses.length;
      const per = courses.map(c => ({ c, st: statsOf(c) }));
      const totals = { Present: 0, Absent: 0, Late: 0, Excused: 0, registered: 0 };
      per.forEach(({ st }) => { ATT_STATUSES.forEach(k => { totals[k] += st[k]; }); totals.registered += st.registered; });
      const marked = ATT_STATUSES.reduce((a, k) => a + totals[k], 0);
      const attended = totals.Present + totals.Late;
      const byPosition = (() => {
        const map = {};
        data.employees.forEach(e => { const k = e.position || 'Unassigned'; (map[k] || (map[k] = { attended: 0, emps: new Set(), headcount: 0 })).headcount++; });
        per.forEach(({ c }) => {
          const att = data.attendance[c.id] || {};
          c.registered.forEach(id => {
            if (!ATTENDED.includes(att[id])) return;
            const e = Emp().byId(id); if (!e) return;
            if (f.pos && e.position !== f.pos) return;
            const g = map[e.position || 'Unassigned']; g.attended++; g.emps.add(id);
          });
        });
        return Object.entries(map).filter(([label]) => !f.pos || label === f.pos).map(([label, g]) => ({ label, value: g.attended, participants: g.emps.size, headcount: g.headcount }))
          .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
      })();
      const catMap = {}, catPeriods = {}, perEmployee = [];
      // Categories are counted per year, or per quarter when one year is chosen.
      const periodOf = d => (year ? (d ? 'Q' + Math.ceil(+d.slice(5, 7) / 3) : '') : yearOf(d)) || 'No date';
      // Manual records have no course, so a status or provider filter leaves them out.
      const courseIds = new Set(courses.map(c => c.id)), linkedOnly = f.status || f.provider;
      data.employees.filter(e => !f.pos || e.position === f.pos).forEach(e => {
        const mine = e.trainings.filter(t => (!year || yearOf(t.date) === year) && (!f.cat || t.category === f.cat) && (!linkedOnly || courseIds.has(t.courseId)));
        mine.forEach(t => { const k = t.category || 'Uncategorized'; catMap[k] = (catMap[k] || 0) + 1; const p = periodOf(t.date), m = catPeriods[p] || (catPeriods[p] = {}); m[k] = (m[k] || 0) + 1; });
        perEmployee.push({ e, count: mine.length });
      });
      const held = per.filter(x => x.st.marked); // a course without any attendance mark can't be ranked
      // Attendance per month: the chosen year, or the 12 months up to the latest one with attendance.
      const months = (() => {
        const last = held.map(x => x.c.date.slice(0, 7)).filter(Boolean).sort().pop();
        if (!last) return [];
        const [y, m] = (year ? `${year}-12` : last).split('-').map(Number);
        return Array.from({ length: 12 }, (_, i) => {
          const t = new Date(y, m - 12 + i, 1), key = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`;
          const inMonth = held.filter(x => x.c.date.startsWith(key));
          return { key, courses: inMonth.length, attended: inMonth.reduce((a, x) => a + x.st.attended, 0), marked: inMonth.reduce((a, x) => a + x.st.marked, 0) };
        });
      })();
      const periods = year ? ['Q1', 'Q2', 'Q3', 'Q4'].concat(catPeriods['No date'] ? ['No date'] : []) : Object.keys(catPeriods).sort();
      const yearMap = {};
      matching.forEach(c => {
        const y = yearOf(c.date); if (!y) return;
        const st = statsOf(c);
        const o = yearMap[y] || (yearMap[y] = { courses: 0, Present: 0, Late: 0, Absent: 0, Excused: 0 });
        o.courses++; ATT_STATUSES.forEach(k => { o[k] += st[k]; });
      });
      return {
        courses, cancelled, totals, marked, attended, rate: pct(attended, marked),
        conducted: courses.filter(c => c.status === 'Completed' || c.status === 'Ongoing').length,
        most: held.filter(x => x.st.attended).sort((a, b) => b.st.attended - a.st.attended || b.st.rate - a.st.rate).slice(0, TOP),
        least: [...held].sort((a, b) => a.st.attended - b.st.attended || a.st.rate - b.st.rate).slice(0, TOP),
        // Employees by number of training courses in their records; those without any only count as "least".
        mostTrained: perEmployee.filter(x => x.count).sort((a, b) => b.count - a.count || byName(a.e, b.e)).slice(0, TOP),
        leastTrained: [...perEmployee].sort((a, b) => a.count - b.count || byName(a.e, b.e)).slice(0, TOP),
        untrained: perEmployee.filter(x => !x.count).length,
        byPos: byPosition,
        months, catPeriods: { cols: periods, cell: (cat, p) => (catPeriods[p] || {})[cat] || 0 },
        byCat: Object.entries(catMap).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
        byYear: Object.entries(yearMap).sort((a, b) => a[0].localeCompare(b[0]))
      };
    },
    /** The active training report filters as text ('' when there are none). */
    trainingFilterText(f) {
      return [['year', 'Year'], ['cat', 'Category'], ['status', 'Training status'], ['provider', 'Provider'], ['pos', 'Position']]
        .filter(([k]) => f[k]).map(([k, l]) => `${l}: ${f[k]}`).join(' · ');
    },
    /** Sectioned rows (CSV-style) for the training report. */
    trainingSections(d, f) {
      const out = [];
      const courseRow = ({ c, st }) => [c.title, c.category, c.date, st.registered, st.attended, st.rate + '%'];
      const employeeRow = ({ e, count }) => [e.name, e.position, count];
      out.push(['Training Report', Report.trainingFilterText(f) || 'All records', `Generated ${new Date().toLocaleString()}`], []);
      out.push(['Summary'], ['Metric', 'Value'],
        ['Training courses (in scope)', d.courses.length], ...(d.cancelled ? [['Cancelled training courses (not counted)', d.cancelled]] : []), ['Training courses conducted (Completed or Ongoing)', d.conducted],
        ['Total registrations', d.totals.registered], ['Total employee attendance records (marked)', d.marked],
        ['Attended (Present + Late)', d.attended], ['Present', d.totals.Present], ['Late', d.totals.Late], ['Absent', d.totals.Absent], ['Excused', d.totals.Excused],
        ['Overall attendance rate (of marked records)', d.rate + '%'], []);
      out.push(['Most Attended Training Courses'], ['Training Course', 'Category', 'Date', 'Registered', 'Attended', 'Attendance %'],
        ...d.most.map(courseRow), []);
      out.push(['Least Attended Training Courses'], ['Training Course', 'Category', 'Date', 'Registered', 'Attended', 'Attendance %'], ...d.least.map(courseRow), []);
      out.push(['Employees With the Most Training Courses'], ['Employee', 'Position', 'Training Courses'], ...d.mostTrained.map(employeeRow), []);
      out.push(['Employees With the Least Training Courses'], ['Employee', 'Position', 'Training Courses'], ...d.leastTrained.map(employeeRow), []);
      out.push(['Training Participation by Position'], ['Position', 'Attendance Records (Present + Late)', 'Employees Who Participated', 'Headcount', 'Participation %'],
        ...d.byPos.map(g => [g.label, g.value, g.participants, g.headcount, pct(g.participants, g.headcount) + '%']), []);
      out.push(['Training Records by Category'], ['Training Category', 'Employee Training Records'], ...d.byCat.map(g => [g.label, g.value]), []);
      out.push(['Training Attendance Trends by Year'], ['Year', 'Courses', 'Present', 'Late', 'Absent', 'Excused', 'Attendance % of Marked'],
        ...d.byYear.map(([y, o]) => { const m = o.Present + o.Late + o.Absent + o.Excused; return [y, o.courses, o.Present, o.Late, o.Absent, o.Excused, pct(o.Present + o.Late, m) + '%']; }));
      return out;
    },

    /* ---------- Employee reports ---------- */
    employeeSummaryHeaders: ['Employee Name', 'Position', 'Training Courses', 'Certifications', 'Conferences', 'Organizations', 'Special Projects', 'Most Recent Training', 'Most Recent Training Date'],
    /** by: { sort, dir }; sort is 'name', 'latest' or one of the counts in Employee.devSummary. */
    employeeSummaryRows(pos, by = {}) {
      const value = { name: r => r.e.name, latest: r => (r.s.latest ? dateKey(r.s.latest.date) : '') }[by.sort || 'name'] || (r => r.s[by.sort]);
      const rows = Emp().sorted().filter(e => !pos || e.position === pos).map(e => {
        const s = Emp().devSummary(e);
        return { e, s, cells: [e.name, e.position, s.trainings, s.certifications, s.conferences, s.organizations, s.projects, s.latest ? s.latest.title : '', s.latest ? s.latest.date : ''] };
      });
      return sortRows(rows, value, by.dir, (a, b) => byName(a.e, b.e));
    },
    employeeSections(e) {
      const s = Emp().devSummary(e), r = e.resume;
      return [
        ['Employee Report', e.name, `Generated ${new Date().toLocaleString()}`], [],
        ['Employee Information'], ['Field', 'Value'],
        ['Employee Name', e.name], ['Position', e.position],
        ['Date Hired', e.dateHired], ['Email', e.email], ['Contact Number', e.phone], [],
        ['Professional Development Summary'], ['Metric', 'Value'],
        ['Training courses attended', s.trainings], ['Certifications', s.certifications], ['Conferences attended', s.conferences],
        ['Organizations', s.organizations], ['Special projects', s.projects], ['Most recent training', s.latest ? `${s.latest.title} (${s.latest.date})` : ''], [],
        ['Training History'], ['Training Course', 'Date/Year Completed', 'Training Category', 'Attendance Status', 'Notes'],
        ...[...e.trainings].sort(byDateDesc('date')).map(t => [t.title, t.date, t.category, t.courseId ? t.attendance : 'Manual entry', t.notes]), [],
        ['Certifications'], ['Certification', 'Date/Year Completed', 'Provider', 'Notes'], ...e.certifications.map(c => [c.name, c.date, c.provider, c.notes]), [],
        ['Conferences Attended'], ['Conference', 'Date/Year Completed', 'Training Category', 'Notes'], ...e.conferences.map(c => [c.title, c.date, c.category, c.notes]), [],
        ['Organizations'], ['Organization', 'Date Joined', 'Membership Status', 'Notes'], ...e.organizations.map(o => [o.name, o.joined, o.status, o.notes]), [],
        ['Special Projects'], ['Project', 'Category', 'Role', 'Date Started', 'Date Completed', 'Contributions'], ...e.projects.map(p => [p.title, p.category, p.role, p.start, p.end, p.contributions]), [],
        ['Project Experience'], ['Project', 'Location', 'City', 'Listed Information', 'Description'], ...e.experience.map(x => [x.title, x.location, x.city, Report.bulletText(x.details), x.description]), [],
        ['Others'], ['Entry', 'Category', 'Date/Year', 'Details'], ...e.others.map(o => [o.title, o.category || 'Other', o.date, o.details]), [],
        ['Resume: Summary'], ['Section', 'Text'], ['Professional summary', r.summary], ['Career objectives', r.objective], ['Professional background', r.background], [],
        ['Resume: Education'], ['Degree (Field of Study)', 'Year Started-Year Ended', 'University, Country'], ...newestEducation(r.education).map(x => { const l = educationLines(x); return [l.title, l.years, l.place]; }), [],
        ['Resume: Previous Employment'], ['Company', 'Position', 'Period', 'Responsibilities', 'Relevant Experience'], ...r.employment.map(x => [x.company, x.position, jobPeriod(x), x.responsibilities, x.experience]), [],
        ['Resume: skills'], ['Skill', 'Type', 'Proficiency', 'Date/Year', 'Details'], ...r.skills.map(x => [x.name, x.type, x.level, x.date, x.details])
      ];
    },
    /** Multi-line text as "• item" lines, for table cells. */
    bulletText(v) { return listLines(v).map(l => '• ' + l).join('\n'); },
    skillsByType(e) {
      return SKILL_TYPES.map(t => ({ type: t, list: e.resume.skills.filter(x => (x.type || 'Other Competency') === t) }));
    },

    /* ---------- Exports ---------- */
    exportYears() {
      return uniqSorted([...db().courses.map(c => yearOf(c.date)), ...db().employees.flatMap(e => e.trainings.map(t => yearOf(t.date)))]).reverse();
    },
    /** Build an export dataset: { title, filterText, filename, headers, rows }. o.hideStatus leaves the attendance column out of training histories. */
    buildExport(o) {
      const yearOk = d => !o.year || yearOf(d) === o.year;
      const empOk = e => !o.pos || e.position === o.pos;
      const parts = [];
      [['cat', 'Category'], ['year', 'Year'], ['pos', 'Position'], ['status', 'Attendance status'], ['cstatus', 'Course status']].forEach(([k, l]) => { if (o[k]) parts.push(`${l}: ${o[k]}`); });
      const filterText = parts.length ? 'Filtered by ' + parts.join(' · ') : 'No filters applied (all records)';
      const H = Att().historyHeaders;

      if (o.type === 'courses') {
        const list = o.list ? o.list.slice() : db().courses.filter(c => (!o.cat || c.category === o.cat) && yearOk(c.date) && (!o.cstatus || c.status === o.cstatus)).sort(byDateDesc('date'));
        return {
          title: 'Training Course Records', filterText, filename: `training-courses-${todayISO()}.csv`,
          headers: ['Training Course', 'Training Category', 'Description', 'Provider / Organizer', 'Training Date', 'Start Time', 'End Time', 'Venue', 'Training Status', 'Registered', 'Present', 'Late', 'Absent', 'Excused', 'Not Marked', 'Attendance %', 'Notes'],
          rows: list.map(c => { const st = Course().stats(c); return [c.title, c.category, c.description, c.provider, c.date, fmtTime(c.start), fmtTime(c.end), c.venue, c.status, st.registered, st.Present, st.Late, st.Absent, st.Excused, st.unmarked, st.marked ? st.rate + '%' : '', c.notes]; })
        };
      }
      if (o.type === 'course') {
        const c = Course().byId(o.courseId);
        if (!c) return { title: 'Course Attendance List', filterText, headers: H, rows: [], filename: 'attendance.csv' };
        const att = db().attendance[c.id] || {};
        const rows = c.registered.map(id => Emp().byId(id)).filter(Boolean).filter(empOk)
          .filter(e => !o.status || (o.status === 'Not marked' ? !att[e.id] : att[e.id] === o.status))
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(e => { const rec = e.trainings.find(t => t.courseId === c.id); return [e.name, e.position, c.title, c.category, c.date, att[e.id] || 'Not marked', rec ? rec.notes : '']; });
        return { title: `Attendance List: ${c.title}`, filterText, headers: H, rows, filename: `attendance-${fileSafe(c.title)}-${c.date || todayISO()}.csv` };
      }
      if (o.type === 'histories') {
        const emps = o.empId ? [Emp().byId(o.empId)].filter(Boolean) : Emp().all();
        const rows = [];
        emps.filter(empOk).sort((a, b) => a.name.localeCompare(b.name)).forEach(e => {
          [...e.trainings].sort(byDateDesc('date')).forEach(t => {
            if (o.cat && t.category !== o.cat) return;
            if (!yearOk(t.date)) return;
            const status = t.courseId ? t.attendance : 'Recorded (manual entry)';
            if (o.status && status !== o.status) return;
            rows.push([e.name, e.position, t.title, t.category, t.date, status, t.notes]);
          });
        });
        const one = o.empId && emps[0];
        const headers = ['Employee Name', 'Position', 'Training Course', 'Training Category', 'Date/Year Completed', 'Attendance Status', 'Notes'];
        const dropStatus = r => r.filter((_, i) => !o.hideStatus || headers[i] !== 'Attendance Status');
        return {
          title: one ? `Training History: ${one.name}` : 'Employee Training Histories', filterText,
          filename: one ? `training-history-${fileSafe(one.name)}-${todayISO()}.csv` : `employee-training-histories-${todayISO()}.csv`,
          headers: dropStatus(headers), rows: rows.map(dropStatus)
        };
      }
      // consolidated attendance
      const rows = Att().filter(Att().rows(), { status: o.status, cat: o.cat, period: o.year, pos: o.pos })
        .sort((a, b) => dateKey(b.course.date).localeCompare(dateKey(a.course.date)) || a.emp.name.localeCompare(b.emp.name));
      return { title: 'Consolidated Employee Attendance Records', filterText, headers: H, rows: rows.map(Att().historyRow), filename: `consolidated-attendance-${todayISO()}.csv` };
    }
  };

  App.models.report = Report;
})(window.App);
