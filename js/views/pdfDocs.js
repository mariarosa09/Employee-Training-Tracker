/* View: the PDF documents the app can produce (tables, sectioned reports, employee resume), plus saving and an in-app PDF viewer. Layout only; data comes from models. */
(function (App) {
  'use strict';
  const { esc, fmtDate, projectPeriod, jobPeriod, byDateDesc, colorFor, initials, plural, listLines, educationLines, newestEducation } = App.core.utils;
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

  /** One project as text: title, muted line below it, "item | item | item", then paragraphs. Blank parts are skipped. */
  function projectEntry(doc, { title, under, items, texts }, titleSize = 10) {
    doc.ensure(70);
    doc.para(title, { size: titleSize, bold: true, color: pdf().COLORS.ink, after: 1 });
    doc.para(under, { size: 9.5, color: pdf().COLORS.muted, after: 4 });
    doc.para(items.filter(Boolean).join(' | '), { after: 4 });
    texts.forEach(t => doc.para(t, { after: 4 }));
    doc.y += 8;
  }
  const experienceEntry = x => ({ title: x.title, under: App.views.profile.placeOf(x), items: listLines(x.details), texts: [x.description] });
  const labelled = (label, v) => (v ? `${label}: ${v}` : '');
  const specialEntry = p => ({ title: p.title, under: projectPeriod(p, ''), items: [p.category, p.role],
    texts: [p.description, labelled('Contributions and achievements', p.contributions), labelled('Notes', p.notes)] });
  /** Projects on their own, with a line between them. */
  function projectList(title, sub, list) {
    const doc = pdf().create({ title });
    doc.titleBlock(title, sub, [plural(list.length, 'record')]);
    list.forEach((x, i) => {
      doc.ensure(84);
      if (i) { doc.line(doc.M, doc.y, doc.W - doc.M, doc.y); doc.y += 14; }
      projectEntry(doc, x, 12);
    });
    return doc.toBlob();
  }
  /** Profile sections exported as text entries instead of a table, by section key. */
  const entries = {
    experience: (emp, title) => projectList(title, emp.position, emp.experience.map(experienceEntry)),
    projects: (emp, title) => projectList(title, emp.position, [...emp.projects].sort(byDateDesc('start')).map(specialEntry))
  };

  /**
   * Sectioned CSV-style rows (section title row, header row, data rows, blank row …).
   * widths: column widths by number of columns (see print.sections). A table that fits on one page is not split over two.
   */
  function sectioned(title, rows, widths) {
    const doc = pdf().create({ title });
    doc.titleBlock(title, '');
    const pageRoom = doc.H - doc.M * 2;
    let i = 0;
    while (i < rows.length) {
      const r = rows[i];
      if (!r.length) { i++; continue; }
      if (r.length === 1 && rows[i + 1] && rows[i + 1].length > 1) {
        const headers = rows[i + 1], body = [];
        i += 2;
        while (i < rows.length && rows[i].length) body.push(rows[i++]);
        const cols = widths[headers.length], sum = cols ? cols.reduce((a, b) => a + b, 0) : 1;
        const linesIn = r => Math.max(1, ...(cols ? r.map((v, c) => doc.wrap(String(v), 8.5, c === 0, cols[c] / sum * (doc.W - doc.M * 2) - 10).length) : []));
        // Heading and header row, then the rows: 11 for every wrapped line plus the padding.
        const height = 85 + appCells(body).reduce((h, r) => h + 11 + linesIn(r) * 11.3, 0);
        if (height < pageRoom) doc.ensure(height);
        doc.heading(r[0]);
        doc.table(headers, appCells(body), { widths: widths[headers.length], compact: true });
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
   * Generated resume of an employee. skillGroups = Report.skillsByType(e)
   */
  async function employee(e, skillGroups) {
    const otherGroups = App.views.profile.filledOthers(e);
    const P = pdf(), C = P.COLORS, r = e.resume;
    const doc = P.create({ title: `Resume: ${e.name}` });
    const img = await P.loadImage(e.photo || initialsImage(e));
    const M = doc.M, top = doc.y, size = 78, x = M + size + 18, w = doc.W - M - x;

    doc.image(img, M, top, size, true);
    let y = top + 20;
    doc.wrap(e.name, 20, true, w).forEach(l => { doc.text(x, y, l, { size: 20, bold: true }); y += 23; });
    if (e.position) { doc.text(x, y - 2, e.position, { size: 11, color: C.ink2 }); y += 16; }
    const contact = [e.email, e.phone].filter(Boolean).join('   ·   ');
    if (contact) { doc.wrap(contact, 9, false, w).forEach(l => { doc.text(x, y, l, { size: 9, color: C.muted }); y += 12; }); }
    if (e.address) { doc.wrap(e.address, 9, false, w).forEach(l => { doc.text(x, y, l, { size: 9, color: C.muted }); y += 12; }); }
    if (e.dateHired) { doc.text(x, y, `Hired ${fmtDate(e.dateHired)}`, { size: 9, color: C.muted }); y += 12; }
    doc.y = Math.max(top + size, y) + 14;
    doc.line(M, doc.y, doc.W - M, doc.y);
    doc.y += 8;

    // Sections without records are left out. Tables keep all their columns, and empty cells stay blank.
    const section = (title, list, draw) => { if (list.length) { doc.heading(title); draw(list); } };
    const grid = (headers, rowOf) => list => doc.table(headers, list.map(rowOf), { widths: App.views.profile.RECORD_WIDTHS });
    const newest = (list, key) => [...list].sort(byDateDesc(key));

    if (r.summary) { doc.heading('Professional Summary'); doc.para(r.summary); }
    if (r.objective) { doc.heading('Career Objectives'); doc.para(r.objective); }
    if (r.background) { doc.heading('Relevant Professional Background'); doc.para(r.background); }

    section('Educational Background', newestEducation(r.education), list => list.forEach(x2 => {
      const l = educationLines(x2);
      doc.subheading(l.title);
      if (l.years) doc.para(l.years, { after: 1 });
      if (l.place) doc.para(l.place, { after: 1 });
      doc.space(7);
    }));

    section('Previous Employment', r.employment, list => list.forEach(j => {
      doc.subheading([j.position, j.company].filter(Boolean).join(', '));
      const period = jobPeriod(j);
      if (period) doc.muted(period, { after: 2 });
      if (j.responsibilities) doc.para(j.responsibilities);
      if (j.experience) doc.para(j.experience);
      doc.space(4);
    }));

    section('Project Experience', e.experience, list => list.forEach(x2 => projectEntry(doc, experienceEntry(x2))));

    section('Relevant Skills', skillGroups.filter(g => g.list.length), groups => groups.forEach(({ type, list }) => {
      doc.subheading(App.views.profile.skillLabel(type));
      doc.bullets(list.map(k => k.name + (k.level ? ` (${k.level})` : '') + (k.details ? `: ${k.details}` : '')));
    }));

    section('Training History', newest(e.trainings, 'date'),
      grid(['Training Course', 'Date/Year Completed', 'Training Category', 'Notes'], t => [t.title, fmtDate(t.date), t.category, t.notes]));
    section('Certifications', newest(e.certifications, 'date'),
      grid(['Certification', 'Date/Year Completed', 'Provider', 'Notes'], c => [c.name, fmtDate(c.date), c.provider, c.notes]));
    section('Conferences Attended', newest(e.conferences, 'date'),
      grid(['Conference', 'Date/Year Completed', 'Training Category', 'Notes'], c => [c.title, fmtDate(c.date), c.category, c.notes]));
    section('Organizations', e.organizations,
      grid(['Organization', 'Date Joined', 'Membership Status', 'Notes'], o => [o.name, fmtDate(o.joined), o.status, o.notes]));
    section('Special Projects', newest(e.projects, 'start'),
      grid(['Project', 'Category', 'Role', 'Period'], p => [p.title, p.category, p.role, projectPeriod(p, '')]));
    section('Others', otherGroups, groups => groups.forEach(g => {
      doc.subheading(App.views.profile.otherLabel(g.cat));
      doc.bullets(g.items.map(o => `${o.title}${o.date ? ` (${fmtDate(o.date)})` : ''}${o.details ? `: ${o.details}` : ''}`));
    }));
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
      body: `<div class="pdf-frame">${App.views.skeleton.sheet()}<iframe src="${esc(url)}#view=FitH" title="${esc(title)}"></iframe></div>`,
      footer: `<a class="btn btn-ghost" href="${esc(url)}" target="_blank" rel="noopener">${icon('arrow')}<span>Open in new tab</span></a>
        <button type="button" class="btn btn-primary" data-dl>${icon('download')}<span>Download</span></button>`,
      onClose: () => setTimeout(() => URL.revokeObjectURL(url), 1000)
    });
    m.el.querySelector('[data-dl]').addEventListener('click', () => save(blob, filename));
    const ready = () => { const s = m.el.querySelector('.sk-sheet'); if (s) s.remove(); };
    m.el.querySelector('iframe').addEventListener('load', ready);
    setTimeout(ready, 8000);
    return m;
  }

  App.views.pdfDocs = { table, entries, sectioned, employee, save, view };
})(window.App);
