/* Controller: employee profile page and all of its tabs. */
(function (App) {
  'use strict';
  const { ATTENDED, PROJECT_CATEGORIES, OTHER_CATEGORIES, SKILL_TYPES, SKILL_LEVELS, SKILL_CATEGORY } = App.core.constants;
  const { $, $$, esc, plural, norm, fmtDate, debounce, uniqSorted, fileSafe, shortFile, paginate, pageFor, splitSort, byDateDesc, resumeFileError, jobYears } = App.core.utils;

  const M = () => App.models;
  const V = () => App.views;
  const C = () => App.controllers;
  const save = () => M().store.save();
  const toast = (...a) => V().components.toast(...a);
  const refresh = () => C().router.route();
  let shown = null; // the employee whose profile is open
  const isListed = emp => M().employee.all().includes(emp);

  /** Move a section's floating Add button to the page root so it stays fixed while the page animates in. */
  function mountFab(body) {
    const fab = $('.fab', body);
    if (fab) C().router.view().appendChild(fab);
    return fab;
  }

  /* ---------- Generic sub-record add / edit / delete ---------- */
  /** values: form values when they differ from the item. prepare(data, item): last changes before saving. store(data): replaces the default saving. */
  function editSubRecord({ list, item, fields, singular, dupCheck, intro, size, withCategories, values, prepare, store, exists }) {
    const owner = shown;
    V().modal.form({
      exists: () => isListed(owner) && (exists ? exists() : !item || list.includes(item)),
      title: (item ? 'Edit ' : 'Add ') + singular, fields, values: values || item || {}, intro, size,
      submitLabel: item ? 'Save Changes' : 'Add ' + singular,
      resolveCategory: withCategories ? n => M().course.ensureCategory(n) : undefined,
      async onSubmit(d) {
        if (dupCheck) { const msg = dupCheck(d, item); if (msg) return msg; }
        if (prepare) prepare(d, item);
        if (store) store(d); else if (item) M().employee.updateRecord(item, d); else M().employee.addRecord(list, d);
        if (!await save()) return false;
        toast(`${singular} ${item ? 'updated' : 'added'}.`);
        refresh();
      }
    });
  }
  async function deleteSubRecord(list, item, label, singular = 'record', note = '') {
    if (!item) return;
    const ok = await V().modal.confirm({ title: `Delete ${singular}?`, danger: true, confirmLabel: 'Delete', message: `<p>Delete <strong>${esc(label)}</strong>?${note ? ' ' + esc(note) : ''} This cannot be undone.</p>` });
    if (!ok) return;
    M().employee.removeRecord(list, item);
    if (!await save()) return;
    toast(`${singular[0].toUpperCase() + singular.slice(1)} deleted.`);
    refresh();
  }

  /* ---------- Training records (manual or linked to a course) ---------- */
  function openTrainingRecordForm(emp, rec) {
    const Course = M().course, Att = M().attendance;
    const fields = [
      { key: 'courseId', label: 'Link to a training course', type: 'select', full: true,
        options: [{ value: '', label: 'Not linked (external or earlier training)' }, ...Course.newestFirst().filter(c => c.status !== 'Cancelled').map(c => ({ value: c.id, label: `${c.title} · ${fmtDate(c.date)}` }))],
        help: 'Linking records this employee’s attendance in that course. The course and this record then stay in sync.' },
      { key: 'attendance', label: 'Attendance status', type: 'select', full: true, options: ATTENDED, showIf: d => !!d.courseId },
      { key: 'title', label: 'Training course title', required: true, full: true },
      { key: 'date', label: 'Date or year completed', type: 'datey', required: true },
      { key: 'category', label: 'Training category', type: 'category', required: true, options: Course.categories() },
      { key: 'notes', label: 'Notes or additional information', type: 'textarea', full: true }
    ];
    V().modal.form({
      title: rec ? 'Edit Training Record' : 'Add Training Record', fields, size: 'lg',
      values: rec ? { ...rec, attendance: rec.attendance || 'Present' } : { attendance: 'Present' },
      submitLabel: rec ? 'Save Changes' : 'Add Training Record',
      resolveCategory: n => Course.ensureCategory(n),
      exists: () => isListed(emp) && (!rec || emp.trainings.includes(rec)),
      onReady(form) {
        form.elements.courseId.addEventListener('change', () => {
          const c = Course.byId(form.elements.courseId.value);
          if (!c) return;
          form.elements.title.value = c.title;
          form.elements.date.value = c.date;
          form.elements.category.value = c.category;
        });
      },
      async onSubmit(d) {
        let updateCourse = false;
        if (d.courseId) {
          const c = Course.byId(d.courseId);
          if (!c) return 'That training course no longer exists.';
          if (Att.linkedCourseDiffers(c, d)) {
            const others = Att.otherAttendees(c, emp);
            const ok = await V().modal.confirm({
              title: 'Update the linked course?', confirmLabel: 'Update course',
              message: `<p>The title, date, or category you entered differs from the course <strong>${esc(c.title)}</strong>.</p>
                <p>Saving will update the course in Training Records${others ? ` and the matching record of ${plural(others, 'other attendee')}` : ''}, so every copy stays consistent.</p>`
            });
            if (!ok) return false;
            updateCourse = true;
          }
        }
        const r = Att.saveTrainingRecord(emp, rec, d, updateCourse);
        if (!r.ok) return r.key ? { key: r.key, msg: r.msg } : r.msg;
        if (!await save()) return false;
        r.changedCourses.forEach(id => C().state.syncDraft(id, emp.id));
        if (r.linked) toast(r.existed ? 'This course was already in the employee’s records, so the existing record was updated.' : 'Training record saved and synced with the course attendance.');
        else toast(r.unlinked ? 'Record unlinked from the course and saved as a manual entry.' : `Training record ${rec ? 'updated' : 'added'}.`);
        refresh();
      }
    });
  }
  async function deleteTrainingRecord(emp, rec) {
    if (!rec) return;
    const linked = rec.courseId && M().course.byId(rec.courseId);
    const ok = await V().modal.confirm({
      title: 'Delete training record?', danger: true, confirmLabel: 'Delete record',
      message: linked ? `<p><strong>${esc(rec.title)}</strong> comes from the attendance list of a training course.</p><p>Deleting it will clear ${esc(emp.name)}’s attendance mark for that course so the two records stay consistent.</p>`
        : `<p>Delete <strong>${esc(rec.title)}</strong> (${esc(fmtDate(rec.date))})? This cannot be undone.</p>`
    });
    if (!ok) return;
    const courseId = M().attendance.deleteTrainingRecord(emp, rec);
    if (!await save()) return;
    if (courseId) C().state.syncDraft(courseId, emp.id);
    toast('Training record deleted.');
    refresh();
  }

  /** Draw the timeline into its region and redraw it when a filter chip is chosen. render(items, filter, pg) returns HTML; paged splits it into pages. */
  function bindTimeline(body, emp, render, paged) {
    const ui = C().state.ui, tl = $('[data-region="timeline"]', body);
    const page = {};
    const draw = () => {
      const items = M().employee.timelineItems(emp).filter(i => ui.timeline === 'All' || i.type === ui.timeline);
      const pg = paged && paginate(items, pageFor(page, ui.timeline));
      tl.innerHTML = render(pg ? pg.items : items, ui.timeline, pg);
    };
    if (paged) tl.addEventListener('click', ev => V().components.onPagerClick(ev, page, draw, tl));
    $$('[data-tl]', body).forEach(b => b.addEventListener('click', () => {
      ui.timeline = b.dataset.tl;
      $$('[data-tl]', body).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      draw();
    }));
    draw();
  }

  /* ---------- Tabs ---------- */
  const tabs = {
    overview(body, emp) {
      const Emp = M().employee, P = V().profile, ui = C().state.ui;
      const counts = {
        training: emp.trainings.length, conferences: emp.conferences.length, certifications: emp.certifications.length,
        organizations: emp.organizations.length, projects: emp.projects.length, experience: emp.experience.length, others: Emp.otherCount(emp)
      };
      const untaken = M().course.untakenBy(emp);
      let untakenOpen = false;
      body.innerHTML = P.overview(emp, { categories: Emp.trainingCategoryCounts(emp), timeline: ui.timeline, counts, untaken, untakenOpen });
      $('[data-region="untaken"]', body).addEventListener('click', ev => {
        if (!ev.target.closest('[data-untaken]')) return;
        untakenOpen = !untakenOpen;
        ev.currentTarget.innerHTML = P.untakenCourses(untaken, untakenOpen);
        $('[data-untaken]', ev.currentTarget).focus({ preventScroll: true });
      });
      const fileLink = $('[data-act="openfile"]', body);
      if (fileLink) fileLink.addEventListener('click', () => openResumeFile(emp));
      bindTimeline(body, emp, (items, filter) => P.timelinePreview(emp, items, filter));
    },

    /** Every timeline record, opened with "Show all" on the overview. */
    timeline(body, emp) {
      const P = V().profile;
      body.innerHTML = P.timelinePage(C().state.ui.timeline);
      bindTimeline(body, emp, P.timeline, true);
    },

    /** Training records, conferences, certifications and organizations. */
    records(body, emp, key) {
      const P = V().profile, Emp = M().employee, ui = C().state.ui;
      const def = P.SECTIONS[key];
      const st = ui.sections[key] || (ui.sections[key] = { q: '', sort: def.sortOptions[0][0], cat: '', status: '' });
      const list = () => emp[key];
      const cats = uniqSorted(list().map(x => x.category));
      if (st.cat && !cats.includes(st.cat)) st.cat = '';
      body.innerHTML = P.recordSection(def, key, st, cats, list().length);
      const rows = $('[data-region="rows"]', body);
      const draw = () => {
        const items = Emp.queryRecords(list(), { ...st, searchKeys: def.searchKeys, titleKey: def.titleKey, dateKey: def.dateKey });
        const pg = paginate(items, pageFor(st, JSON.stringify([emp.id, st.q, st.cat, st.status, st.sort])));
        rows.innerHTML = P.recordRows(def, pg.items, list().length, pg, splitSort(st.sort));
      };
      $('[data-filter="q"]', body).addEventListener('input', debounce(e => { st.q = e.target.value; draw(); }, 80));
      $$('select[data-filter]', body).forEach(sel => sel.addEventListener('change', e => { st[sel.dataset.filter] = e.target.value; draw(); }));
      attachExport(body, emp, key);
      const open = item => {
        if (key === 'trainings') return openTrainingRecordForm(emp, item);
        editSubRecord({
          list: emp[key], item, fields: def.fields(M().course.categories()), singular: def.singular, withCategories: key === 'conferences',
          dupCheck: Emp.dupBy(emp[key], def.titleKey, def.dateKey, `This ${def.singular.toLowerCase()} is already recorded with the same date.`)
        });
      };
      $('[data-action="add"]', body).addEventListener('click', () => open());
      mountFab(body);
      rows.addEventListener('click', ev => {
        if (V().components.onPagerClick(ev, st, draw, rows)) return;
        const by = splitSort(st.sort);
        if (V().components.onSortClick(ev, by, () => { st.sort = `${by.sort}-${by.dir}`; draw(); sortMenu.refresh(); }, rows, ['date'])) return;
        const ed = ev.target.closest('[data-edit]');
        if (ed) return open(list().find(x => x.id === ed.dataset.edit));
        const dl = ev.target.closest('[data-del]');
        if (!dl) return;
        const item = list().find(x => x.id === dl.dataset.del);
        if (key === 'trainings') return deleteTrainingRecord(emp, item);
        if (item) deleteSubRecord(emp[key], item, item[def.titleKey], def.singular.toLowerCase());
      });
      rows.addEventListener('change', async ev => {
        const sel = ev.target.closest('[data-orgstatus]');
        if (!sel) return;
        const o = emp.organizations.find(x => x.id === sel.dataset.orgstatus);
        if (!o) return;
        Emp.updateRecord(o, { status: sel.value });
        sel.className = 'inline-select ' + V().profile.orgStatusClass(o.status);
        if (!await save()) return;
        toast(`Membership status for ${o.name} set to ${o.status}.`);
      });
      const sortMenu = V().menu.attachSort($('[data-action="sort"]', body), {
        options: def.sortOptions, get: () => st.sort, set: v => { st.sort = v; draw(); }
      });
      draw();
    },

    resume(body, emp) {
      const Emp = M().employee, r = emp.resume;
      body.innerHTML = V().profile.resume(emp);
      const eduFields = [
        { key: 'degree', label: 'Degree or qualification', required: true },
        { key: 'field', label: 'Field of study' },
        { key: 'yearStart', label: 'Year started', type: 'year' },
        { key: 'year', label: 'Year ended', type: 'year', validate: (v, d) => v && d.yearStart && v < d.yearStart ? 'Year ended cannot be earlier than the year started.' : '' },
        { key: 'school', label: 'University or school', required: true },
        { key: 'country', label: 'Country', placeholder: 'e.g. Philippines' }];
      const jobFields = [
        { key: 'company', label: 'Previous company or organization', required: true },
        { key: 'position', label: 'Previous position', required: true },
        { key: 'yearStart', label: 'Year started', type: 'year' },
        { key: 'year', label: 'Year ended', type: 'year', validate: (v, d) => v && d.yearStart && v < d.yearStart ? 'Year ended cannot be earlier than the year started.' : '' },
        { key: 'responsibilities', label: 'Job responsibilities', type: 'textarea', full: true },
        { key: 'experience', label: 'Relevant work experience', type: 'textarea', full: true }];
      const skillFields = [
        { key: 'type', label: 'Skill type', type: 'select', options: SKILL_TYPES },
        { key: 'level', label: 'Proficiency (optional)', type: 'select', options: SKILL_LEVELS, blank: 'Not specified' },
        { key: 'name', label: 'Skill', required: true, full: true },
        { key: 'date', label: 'Date or year (optional)', type: 'datey' },
        { key: 'details', label: 'Details (optional)', type: 'textarea', full: true }];
      const sub = kind => {
        if (kind === 'edu') return { list: r.education, fields: eduFields, singular: 'Education', label: x => x.school, dupCheck: Emp.dupBy(r.education, 'school', 'degree', 'This education entry already exists.') };
        if (kind === 'job') return { list: r.employment, fields: jobFields, singular: 'Employment Record', label: x => `${x.position} at ${x.company}`, size: 'lg',
          // The two years replace the older typed period; a period without any year ("3 years") is kept until years are entered.
          prepare: (d, it) => { if (d.yearStart || d.year || (it && jobYears(it).yearStart)) d.period = ''; } };
        return { list: r.skills, fields: skillFields, singular: 'Skill', label: x => x.name, dupCheck: (d, it) => r.skills.some(s => s !== it && norm(s.name) === norm(d.name)) ? 'This skill is already listed.' : '' };
      };
      body.addEventListener('click', async ev => {
        const act = ev.target.closest('[data-act]');
        if (act) {
          const a = act.dataset.act;
          if (a === 'summary') {
            return V().modal.form({
              title: 'Edit Professional Summary', size: 'lg', values: r, fields: [
                { key: 'summary', label: 'Professional summary', type: 'textarea', rows: 4, full: true, help: 'Also shown on the directory card.' },
                { key: 'objective', label: 'Career objectives (optional)', type: 'textarea', full: true },
                { key: 'background', label: 'Relevant professional background', type: 'textarea', rows: 4, full: true }],
              exists: () => isListed(emp),
              async onSubmit(d) { Emp.updateRecord(r, d); if (!await save()) return false; toast('Professional summary saved.'); refresh(); }
            });
          }
          if (a === 'add-edu') return editSubRecord(sub('edu'));
          if (a === 'add-job') return editSubRecord(sub('job'));
          if (a === 'add-skill') return editSubRecord(sub('skill'));
          if (a === 'dlfile' || a === 'viewfile') {
            try {
              const blob = await fileBlob(r.file);
              if (a === 'dlfile') return V().print.download(r.file.name, blob);
              return previewUploaded(emp);
            } catch (e) { toast('The stored file could not be opened.', 'error'); }
            return;
          }
          if (a === 'rmfile') {
            if (await V().modal.confirm({ title: 'Remove resume file?', danger: true, confirmLabel: 'Remove', message: `<p>Remove <strong>${esc(r.file.name)}</strong> from this profile?</p>` })) {
              Emp.setResumeFile(emp, null); if (!await save()) return; toast('Resume file removed.'); refresh();
            }
            return;
          }
        }
        const ed = ev.target.closest('[data-edit]');
        const dl = ev.target.closest('[data-del]');
        if (!ed && !dl) return;
        const [kind, id] = (ed ? ed.dataset.edit : dl.dataset.del).split(':');
        const s = sub(kind);
        const item = s.list.find(x => x.id === id);
        if (!item) return;
        if (ed) editSubRecord({ ...s, item, values: kind === 'job' ? { ...item, ...jobYears(item) } : item });
        else deleteSubRecord(s.list, item, s.label(item), s.singular.toLowerCase());
      });
      // Drag-and-drop / choose-file upload with a progress card.
      const zone = $('[data-dropzone]', body), slot = $('[data-upload-slot]', body);
      let reader = null, raf = 0;
      const restore = () => { slot.innerHTML = r.file ? V().profile.fileCard(r.file) : ''; };
      const upload = file => {
        if (!file) return;
        const bad = resumeFileError(file);
        if (bad) return toast(bad, 'error', 5000);
        if (reader) reader.abort();
        slot.innerHTML = V().profile.fileCard({ name: file.name, size: file.size }, true);
        const bar = $('[data-fc-bar]', slot), pct = $('[data-fc-pct]', slot), track = $('[role=progressbar]', slot);
        // The bar eases toward the real read progress and takes at least ~0.8 s, so the step is visible.
        const started = performance.now();
        let target = 0, shown = 0, result = null;
        const tick = now => {
          const cap = Math.min(100, ((now - started) / 800) * 100);
          shown += (Math.min(target, cap) - shown) * 0.18;
          if (Math.min(target, cap) - shown < 0.5) shown = Math.min(target, cap);
          bar.style.width = shown + '%';
          pct.textContent = Math.round(shown) + '%';
          track.setAttribute('aria-valuenow', Math.round(shown));
          if (shown >= 100 && result !== null) return finish();
          raf = requestAnimationFrame(tick);
        };
        const finish = () => {
          slot.querySelector('.file-card').classList.add('done');
          $('[data-fc-meta]', slot).textContent = 'Upload complete';
          setTimeout(async () => {
            const prev = Emp.setResumeFile(emp, { name: file.name, size: file.size, type: file.type, data: result, uploadedAt: Date.now() });
            if (!await save()) { Emp.setResumeFile(emp, prev); restore(); return; }
            toast('Resume file uploaded.');
            refresh();
          }, 350);
        };
        reader = new FileReader();
        reader.onprogress = e => { if (e.lengthComputable) target = Math.min(95, (e.loaded / e.total) * 95); };
        reader.onload = () => { result = reader.result; target = 100; reader = null; };
        reader.onerror = () => { cancelAnimationFrame(raf); reader = null; restore(); toast('The file could not be read.', 'error'); };
        reader.onabort = () => { cancelAnimationFrame(raf); };
        raf = requestAnimationFrame(tick);
        reader.readAsDataURL(file);
      };
      // One file only: the drop zone (no file yet) and the "Replace file" button share this input handler.
      body.addEventListener('change', e => {
        const input = e.target.closest('[data-resume-file]');
        if (!input) return;
        upload(input.files[0]);
        input.value = '';
      });
      if (zone) {
        let depth = 0;
        zone.addEventListener('dragenter', e => { e.preventDefault(); depth++; zone.classList.add('drag'); });
        zone.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
        zone.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; zone.classList.remove('drag'); } });
        zone.addEventListener('drop', e => {
          e.preventDefault(); depth = 0; zone.classList.remove('drag');
          const files = e.dataTransfer.files;
          if (files.length > 1) return toast('Only one resume file can be uploaded. Drop a single file.', 'warn');
          upload(files[0]);
        });
      }
      slot.addEventListener('click', e => {
        if (!e.target.closest('[data-act="cancelupload"]')) return;
        if (reader) reader.abort();
        reader = null; cancelAnimationFrame(raf); restore(); toast('Upload cancelled.', 'info');
      });
    },

    projects(body, emp) {
      const Emp = M().employee, P = V().profile, ui = C().state.ui;
      const st = ui.sections.projects || (ui.sections.projects = { q: '', cat: '' });
      const cats = uniqSorted([...PROJECT_CATEGORIES, ...emp.projects.map(p => p.category)]);
      body.innerHTML = P.projects(st, cats, emp.projects.length);
      const rows = $('[data-region="rows"]', body);
      const draw = () => {
        const pg = paginate(Emp.queryProjects(emp, st), pageFor(st, JSON.stringify([emp.id, st.q, st.cat])));
        rows.innerHTML = P.projectRows(pg.items, emp.projects.length, pg);
      };
      const fields = [
        { key: 'title', label: 'Project title', required: true, full: true },
        { key: 'category', label: 'Project category (optional)', suggestions: cats },
        { key: 'role', label: 'Employee’s role (optional)', placeholder: 'e.g. Project Lead' },
        { key: 'start', label: 'Date started', type: 'date' },
        { key: 'end', label: 'Date completed (blank if ongoing)', type: 'date', validate: (v, d) => v && d.start && v < d.start ? 'Date completed cannot be earlier than the date started.' : '' },
        { key: 'description', label: 'Project description', type: 'textarea', full: true },
        { key: 'contributions', label: 'Contributions and achievements', type: 'textarea', full: true },
        { key: 'notes', label: 'Notes', type: 'textarea', full: true, rows: 2 }];
      const open = item => editSubRecord({ list: emp.projects, item, fields, singular: 'Project', size: 'lg', dupCheck: (d, it) => emp.projects.some(p => p !== it && norm(p.title) === norm(d.title)) ? 'A project with this title already exists.' : '' });
      $('[data-filter="q"]', body).addEventListener('input', debounce(e => { st.q = e.target.value; draw(); }, 80));
      $$('select[data-filter]', body).forEach(sel => sel.addEventListener('change', e => { st[sel.dataset.filter] = e.target.value; draw(); }));
      mountFab(body).addEventListener('click', () => open());
      attachExport(body, emp, 'projects');
      rows.addEventListener('click', ev => {
        if (V().components.onPagerClick(ev, st, draw, rows)) return;
        const ed = ev.target.closest('[data-edit]');
        if (ed) return open(emp.projects.find(p => p.id === ed.dataset.edit));
        const dl = ev.target.closest('[data-del]');
        if (dl) { const p = emp.projects.find(x => x.id === dl.dataset.del); if (p) deleteSubRecord(emp.projects, p, p.title, 'project'); }
      });
      draw();
    },

    /** Project experience: separate from special projects. */
    experience(body, emp) {
      const fields = [
        { key: 'title', label: 'Project name', required: true, full: true },
        { key: 'location', label: 'Location', placeholder: 'e.g. Building, site or area' },
        { key: 'city', label: 'City', placeholder: 'e.g. Quezon City' },
        { key: 'details', label: 'Listed information', type: 'textarea', rows: 4, full: true, placeholder: 'One item per line', help: 'Type one item per line. Each line becomes a bullet.' },
        { key: 'description', label: 'Description', type: 'textarea', rows: 4, full: true }];
      const P = V().profile, ui = C().state.ui;
      const st = ui.sections.experience || (ui.sections.experience = {});
      body.innerHTML = P.experience(emp.experience.length);
      const rows = $('[data-region="rows"]', body);
      const draw = () => {
        const pg = paginate(emp.experience, pageFor(st, emp.id));
        rows.innerHTML = P.experienceRows(pg.items, pg);
      };
      const open = item => editSubRecord({ list: emp.experience, item, fields, singular: 'Project Experience', size: 'lg' });
      mountFab(body).addEventListener('click', () => open());
      attachExport(body, emp, 'experience');
      rows.addEventListener('click', ev => {
        if (V().components.onPagerClick(ev, st, draw, rows)) return;
        const ed = ev.target.closest('[data-edit]');
        if (ed) return open(emp.experience.find(x => x.id === ed.dataset.edit));
        const dl = ev.target.closest('[data-del]');
        if (dl) { const x = emp.experience.find(i => i.id === dl.dataset.del); if (x) deleteSubRecord(emp.experience, x, x.title, 'project experience'); }
      });
      draw();
    },

    others(body, emp) {
      const Emp = M().employee, isSkill = d => d.category === SKILL_CATEGORY;
      const fields = [
        { key: 'title', label: 'Entry', required: true, full: true, placeholder: 'e.g. Marathon running' },
        { key: 'category', label: 'Category', type: 'select', options: OTHER_CATEGORIES },
        { key: 'type', label: 'Skill type', type: 'select', options: SKILL_TYPES, showIf: isSkill },
        { key: 'level', label: 'Proficiency (optional)', type: 'select', options: SKILL_LEVELS, blank: 'Not specified', showIf: isSkill },
        { key: 'date', label: 'Date or year (optional)', type: 'datey' },
        { key: 'details', label: 'Details', type: 'textarea', full: true }];
      const P = V().profile, ui = C().state.ui;
      const st = ui.sections.others || (ui.sections.others = {});
      body.innerHTML = P.others(Emp.otherCount(emp));
      const rows = $('[data-region="rows"]', body);
      const draw = () => {
        const groups = Emp.otherGroups(emp, OTHER_CATEGORIES);
        const pg = paginate(groups.flatMap(g => g.items), pageFor(st, emp.id));
        // With several pages, each one shows only the categories that have entries on it.
        const shown = groups.map(g => ({ ...g, items: g.items.filter(o => pg.items.includes(o)) })).filter(g => pg.pages === 1 || g.items.length);
        rows.innerHTML = P.otherCards(shown, pg);
      };
      const open = (item, cat) => editSubRecord({
        item, singular: 'Entry', exists: () => !item || !!find(item.id),
        fields: item ? fields : fields.map(f => f.key === 'category' ? { ...f, default: cat || 'Hobby' } : f),
        dupCheck: d => Emp.otherDuplicate(emp, item && item.id, d),
        store: d => Emp.saveOther(emp, item && item.id, d)
      });
      const find = id => Emp.otherGroups(emp, OTHER_CATEGORIES).flatMap(g => g.items).find(o => o.id === id);
      mountFab(body).addEventListener('click', () => open());
      attachExport(body, emp, 'others');
      rows.addEventListener('click', ev => {
        if (V().components.onPagerClick(ev, st, draw, rows)) return;
        const ac = ev.target.closest('[data-addcat]');
        if (ac) return open(null, ac.dataset.addcat);
        const ed = ev.target.closest('[data-edit]');
        if (ed) return open(find(ed.dataset.edit));
        const dl = ev.target.closest('[data-del]');
        const o = dl && find(dl.dataset.del);
        if (!o) return;
        if (!isSkill(o)) return deleteSubRecord(emp.others, o, o.title, 'entry');
        deleteSubRecord(emp.resume.skills, emp.resume.skills.find(s => s.id === o.id), o.title, 'skill', 'It is also removed from the Resume.');
      });
      draw();
    }
  };

  /* ---------- Resume and downloads ---------- */
  const isPdf = f => !!f && /\.pdf$/i.test(f.name);
  /** The stored file as a Blob: downloaded from Supabase Storage (f.ref), or decoded from the record (f.data). */
  async function fileBlob(f) {
    if (f.ref) return App.models.backend.fileBlob(f.ref, f.type);
    const bytes = Uint8Array.from(atob(f.data.slice(f.data.indexOf(',') + 1)), ch => ch.charCodeAt(0));
    return new Blob([bytes], { type: f.type });
  }
  /** Generated resume summary. */
  const summaryPdf = emp => V().pdfDocs.employee(emp, M().report.skillsByType(emp));
  const summaryName = emp => `resume-${fileSafe(emp.name)}.pdf`;

  const noPreview = (name, msg) => `<div class="doc-empty">${V().components.icon('file')}<h3>${esc(name)}</h3><p>${msg}</p></div>`;

  /** Preview the uploaded resume inside the app. Nothing is downloaded unless the user clicks Download. */
  async function previewUploaded(emp) {
    const f = emp.resume.file, D = V().docPreview;
    if (!f) return;
    const title = `Resume: ${emp.name}`;
    try {
      const blob = await fileBlob(f);
      const dl = { label: 'Download file', icon: 'download', primary: true, run: () => V().pdfDocs.save(blob, f.name) };
      if (isPdf(f)) {
        if (D.canShowPdf()) return V().pdfDocs.view(blob, { title, filename: f.name });
        return D.page({ title, html: noPreview(f.name, 'This browser is set to download PDF files instead of displaying them, so the PDF can’t be previewed here. Use “Generated resume” for an in-app preview, or download the file.'), actions: [dl] });
      }
      const html = await D.fileToHtml(blob, f.name).catch(() => null);
      if (html) return D.page({ title, html, note: `Preview of ${esc(f.name)}. Fonts, layout and images are simplified; download the file to see the original.`, actions: [dl] });
      D.page({ title, html: noPreview(f.name, `Older Word .${esc(D.extOf(f.name))} files can’t be previewed in the browser. Save it as PDF or DOCX and upload it again to preview it here, or download the file.`), actions: [dl] });
    } catch (e) { toast('The stored file could not be opened.', 'error'); }
  }
  /** Preview the generated resume summary (PDF viewer when available, otherwise as a page). */
  async function previewGenerated(emp) {
    const D = V().docPreview, title = `Resume summary: ${emp.name}`;
    try {
      const blob = await summaryPdf(emp);
      if (D.canShowPdf()) return V().pdfDocs.view(blob, { title, filename: summaryName(emp) });
      D.page({
        title, html: V().profile.report(emp, M().employee.devSummary(emp), M().report.skillsByType(emp)),
        actions: [{ label: 'Download PDF', icon: 'download', primary: true, run: () => V().pdfDocs.save(blob, summaryName(emp)) }]
      });
    } catch (e) { toast('The resume summary could not be created.', 'error'); }
  }
  const viewResume = emp => (emp.resume.file ? previewUploaded(emp) : previewGenerated(emp));
  const openResumeFile = previewUploaded;
  /** Choices behind "View resume": the uploaded file or the generated summary (both preview only). */
  function resumeItems(emp) {
    const f = emp.resume.file;
    return [
      f ? { label: 'Uploaded resume', sub: shortFile(f.name), icon: 'resume', run: () => previewUploaded(emp) }
        : { label: 'Uploaded resume', sub: 'No file uploaded yet', icon: 'resume', disabled: true, run() {} },
      { label: 'Generated resume', sub: 'Summary built from this profile', icon: 'file', run: () => previewGenerated(emp) }
    ];
  }
  function trainingExport(emp) { return M().report.buildExport({ type: 'histories', empId: emp.id, hideStatus: true }); }
  /** Export this employee's training record as CSV or PDF. */
  function exportTraining(emp, kind) {
    if (!emp.trainings.length) return toast('There are no training records to export yet.', 'warn');
    const ex = trainingExport(emp);
    if (kind !== 'pdf') return V().print.exportSheet(kind, ex.filename, ex.headers, ex.rows, false, { title: ex.title, sub: emp.position });
    V().pdfDocs.save(V().pdfDocs.table({ title: ex.title, sub: emp.position, headers: ex.headers.slice(2), rows: ex.rows.map(r => r.slice(2)), empty: 'No training records.' }), ex.filename.replace(/\.csv$/, '.pdf'));
  }
  /*
   * Per-section exports (certifications, conferences, organizations, special projects, project experience, others).
   * The employee's name is in the title and the file name, not repeated on every row.
   */
  const SECTION_EXPORTS = {
    certifications: { title: 'Certifications', file: 'certifications', empty: 'No certifications.',
      headers: ['Certification', 'Date/Year Completed', 'Provider / Issuing Organization', 'Notes'],
      rows: emp => [...emp.certifications].sort(byDateDesc('date')).map(c => [c.name, c.date, c.provider, c.notes]) },
    conferences: { title: 'Conferences Attended', file: 'conferences', empty: 'No conferences.',
      headers: ['Training Course / Conference Title', 'Date/Year Completed', 'Training Category', 'Notes'],
      rows: emp => [...emp.conferences].sort(byDateDesc('date')).map(c => [c.title, c.date, c.category, c.notes]) },
    organizations: { title: 'Organizations', file: 'organizations', empty: 'No organizations.',
      headers: ['Organization', 'Date Joined', 'Membership Status', 'Notes'],
      rows: emp => [...emp.organizations].sort((a, b) => norm(a.name).localeCompare(norm(b.name))).map(o => [o.name, o.joined, o.status, o.notes]) },
    projects: { title: 'Special Projects', file: 'special-projects', empty: 'No special projects.',
      headers: ['Project', 'Project Category', 'Role', 'Date Started', 'Date Completed', 'Description', 'Contributions and Achievements', 'Notes'],
      rows: emp => [...emp.projects].sort(byDateDesc('start')).map(p => [p.title, p.category, p.role, p.start, p.end, p.description, p.contributions, p.notes]) },
    experience: { title: 'Project Experience', file: 'project-experience', empty: 'No project experience.',
      headers: ['Project', 'Location', 'City', 'Listed Information', 'Description'],
      rows: emp => emp.experience.map(x => [x.title, x.location, x.city, M().report.bulletText(x.details), x.description]) },
    others: { title: 'Other Records', file: 'other-records', empty: 'No entries.',
      headers: ['Entry', 'Category', 'Date/Year', 'Details'],
      rows: emp => M().employee.otherGroups(emp, OTHER_CATEGORIES).flatMap(g => g.items.map(o => [o.title, g.cat, o.date, [[o.type, o.level].filter(Boolean).join(', '), o.details].filter(Boolean).join('\n')])) }
  };
  /** Export one profile section as 'xlsx', 'csv' or 'pdf'. */
  function exportSection(emp, key, kind) {
    if (key === 'trainings') return exportTraining(emp, kind);
    const def = SECTION_EXPORTS[key];
    const rows = def.rows(emp);
    if (!rows.length) return toast(`There are no ${def.title.toLowerCase()} to export yet.`, 'warn');
    const title = `${def.title}: ${emp.name}`;
    const filename = `${def.file}-${fileSafe(emp.name)}.csv`;
    if (kind !== 'pdf') {
      return V().print.exportSheet(kind, filename, def.headers, rows, false, { title, sub: emp.position });
    }
    const D = V().pdfDocs;
    D.save(D.entries[key] ? D.entries[key](emp, title) : D.table({ title, sub: emp.position, headers: def.headers, rows, empty: def.empty }), filename.replace(/\.csv$/, '.pdf'));
  }
  /** Wire a section's Export button to the Excel / CSV / PDF menu. */
  function attachExport(body, emp, key) {
    const btn = $('[data-action="export-records"]', body);
    if (btn) V().menu.attach(btn, V().menu.exportItems(() => exportSection(emp, key, 'csv'), () => exportSection(emp, key, 'pdf'), () => exportSection(emp, key, 'xlsx')));
  }
  function downloadItems(emp) {
    const f = emp.resume.file;
    const none = !emp.trainings.length;
    const training = (label, sub, ic, kind) => ({ label, sub: none ? 'No training records yet' : sub, icon: ic, disabled: none, run: () => exportTraining(emp, kind) });
    return [
      { heading: 'Resume' },
      ...(f ? [{ label: shortFile(f.name), sub: 'Uploaded resume file', icon: 'resume', run: () => fileBlob(f).then(b => V().pdfDocs.save(b, f.name), () => toast('The stored file could not be read.', 'error')) }] : []),
      { label: 'Resume summary (PDF)', sub: 'Generated from this profile', icon: 'file', run: () => summaryPdf(emp).then(b => V().pdfDocs.save(b, summaryName(emp))) },
      { heading: 'Training record' },
      training('Training record (Excel)', 'Formatted .xlsx with colours and filters', 'sheet', 'xlsx'),
      training('Training record (CSV)', 'Plain data for any spreadsheet app', 'sheet', 'csv'),
      training('Training record (PDF)', 'Ready to share or print', 'file', 'pdf')
    ];
  }

  /** View the profile picture at full size, replace it or remove it. */
  function openPhoto(emp) {
    const P = V().profile, dialog = P.photoDialog(emp);
    const m = V().modal.open({ title: `Profile picture: ${emp.name}`, size: 'sm', ...dialog });
    const rm = $('[data-photo-remove]', m.el), saveBtn = $('[data-photo-save]', m.el);
    let photo = emp.photo;
    const show = next => {
      photo = next;
      $('[data-photo-stage]', m.el).innerHTML = P.photoStage(emp, photo);
      $('[data-photo-label]', m.el).textContent = photo ? 'Change picture' : 'Upload picture';
      rm.hidden = !photo;
      saveBtn.disabled = photo === emp.photo;
    };
    $('[data-photo-input]', m.el).addEventListener('change', async ev => {
      const file = ev.target.files[0];
      if (!file) return;
      try { show(await V().modal.readImage(file)); saveBtn.focus(); } catch (e) { toast(e.message, 'error'); }
      ev.target.value = '';
    });
    rm.addEventListener('click', () => { show(''); (saveBtn.disabled ? $('[data-photo-input]', m.el) : saveBtn).focus(); });
    saveBtn.addEventListener('click', async () => {
      const before = emp.photo;
      M().employee.updateRecord(emp, { photo });
      if (!await save()) { M().employee.updateRecord(emp, { photo: before }); return; }
      if (!isListed(emp)) { m.close(); return toast('This employee was deleted in another tab.', 'error'); }
      m.close();
      toast(photo ? 'Profile picture updated.' : 'Profile picture removed.');
      refresh();
    });
  }

  const ProfileController = {
    viewResume, openResumeFile,
    show(id, tab) {
      const Emp = M().employee, P = V().profile, Report = M().report;
      const root = C().router.view();
      const emp = Emp.byId(id);
      shown = emp;
      if (!emp) { root.innerHTML = P.notFound(); return; }
      if (!P.TABS.some(t => t[0] === tab)) tab = 'overview';
      root.innerHTML = P.page(emp, tab);
      const head = $('.profile-head', root);
      V().menu.attach($('[data-action="resume"]', head), () => resumeItems(emp));
      V().menu.attach($('[data-action="download"]', head), () => downloadItems(emp));
      $('[data-action="photo"]', head).addEventListener('click', () => openPhoto(emp));
      $('[data-action="edit"]', head).addEventListener('click', () => C().employee.openForm(emp));
      $('[data-action="delete"]', head).addEventListener('click', () => C().employee.remove(emp));
      $('[data-action="print"]', head).addEventListener('click', () =>
        V().print.print(`Employee Report: ${emp.name}`, P.report(emp, Emp.devSummary(emp), Report.skillsByType(emp)), [emp.position, emp.dateHired ? 'Hired ' + fmtDate(emp.dateHired) : ''].filter(Boolean).join(' · ')));
      const body = $('[data-region="tab"]', root);
      const section = P.TAB_TO_SECTION[tab];
      if (section) tabs.records(body, emp, section); else tabs[tab](body, emp);
    }
  };

  App.controllers.profile = ProfileController;
})(window.App);
