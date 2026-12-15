/* View: the PDF documents the app can produce (tables, sectioned reports, employee resume
 * summary), plus saving and an in-app PDF viewer. Layout only — data comes from models. */
(function (App) {
  'use strict';
  const { esc, fmtDate, byDateDesc, colorFor, initials, plural, listLines } = App.core.utils;
  const { icon, toast } = App.views.components;
  const pdf = () => App.views.pdf;
  /** Show ISO dates the way the app does (e.g. Dec 13, 2026). */
  const appCells = rows => rows.map(r => r.map(v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtDate(v) : v)));

  /** Simple report: title block + one table. */
  function table({ title, sub = '', meta = [], headers, rows, empty }) {
    const doc = pdf().create({ title, landscape: headers.length > 6 });
    doc.titleBlock(title, sub, [...meta, plural(rows.length, 'record')]);
    doc.table(headers, appCells(rows), { empty: empty || 'No records match.' });
    return doc.toBlob();
  }

  /** Sectioned CSV-style rows (section title row, header row, data rows, blank row …). */
  function sectioned(title, rows, sub = '') {
    const wide = rows.some(r => r.length > 6);
    const doc = pdf().create({ title, landscape: wide });
    doc.titleBlock(title, sub);
    let i = 0;
    while (i < rows.length) {
      const r = rows[i];
      if (!r.length) { i++; continue; }
      if (r.length === 1 && rows[i + 1] && rows[i + 1].length > 1) {
        const headers = rows[i + 1], body = [];
        i += 2;
        while (i < rows.length && rows[i].length) body.push(rows[i++]);
        doc.heading(r[0]);
        doc.table(headers, appCells(body));
      } else { doc.muted(r.join(' · ')); i++; }
    }
    return doc.toBlob();
  }

  /** Initials avatar drawn on a canvas, for employees without a photo. */
  function initialsImage(emp) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 240;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = colorFor(emp.id);
    ctx.fillRect(0, 0, 240, 240);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 96px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials(emp.name), 120, 126);
    return cv.toDataURL('image/png');
  }

  /**
   * Resume summary of an employee (the same information as the printed employee report).
   * s = Employee.devSummary(e), skillGroups = Report.skillsByType(e)
   */
  async function employee(e, s, skillGroups) {
    const otherGroups = App.views.profile.filledOthers(e);
    const P = pdf(), C = P.COLORS, r = e.resume;
    const doc = P.create({ title: `Resume — ${e.name}` });
    const img = await P.loadImage(e.photo || initialsImage(e));
    doc.brandBar();
    const M = doc.M, top = doc.y, size = 78, x = M + size + 18, w = doc.W - M - x;

    doc.image(img, M, top, size, true);
    doc.text(x, top + 8, 'RESUME SUMMARY', { size: 7.5, bold: true, color: C.accent });
    let y = top + 30;
    doc.wrap(e.name, 20, true, w).forEach(l => { doc.text(x, y, l, { size: 20, bold: true }); y += 23; });
    if (e.position) { doc.text(x, y - 2, e.position, { size: 11, color: C.ink2 }); y += 16; }
    const contact = [e.email, e.phone].filter(Boolean).join('   ·   ');
    if (contact) { doc.wrap(contact, 9, false, w).forEach(l => { doc.text(x, y, l, { size: 9, color: C.muted }); y += 12; }); }
    if (e.address) { doc.wrap(e.address, 9, false, w).forEach(l => { doc.text(x, y, l, { size: 9, color: C.muted }); y += 12; }); }
    if (e.dateHired) { doc.text(x, y, `Hired ${fmtDate(e.dateHired)}`, { size: 9, color: C.muted }); y += 12; }
    doc.y = Math.max(top + size, y) + 14;
    doc.line(M, doc.y, doc.W - M, doc.y);
    doc.y += 8;

    doc.heading('Professional summary');
    doc.para(r.summary || 'Not provided.', { color: r.summary ? C.ink2 : C.muted });
    if (r.objective) { doc.subheading('Career objectives'); doc.para(r.objective); }
    if (r.background) { doc.subheading('Relevant professional background'); doc.para(r.background); }

    doc.heading('Professional development');
    doc.stats([['Training courses', s.trainings], ['Certifications', s.certifications], ['Conferences', s.conferences], ['Organizations', s.organizations], ['Special projects', s.projects]]);

    doc.heading('Educational background');
    doc.table(['School / Institution', 'Degree / Qualification', 'Field of Study', 'Year Started', 'Year Completed'],
      [...r.education].sort(byDateDesc('year')).map(x2 => [x2.school, x2.degree, x2.field, x2.yearStart, x2.year]), { empty: 'No education entries.', widths: [3, 2.8, 2.2, 1.2, 1.4] });

    doc.heading('Previous employment');
    if (!r.employment.length) doc.muted('No previous employment recorded.');
    r.employment.forEach(j => {
      doc.subheading(`${j.position}${j.company ? ' — ' + j.company : ''}`);
      if (j.period) doc.muted(j.period, { after: 2 });
      if (j.responsibilities) doc.para(j.responsibilities);
      if (j.experience) doc.para(j.experience);
      doc.space(4);
    });

    doc.heading('Project experience');
    if (!e.experience.length) doc.muted('No project experience.');
    e.experience.forEach(x2 => {
      doc.subheading(x2.title);
      const place = App.views.profile.placeOf(x2);
      if (place) doc.muted(place, { after: 2 });
      doc.bullets(listLines(x2.details), { after: 2 });
      if (x2.description) doc.para(x2.description);
      doc.space(4);
    });

    doc.heading('Relevant skills');
    const groups = skillGroups.filter(g => g.list.length);
    if (!groups.length) doc.muted('No skills listed.');
    groups.forEach(({ type, list }) => {
      doc.subheading(type === 'Other Competency' ? 'Other competencies' : type + ' skills');
      doc.bullets(list.map(k => k.name + (k.level ? ` (${k.level})` : '')));
    });

    doc.heading('Training history');
    doc.table(['Training Course', 'Date/Year Completed', 'Training Category', 'Attendance', 'Notes'],
      [...e.trainings].sort(byDateDesc('date')).map(t => [t.title, fmtDate(t.date), t.category, t.courseId ? t.attendance : 'Manual entry', t.notes]),
      { empty: 'No training records.', widths: [3, 1.6, 2, 1.4, 2.6] });
    doc.heading('Certifications');
    doc.table(['Certification', 'Date/Year Completed', 'Provider', 'Notes'],
      [...e.certifications].sort(byDateDesc('date')).map(c => [c.name, fmtDate(c.date), c.provider, c.notes]), { empty: 'No certifications.', widths: [3, 1.6, 2.4, 2.6] });
    doc.heading('Conferences attended');
    doc.table(['Conference', 'Date/Year Completed', 'Training Category', 'Notes'],
      [...e.conferences].sort(byDateDesc('date')).map(c => [c.title, fmtDate(c.date), c.category, c.notes]), { empty: 'No conferences.', widths: [3, 1.6, 2.2, 2.6] });
    doc.heading('Organizations');
    doc.table(['Organization', 'Date Joined', 'Status', 'Notes'],
      e.organizations.map(o => [o.name, fmtDate(o.joined), o.status, o.notes]), { empty: 'No organizations.', widths: [3, 1.6, 1.4, 3] });
    doc.heading('Special projects');
    doc.table(['Project', 'Category', 'Role', 'Period', 'Status'],
      [...e.projects].sort(byDateDesc('start')).map(p => [p.title, p.category, p.role, `${fmtDate(p.start)} – ${p.end ? fmtDate(p.end) : 'present'}`, p.status]),
      { empty: 'No special projects.', widths: [3, 2, 2, 2.2, 1.3] });
    doc.heading('Others');
    if (!otherGroups.length) doc.muted('No other information.');
    otherGroups.forEach(g => {
      doc.subheading(App.views.profile.otherLabel(g.cat));
      doc.bullets(g.items.map(o => `${o.title}${o.date ? ` (${fmtDate(o.date)})` : ''}${o.details ? ` — ${o.details}` : ''}`));
    });
    return doc.toBlob();
  }

  /** Download a Blob and confirm with a toast. */
  function save(blob, filename) {
    App.views.print.download(filename, blob);
    toast(`Downloaded ${filename}`);
  }

  /** Show a PDF inside the app, with Download and Open in new tab. */
  function view(blob, { title, filename }) {
    const url = URL.createObjectURL(blob);
    const m = App.views.modal.open({
      title, size: 'xl',
      body: `<div class="pdf-frame"><iframe src="${esc(url)}#view=FitH" title="${esc(title)}"></iframe></div>`,
      footer: `<a class="btn btn-ghost" href="${esc(url)}" target="_blank" rel="noopener">${icon('arrow')}<span>Open in new tab</span></a>
        <button type="button" class="btn btn-primary" data-dl>${icon('download')}<span>Download</span></button>`,
      onClose: () => setTimeout(() => URL.revokeObjectURL(url), 1000)
    });
    m.el.querySelector('[data-dl]').addEventListener('click', () => save(blob, filename));
    return m;
  }

  App.views.pdfDocs = { table, sectioned, employee, save, view };
})(window.App);
