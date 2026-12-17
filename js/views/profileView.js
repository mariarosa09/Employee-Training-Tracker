/* View: employee profile page and its tabs. */
(function (App) {
  'use strict';
  const { ORG_STATUSES, SKILL_TYPES, OTHER_CATEGORIES } = App.core.constants;
  const { esc, plural, slug, fmtDate, projectPeriod, fmtBytes, yearOf, byDateDesc, listLines } = App.core.utils;
  const { icon, avatar, badge, sampleTag, optionList, searchBox, emptyState, backLink, rowActions, barList, pager } = App.views.components;

  const TABS = [
    ['overview', 'Overview'], ['timeline', 'Professional Development Timeline'], ['resume', 'Resume'],
    ['training', 'Training Records'], ['experience', 'Project Experience'], ['conferences', 'Conferences'],
    ['certifications', 'Certifications'], ['organizations', 'Organizations'], ['projects', 'Special Projects'], ['others', 'Others']
  ];
  const TIMELINE_TYPES = ['All', 'Training', 'Certification', 'Conference', 'Organization', 'Project'];

  /* Table/record section definitions: columns (display) and form schema. */
  const SECTIONS = {
    trainings: {
      title: 'Employee Training Records', singular: 'Training Record', icon: 'book', titleKey: 'title', dateKey: 'date', catFilter: true,
      intro: 'Courses where this employee is marked Present or Late are added automatically and stay in sync with Training Records.',
      searchKeys: ['title', 'category', 'notes'],
      sortOptions: [['date-desc', 'Newest first'], ['date-asc', 'Oldest first'], ['title-asc', 'Course (A–Z)'], ['title-desc', 'Course (Z–A)']],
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
      sortOptions: [['date-desc', 'Newest first'], ['date-asc', 'Oldest first'], ['title-asc', 'Title (A–Z)'], ['title-desc', 'Title (Z–A)']],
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
      sortOptions: [['date-desc', 'Completion date (newest)'], ['date-asc', 'Completion date (oldest)'], ['title-asc', 'Certification (A–Z)'], ['title-desc', 'Certification (Z–A)']],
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
      sortOptions: [['title-asc', 'Organization (A–Z)'], ['title-desc', 'Organization (Z–A)'], ['date-desc', 'Date joined (newest)'], ['date-asc', 'Date joined (oldest)']],
      columns: [
        { key: 'name', label: 'Organization', strong: true }, { key: 'joined', label: 'Date Joined', fmt: 'date' },
        { key: 'status', label: 'Status', render: o => `<label class="sr-only" for="os_${esc(o.id)}">Membership status for ${esc(o.name)}</label><select class="inline-select" id="os_${esc(o.id)}" data-orgstatus="${esc(o.id)}">${optionList(ORG_STATUSES.includes(o.status) ? ORG_STATUSES : [...ORG_STATUSES, o.status], o.status)}</select>` },
        { key: 'notes', label: 'Notes', cls: 'col-notes' }],
      fields: () => [
        { key: 'name', label: 'Organization name', required: true, full: true },
        { key: 'joined', label: 'Date joined', type: 'datey', required: true },
        { key: 'status', label: 'Membership status', type: 'select', options: ORG_STATUSES },
        { key: 'notes', label: 'Notes', type: 'textarea', full: true, placeholder: 'Position held, membership number, committees…' }]
    }
  };
  const TAB_TO_SECTION = { training: 'trainings', conferences: 'conferences', certifications: 'certifications', organizations: 'organizations' };

  /** Export menu button (Excel / CSV / PDF) shown at the top right of each profile section. */
  const exportBtn = what => `<div class="section-actions"><button type="button" class="btn btn-secondary" data-action="export-records" aria-label="Export ${esc(what)}">${icon('download')}<span>Export</span>${icon('chevronDown', 'btn-chev')}</button></div>`;

  /** Floating Add button for a profile section (moved to the page root by the controller). */
  const addFab = label => `<button type="button" class="fab" data-action="add" aria-label="${esc(label)}"><span class="fab-icon">${icon('plus')}</span><span class="fab-tip" aria-hidden="true">${esc(label)}</span></button>`;

  const notFound = () => backLink('#/home', 'Employee Directory') +
    emptyState('Employee not found', 'This employee may have been deleted.', '<a class="btn btn-primary" href="#/home">Back to directory</a>', { icon: 'user', level: 1 });

  /** Profile header card; sub-pages get a breadcrumb back to the overview (no tab bar). */
  function page(emp, tab) {
    const label = (TABS.find(t => t[0] === tab) || [])[1];
    const iconBtn = (action, ic, text, cls = '') => `<button type="button" class="icon-btn outline tip${cls}" data-action="${action}" aria-label="${text}" data-tip="${text}">${icon(ic)}</button>`;
    return `
      ${backLink('#/home', 'Employee Directory')}
      <section class="card profile-head">
        <div class="profile-avatar">${avatar(emp, 'xl')}</div>
        <div class="profile-id">
          <div class="profile-name-row"><h1>${esc(emp.name)}</h1>${sampleTag(emp.isSample)}</div>
          <p class="profile-role">${esc(emp.position) || 'No position set'}</p>
          <div class="profile-meta">
            ${emp.phone ? `<a class="meta-item" href="tel:${esc(emp.phone.replace(/[^\d+]/g, ''))}">${icon('phone')}<span class="sr-only">Contact number: </span>${esc(emp.phone)}</a>` : ''}
            ${emp.email ? `<a class="meta-item" href="mailto:${esc(emp.email)}">${icon('mail')}<span class="sr-only">Email: </span>${esc(emp.email)}</a>` : ''}
            ${emp.dateHired ? `<span class="meta-item">${icon('calendar')}Hired ${esc(fmtDate(emp.dateHired))}</span>` : ''}</div>
        </div>
        <div class="profile-actions">
          <button type="button" class="btn btn-primary" data-action="resume">${icon('resume')}<span>View resume</span>${icon('chevronDown', 'btn-chev')}</button>
          <button type="button" class="btn btn-secondary" data-action="download">${icon('download')}<span>Download</span>${icon('chevronDown', 'btn-chev')}</button>
          <span class="act-sep" aria-hidden="true"></span>
          ${iconBtn('edit', 'edit', 'Edit profile')}
          ${iconBtn('print', 'print', 'Print profile')}
          ${iconBtn('delete', 'trash', 'Delete employee', ' danger')}
        </div>
      </section>
      ${tab === 'overview' ? '' : `<nav class="crumbs" aria-label="Breadcrumb"><a href="#/employee/${esc(emp.id)}">${icon('back')}<span>Overview</span></a><span class="crumb-sep" aria-hidden="true">/</span><span aria-current="page">${esc(label)}</span></nav>`}
      <div data-region="tab" class="tab-body"></div>`;
  }

  /* ---------- Overview ---------- */
  const SECTION_CARDS = [
    ['resume', 'Resume', 'resume'], ['training', 'Training courses', 'book'], ['experience', 'Project experience', 'briefcase'],
    ['certifications', 'Certifications', 'award'], ['conferences', 'Conferences', 'mic'], ['organizations', 'Organizations', 'building'],
    ['projects', 'Special projects', 'star'], ['others', 'Others', 'folder']
  ];
  const COUNT_SUBS = { training: 'Courses attended', certifications: 'Credentials earned', conferences: 'Events attended', organizations: 'Memberships', projects: 'Initiatives', experience: 'Sites and work done', others: 'Interests and more' };
  /** Records shown in the overview timeline before "Show all". */
  const TIMELINE_LIMIT = 5;
  const timelineChips = filter => `<div class="chips" role="group" aria-label="Filter timeline by category">${TIMELINE_TYPES.map(t => `<button type="button" class="chip${filter === t ? ' on' : ''}" data-tl="${t}" aria-pressed="${filter === t}">${t === 'All' ? 'All records' : t}</button>`).join('')}</div>`;
  function overview(emp, sum, categories, timelineFilter, counts) {
    const r = emp.resume;
    const subs = {
      resume: `${plural(r.education.length, 'school')} · ${plural(r.skills.length, 'skill')}`
    };
    const file = r.file
      ? `<button type="button" class="link-btn file-link" data-act="openfile" title="Preview ${esc(r.file.name)}">${icon('file')}<span>${esc(r.file.name)}</span></button>`
      : 'None uploaded';
    return `
      <nav class="section-cards" aria-label="Profile sections">
        ${SECTION_CARDS.map(([k, l, ic]) => `<a class="sec-card" href="#/employee/${esc(emp.id)}/${k}">
          <span class="sec-ico">${icon(ic)}</span>
          <span class="sec-text"><span class="sec-label">${l}</span><span class="sec-sub">${esc(subs[k] || COUNT_SUBS[k])}</span></span>
          ${subs[k] ? icon('chevronRight', 'sec-go') : `<span class="sec-val">${counts[k] || 0}</span>`}</a>`).join('')}
      </nav>
      <div class="grid-2">
        <section class="card">
          <div class="section-head"><div><h2>Professional development timeline</h2><p class="muted small">The ${TIMELINE_LIMIT} most recent records. Filter by record type.</p></div></div>
          ${timelineChips(timelineFilter)}
          <div data-region="timeline"></div>
        </section>
        <section class="card">
          <div class="section-head"><div><h2>Training by category</h2><p class="muted small">Completed training records.</p></div></div>
          ${barList(categories, { empty: 'No training records yet.' })}
          <div class="divider"></div>
          <h3 class="h3">Resume at a glance</h3>
          <dl class="mini-dl">
            <div><dt>Education</dt><dd>${plural(emp.resume.education.length, 'entry', 'entries')}</dd></div>
            <div><dt>Previous employment</dt><dd>${plural(emp.resume.employment.length, 'record')}</dd></div>
            <div><dt>Skills listed</dt><dd>${emp.resume.skills.length}</dd></div>
            <div><dt>Resume file</dt><dd>${file}</dd></div>
          </dl>
        </section>
      </div>`;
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
      <div class="section-head"><div><h2>Professional development timeline</h2><p class="muted small">Every record, newest first. Filter by record type.</p></div></div>
      ${timelineChips(filter)}
      <div data-region="timeline"></div></section>`;
  }
  function timeline(items, filter) {
    if (!items.length) return `<p class="muted small">No ${filter === 'All' ? '' : filter.toLowerCase() + ' '}records yet.</p>`;
    let lastYear = null;
    return `<ol class="timeline">${items.map(i => {
      const y = yearOf(i.date) || 'Undated';
      const head = y !== lastYear ? `<li class="tl-year">${esc(y)}</li>` : '';
      lastYear = y;
      return `${head}<li class="tl-item tl-${slug(i.type)}"><span class="tl-dot" aria-hidden="true"></span>
        <div class="tl-body"><div class="tl-top"><span class="tl-type">${esc(i.type)}</span><span class="tl-date">${esc(fmtDate(i.date))}</span></div>
        <div class="tl-title">${esc(i.title)}</div>${i.sub ? `<div class="tl-sub">${esc(i.sub)}</div>` : ''}</div></li>`;
    }).join('')}</ol>`;
  }

  /* ---------- Record sections ---------- */
  function cellHTML(col, item) {
    if (col.render) return col.render(item);
    const v = item[col.key];
    if (col.fmt === 'date') return esc(fmtDate(v));
    if (!v) return '<span class="muted">Not set</span>';
    return col.strong ? `<strong>${esc(v)}</strong>` : esc(v);
  }
  function recordSection(def, key, st, cats) {
    return `<section class="card">
      <div class="section-head"><div><h2>${def.title}</h2>${def.intro ? `<p class="muted small">${def.intro}</p>` : ''}</div>
        ${exportBtn(def.title.toLowerCase())}</div>
      ${addFab('Add ' + def.singular.toLowerCase())}
      <div class="toolbar">
        ${searchBox('data-filter="q"', 'Search ' + def.title.toLowerCase(), st.q)}
        ${def.catFilter ? `<select data-filter="cat" aria-label="Filter by training category">${optionList(cats, st.cat, 'All categories')}</select>` : ''}
        ${def.statusFilter ? `<select data-filter="status" aria-label="Filter by status">${optionList(def.statusFilter, st.status, 'All statuses')}</select>` : ''}
        <select data-filter="sort" aria-label="Sort records">${optionList(def.sortOptions.map(([value, label]) => ({ value, label: 'Sort: ' + label })), st.sort)}</select>
      </div>
      <div data-region="rows"></div></section>`;
  }
  function recordRows(def, items, total, pg) {
    if (!total) return emptyState(`No ${def.title.toLowerCase()} yet`, 'Use the + button to add the first one.', '', { icon: def.icon });
    if (!items.length) return emptyState('No matching records', 'Try a different search or filter.');
    return `<div class="table-wrap"><table class="table table-cards">
      <thead><tr>${def.columns.map(c => `<th>${esc(c.label)}</th>`).join('')}<th class="col-actions"><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${items.map(it => `<tr>${def.columns.map(c => `<td data-label="${esc(c.label)}" class="${c.cls || ''}">${cellHTML(c, it)}</td>`).join('')}<td class="col-actions">${rowActions(it.id)}</td></tr>`).join('')}</tbody></table></div>${pager(pg, 'records')}`;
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
  /* ---------- Resume ---------- */  function resume(emp) {
    const r = emp.resume;
    const skillsBy = t => r.skills.filter(s => (s.type || 'Other Competency') === t);
    return `
      <section class="card">
        <div class="section-head"><div><h2>Professional Summary</h2><p class="muted small">The summary also appears on the directory card.</p></div>
          <button type="button" class="icon-btn outline tip tip-below" data-act="summary" aria-label="Edit summary" data-tip="Edit summary">${icon('edit')}</button></div>
        <div class="summary-cards">
          ${[['user', 'Professional summary', r.summary, 'Not provided yet.'],
             ['star', 'Career objectives', r.objective, 'Not provided.'],
             ['briefcase', 'Relevant professional background', r.background, 'Not provided.']].map(([ic, title, text, none]) => `
          <article class="summary-card">
            <div class="summary-card-head"><span class="summary-ico" aria-hidden="true">${icon(ic)}</span><h3>${title}</h3></div>
            <p class="pre${text ? '' : ' muted'}">${text ? esc(text) : none}</p>
          </article>`).join('')}
        </div>
      </section>

      <section class="card">
        <div class="section-head"><div><h2>Resume file</h2><p class="muted small">Upload the employee’s existing resume. It is stored in this browser.</p></div></div>
        ${uploader(r.file)}
      </section>
      <section class="card">
        <div class="section-head"><div><h2>Educational Background</h2></div>
          <button type="button" class="icon-btn icon-add tip" data-act="add-edu" aria-label="Add education" data-tip="Add education">${icon('plus')}</button></div>
        ${r.education.length ? `<div class="table-wrap"><table class="table table-cards"><thead><tr><th>School / Institution</th><th>Degree / Qualification</th><th>Field of Study</th><th>Year Started</th><th>Year Completed</th><th class="col-actions"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${[...r.education].sort(byDateDesc('year')).map(x => `<tr><td data-label="School"><strong>${esc(x.school)}</strong></td><td data-label="Degree">${esc(x.degree)}</td><td data-label="Field of study">${esc(x.field) || 'Not set'}</td><td data-label="Year started">${esc(x.yearStart) || 'Not set'}</td><td data-label="Year completed">${esc(x.year) || 'Not set'}</td>
            <td class="col-actions">${rowActions('edu:' + x.id)}</td></tr>`).join('')}</tbody></table></div>`
        : '<p class="muted small">No education entries yet.</p>'}
      </section>

      <section class="card">
        <div class="section-head"><div><h2>Previous Employment Record</h2></div>
          <button type="button" class="icon-btn icon-add tip" data-act="add-job" aria-label="Add employment" data-tip="Add employment">${icon('plus')}</button></div>
        ${r.employment.length ? `<div class="job-list">${r.employment.map(x => `<article class="job">
            <div class="job-head"><div><h3>${esc(x.position)}</h3><p class="muted">${esc(x.company)}${x.period ? ' · ' + esc(x.period) : ''}</p></div>${rowActions('job:' + x.id)}</div>
            ${x.responsibilities ? `<h4 class="h4">Job responsibilities</h4><p class="pre">${esc(x.responsibilities)}</p>` : ''}
            ${x.experience ? `<h4 class="h4">Relevant work experience</h4><p class="pre">${esc(x.experience)}</p>` : ''}</article>`).join('')}</div>`
        : '<p class="muted small">No previous employment recorded.</p>'}
      </section>

      <section class="card">
        <div class="section-head"><div><h2>Relevant Skills</h2><p class="muted small">Select a skill to edit it.</p></div>
          <button type="button" class="icon-btn icon-add tip" data-act="add-skill" aria-label="Add skill" data-tip="Add skill">${icon('plus')}</button></div>
        <div class="skill-groups">${SKILL_TYPES.map(t => `<div class="skill-group"><h3 class="h3">${t === 'Other Competency' ? 'Other competencies' : t + ' skills'}</h3>
          <div class="skill-chips">${skillsBy(t).map(s => `<span class="skill-chip"><button type="button" class="skill-name" data-edit="skill:${esc(s.id)}" title="Edit skill">${esc(s.name)}${s.level ? `<span class="skill-level">${esc(s.level)}</span>` : ''}</button><button type="button" class="skill-x" data-del="skill:${esc(s.id)}" aria-label="Remove ${esc(s.name)}">${icon('x')}</button></span>`).join('') || '<span class="muted small">None listed</span>'}</div></div>`).join('')}</div>
      </section>`;
  }

  /* ---------- Special projects ---------- */
  function projects(st, cats) {
    return `<section class="card">
      <div class="section-head"><div><h2>Special Projects</h2><p class="muted small">Passion projects, internal initiatives, process improvements, research, and innovation work.</p></div>${exportBtn('special projects')}</div>
      ${addFab('Add special project')}
      <div class="toolbar">${searchBox('data-filter="q"', 'Search projects', st.q)}
        <select data-filter="cat" aria-label="Filter by project category">${optionList(cats, st.cat, 'All categories')}</select></div>
      <div data-region="rows"></div></section>`;
  }
  function projectRows(items, total) {
    if (!total) return emptyState('No special projects yet', 'Document initiatives and notable projects with the + button.', '', { icon: 'star' });
    if (!items.length) return emptyState('No matching projects', 'Try a different search or filter.');
    return `<div class="project-grid">${items.map(p => `<article class="project">
      <div class="project-head"><div><span class="tag">${esc(p.category || 'Uncategorized')}</span><h3>${esc(p.title)}</h3></div></div>
      <p class="project-meta">${icon('user')}<span>${esc(p.role) || 'Not set'}</span>${icon('calendar')}<span>${esc(projectPeriod(p))}</span></p>
      ${p.description ? `<p class="pre">${esc(p.description)}</p>` : ''}
      ${p.contributions ? `<h4 class="h4">Contributions and achievements</h4><p class="pre">${esc(p.contributions)}</p>` : ''}
      ${p.notes ? `<h4 class="h4">Notes</h4><p class="pre muted">${esc(p.notes)}</p>` : ''}
      <div class="project-foot">${rowActions(p.id)}</div></article>`).join('')}</div>`;
  }

  /* ---------- Project experience (separate from special projects) ---------- */
  const placeOf = x => [x.location, x.city].filter(Boolean).join(', ');
  const bulletList = v => { const l = listLines(v); return l.length ? `<ul class="bullet-list">${l.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''; };
  function experience(items) {
    return `<section class="card">
      <div class="section-head"><div><h2>Project Experience</h2><p class="muted small">Projects this employee has worked on, with the location, key information, and a description.</p></div>${exportBtn('project experience')}</div>
      ${addFab('Add project experience')}
      ${items.length ? `<div class="project-grid">${items.map(x => `<article class="project">
        <div class="project-head"><h3>${esc(x.title)}</h3></div>
        ${placeOf(x) ? `<p class="project-meta">${icon('pin')}<span>${esc(placeOf(x))}</span></p>` : ''}
        ${bulletList(x.details)}
        ${x.description ? `<p class="pre">${esc(x.description)}</p>` : ''}
        <div class="project-foot">${rowActions(x.id)}</div></article>`).join('')}</div>`
      : emptyState('No project experience yet', 'Use the + button to add the first one.', '', { icon: 'briefcase' })}</section>`;
  }

  /* ---------- Others ---------- */
  const otherLabel = cat => (cat === 'Hobby' ? 'Hobbies' : cat === 'Other' ? 'Other information' : cat === 'Personal Development' ? cat : cat + (cat.endsWith('s') ? '' : 's'));
  /** An employee's Others entries by category, without the empty categories. */
  const filledOthers = e => OTHER_CATEGORIES.map(cat => ({ cat, items: e.others.filter(o => (o.category || 'Other') === cat) })).filter(g => g.items.length);
  function others(groups) {
    return `<section class="card">
      <div class="section-head"><div><h2>Others</h2><p class="muted small">Hobbies, personal interests, relevant skills, personal development activities, and other professional information.</p></div>${exportBtn('other records')}</div>
      ${addFab('Add entry')}
      <div class="others-grid">${groups.map(g => `<div class="others-group">
        <div class="others-head"><h3 class="h3">${esc(otherLabel(g.cat))}</h3>
          <button type="button" class="icon-btn" data-addcat="${esc(g.cat)}" title="Add to ${esc(g.cat)}" aria-label="Add to ${esc(g.cat)}">${icon('plus')}</button></div>
        ${g.items.length ? `<ul class="others-list">${g.items.map(o => `<li><div><strong>${esc(o.title)}</strong>${o.date ? `<span class="muted small"> · ${esc(fmtDate(o.date))}</span>` : ''}${o.details ? `<p class="small pre">${esc(o.details)}</p>` : ''}</div>${rowActions(o.id)}</li>`).join('')}</ul>`
        : '<p class="muted small">Nothing added yet.</p>'}</div>`).join('')}</div></section>`;
  }

  /* ---------- Printable employee report (also used by Reports) ---------- */
  function report(e, s, skillGroups) {
    const r = e.resume, otherGroups = filledOthers(e);
    const tbl = (headers, rows, empty) => rows.length ? `<div class="table-wrap">${App.views.print.table(headers, rows, 'table ptable')}</div>` : `<p class="muted small">${empty}</p>`;
    return `
      <section class="card report-section"><div class="report-id">${avatar(e, 'lg')}<div><h2>${esc(e.name)} ${sampleTag(e.isSample)}</h2>
        <p class="muted">${esc(e.position) || 'No position set'}${e.dateHired ? ' · Hired ' + esc(fmtDate(e.dateHired)) : ''}</p>
        <p class="muted small">${[e.email, e.phone].filter(Boolean).map(esc).join(' · ')}</p></div></div></section>
      <section class="card report-section"><h2>Professional development summary</h2>
        <div class="stat-grid stat-grid-6 compact">
          <div class="stat-card"><span class="stat-label">Training courses</span><span class="stat-value">${s.trainings}</span></div>
          <div class="stat-card"><span class="stat-label">Certifications</span><span class="stat-value">${s.certifications}</span></div>
          <div class="stat-card"><span class="stat-label">Conferences</span><span class="stat-value">${s.conferences}</span></div>
          <div class="stat-card"><span class="stat-label">Organizations</span><span class="stat-value">${s.organizations}</span></div>
          <div class="stat-card"><span class="stat-label">Special projects</span><span class="stat-value">${s.projects}</span></div>
          <div class="stat-card"><span class="stat-label">Most recent training</span><span class="stat-title small">${s.latest ? esc(s.latest.title) : 'None yet'}</span><span class="muted small">${s.latest ? esc(fmtDate(s.latest.date)) : ''}</span></div>
        </div></section>
      <section class="card report-section"><h2>Training history</h2>
        ${tbl(['Training Course', 'Date/Year Completed', 'Training Category', 'Notes'], [...e.trainings].sort(byDateDesc('date')).map(t => [t.title, fmtDate(t.date), t.category, t.notes]), 'No training records.')}</section>
      <section class="card report-section"><h2>Certifications</h2>
        ${tbl(['Certification', 'Date/Year Completed', 'Provider', 'Notes'], [...e.certifications].sort(byDateDesc('date')).map(c => [c.name, fmtDate(c.date), c.provider, c.notes]), 'No certifications.')}</section>
      <section class="card report-section"><h2>Conferences attended</h2>
        ${tbl(['Conference', 'Date/Year Completed', 'Training Category', 'Notes'], [...e.conferences].sort(byDateDesc('date')).map(c => [c.title, fmtDate(c.date), c.category, c.notes]), 'No conferences.')}</section>
      <section class="card report-section"><h2>Organizations</h2>
        ${tbl(['Organization', 'Date Joined', 'Membership Status', 'Notes'], e.organizations.map(o => [o.name, fmtDate(o.joined), o.status, o.notes]), 'No organizations.')}</section>
      <section class="card report-section"><h2>Special projects</h2>
        ${tbl(['Project', 'Category', 'Role', 'Period'], [...e.projects].sort(byDateDesc('start')).map(p => [p.title, p.category, p.role, projectPeriod(p)]), 'No special projects.')}</section>
      <section class="card report-section"><h2>Project experience</h2>
        ${e.experience.map(x => `<div class="report-entry"><h4 class="h4">${esc(x.title)}</h4>${placeOf(x) ? `<p class="muted small">${esc(placeOf(x))}</p>` : ''}${bulletList(x.details)}${x.description ? `<p class="pre">${esc(x.description)}</p>` : ''}</div>`).join('') || '<p class="muted small">No project experience.</p>'}</section>
      <section class="card report-section"><h2>Resume information</h2>
        <h3 class="h3">Professional summary</h3><p class="pre">${r.summary ? esc(r.summary) : '<span class="muted">Not provided.</span>'}</p>
        ${r.objective ? `<h3 class="h3">Career objectives</h3><p class="pre">${esc(r.objective)}</p>` : ''}
        ${r.background ? `<h3 class="h3">Relevant professional background</h3><p class="pre">${esc(r.background)}</p>` : ''}
        <h3 class="h3">Educational background</h3>
        ${tbl(['School / Institution', 'Degree / Qualification', 'Field of Study', 'Year Started', 'Year Completed'], r.education.map(x => [x.school, x.degree, x.field, x.yearStart, x.year]), 'No education entries.')}
        <h3 class="h3">Previous employment</h3>
        ${tbl(['Company / Organization', 'Position', 'Employment Period', 'Responsibilities'], r.employment.map(x => [x.company, x.position, x.period, x.responsibilities]), 'No previous employment recorded.')}
        <h3 class="h3">Relevant skills</h3>
        ${skillGroups.map(({ type, list }) => list.length ? `<h4 class="h4">${type === 'Other Competency' ? 'Other competencies' : type + ' skills'}</h4><ul class="bullet-list">${list.map(x => `<li>${esc(x.name)}${x.level ? ` (${esc(x.level)})` : ''}</li>`).join('')}</ul>` : '').join('') || '<p class="muted small">No skills listed.</p>'}
      </section>
      <section class="card report-section"><h2>Others</h2>
        ${otherGroups.map(g => `<h4 class="h4">${esc(otherLabel(g.cat))}</h4><ul class="bullet-list">${g.items.map(o => `<li><strong>${esc(o.title)}</strong>${o.date ? ` (${esc(fmtDate(o.date))})` : ''}${o.details ? `: ${esc(o.details)}` : ''}</li>`).join('')}</ul>`).join('') || '<p class="muted small">No other information.</p>'}
      </section>`;
  }

  App.views.profile = { TABS, SECTIONS, TAB_TO_SECTION, notFound, page, overview, timeline, timelinePreview, timelinePage, fileCard, pickedFile, uploader, otherLabel, filledOthers, placeOf, experience, recordSection, recordRows, resume, projects, projectRows, others, report };
})(window.App);
