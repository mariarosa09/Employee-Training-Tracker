/* Controller: course detail: attendance checklist, drafts, saving, registrants. */
(function (App) {
  'use strict';
  const { $, esc, plural, uniqSorted, fmtDate, timeRange, debounce, paginate, pageFor } = App.core.utils;

  const M = () => App.models;
  const V = () => App.views;
  const C = () => App.controllers;
  const toast = (...a) => V().components.toast(...a);

  const CourseController = {
    show(id) {
      const Course = M().course, Att = M().attendance, Emp = M().employee;
      const State = C().state, ui = State.ui, CV = V().course;
      const root = C().router.view();
      const c = Course.byId(id);
      if (!c) { root.innerHTML = CV.notFound(); return; }
      const draft = State.getDraft(c);
      const af = ui.attFilters[c.id] || (ui.attFilters[c.id] = { q: '', pos: '', status: '', sort: 'name', dir: 'asc' });
      const activeCount = () => ['pos', 'status'].filter(k => af[k]).length;
      const selected = new Set();
      const positions = uniqSorted(c.registered.map(i => Emp.byId(i)).filter(Boolean).map(e => e.position));
      if (af.pos && !positions.includes(af.pos)) af.pos = '';
      root.innerHTML = CV.page({ c, af, positions, activeFilters: activeCount() });
      const filters = C().filterPanel.wire(root, af, activeCount);
      const region = n => $(`[data-region="${n}"]`, root);
      const summaryEl = region('summary'), bulkEl = region('bulk'), rowsEl = region('rows'), barEl = region('savebar');

      const filtered = () => Att.checklist(c, af, draft.map);
      const drawSummary = () => { summaryEl.innerHTML = CV.summary(Course.stats(c, draft.map), State.draftChanges(c).length > 0); };
      const drawBulk = () => {
        const rows = filtered();
        bulkEl.innerHTML = CV.bulk(rows.length, selected.size, rows.length > 0 && rows.every(e => selected.has(e.id)));
      };
      const drawRows = () => {
        const saved = Att.marksFor(c.id);
        const pg = paginate(filtered(), pageFor(af, JSON.stringify([c.id, af.q, af.pos, af.status, af.sort, af.dir])));
        rowsEl.innerHTML = CV.rows(pg.items.map(e => {
          const cur = draft.map[e.id] || '';
          return { e, cur, changed: cur !== (saved[e.id] || ''), selected: selected.has(e.id) };
        }), c.registered.length, pg, af);
      };
      const drawSaveBar = () => {
        const n = State.draftChanges(c).length;
        barEl.hidden = !n;
        barEl.innerHTML = CV.saveBar(n);
      };
      const redraw = () => { drawSummary(); drawBulk(); drawRows(); drawSaveBar(); };
      /** Rows are redrawn after a change, so put the keyboard back on the same control. */
      const focusMark = (emp, status) => {
        const b = [...rowsEl.querySelectorAll('[data-mark]')].find(x => x.dataset.emp === emp && x.dataset.mark === status);
        if (b) b.focus();
      };
      const mark = (ids, status) => {
        ids.forEach(i => { if (status) draft.map[i] = status; else delete draft.map[i]; });
        redraw();
      };

      $('[data-filter="q"]', root).addEventListener('input', debounce(e => { af.q = e.target.value; drawBulk(); drawRows(); }, 80));
      const selects = [...root.querySelectorAll('select[data-filter]')];
      selects.forEach(sel => sel.addEventListener('change', e => { af[sel.dataset.filter] = e.target.value; drawBulk(); drawRows(); filters.refresh(); }));
      $('[data-action="clear"]', root).addEventListener('click', () => {
        selects.forEach(sel => { af[sel.dataset.filter] = sel.value = ''; });
        drawBulk(); drawRows(); filters.refresh();
      });
      const head = $('.course-head', root);
      $('[data-action="edit"]', head).addEventListener('click', () => C().training.openForm(c));
      $('[data-action="delete"]', head).addEventListener('click', () => C().training.remove(c));
      $('[data-action="history"]', head).addEventListener('click', () => { State.resetHistoryFilters(); ui.history.courseId = c.id; C().router.go('#/history'); });
      const exportAs = kind => {
        if (State.draftChanges(c).length) toast('Exporting saved attendance only. Save your changes first to include them.', 'warn', 4500);
        const ex = M().report.buildExport({ type: 'course', courseId: c.id });
        const st = Course.stats(c);
        const sub = [c.category, fmtDate(c.date), timeRange(c), c.venue, c.provider].filter(Boolean).join(' · ');
        if (kind !== 'pdf') return V().print.exportSheet(kind, ex.filename, ex.headers, ex.rows, false, { title: ex.title, sub });
        V().pdfDocs.save(V().pdfDocs.table({
          title: ex.title, sub,
          meta: [`Registered ${st.registered} · Present ${st.Present} · Late ${st.Late} · Absent ${st.Absent} · Excused ${st.Excused} · Not marked ${st.unmarked} · Attendance rate ${st.rate}%`],
          headers: ex.headers, rows: ex.rows
        }), ex.filename.replace(/\.csv$/, '.pdf'));
      };
      V().menu.attach($('[data-action="export"]', head), V().menu.exportItems(() => exportAs('csv'), () => exportAs('pdf'), () => exportAs('xlsx')));
      $('[data-action="print"]', head).addEventListener('click', () => {
        const ex = M().report.buildExport({ type: 'course', courseId: c.id });
        const st = Course.stats(c);
        V().print.print(`Attendance List: ${c.title}`, `<p class="print-meta">${esc([c.category, fmtDate(c.date), timeRange(c), c.venue, c.provider].filter(Boolean).join(' · '))}</p>
          <p class="print-meta">Registered ${st.registered} · Present ${st.Present} · Late ${st.Late} · Absent ${st.Absent} · Excused ${st.Excused} · Not marked ${st.unmarked} · Attendance rate ${st.rate}%</p>` +
          V().print.table(ex.headers, ex.rows));
      });
      root.querySelectorAll('[data-action="registrants"]').forEach(b => b.addEventListener('click', () => CourseController.openRegistrants(c)));

      rowsEl.addEventListener('click', ev => {
        if (V().components.onPagerClick(ev, af, drawRows, rowsEl)) return;
        if (V().components.onSortClick(ev, af, drawRows, rowsEl)) return;
        if (ev.target.closest('[data-action="registrants"]')) return CourseController.openRegistrants(c);
        const b = ev.target.closest('[data-mark]');
        if (!b) return;
        const { emp, mark: status } = b.dataset;
        const had = document.activeElement === b;
        mark([emp], draft.map[emp] === status ? '' : status); // clicking the active status clears it
        if (had) focusMark(emp, status);
      });
      // Arrow keys move between the four statuses and select the one they land on.
      rowsEl.addEventListener('keydown', ev => {
        const group = ev.target.closest('.att-seg');
        const to = group && V().components.arrowTarget(ev, [...group.children]);
        if (!to) return;
        const { emp, mark: status } = to.dataset;
        mark([emp], status);
        focusMark(emp, status);
      });
      rowsEl.addEventListener('change', ev => {
        const cb = ev.target.closest('[data-sel]');
        if (!cb) return;
        if (cb.checked) selected.add(cb.dataset.sel); else selected.delete(cb.dataset.sel);
        drawBulk();
      });
      bulkEl.addEventListener('change', ev => {
        if (!ev.target.matches('[data-selall]')) return;
        filtered().forEach(e => (ev.target.checked ? selected.add(e.id) : selected.delete(e.id)));
        drawBulk(); drawRows();
      });
      bulkEl.addEventListener('click', ev => {
        const b = ev.target.closest('[data-bulk]');
        if (b) {
          const n = selected.size;
          mark([...selected], b.dataset.bulk); selected.clear(); drawBulk(); drawRows();
          return toast(`${plural(n, 'employee')} marked ${b.dataset.bulk}. Remember to save.`, 'info');
        }
        if (ev.target.closest('[data-allpresent]')) {
          const ids = filtered().filter(e => !draft.map[e.id]).map(e => e.id);
          if (!ids.length) return toast('Everyone shown already has an attendance status.', 'info');
          mark(ids, 'Present');
          toast(`${plural(ids.length, 'employee')} marked Present. Remember to save.`, 'info');
        }
      });
      barEl.addEventListener('click', async ev => {
        if (ev.target.closest('[data-discard]')) {
          if (await V().modal.confirm({ title: 'Discard changes?', danger: true, confirmLabel: 'Discard', message: '<p>Discard all unsaved attendance changes for this course?</p>' })) {
            State.dropDraft(c.id); C().router.route(); toast('Unsaved changes discarded.', 'info');
          }
          return;
        }
        if (!ev.target.closest('[data-save]')) return;
        const ch = State.draftChanges(c);
        const impact = Att.changeImpact(ch, c);
        const ok = await V().modal.confirm({ title: 'Save attendance?', confirmLabel: 'Save attendance', message: CV.saveConfirm(c, ch.length, impact) });
        if (!ok || !M().course.all().includes(c)) return;
        Att.saveCourseMarks(c, draft.map);
        if (!await M().store.save()) return;
        State.dropDraft(c.id);
        const n = impact.toAttended + impact.fromAttended;
        toast(`Attendance saved. ${n ? plural(n, 'employee training history', 'employee training histories') + ' updated.' : ''}`);
        C().router.route();
      });
      redraw();
    },

    openRegistrants(c) {
      const Att = M().attendance, Emp = M().employee, CV = V().course, State = C().state;
      const sel = new Set(c.registered);
      let q = '', pos = '';
      const m = V().modal.open({
        title: 'Manage Registrants', size: 'lg', body: CV.registrantsBody(c, Emp.positions()),
        footer: '<button type="button" class="btn btn-ghost" data-close>Cancel</button><button type="button" class="btn btn-primary" data-save>Save registrants</button>'
      });
      const list = $('[data-list]', m.el);
      const shown = () => Att.registrantCandidates({ q, pos });
      const box = $('.reg-box', m.el);
      const count = () => {
        const sh = shown();
        $('[data-count]', m.el).textContent = `${sel.size} of ${Emp.all().length} selected`;
        CV.registrantHead(box, sh.length, sh.filter(e => sel.has(e.id)).length);
      };
      const draw = () => { list.innerHTML = CV.registrantItems(shown(), sel); count(); };
      $('[data-q]', m.el).addEventListener('input', e => { q = e.target.value; draw(); });
      $('[data-pos]', m.el).addEventListener('change', e => { pos = e.target.value; draw(); });
      list.addEventListener('change', e => {
        if (e.target.checked) sel.add(e.target.value); else sel.delete(e.target.value);
        e.target.closest('.reg-item').classList.toggle('on', e.target.checked);
        count();
      });
      // One control: selects every shown employee, or clears them when all are already selected.
      $('[data-toggleall]', m.el).addEventListener('change', () => {
        const sh = shown();
        const all = sh.length && sh.every(e => sel.has(e.id));
        sh.forEach(e => (all ? sel.delete(e.id) : sel.add(e.id)));
        draw();
      });
      $('[data-save]', m.el).addEventListener('click', async () => {
        const marked = Att.removedWithMarks(c, sel);
        if (marked.length) {
          const ok = await V().modal.confirm({
            title: 'Remove marked employees?', danger: true, confirmLabel: 'Remove and save',
            message: `<p>${plural(marked.length, 'employee')} you unselected already ${marked.length === 1 ? 'has' : 'have'} an attendance mark. Removing them clears that mark and removes this course from their training records if they attended.</p>`
          });
          if (!ok) return;
        }
        if (!M().course.all().includes(c)) { m.close(); return toast('This training course was deleted in another tab.', 'error'); }
        const removed = Att.setRegistrants(c, sel);
        if (!await M().store.save()) return;
        const d = State.ui.drafts[c.id];
        if (d) removed.forEach(id => { delete d.map[id]; });
        m.close();
        toast(`Registrants saved: ${plural(c.registered.length, 'employee')} registered.`);
        C().router.route();
      });
      draw();
    }
  };

  App.controllers.course = CourseController;
})(window.App);
