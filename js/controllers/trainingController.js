/* Controller: Training Records, course directory, course form, categories. */
(function (App) {
  'use strict';
  const { COURSE_STATUSES } = App.core.constants;
  const { $, $$, esc, plural, pct, fmtDate, debounce, paginate, pageFor, todayISO } = App.core.utils;

  const M = () => App.models;
  const V = () => App.views;
  const C = () => App.controllers;
  const toast = (...a) => V().components.toast(...a);

  const activeCount = s => ['cat', 'status', 'year', 'from', 'to'].filter(k => s[k]).length;

  /** The active search and filters as text, for exports and print. */
  function filterSummary(s) {
    const parts = [];
    if (s.q) parts.push(`Search: “${s.q}”`);
    [['cat', 'Category'], ['status', 'Status'], ['year', 'Year'], ['from', 'From'], ['to', 'To']].forEach(([k, l]) => { if (s[k]) parts.push(`${l}: ${/^\d{4}-\d{2}-\d{2}$/.test(s[k]) ? fmtDate(s[k]) : s[k]}`); });
    return parts.length ? 'Filtered by ' + parts.join(' · ') : 'All training courses';
  }
  /** Only some columns of an export dataset: { headers, rows }. */
  function pickColumns(ex, headers) {
    const idx = headers.map(h => ex.headers.indexOf(h));
    return { headers, rows: ex.rows.map(r => idx.map(i => r[i])) };
  }
  /** Export the courses currently shown (search, filters and sorting applied) as CSV, Excel or PDF. */
  function exportCourses(s, kind) {
    const list = M().course.list(s);
    if (!list.length) return toast('No training courses to export.', 'warn');
    const sub = filterSummary(s);
    const ex = M().report.buildExport({ type: 'courses', list });
    if (kind !== 'pdf') return V().print.exportSheet(kind, ex.filename, ex.headers, ex.rows, false, { title: 'Training Records', sub });
    // The PDF keeps the columns that fit on a landscape page.
    const cols = pickColumns(ex, ['Training Course', 'Training Category', 'Training Date', 'Start Time', 'End Time', 'Venue', 'Training Status', 'Registered', 'Present', 'Late', 'Absent', 'Attendance %']);
    V().pdfDocs.save(V().pdfDocs.table({ title: 'Training Records', sub, ...cols }), ex.filename.replace(/\.csv$/, '.pdf'));
  }
  /** Print the courses currently shown. */
  function printCourses(s) {
    const list = M().course.list(s);
    if (!list.length) return toast('No training courses to print.', 'warn');
    const { headers, rows } = pickColumns(M().report.buildExport({ type: 'courses', list }),
      ['Training Course', 'Training Category', 'Training Date', 'Venue', 'Training Status', 'Registered', 'Present', 'Late', 'Absent', 'Attendance %']);
    V().print.print('Training Records', `<p class="print-meta">${esc(filterSummary(s))}</p>` + V().print.table(headers, rows));
  }

  /** The cards above the table: calendar, today and upcoming, and finished courses without attendance. They ignore the table's filters. */
  function drawOverview(root, s) {
    const Course = M().course, T = V().training, today = todayISO();
    const region = k => $(`[data-region="${k}"]`, root);
    const lists = {
      upcoming: () => { region('upcoming').innerHTML = T.upcoming(Course.todayAndUpcoming(), today, !!s.openLists.upcoming); },
      unmarked: () => { region('unmarked').innerHTML = T.unmarked(Course.awaitingAttendance(), !!s.openLists.unmarked); }
    };
    const cal = region('calendar');
    const drawCal = () => { cal.innerHTML = T.calendar({ month: s.calMonth, day: s.calDay, today, courses: Course.inMonth(s.calMonth) }); };
    s.calMonth = s.calMonth || today.slice(0, 7);
    if (s.calDay && !Course.inMonth(s.calMonth).some(c => c.date === s.calDay)) s.calDay = '';
    cal.addEventListener('click', ev => {
      const nav = ev.target.closest('[data-cal]'), day = ev.target.closest('[data-day]');
      if (nav) {
        const [y, m] = s.calMonth.split('-').map(Number), to = nav.dataset.cal;
        const d = new Date(y, m - 1 + (to === 'next' ? 1 : -1), 1);
        s.calMonth = to === 'today' ? today.slice(0, 7) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        s.calDay = '';
        drawCal();
        $(`[data-cal="${to}"]`, cal).focus({ preventScroll: true });
      } else if (day) {
        // Selecting the same day again closes its list.
        const iso = day.dataset.day;
        s.calDay = s.calDay === iso ? '' : iso;
        drawCal();
        $(`[data-day="${iso}"]`, cal).focus({ preventScroll: true });
      }
    });
    Object.keys(lists).forEach(k => {
      lists[k]();
      region(k).addEventListener('click', ev => {
        if (!ev.target.closest('[data-expand]')) return;
        s.openLists[k] = !s.openLists[k];
        lists[k]();
        $('[data-expand]', region(k)).focus({ preventScroll: true });
      });
    });
    drawCal();
  }

  const TrainingController = {
    show() {
      const Course = M().course;
      const s = C().state.ui.training;
      const root = C().router.view();
      const all = Course.all();
      const totals = Course.totals();
      root.innerHTML = V().training.page({
        s, total: all.length,
        upcoming: all.filter(c => c.status === 'Upcoming').length,
        completed: all.filter(c => c.status === 'Completed').length,
        totals, rate: pct(totals.attended, totals.marked),
        cats: Course.allCategoryNames(), years: Course.years(),
        filtersOpen: !!s.filtersOpen, activeFilters: activeCount(s)
      });
      drawOverview(root, s);
      V().components.wireSideToggle(root, $('.train-layout', root));
      const rows = $('[data-region="rows"]', root);
      const filters = C().filterPanel.wire(root, s, () => activeCount(s));
      const draw = () => {
        const pg = paginate(Course.list(s), pageFor(s, JSON.stringify([s.q, s.cat, s.status, s.year, s.from, s.to, s.sort, s.dir])));
        rows.innerHTML = V().training.rows(pg.items.map(c => ({ c, st: Course.stats(c) })), all.length, pg, s);
        filters.refresh();
      };

      $('[data-filter="q"]', root).addEventListener('input', debounce(e => { s.q = e.target.value; draw(); }, 80));
      $$('select[data-filter], input[type=date][data-filter]', root).forEach(el => el.addEventListener('change', e => { s[el.dataset.filter] = e.target.value; draw(); }));
      $('[data-action="clear"]', root).addEventListener('click', () => { Object.assign(s, { q: '', cat: '', status: '', year: '', from: '', to: '' }); TrainingController.show(); });
      $('[data-action="add"]', root).addEventListener('click', () => TrainingController.openForm());
      V().menu.attach($('[data-action="export"]', root), V().menu.exportItems(() => exportCourses(s, 'csv'), () => exportCourses(s, 'pdf'), () => exportCourses(s, 'xlsx')));
      $('[data-action="print"]', root).addEventListener('click', () => printCourses(s));
      $('[data-action="categories"]', root).addEventListener('click', () => TrainingController.openCategories());
      rows.addEventListener('click', ev => {
        if (V().components.onPagerClick(ev, s, draw, rows)) return;
        if (V().components.onSortClick(ev, s, draw, rows, ['date', 'registered', 'attended', 'rate'])) return;
        const ed = ev.target.closest('[data-edit]'); if (ed) return TrainingController.openForm(Course.byId(ed.dataset.edit));
        const dl = ev.target.closest('[data-del]'); if (dl) return TrainingController.remove(Course.byId(dl.dataset.del));
        if (ev.target.closest('a')) return;
        const r = ev.target.closest('[data-open]'); if (r) C().router.go('#/course/' + r.dataset.open);
      });
      draw();
    },

    openForm(c) {
      const Course = M().course, Store = M().store, Router = C().router;
      const isNew = !c;
      const fields = [
        { key: 'title', label: 'Training course title', required: true, full: true },
        { key: 'category', label: 'Training category', type: 'category', required: true, options: Course.categories() },
        { key: 'status', label: 'Training status', type: 'select', options: COURSE_STATUSES },
        { key: 'description', label: 'Description', type: 'textarea', full: true },
        { key: 'provider', label: 'Training provider or organizer', full: true, suggestions: Course.providers() },
        { key: 'venue', label: 'Venue or location', suggestions: Course.venues() },
        { key: 'date', label: 'Training date', type: 'date', required: true },
        { key: 'start', label: 'Start time', type: 'time' },
        { key: 'end', label: 'End time', type: 'time', validate: (v, d) => v && d.start && v <= d.start ? 'End time must be later than the start time.' : '' },
        { key: 'notes', label: 'Additional notes', type: 'textarea', full: true, help: 'Notes are copied to the training records of employees who attend.' }];
      V().modal.form({
        title: isNew ? 'Add Training Course' : 'Edit Training Course', fields, size: 'lg',
        values: c || { status: 'Upcoming' },
        submitLabel: isNew ? 'Add Training Course' : 'Save Changes',
        resolveCategory: n => Course.ensureCategory(n),
        exists: isNew ? undefined : () => Course.all().includes(c),
        onReady(form) {
          if (!isNew) return;
          form.elements.date.addEventListener('change', () => { form.elements.status.value = Course.suggestStatus(form.elements.date.value); });
        },
        async onSubmit(d) {
          if (Course.findDuplicate(d, c)) return { key: 'title', msg: 'A training course with this title is already scheduled on that date.' };
          if (isNew) {
            const nc = Course.create(d);
            if (!await Store.save()) return false;
            toast('Training course added. Next, choose the registered employees.');
            Router.go('#/course/' + nc.id);
            setTimeout(() => C().course.openRegistrants(nc), 120);
          } else {
            Course.update(c, d);
            if (!await Store.save()) return false;
            toast('Training course updated. Linked employee training records were refreshed.');
            Router.route();
          }
        }
      });
    },

    async remove(c) {
      if (!c) return;
      const st = M().course.stats(c);
      const ok = await V().modal.confirm({
        title: 'Delete training course?', danger: true, confirmLabel: 'Delete course',
        message: `<p>Delete <strong>${esc(c.title)}</strong> (${esc(fmtDate(c.date))}) and its attendance list of ${plural(st.registered, 'employee')}?</p>
          ${st.attended && c.status !== 'Cancelled' ? `<p>The ${plural(st.attended, 'training record')} created from this course will be kept in employee profiles as manual entries, so completed training history is not lost.</p>` : ''}`
      });
      if (!ok) return;
      M().course.remove(c);
      if (!await M().store.save()) return;
      C().state.dropCourse(c.id);
      toast('Training course deleted.');
      if (location.hash.startsWith('#/course/')) C().router.go('#/training'); else C().router.route();
    },

    openCategories() {
      const Course = M().course, Store = M().store, T = V().training;
      const m = V().modal.open({
        title: 'Training Categories', size: 'md', body: T.categoriesBody(),
        footer: '<button type="button" class="btn btn-primary" data-close>Done</button>'
      });
      const list = $('[data-list]', m.el);
      const draw = () => { list.innerHTML = T.categoryItems(Course.categories().map(name => ({ name, uses: Course.categoryUsage(name) }))); };
      const input = $('[data-newcat]', m.el);
      const addCat = async () => {
        const v = input.value.trim();
        if (!v) return input.focus();
        if (Course.categoryExists(v)) return toast('That category already exists.', 'warn');
        Course.addCategory(v);
        if (!await Store.save()) return;
        input.value = ''; draw(); toast(`Category “${v}” added.`);
      };
      $('[data-addcat]', m.el).addEventListener('click', addCat);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addCat(); } });
      list.addEventListener('click', async ev => {
        const ren = ev.target.closest('[data-ren]');
        if (ren) {
          const old = Course.categories()[+ren.dataset.ren];
          return V().modal.form({
            title: 'Rename Category', size: 'sm', values: { name: old }, fields: [{ key: 'name', label: 'Category name', required: true, full: true }],
            exists: () => Course.categories().includes(old),
            async onSubmit(d) {
              if (d.name !== old && Course.categoryExists(d.name, old)) return 'Another category already uses that name.';
              Course.renameCategory(old, d.name);
              if (!await Store.save()) return false;
              draw(); toast('Category renamed everywhere it is used.');
              if (!location.hash.startsWith('#/employee')) C().router.route();
            }
          });
        }
        const rm = ev.target.closest('[data-rm]');
        if (rm) {
          const cat = Course.categories()[+rm.dataset.rm];
          const n = Course.categoryUsage(cat);
          if (cat === 'Other' && n) return toast('“Other” is the fallback category and is in use, so it cannot be deleted.', 'warn');
          const ok = await V().modal.confirm({
            title: 'Delete category?', danger: true, confirmLabel: 'Delete category',
            message: `<p>Delete the category <strong>${esc(cat)}</strong>?</p>${n ? `<p>${plural(n, 'course or record uses', 'courses and records use')} it; they will be moved to “Other”.</p>` : ''}`
          });
          if (!ok) return;
          Course.deleteCategory(cat);
          if (!await Store.save()) return;
          draw(); toast('Category deleted.');
          C().router.route();
        }
      });
      draw();
    }
  };

  App.controllers.training = TrainingController;
})(window.App);
