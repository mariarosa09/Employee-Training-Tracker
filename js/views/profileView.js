/* View: employee profile page and its tabs. */
(function (App) {
  'use strict';
  const { ORG_STATUSES, SKILL_TYPES, OTHER_CATEGORIES, SKILL_CATEGORY } = App.core.constants;
  const { esc, plural, slug, fmtDate, projectPeriod, jobPeriod, fmtBytes, yearOf, byDateDesc, listLines, educationLines, newestEducation, shortFile } = App.core.utils;
  const { icon, avatar, badge, sampleTag, optionList, searchBox, emptyState, backLink, rowActions, rowMenu, barList, pager, pagerIfMany, sortButton, sortTh, iconButton } = App.views.components;

  const TABS = [
    ['overview', 'Overview'], ['timeline', 'Professional Development Timeline'], ['resume', 'Resume'],
    ['training', 'Training Records'], ['experience', 'Project Experience'], ['conferences', 'Conferences'],
    ['certifications', 'Certifications'], ['organizations', 'Organizations'], ['projects', 'Special Projects'], ['others', 'Others']
  ];
  const TIMELINE_TYPES = ['All', 'Training', 'Certification', 'Conference', 'Organization', 'Project'];

  /** Colour class of an organization's status pill, e.g. os-active. */
  const orgStatusClass = status => 'org-status os-' + slug(status || 'none');
  /* Table/record section definitions: columns (display) and form schema. */
  const SECTIONS = {
    trainings: {
      title: 'Employee Training Records', singular: 'Training Record', icon: 'book', titleKey: 'title', dateKey: 'date', catFilter: true,
      intro: 'Courses where this employee is marked Present or Late are added automatically and stay in sync with Training Records.',
      searchKeys: ['title', 'category', 'notes'],
      sortOptions: [['date-desc', 'Newest first', 'calendar'], ['date-asc', 'Oldest first', 'history'], ['title-asc', 'Course (A–Z)', 'list'], ['title-desc', 'Course (Z–A)', 'list']],
      columns: [
        { key: 'title', label: 'Training Course' },
        { key: 'date', label: 'Date/Year Completed', fmt: 'date' },
        { key: 'category', label: 'Training Category' },
        { key: 'notes', label: 'Notes', cls: 'col-notes' }
      ]
    },
    conferences: {
      title: 'Conferences Attended', singular: 'Conference', icon: 'mic', titleKey: 'title', dateKey: 'date', catFilter: true,
      searchKeys: ['title', 'category', 'notes'],
      sortOptions: [['date-desc', 'Newest first', 'calendar'], ['date-asc', 'Oldest first', 'history'], ['title-asc', 'Title (A–Z)', 'list'], ['title-desc', 'Title (Z–A)', 'list']],
      columns: [
        { key: 'title', label: 'Training Course / Conference Title', strong: true },
        { key: 'date', label: 'Date/Year Completed', fmt: 'date' },
        { key: 'category', label: 'Training Category' }, { key: 'notes', label: 'Notes', cls: 'col-notes' }],
      fields: cats => [
        { key: 'title', label: 'Training course / conference title', required: true, full: true },
        { key: 'date', label: 'Date or year completed', type: 'datey', required: true },
        { key: 'category', label: 'Training category', type: 'category', required: true, options: cats },
        { key: 'notes', label: 'Notes', type: 'textarea', full: true }]
    },
    certifications: {
      title: 'Certifications', singular: 'Certification', icon: 'award', titleKey: 'name', dateKey: 'date',
      searchKeys: ['name', 'provider', 'notes'],
      sortOptions: [['date-desc', 'Completion date (newest)', 'calendar'], ['date-asc', 'Completion date (oldest)', 'history'], ['title-asc', 'Certification (A–Z)', 'list'], ['title-desc', 'Certification (Z–A)', 'list']],
      columns: [
        { key: 'name', label: 'Certification', strong: true }, { key: 'date', label: 'Date/Year Completed', fmt: 'date' },
        { key: 'provider', label: 'Provider' }, { key: 'notes', label: 'Notes', cls: 'col-notes' }],
      fields: () => [
        { key: 'name', label: 'Certification name', required: true, full: true },
        { key: 'date', label: 'Date or year completed', type: 'datey', required: true },
        { key: 'provider', label: 'Provider / issuing organization', required: true },
        { key: 'notes', label: 'Notes', type: 'textarea', full: true, placeholder: 'Credential ID, validity, renewal date…' }]
    },
    organizations: {
      title: 'Organizations', singular: 'Organization', icon: 'building', titleKey: 'name', dateKey: 'joined', statusFilter: ORG_STATUSES,
      searchKeys: ['name', 'status', 'notes'],
      sortOptions: [['title-asc', 'Organization (A–Z)', 'list'], ['title-desc', 'Organization (Z–A)', 'list'], ['date-desc', 'Date joined (newest)', 'calendar'], ['date-asc', 'Date joined (oldest)', 'history']],
      columns: [
        { key: 'name', label: 'Organization', strong: true }, { key: 'joined', label: 'Date Joined', fmt: 'date' },
        { key: 'status', label: 'Status', render: o => `<label class="sr-only" for="os_${esc(o.id)}">Membership status for ${esc(o.name)}</label><select class="inline-select ${orgStatusClass(o.status)}" id="os_${esc(o.id)}" data-orgstatus="${esc(o.id)}">${optionList(ORG_STATUSES.includes(o.status) ? ORG_STATUSES : [...ORG_STATUSES, o.status], o.status)}</select>` },
        { key: 'notes', label: 'Notes', cls: 'col-notes' }],
      fields: () => [
        { key: 'name', label: 'Organization name', required: true, full: true },
        { key: 'joined', label: 'Date joined', type: 'datey', required: true },
        { key: 'status', label: 'Membership status', type: 'select', options: ORG_STATUSES },
        { key: 'notes', label: 'Notes', type: 'textarea', full: true, placeholder: 'Position held, membership number, committees…' }]
    }
  };
  const TAB_TO_SECTION = { training: 'trainings', conferences: 'conferences', certifications: 'certifications', organizations: 'organizations' };

  /** Export menu button (Excel / CSV / PDF) shown at the top right of each profile section. Off while the section has no records. */
  const exportBtn = (what, count) => `<div class="section-actions"><button type="button" class="btn btn-secondary" data-action="export-records" aria-label="Export ${esc(what)}"${count ? '' : ` disabled title="Nothing to export yet"`}>${icon('download')}<span>Export</span>${icon('chevronDown', 'btn-chev')}</button></div>`;

  /** Floating Add button for a profile section (moved to the page root by the controller). */
  const addFab = label => `<button type="button" class="fab" data-action="add" aria-label="${esc(label)}"><span class="fab-icon">${icon('plus')}</span><span class="fab-tip" aria-hidden="true">${esc(label)}</span></button>`;

  const notFound = () => backLink('#/home', 'Employee Directory') +
    emptyState('Employee not found', 'This employee may have been deleted.', '<a class="btn btn-primary" href="#/home">Back to directory</a>', { icon: 'user', level: 1 });

  /** Profile header card; sub-pages get a breadcrumb back to the overview (no tab bar). */
  function page(emp, tab) {
    const label = (TABS.find(t => t[0] === tab) || [])[1];
    const sep = '<span class="crumb-sep" aria-hidden="true">/</span>';
    return `
      <nav class="crumbs" aria-label="Breadcrumb">
        <a href="#/home">${icon('back')}<span>Employee Directory</span></a>${sep}
        ${tab === 'overview' ? `<span aria-current="page">${esc(emp.name)}</span>` : `<a href="#/employee/${esc(emp.id)}">${esc(emp.name)}</a>${sep}<span aria-current="page">${esc(label)}</span>`}
      </nav>
      <section class="card profile-head">
        <button type="button" class="profile-avatar" data-action="photo" aria-label="View or change profile picture" title="View or change profile picture">${avatar(emp, 'xl')}<span class="avatar-edit" aria-hidden="true">${icon('edit')}</span></button>
        <div class="profile-id">
          <div class="profile-name-row"><h1>${esc(emp.name)}</h1>${sampleTag(emp.isSample)}</div>
          <p class="profile-role">${esc(emp.position) || 'No position set'}</p>
        </div>
        <div class="profile-meta">
            ${emp.phone ? `<a class="meta-item" href="tel:${esc(emp.phone.replace(/[^\d+]/g, ''))}">${icon('phone')}<span class="sr-only">Contact number: </span>${esc(emp.phone)}</a>` : ''}
            ${emp.email ? `<a class="meta-item" href="mailto:${esc(emp.email)}">${icon('mail')}<span class="sr-only">Email: </span>${esc(emp.email)}</a>` : ''}
            ${emp.dateHired ? `<span class="meta-item">${icon('calendar')}Hired ${esc(fmtDate(emp.dateHired))}</span>` : ''}
        </div>
        <div class="profile-actions">
          <button type="button" class="btn btn-primary" data-action="resume">${icon('resume')}<span>View resume</span>${icon('chevronDown', 'btn-chev')}</button>
          <button type="button" class="btn btn-secondary" data-action="download">${icon('download')}<span>Download</span>${icon('chevronDown', 'btn-chev')}</button>
          <span class="act-sep" aria-hidden="true"></span>
          ${iconButton('edit', 'edit', 'Edit profile')}
          ${iconButton('print', 'print', 'Print profile')}
          ${iconButton('delete', 'trash', 'Delete employee', ' danger')}
        </div>
      </section>
      <div data-region="tab" class="tab-body"></div>`;
  }

  /** Profile picture dialog: the large picture (or the initials) with Change and Remove. */
  function photoDialog(emp) {
    return {
      body: `<div class="photo-stage" data-photo-stage>${photoStage(emp, emp.photo)}</div>
        <div class="photo-tools">
          <label class="btn btn-secondary file-btn">${icon('upload')}<span data-photo-label>${emp.photo ? 'Change picture' : 'Upload picture'}</span><input type="file" accept="image/*" data-photo-input class="visually-hidden-input"></label>
          <button type="button" class="btn btn-ghost danger" data-photo-remove${emp.photo ? '' : ' hidden'}>${icon('trash')}<span>Remove picture</span></button>
        </div>
        <p class="help photo-help">JPG, PNG or WebP. Nothing changes until you save.</p>`,
      footer: `<button type="button" class="btn btn-ghost" data-close>Close</button>
        <button type="button" class="btn btn-primary" data-photo-save disabled>Save picture</button>`
    };
  }
  const photoStage = (emp, photo) => {
    const src = App.core.utils.photoSrc(photo);
    return src ? `<img src="${esc(src)}" alt="Profile picture of ${esc(emp.name)}">` : avatar({ ...emp, photo: '' }, 'xxl');
  };

  /* ---------- Overview ---------- */
  const SECTION_CARDS = [
    ['resume', 'Resume', 'resume'], ['training', 'Training Courses', 'book'], ['experience', 'Project Experience', 'briefcase'],
    ['certifications', 'Certifications', 'award'], ['conferences', 'Conferences', 'mic'], ['organizations', 'Organizations', 'building'],
    ['projects', 'Special Projects', 'star'], ['others', 'Others', 'folder']
  ];
  /** Records shown in the overview timeline before "Show all". */
  const TIMELINE_LIMIT = 5;
  const timelineChips = filter => `<div class="chips" role="group" aria-label="Filter timeline by category">${TIMELINE_TYPES.map(t => `<button type="button" class="chip${filter === t ? ' on' : ''}" data-tl="${t}" aria-pressed="${filter === t}">${t === 'All' ? 'All records' : t}</button>`).join('')}</div>`;
  /** Untaken courses shown before "Show all". */
  const UNTAKEN_LIMIT = 5;
  /** vm: { categories, timeline (filter), counts, untaken: [{ c, state }], untakenOpen } */
  function overview(emp, vm) {
    const r = emp.resume;
    const file = r.file
      ? `<button type="button" class="link-btn file-link" data-act="openfile" title="Preview ${esc(r.file.name)}">${icon('file')}<span>${esc(shortFile(r.file.name, 22))}</span></button>`
      : 'None uploaded';
    return `<nav class="rec-panel" aria-labelledby="recTitle">
        <div class="rec-head"><h2 id="recTitle">Employee Records</h2><p>Select one to view, add or edit its records.</p></div>
        <ul>${SECTION_CARDS.map(([k, l, ic]) => `<li><a class="rec-tile" href="#/employee/${esc(emp.id)}/${k}">
          <span class="rec-ico">${icon(ic)}</span><span class="rec-label">${l}</span>
          <span class="rec-count">${k === 'resume' ? 'Education and skills' : plural(vm.counts[k] || 0, 'record')}</span>${icon('chevronRight', 'rec-go')}</a></li>`).join('')}</ul>
      </nav>
      <div class="side-layout overview-layout">
      <div class="side-main">
        <section class="card untaken" data-region="untaken">${untakenCourses(vm.untaken, vm.untakenOpen)}</section>
        <section class="card">
          <div class="section-head"><div><h2>Professional Development Timeline</h2><p class="muted small">The ${TIMELINE_LIMIT} most recent records. Filter by record type.</p></div></div>
          ${timelineChips(vm.timeline)}
          <div data-region="timeline"></div>
        </section>
      </div>
      <div class="side-col">
        <section class="card"><h2>Training by Category</h2><p class="muted small">Completed training records.</p>
          ${barList(vm.categories, { empty: 'No training records yet.' })}</section>
        <section class="card"><h2>Resume at a Glance</h2>
          <dl class="side-dl">
            <div><dt>Education</dt><dd>${plural(r.education.length, 'entry', 'entries')}</dd></div>
            <div><dt>Previous employment</dt><dd>${plural(r.employment.length, 'record')}</dd></div>
            <div><dt>Skills</dt><dd>${r.skills.length}</dd></div>
            <div><dt>Resume file</dt><dd>${file}</dd></div>
          </dl></section>
      </div></div>`;
  }
  /** Courses this employee has no training record for. items: [{ c, state }] */
  function untakenCourses(items, open) {
    const kind = { Registered: 'upcoming', 'Not registered': 'neutral', 'Not marked': 'late' };
    const rows = (open ? items : items.slice(0, UNTAKEN_LIMIT)).map(({ c, state }) =>
      App.views.training.courseItem(c, [[c.status, yearOf(c.date)].filter(Boolean).join(' '), c.category, c.venue], badge(state, kind[state] || slug(state))));
    return `<div class="section-head"><div><h2>Untaken Training Courses</h2><p class="muted small">${items.length
      ? `${plural(items.length, 'course')} without a training record for this employee. Upcoming courses come first.` : 'This employee has taken every listed training course.'}</p></div></div>
      ${items.length ? `<ul class="tr-list">${rows.join('')}</ul>` : ''}
      ${items.length > UNTAKEN_LIMIT ? `<button type="button" class="btn btn-secondary tl-all" data-untaken aria-expanded="${!!open}">${open ? 'Show fewer' : `Show all ${items.length} courses`}</button>` : ''}`;
  }
  /** The newest records, with a link to the full timeline page when there are more. */
  function timelinePreview(emp, items, filter) {
    const more = items.length > TIMELINE_LIMIT;
    return timeline(items.slice(0, TIMELINE_LIMIT), filter) +
      (more ? `<a class="btn btn-secondary tl-all" href="#/employee/${esc(emp.id)}/timeline"><span>Show all ${items.length} ${filter === 'All' ? '' : filter.toLowerCase() + ' '}records</span></a>` : '');
  }
  /** Full timeline page. */
  function timelinePage(filter) {
    return `<section class="card">
      <div class="section-head"><div><h2>Professional Development Timeline</h2><p class="muted small">Every record, newest first. Filter by record type.</p></div></div>
      ${timelineChips(filter)}
      <div data-region="timeline"></div></section>`;
  }
  /** pg is set on the full timeline page only. */
  function timeline(items, filter, pg) {
    if (!items.length) return `<p class="muted small">No ${filter === 'All' ? '' : filter.toLowerCase() + ' '}records yet.</p>`;
    let lastYear = null;
    return `<ol class="timeline">${items.map(i => {
      const y = yearOf(i.date) || 'Undated';
      const head = y !== lastYear ? `<li class="tl-year">${esc(y)}</li>` : '';
      lastYear = y;
      return `${head}<li class="tl-item tl-${slug(i.type)}"><span class="tl-dot" aria-hidden="true"></span>
        <div class="tl-body"><div class="tl-top"><span class="tl-type">${esc(i.type)}</span><span class="tl-date">${esc(fmtDate(i.date))}</span></div>
        <div class="tl-title">${esc(i.title)}</div>${i.sub ? `<div class="tl-sub">${esc(i.sub)}</div>` : ''}</div></li>`;
    }).join('')}</ol>${pagerIfMany(pg, 'records')}`;
  }

  /* ---------- Record sections ---------- */
  function cellHTML(col, item) {
    if (col.render) return col.render(item);
    const v = item[col.key];
    if (col.fmt === 'date') return esc(fmtDate(v));
    if (!v) return '';
    return col.strong ? `<strong>${esc(v)}</strong>` : esc(v);
  }
  function recordSection(def, key, st, cats, count) {
    return `<section class="card table-card">
      <div class="section-head"><div><h2>${def.title}</h2>${def.intro ? `<p class="muted small">${def.intro}</p>` : ''}</div>
        ${exportBtn(def.title.toLowerCase(), count)}</div>
      ${addFab('Add ' + def.singular.toLowerCase())}
      <div class="toolbar">
        ${searchBox('data-filter="q"', 'Search ' + def.title.toLowerCase(), st.q)}
        ${def.catFilter ? `<select data-filter="cat" aria-label="Filter by training category">${optionList(cats, st.cat, 'All categories')}</select>` : ''}
        ${def.statusFilter ? `<select data-filter="status" aria-label="Filter by status">${optionList(def.statusFilter, st.status, 'All statuses')}</select>` : ''}
        ${sortButton(def.title.toLowerCase())}
      </div>
      <div data-region="rows"></div></section>`;
  }
  /** sort: { sort, dir }. The name and date columns sort as 'title' and 'date', like the Sort button's choices. */
  function recordRows(def, items, total, pg, sort) {
    const keyOf = c => (c.key === def.titleKey ? 'title' : c.key === def.dateKey ? 'date' : c.key);
    if (!total) return emptyState(`No ${def.title.toLowerCase()} yet`, 'Use the + button to add the first one.', '', { icon: def.icon });
    if (!items.length) return emptyState('No matching records', 'Try a different search or filter.');
    return `<div class="table-wrap"><table class="table table-cards">
      <thead><tr>${def.columns.map(c => sortTh(keyOf(c), c.label, sort)).join('')}<th class="col-actions"><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${items.map(it => `<tr>${def.columns.map(c => `<td data-label="${esc(c.label)}" class="${c.cls || ''}">${cellHTML(c, it)}</td>`).join('')}<td class="col-actions">${rowMenu(it.id, it[def.titleKey])}</td></tr>`).join('')}</tbody></table></div>${pager(pg, 'records')}`;
  }

  /* ---------- Resume file upload ---------- */
  const FILE_INPUT = '<input type="file" accept=".pdf,.doc,.docx,.rtf,.txt" data-resume-file class="visually-hidden-input">';
  const FILE_KINDS = { pdf: ['PDF', 'pdf'], doc: ['DOC', 'word'], docx: ['DOCX', 'word'], rtf: ['RTF', 'text'], txt: ['TXT', 'text'] };
  const fileBadge = name => {
    const ext = (/\.([a-z0-9]+)$/i.exec(name || '') || [])[1]?.toLowerCase() || '';
    const [label, kind] = FILE_KINDS[ext] || [ext.toUpperCase().slice(0, 4) || 'FILE', 'text'];
    return `<span class="fc-badge fc-${kind}" aria-hidden="true">${icon('file')}<span>${esc(label)}</span></span>`;
  };
  /** Uploaded (or uploading) file card. state: { name, size, progress?, uploadedAt? } */
  function fileCard(f, uploading) {
    const meta = uploading ? `${fmtBytes(f.size || 0)} · Uploading…` : `${fmtBytes(f.size || 0)}${f.uploadedAt ? ' · Uploaded ' + esc(new Date(f.uploadedAt).toLocaleDateString()) : ''}`;
    const act = (a, ic, label, cls = '') => `<button type="button" class="icon-btn tip${cls}" data-act="${a}" aria-label="${label}" data-tip="${label}">${icon(ic)}</button>`;
    return `<div class="file-card${uploading ? ' uploading' : ''}">
      ${fileBadge(f.name)}
      <div class="fc-info">
        ${uploading ? `<strong class="fc-name">${esc(f.name)}</strong>` : `<button type="button" class="fc-name fc-open link-btn strong" data-act="viewfile" aria-label="Preview ${esc(f.name)}">${esc(f.name)}</button>`}
        <span class="fc-meta" data-fc-meta>${meta}</span>
      </div>
      <div class="fc-actions">${uploading ? act('cancelupload', 'x', 'Cancel upload') : `<label class="btn btn-secondary btn-sm fc-replace">${icon('upload')}<span>Replace file</span>${FILE_INPUT}</label>` + act('dlfile', 'download', 'Download') + act('rmfile', 'trash', 'Remove file', ' danger')}</div>
      ${uploading ? `<div class="fc-progress"><div class="fc-track" role="progressbar" aria-label="Upload progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="fc-bar" data-fc-bar></div></div><span class="fc-pct" data-fc-pct>0%</span></div>` : ''}
    </div>`;
  }
  /** File chosen in the Add Employee dialog (saved together with the employee). */
  function pickedFile(f) {
    return `<div class="file-card">${fileBadge(f.name)}
      <div class="fc-info"><strong class="fc-name">${esc(f.name)}</strong><span class="fc-meta">${fmtBytes(f.size || 0)} · Ready to save</span></div>
      <div class="fc-actions"><label class="btn btn-secondary btn-sm fc-replace">${icon('upload')}<span>Replace file</span>${FILE_INPUT}</label>
        <button type="button" class="icon-btn danger" data-act="unpick" aria-label="Remove file" title="Remove file">${icon('trash')}</button></div></div>`;
  }
  /** One resume file per employee: a drag-and-drop zone until a file exists, then the file card (with Replace file). */
  function uploader(file) {
    const meta = '<div class="dz-meta"><span>Supported formats: PDF, DOCX, DOC, RTF, TXT</span><span>Maximum size: 2 MB · one file</span></div>';
    if (file) return `<div data-upload-slot>${fileCard(file)}</div>${meta}`;
    return `<label class="dropzone" data-dropzone>
        ${FILE_INPUT}
        <span class="dz-art" aria-hidden="true"><svg viewBox="0 0 48 58" class="dz-doc"><path d="M4 0h28l16 16v38a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4Z"/><path class="dz-fold" d="M32 0v12a4 4 0 0 0 4 4h12Z"/></svg><span class="dz-badge">${icon('upload')}</span></span>
        <span class="dz-text">Drag and drop a file here or <span class="dz-link">choose file</span></span>
        <span class="dz-hint">One resume file per employee</span>
      </label>
      ${meta}
      <div data-upload-slot></div>`;
  }
  /* ---------- Resume ---------- */
  /** One education or employment entry: title and buttons, lines below, then longer text. */
  const entry = (title, lines, more, actions) => `<li class="entry"><div class="entry-head"><div><h3>${esc(title)}</h3>
      ${lines.filter(Boolean).map(l => `<p>${esc(l)}</p>`).join('')}</div>${actions}</div>${more}</li>`;
  const entryText = (title, text) => (text ? `<h4 class="h4">${title}</h4><p class="pre">${esc(text)}</p>` : '');
  /** Degree (Field of Study) / University, country / years. */
  function eduEntry(x) {
    const l = educationLines(x);
    return entry(l.title, [l.place, l.years], '', rowActions('edu:' + x.id));
  }
  const jobEntry = x => entry(x.position, [x.company, jobPeriod(x)],
    entryText('Job responsibilities', x.responsibilities) + entryText('Relevant work experience', x.experience), rowActions('job:' + x.id));
  const skillChip = s => `<span class="skill-chip"><button type="button" class="skill-name" data-edit="skill:${esc(s.id)}" title="Edit skill">${esc(s.name)}${s.level ? `<span class="skill-level lvl-${slug(s.level)}">${esc(s.level)}</span>` : ''}</button><button type="button" class="skill-x" data-del="skill:${esc(s.id)}" aria-label="Remove ${esc(s.name)}">${icon('x')}</button></span>`;
  /** Full width: summary. Main column: employment, education. Side column: resume file and skills. */
  function resume(emp) {
    const r = emp.resume;
    const skillsBy = t => r.skills.filter(s => (s.type || 'Other Competency') === t);
    const add = (act, label) => `<button type="button" class="icon-btn icon-add tip tip-below" data-act="${act}" aria-label="${label}" data-tip="${label}">${icon('plus')}</button>`;
    const list = (items, draw, none) => (items.length ? `<ul class="entry-list">${items.map(draw).join('')}</ul>` : `<p class="muted small">${none}</p>`);
    return `<section class="card resume-top">
        <div class="section-head"><div><h2>Professional Summary</h2><p class="muted small">The summary also appears on the directory card.</p></div>
          <button type="button" class="icon-btn outline tip tip-below" data-act="summary" aria-label="Edit summary" data-tip="Edit summary">${icon('edit')}</button></div>
        <div class="resume-parts">
          ${[['Summary', r.summary], ['Career Objectives', r.objective], ['Relevant Professional Background', r.background]].map(([title, text]) =>
            `<div class="entry"><h3>${title}</h3><p class="pre${text ? '' : ' muted'}">${text ? esc(text) : 'Not provided.'}</p></div>`).join('')}
        </div>
      </section>
      <div class="side-layout resume-layout">
      <div class="side-main">
        <section class="card">
          <div class="section-head"><div><h2>Previous Employment Record</h2></div>${add('add-job', 'Add employment')}</div>
          ${list(r.employment, jobEntry, 'No previous employment recorded.')}
        </section>
        <section class="card">
          <div class="section-head"><div><h2>Educational Background</h2></div>${add('add-edu', 'Add education')}</div>
          ${list(newestEducation(r.education), eduEntry, 'No education entries yet.')}
        </section>
      </div>
      <div class="side-col">
        <section class="card">
          <div class="section-head"><div><h2>Resume File</h2></div></div>
          ${uploader(r.file)}
        </section>
        <section class="card">
          <div class="section-head"><div><h2>Relevant Skills</h2><p class="muted small">Select a skill to edit it.</p></div>${add('add-skill', 'Add skill')}</div>
          ${SKILL_TYPES.map(t => `<div class="skill-group"><h3>${t === 'Other Competency' ? 'Other Competencies' : t + ' Skills'}</h3>
            <div class="skill-chips">${skillsBy(t).map(skillChip).join('') || '<span class="muted small">None listed</span>'}</div></div>`).join('')}
        </section>
      </div></div>`;
  }

  /* ---------- Special projects ---------- */
  function projects(st, cats, count) {
    return `<section class="card">
      <div class="section-head"><div><h2>Special Projects</h2><p class="muted small">Passion projects, internal initiatives, process improvements, research, and innovation work.</p></div>${exportBtn('special projects', count)}</div>
      ${addFab('Add special project')}
      <div class="toolbar">${searchBox('data-filter="q"', 'Search projects', st.q)}
        <select data-filter="cat" aria-label="Filter by project category">${optionList(cats, st.cat, 'All categories')}</select></div>
      <div data-region="rows"></div></section>`;
  }
  function projectRows(items, total, pg) {
    if (!total) return emptyState('No special projects yet', 'Document initiatives and notable projects with the + button.', '', { icon: 'star' });
    if (!items.length) return emptyState('No matching projects', 'Try a different search or filter.');
    return `<div class="project-grid">${items.map(p => `<article class="project">
      <div class="project-head"><div><span class="tag">${esc(p.category || 'Uncategorized')}</span><h3>${esc(p.title)}</h3></div></div>
      ${p.role || p.start || p.end ? `<p class="project-meta">${p.role ? `${icon('user')}<span>${esc(p.role)}</span>` : ''}${p.start || p.end ? `${icon('calendar')}<span>${esc(projectPeriod(p))}</span>` : ''}</p>` : ''}
      ${p.description ? `<p class="pre">${esc(p.description)}</p>` : ''}
      ${p.contributions ? `<h4 class="h4">Contributions and achievements</h4><p class="pre">${esc(p.contributions)}</p>` : ''}
      ${p.notes ? `<h4 class="h4">Notes</h4><p class="pre muted">${esc(p.notes)}</p>` : ''}
      <div class="project-foot">${rowActions(p.id)}</div></article>`).join('')}</div>${pagerIfMany(pg, 'projects')}`;
  }

  /* ---------- Project experience (separate from special projects) ---------- */
  const placeOf = x => [x.location, x.city].filter(Boolean).join(', ');
  const bulletList = v => { const l = listLines(v); return l.length ? `<ul class="bullet-list">${l.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''; };
  function experience(count) {
    return `<section class="card">
      <div class="section-head"><div><h2>Project Experience</h2><p class="muted small">Projects this employee has worked on, with the location, key information, and a description.</p></div>${exportBtn('project experience', count)}</div>
      ${addFab('Add project experience')}
      <div data-region="rows"></div></section>`;
  }
  function experienceRows(items, pg) {
    if (!items.length) return emptyState('No project experience yet', 'Use the + button to add the first one.', '', { icon: 'briefcase' });
    return `<div class="project-grid">${items.map(x => `<article class="project">
        <div class="project-head"><h3>${esc(x.title)}</h3></div>
        ${placeOf(x) ? `<p class="project-meta">${icon('pin')}<span>${esc(placeOf(x))}</span></p>` : ''}
        ${bulletList(x.details)}
        ${x.description ? `<p class="pre">${esc(x.description)}</p>` : ''}
        <div class="project-foot">${rowActions(x.id)}</div></article>`).join('')}</div>${pagerIfMany(pg, 'projects')}`;
  }

  /* ---------- Others ---------- */
  const otherLabel = cat => (cat === 'Hobby' ? 'Hobbies' : cat === 'Other' ? 'Other Information' : cat === 'Personal Development' ? cat : cat + (cat.endsWith('s') ? '' : 's'));
  /** An employee's Others entries by category, without the empty ones. Skills are left out: reports list them under Relevant Skills. */
  const filledOthers = e => OTHER_CATEGORIES.map(cat => ({ cat, items: e.others.filter(o => (o.category || 'Other') === cat) })).filter(g => g.items.length);
  function others(count) {
    return `<section class="card">
      <div class="section-head"><div><h2>Others</h2><p class="muted small">Hobbies, personal interests, relevant skills, personal development activities, and other professional information.</p></div>${exportBtn('other records', count)}</div>
      ${addFab('Add entry')}
      <div data-region="rows"></div></section>`;
  }
  function otherCards(groups, pg) {
    return `<div class="others-grid">${groups.map(g => `<div class="others-group">
        <div class="others-head"><h3 class="h3">${esc(otherLabel(g.cat))}</h3>
          <button type="button" class="icon-btn" data-addcat="${esc(g.cat)}" title="Add to ${esc(g.cat)}" aria-label="Add to ${esc(g.cat)}">${icon('plus')}</button></div>
        ${g.cat === SKILL_CATEGORY ? '<p class="muted small">Same list as Relevant Skills in the Resume.</p>' : ''}
        ${g.items.length ? `<ul class="others-list">${g.items.map(o => `<li><div><strong>${esc(o.title)}</strong>${o.date ? `<span class="muted small"> · ${esc(fmtDate(o.date))}</span>` : ''}${o.type ? `<p class="muted small">${esc([o.type, o.level].filter(Boolean).join(' · '))}</p>` : ''}${o.details ? `<p class="small pre">${esc(o.details)}</p>` : ''}</div>${rowActions(o.id)}</li>`).join('')}</ul>`
        : '<p class="muted small">Nothing added yet.</p>'}</div>`).join('')}</div>${pagerIfMany(pg, 'entries')}`;
  }

  /* ---------- Printable employee report (also used by Reports) ---------- */
  const skillLabel = type => (type === 'Other Competency' ? 'Other Competencies' : type + ' Skills');
  /** Column widths (%) shared by every four-column table of the employee report and the generated resume, so their columns line up. */
  const RECORD_WIDTHS = [30, 20, 23, 27];
  /** Projects as text for resumes and reports: title, line under it, items joined by "|", then paragraphs. */
  const experienceEntry = x => ({ title: x.title, under: placeOf(x), items: listLines(x.details), texts: [x.description] });
  const labelled = (label, v) => (v ? `${label}: ${v}` : '');
  const specialEntry = p => ({ title: p.title, under: projectPeriod(p, ''), items: [p.category, p.role],
    texts: [p.description, labelled('Contributions and achievements', p.contributions), labelled('Notes', p.notes)] });
  /** Sections without records are left out. Tables keep all their columns, and empty cells stay blank. */
  function report(e, s, skillGroups) {
    const r = e.resume;
    const section = (title, html) => (html ? `<section class="card report-section"><h2>${title}</h2>${html}</section>` : '');
    const tbl = (headers, list) => (list.length ? `<div class="table-wrap">${App.views.print.table(headers, list, 'table ptable', RECORD_WIDTHS)}</div>` : '');
    const newest = (list, key) => [...list].sort(byDateDesc(key));
    const part = (title, html) => (html ? `<h3 class="h3">${title}</h3>${html}` : '');
    const text = v => (v ? `<p class="pre">${esc(v)}</p>` : '');
    const entry = x => `<div class="report-entry"><h4 class="h4">${esc(x.title)}</h4>${x.under ? `<p class="muted small">${esc(x.under)}</p>` : ''}${text(x.items.filter(Boolean).join(' | '))}${x.texts.map(text).join('')}</div>`;
    const bullets = items => `<ul class="bullet-list">${items.map(x => `<li>${x}</li>`).join('')}</ul>`;
    const stats = [['Training Courses', s.trainings], ['Certifications', s.certifications], ['Conferences', s.conferences], ['Organizations', s.organizations], ['Special Projects', s.projects]]
      .filter(x => x[1]).map(([l, v]) => `<div class="stat-card"><span class="stat-label">${l}</span><span class="stat-value">${v}</span></div>`).join('') +
      (s.latest ? `<div class="stat-card"><span class="stat-label">Most Recent Training</span><span class="stat-title small">${esc(s.latest.title)}</span><span class="muted small">${esc(fmtDate(s.latest.date))}</span></div>` : '');
    const role = [esc(e.position), e.dateHired ? 'Hired ' + esc(fmtDate(e.dateHired)) : ''].filter(Boolean).join(' · ');
    const contact = [e.email, e.phone].filter(Boolean).map(esc).join(' · ');
    return `
      <section class="card report-section"><div class="report-id">${avatar(e, 'lg')}<div><h2>${esc(e.name)} ${sampleTag(e.isSample)}</h2>
        ${role ? `<p class="muted">${role}</p>` : ''}${contact ? `<p class="muted small">${contact}</p>` : ''}</div></div></section>` +
      section('Professional Development Summary', stats && `<div class="stat-grid stat-grid-6 compact">${stats}</div>`) +
      section('Training History', tbl(['Training Course', 'Date/Year Completed', 'Training Category', 'Notes'], newest(e.trainings, 'date').map(t => [t.title, fmtDate(t.date), t.category, t.notes]))) +
      section('Certifications', tbl(['Certification', 'Date/Year Completed', 'Provider', 'Notes'], newest(e.certifications, 'date').map(c => [c.name, fmtDate(c.date), c.provider, c.notes]))) +
      section('Conferences Attended', tbl(['Conference', 'Date/Year Completed', 'Training Category', 'Notes'], newest(e.conferences, 'date').map(c => [c.title, fmtDate(c.date), c.category, c.notes]))) +
      section('Organizations', tbl(['Organization', 'Date Joined', 'Membership Status', 'Notes'], e.organizations.map(o => [o.name, fmtDate(o.joined), o.status, o.notes]))) +
      section('Special Projects', newest(e.projects, 'start').map(specialEntry).map(entry).join('')) +
      section('Project Experience', e.experience.map(experienceEntry).map(entry).join('')) +
      section('Resume Information',
        part('Professional Summary', text(r.summary)) + part('Career Objectives', text(r.objective)) + part('Relevant Professional Background', text(r.background)) +
        part('Educational Background', newestEducation(r.education).map(x => { const l = educationLines(x); return `<div class="report-entry"><h4 class="h4">${esc(l.title)}</h4>${text(l.years)}${text(l.place)}</div>`; }).join('')) +
        part('Previous Employment', r.employment.map(x => `<div class="report-entry"><h4 class="h4">${esc([x.position, x.company].filter(Boolean).join(', '))}</h4>${jobPeriod(x) ? `<p class="muted small">${esc(jobPeriod(x))}</p>` : ''}${text(x.responsibilities)}${text(x.experience)}</div>`).join('')) +
        part('Relevant Skills', skillGroups.filter(g => g.list.length).map(({ type, list }) => `<h4 class="h4">${esc(skillLabel(type))}</h4>${bullets(list.map(x => esc(x.name) + (x.level ? ` (${esc(x.level)})` : '') + (x.details ? `: ${esc(x.details)}` : '')))}`).join(''))) +
      section('Others', filledOthers(e).map(g => `<h4 class="h4">${esc(otherLabel(g.cat))}</h4>${bullets(g.items.map(o => `<strong>${esc(o.title)}</strong>${o.date ? ` (${esc(fmtDate(o.date))})` : ''}${o.details ? `: ${esc(o.details)}` : ''}`))}`).join(''));
  }

  App.views.profile = { experienceEntry, specialEntry, TABS, SECTIONS, TAB_TO_SECTION, notFound, page, photoDialog, photoStage, overview, timeline, timelinePreview, timelinePage, fileCard, pickedFile, uploader, otherLabel, skillLabel, RECORD_WIDTHS, filledOthers, placeOf, orgStatusClass, experience, experienceRows, recordSection, recordRows, resume, projects, projectRows, others, otherCards, report, untakenCourses };
})(window.App);
