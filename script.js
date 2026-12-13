'use strict';
/*
 * Employee Training Record and Resume Tracker — frontend prototype
 * Vanilla JavaScript + LocalStorage. No backend required.
 *
 * Data model (one JSON object in LocalStorage):
 *   employees[]   – profile, resume, conferences, certifications, organizations,
 *                   projects, others, trainings[] (training records)
 *   courses[]     – training courses, each with registered[] employee ids
 *   attendance{}  – attendance[courseId][employeeId] = 'Present' | 'Absent' | 'Late' | 'Excused'
 *   categories[]  – training categories (customisable)
 *
 * Sync rule: an employee marked Present or Late in a course gets exactly one
 * training record with record.courseId === course.id. Absent / Excused /
 * unmarked employees get none. syncCourse() enforces this after every change.
 */
(function () {

  /* ================================================================
   * Constants
   * ================================================================ */
  const STORAGE_KEY = 'etrt.data.v1';
  const DEFAULT_CATEGORIES = [
    'Technical Training', 'Professional Development', 'Leadership and Management',
    'Communication Skills', 'Safety and Compliance', 'Administrative Training',
    'Software and Technology', 'Personal Development', 'Other'
  ];
  const ATT_STATUSES = ['Present', 'Absent', 'Late', 'Excused'];
  const ATTENDED = ['Present', 'Late'];
  const COURSE_STATUSES = ['Upcoming', 'Ongoing', 'Completed', 'Cancelled'];
  const EMP_STATUSES = ['Regular', 'Probationary', 'Contractual', 'Part-time', 'On Leave', 'Resigned'];
  const ORG_STATUSES = ['Active', 'Inactive', 'Lapsed', 'Honorary'];
  const PROJECT_STATUSES = ['Planned', 'In Progress', 'Completed', 'On Hold', 'Cancelled'];
  const PROJECT_CATEGORIES = ['Internal Initiative', 'Process Improvement', 'Research', 'Innovation', 'Passion Project', 'Community Engagement', 'Other'];
  const OTHER_CATEGORIES = ['Hobby', 'Personal Interest', 'Relevant Skill', 'Personal Development', 'Other'];
  const SKILL_TYPES = ['Technical', 'Professional', 'Other Competency'];
  const PAGE_SIZE = 60;

  /* ================================================================
   * Utilities
   * ================================================================ */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const uid = (p = 'id') => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const str = v => (v == null ? '' : String(v));
  const norm = v => str(v).toLowerCase().trim();
  const esc = v => str(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const plural = (n, word, pl) => `${n} ${n === 1 ? word : (pl || word + 's')}`;
  const uniqSorted = arr => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  const yearOf = d => (str(d).match(/^(\d{4})/) || [])[1] || '';
  // Sortable key for "YYYY", "YYYY-MM" or "YYYY-MM-DD". Empty for missing dates.
  const dateKey = d => (/^\d{4}/.test(str(d)) ? (str(d) + '-00-00').slice(0, 10) : '');

  function validDateOrYear(s) {
    if (!s) return true;
    if (/^\d{4}$/.test(s)) return true;
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) return true;
    if (/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s)) {
      // Reject impossible dates such as 2025-02-30
      const [y, m, d] = s.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
    }
    return false;
  }
  function fmtDate(d) {
    const s = str(d);
    if (!s) return '—';
    if (/^\d{4}$/.test(s)) return s;
    if (/^\d{4}-\d{2}$/.test(s)) {
      const dt = new Date(s + '-01T00:00:00');
      return isNaN(dt) ? s : dt.toLocaleDateString(undefined, { year: 'numeric', month: 'short' });
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const dt = new Date(s + 'T00:00:00');
      return isNaN(dt) ? s : dt.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }
    return s;
  }
  function fmtTime(t) {
    if (!t) return '';
    const [h, m] = t.split(':').map(Number);
    if (isNaN(h)) return t;
    return `${(h % 12) || 12}:${String(m || 0).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
  }
  const timeRange = c => [fmtTime(c.start), fmtTime(c.end)].filter(Boolean).join(' – ');
  function fmtBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }
  function debounce(fn, ms = 120) {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }
  const byDateDesc = key => (a, b) => dateKey(b[key]).localeCompare(dateKey(a[key]));
  const byText = key => (a, b) => str(a[key]).localeCompare(str(b[key]));

  /* ---------- Icons ---------- */
  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    print: '<path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    back: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin: '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12Z"/><circle cx="12" cy="9" r="2.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14a6.5 6.5 0 0 1 3.5 6"/>',
    book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 21.5V4.5"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    upload: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>'
  };
  const icon = (name, cls = '') =>
    `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  /* ---------- Small render helpers ---------- */
  // Modern SaaS palette; white initials are 5:1+ on every colour (WCAG AA).
  const AVATAR_COLORS = ['#2563eb', '#0f766e', '#7c3aed', '#c2410c', '#be185d', '#15803d', '#4f46e5', '#0369a1'];
  function hashStr(s) { let h = 0; for (const c of str(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
  function initials(name) {
    return str(name).split(/\s+/).filter(Boolean).filter((w, i, a) => i === 0 || i === a.length - 1)
      .map(w => w[0].toUpperCase()).join('') || '?';
  }
  function avatar(emp, size = 'md') {
    if (emp.photo) return `<img class="avatar avatar-${size}" src="${esc(emp.photo)}" alt="">`;
    return `<span class="avatar avatar-${size} avatar-initials" style="background:${AVATAR_COLORS[hashStr(emp.id) % AVATAR_COLORS.length]}" aria-hidden="true">${esc(initials(emp.name))}</span>`;
  }
  const badge = (text, kind = 'neutral') => `<span class="badge badge-${kind}">${esc(text)}</span>`;
  const statusBadge = s => (s ? badge(s, slug(s)) : badge('Not marked', 'none'));
  const sampleTag = isSample => (isSample ? '<span class="tag-sample" title="Fictional sample record">Sample</span>' : '');
  function optionList(values, selected, allLabel) {
    return (allLabel !== undefined ? `<option value="">${esc(allLabel)}</option>` : '') +
      values.map(v => {
        const o = typeof v === 'object' ? v : { value: v, label: v };
        return `<option value="${esc(o.value)}"${String(o.value) === String(selected) ? ' selected' : ''}>${esc(o.label)}</option>`;
      }).join('');
  }
  function searchBox(attrs, placeholder, value = '') {
    return `<div class="search">${icon('search')}<input type="search" ${attrs} placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" value="${esc(value)}" autocomplete="off"></div>`;
  }
  function emptyState(title, text = '', action = '') {
    return `<div class="empty"><div class="empty-icon">${icon('search')}</div><h3>${esc(title)}</h3>${text ? `<p>${text}</p>` : ''}${action}</div>`;
  }
  function pageHeader(title, sub = '', actions = '') {
    return `<div class="page-head"><div><h1>${esc(title)}</h1>${sub ? `<p class="page-sub">${sub}</p>` : ''}</div>${actions ? `<div class="page-actions">${actions}</div>` : ''}</div>`;
  }
  const rowActions = id => `<div class="row-actions"><button type="button" class="icon-btn" data-edit="${esc(id)}" title="Edit" aria-label="Edit">${icon('edit')}</button><button type="button" class="icon-btn danger" data-del="${esc(id)}" title="Delete" aria-label="Delete">${icon('trash')}</button></div>`;
  function barList(items, opts = {}) {
    if (!items.length) return `<p class="muted small">${opts.empty || 'No data yet.'}</p>`;
    const max = Math.max(1, ...items.map(i => i.value));
    return `<div class="bars">${items.map(i => `
      <div class="bar-row">
        <div class="bar-label" title="${esc(i.label)}">${esc(i.label)}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, (i.value / max) * 100)}%"></div></div>
        <div class="bar-val">${esc(i.value)}${i.sub ? `<span class="muted small"> ${esc(i.sub)}</span>` : ''}</div>
      </div>`).join('')}</div>`;
  }
  function moreButton(shown, total) {
    return shown < total ? `<div class="more-wrap"><button type="button" class="btn btn-ghost" data-more>Show more (${total - shown} remaining)</button></div>` : '';
  }

  /* ---------- Toasts ---------- */
  function toast(msg, type = 'success', ms = 3400) {
    const t = document.createElement('div');
    t.className = 'toast toast-' + type;
    t.setAttribute('role', type === 'error' ? 'alert' : 'status');
    t.innerHTML = `<span class="toast-dot" aria-hidden="true"></span><span>${esc(msg)}</span>`;
    $('#toastRoot').appendChild(t);
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 400);
  }

  /* ================================================================
   * Data layer
   * ================================================================ */
  let db = null;
  let storageOK = true;
  let startupNotice = '';

  function arrOf(a) {
    return Array.isArray(a) ? a.filter(x => x && typeof x === 'object').map(x => ({ ...x, id: str(x.id) || uid('r') })) : [];
  }
  function normEmp(e) {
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
      organizations: arrOf(e.organizations), projects: arrOf(e.projects),
      others: arrOf(e.others), trainings: arrOf(e.trainings)
    };
  }
  function normCourse(c) {
    return {
      id: str(c.id) || uid('crs'), title: str(c.title) || 'Untitled course',
      category: str(c.category) || 'Other', description: str(c.description),
      provider: str(c.provider), date: str(c.date), start: str(c.start), end: str(c.end),
      venue: str(c.venue), status: COURSE_STATUSES.includes(c.status) ? c.status : 'Upcoming',
      notes: str(c.notes),
      registered: Array.isArray(c.registered) ? [...new Set(c.registered.map(String))] : [],
      isSample: !!c.isSample, createdAt: Number(c.createdAt) || Date.now()
    };
  }
  function normalizeDB(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.employees) || !Array.isArray(d.courses)) throw new Error('Unrecognised data format');
    const out = {
      version: 1,
      employees: d.employees.filter(e => e && typeof e === 'object').map(normEmp),
      courses: d.courses.filter(c => c && typeof c === 'object').map(normCourse),
      attendance: {},
      categories: [],
      prefs: d.prefs && typeof d.prefs === 'object' ? d.prefs : {}
    };
    // Drop duplicate ids defensively
    const seenE = new Set(); out.employees = out.employees.filter(e => !seenE.has(e.id) && seenE.add(e.id));
    const seenC = new Set(); out.courses = out.courses.filter(c => !seenC.has(c.id) && seenC.add(c.id));
    const cats = Array.isArray(d.categories) ? d.categories.filter(x => typeof x === 'string' && x.trim()) : [];
    out.categories = cats.length ? [...new Set(cats)] : [...DEFAULT_CATEGORIES];
    const src = d.attendance && typeof d.attendance === 'object' ? d.attendance : {};
    out.courses.forEach(c => {
      c.registered = c.registered.filter(id => seenE.has(id));
      if (!out.categories.includes(c.category)) out.categories.push(c.category);
      const m = src[c.id] && typeof src[c.id] === 'object' ? src[c.id] : {};
      const clean = {};
      c.registered.forEach(id => { if (ATT_STATUSES.includes(m[id])) clean[id] = m[id]; });
      out.attendance[c.id] = clean;
    });
    return out;
  }
  function loadDB() {
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { storageOK = false; }
    if (raw) {
      try { db = normalizeDB(JSON.parse(raw)); syncAll(); return; } catch (e) {
        try { localStorage.setItem(STORAGE_KEY + '.unreadable-backup', raw); } catch (_) { /* ignore */ }
        startupNotice = 'Saved data could not be read, so sample data was loaded. A copy of the unreadable data was kept in browser storage.';
      }
    }
    db = buildSampleData();
    syncAll();
    saveDB();
  }
  function saveDB() {
    if (!storageOK) return false;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); return true; } catch (e) {
      toast('Changes could not be saved: browser storage is full. Remove large profile pictures or resume files, then try again.', 'error', 6000);
      return false;
    }
  }
  const empById = id => db.employees.find(e => e.id === id);
  const courseById = id => db.courses.find(c => c.id === id);
  function ensureCategory(name) {
    const n = str(name).trim();
    if (!n) return '';
    const existing = db.categories.find(c => c.toLowerCase() === n.toLowerCase());
    if (existing) return existing;
    db.categories.push(n);
    return n;
  }

  /* ---------- Synchronisation: attendance -> employee training records ---------- */
  function syncCourse(courseId) {
    const c = courseById(courseId);
    if (!c) return;
    const att = db.attendance[courseId] || (db.attendance[courseId] = {});
    db.employees.forEach(emp => {
      const status = c.registered.includes(emp.id) ? att[emp.id] : undefined;
      const linked = emp.trainings.filter(t => t.courseId === courseId);
      if (ATTENDED.includes(status)) {
        let rec = linked[0];
        if (!rec) {
          rec = { id: uid('tr'), courseId, notes: c.notes || '', createdAt: Date.now() };
          emp.trainings.push(rec);
        }
        rec.title = c.title; rec.date = c.date; rec.category = c.category; rec.attendance = status;
        if (linked.length > 1) emp.trainings = emp.trainings.filter(t => t.courseId !== courseId || t === rec);
      } else if (linked.length) {
        emp.trainings = emp.trainings.filter(t => t.courseId !== courseId);
      }
    });
  }
  function syncAll() {
    const ids = new Set(db.courses.map(c => c.id));
    db.employees.forEach(e => e.trainings.forEach(t => {
      if (t.courseId && !ids.has(t.courseId)) { t.courseId = null; delete t.attendance; }
    }));
    db.courses.forEach(c => syncCourse(c.id));
  }
  function setAttendance(courseId, empId, status) {
    const c = courseById(courseId);
    if (!c) return;
    const att = db.attendance[courseId] || (db.attendance[courseId] = {});
    if (status) { if (!c.registered.includes(empId)) c.registered.push(empId); att[empId] = status; } else delete att[empId];
    const d = ui.drafts[courseId];
    if (d) { if (status) d.map[empId] = status; else delete d.map[empId]; }
    syncCourse(courseId);
  }
  function courseStats(c, attMap) {
    const att = attMap || db.attendance[c.id] || {};
    const s = { registered: c.registered.length, Present: 0, Absent: 0, Late: 0, Excused: 0, unmarked: 0 };
    c.registered.forEach(id => { const st = att[id]; if (ATT_STATUSES.includes(st)) s[st]++; else s.unmarked++; });
    s.attended = s.Present + s.Late;
    s.marked = s.registered - s.unmarked;
    s.rate = pct(s.attended, s.registered);
    return s;
  }
  function suggestStatus(date) {
    if (!date) return 'Upcoming';
    const t = todayISO();
    return date > t ? 'Upcoming' : date === t ? 'Ongoing' : 'Completed';
  }
  function attendanceRows() {
    const rows = [];
    db.courses.forEach(c => {
      const att = db.attendance[c.id] || {};
      c.registered.forEach(empId => {
        const st = att[empId];
        if (!st) return;
        const e = empById(empId);
        if (!e) return;
        const rec = e.trainings.find(t => t.courseId === c.id);
        rows.push({ emp: e, course: c, status: st, notes: rec ? rec.notes : '' });
      });
    });
    return rows;
  }
  function devSummary(emp) {
    const latest = [...emp.trainings].sort(byDateDesc('date'))[0];
    return {
      trainings: emp.trainings.length, certifications: emp.certifications.length,
      conferences: emp.conferences.length, organizations: emp.organizations.length,
      projects: emp.projects.length, latest
    };
  }

  /* ================================================================
   * Modals, confirmations and forms
   * ================================================================ */
  const modalStack = [];
  function openModal({ title, body, footer = '', size = '', onClose }) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    const hid = uid('mh');
    wrap.innerHTML = `
      <div class="modal ${size ? 'modal-' + size : ''}" role="dialog" aria-modal="true" aria-labelledby="${hid}" tabindex="-1">
        <div class="modal-head"><h2 id="${hid}">${esc(title)}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
      </div>`;
    $('#modalRoot').appendChild(wrap);
    document.body.classList.add('modal-open');
    const prevFocus = document.activeElement;
    let closed = false;
    const m = {
      el: wrap,
      close() {
        if (closed) return;
        closed = true;
        wrap.remove();
        const i = modalStack.indexOf(m);
        if (i >= 0) modalStack.splice(i, 1);
        if (!modalStack.length) document.body.classList.remove('modal-open');
        if (prevFocus && prevFocus.focus && document.contains(prevFocus)) prevFocus.focus();
        if (onClose) onClose();
      }
    };
    $$('[data-close]', wrap).forEach(b => b.addEventListener('click', () => m.close()));
    modalStack.push(m);
    setTimeout(() => {
      const f = wrap.querySelector('[autofocus], .modal-body input:not([type=hidden]):not([type=file]):not([type=checkbox]), .modal-body select, .modal-body textarea, [data-ok], .modal-foot .btn-primary');
      if (f) f.focus();
    }, 30);
    return m;
  }
  document.addEventListener('keydown', e => {
    if (!modalStack.length) return;
    const top = modalStack[modalStack.length - 1];
    if (e.key === 'Escape') { top.close(); return; }
    if (e.key !== 'Tab') return;
    // Keep keyboard focus inside the open dialog (modal focus trap, WCAG 2.4.3).
    const dialog = top.el.querySelector('.modal');
    const focusables = $$('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', dialog)
      .filter(el => el.offsetParent !== null || el === document.activeElement);
    if (!focusables.length) { e.preventDefault(); dialog.focus(); return; }
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (!dialog.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  function confirmDialog({ title = 'Please confirm', message, confirmLabel = 'Confirm', danger = false }) {
    return new Promise(resolve => {
      let answered = false;
      const m = openModal({
        title, size: 'sm',
        body: `<div class="confirm-msg">${message}</div>`,
        footer: `<button type="button" class="btn btn-ghost" data-close>Cancel</button>
                 <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(confirmLabel)}</button>`,
        onClose() { if (!answered) resolve(false); }
      });
      m.el.querySelector('[data-ok]').addEventListener('click', () => { answered = true; m.close(); resolve(true); });
    });
  }

  function fieldHTML(f, value) {
    const id = 'f_' + f.key;
    const val = value == null || value === '' ? (f.default ?? '') : value;
    const ph = f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : '';
    const req = f.required ? ' aria-required="true"' : '';
    let control;
    switch (f.type) {
      case 'textarea':
        control = `<textarea id="${id}" name="${f.key}" rows="${f.rows || 3}"${ph}${req}>${esc(val)}</textarea>`;
        break;
      case 'select': {
        const opts = typeof f.options === 'function' ? f.options() : f.options;
        control = `<select id="${id}" name="${f.key}"${req}>${optionList(opts, val, f.blank)}</select>`;
        break;
      }
      case 'category': {
        const cats = [...db.categories];
        if (val && !cats.includes(val)) cats.push(val);
        control = `<select id="${id}" name="${f.key}" data-cat-select${req}>
            ${val ? '' : '<option value="">Select a category</option>'}
            ${cats.map(c => `<option value="${esc(c)}"${c === val ? ' selected' : ''}>${esc(c)}</option>`).join('')}
            <option value="__new__">+ Create new category…</option></select>
          <input type="text" class="cat-new" name="${f.key}__new" placeholder="New category name" aria-label="New category name" hidden>`;
        break;
      }
      case 'photo':
        control = `<div class="photo-field">
            <div class="photo-preview" data-preview>${val ? `<img class="avatar avatar-xl" src="${esc(val)}" alt="Profile picture preview">` : `<span class="avatar avatar-xl avatar-empty">${icon('user')}</span>`}</div>
            <div class="photo-actions">
              <label class="btn btn-secondary btn-sm file-btn">${icon('upload')}<span>Upload or choose photo</span><input type="file" accept="image/*" data-photo-input class="visually-hidden-input"></label>
              <button type="button" class="btn btn-ghost btn-sm" data-photo-remove ${val ? '' : 'hidden'}>Use initials instead</button>
              <p class="help">JPG, PNG or WebP. Resized automatically to save storage.</p>
            </div>
            <input type="hidden" name="${f.key}" value="${esc(val)}">
          </div>`;
        break;
      case 'datey':
        control = `<input id="${id}" name="${f.key}" type="text" inputmode="numeric" value="${esc(val)}" placeholder="${esc(f.placeholder || 'YYYY or YYYY-MM-DD')}"${req}>`;
        break;
      default: {
        const hasList = f.suggestions && f.suggestions.length;
        control = `<input id="${id}" name="${f.key}" type="${f.type || 'text'}" value="${esc(val)}"${ph}${req}${hasList ? ` list="${id}_dl"` : ''}>` +
          (hasList ? `<datalist id="${id}_dl">${f.suggestions.map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>` : '');
      }
    }
    return `<div class="field${f.full ? ' full' : ''}" data-field="${f.key}">
      <label for="${id}">${esc(f.label)}${f.required ? ' <span class="req" aria-hidden="true">*</span>' : ''}</label>
      ${control}${f.help ? `<p class="help">${f.help}</p>` : ''}</div>`;
  }
  function readFields(form, fields) {
    const d = {};
    fields.forEach(f => {
      const el = form.elements[f.key];
      if (!el) return;
      let v = el.value;
      if (f.type === 'category' && v === '__new__') v = form.elements[f.key + '__new'].value;
      d[f.key] = typeof v === 'string' ? v.trim() : v;
    });
    return d;
  }
  function validateFields(fields, d) {
    for (const f of fields) {
      if (f.showIf && !f.showIf(d)) continue;
      const v = d[f.key];
      if (f.required && !v) return { key: f.key, msg: `${f.label} is required.` };
      if (v && f.type === 'datey' && !validDateOrYear(v)) return { key: f.key, msg: `${f.label}: enter a year (e.g. 2025) or a full date (e.g. 2025-03-14).` };
      if (v && f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { key: f.key, msg: 'Enter a valid email address.' };
      if (f.validate) { const msg = f.validate(v, d); if (msg) return { key: f.key, msg }; }
    }
    return null;
  }
  function readImage(file) {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) return reject(new Error('Please choose an image file.'));
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('That image could not be read.'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('That image could not be read.'));
        img.onload = () => {
          const max = 260;
          const s = Math.min(1, max / Math.max(img.width, img.height));
          const cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(img.width * s));
          cv.height = Math.max(1, Math.round(img.height * s));
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.drawImage(img, 0, 0, cv.width, cv.height);
          resolve(cv.toDataURL('image/jpeg', 0.84));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function wireFields(form, fields) {
    $$('[data-cat-select]', form).forEach(sel => {
      const nu = sel.parentElement.querySelector('.cat-new');
      sel.addEventListener('change', () => { nu.hidden = sel.value !== '__new__'; if (!nu.hidden) nu.focus(); });
    });
    $$('.photo-field', form).forEach(pf => {
      const hidden = pf.querySelector('input[type=hidden]');
      const prev = pf.querySelector('[data-preview]');
      const rm = pf.querySelector('[data-photo-remove]');
      pf.querySelector('[data-photo-input]').addEventListener('change', async ev => {
        const file = ev.target.files[0];
        if (!file) return;
        try {
          const data = await readImage(file);
          hidden.value = data;
          prev.innerHTML = `<img class="avatar avatar-xl" src="${data}" alt="Profile picture preview">`;
          rm.hidden = false;
        } catch (err) { toast(err.message, 'error'); }
        ev.target.value = '';
      });
      rm.addEventListener('click', () => {
        hidden.value = '';
        prev.innerHTML = `<span class="avatar avatar-xl avatar-empty">${icon('user')}</span>`;
        rm.hidden = true;
      });
    });
    const toggle = () => {
      const d = readFields(form, fields);
      fields.forEach(f => {
        if (!f.showIf) return;
        const w = form.querySelector(`[data-field="${f.key}"]`);
        if (w) w.hidden = !f.showIf(d);
      });
    };
    form.addEventListener('change', toggle);
    toggle();
  }
  function formModal({ title, fields, values = {}, submitLabel = 'Save', size = '', intro = '', onSubmit, onReady }) {
    const body = `<form class="form" novalidate>
        ${intro ? `<p class="form-intro">${intro}</p>` : ''}
        <div class="form-grid">${fields.map(f => fieldHTML(f, values[f.key])).join('')}</div>
        <p class="form-error" role="alert" hidden></p>
        <button type="submit" class="visually-hidden-input" tabindex="-1" aria-hidden="true">Submit</button>
      </form>`;
    const footer = `<button type="button" class="btn btn-ghost" data-close>Cancel</button>
      <button type="button" class="btn btn-primary" data-submit>${esc(submitLabel)}</button>`;
    const m = openModal({ title, body, footer, size });
    const form = m.el.querySelector('form');
    const errEl = form.querySelector('.form-error');
    wireFields(form, fields);
    if (onReady) onReady(form, m);
    const showErr = err => {
      const e = typeof err === 'string' ? { msg: err } : err;
      $$('.field.invalid', form).forEach(x => x.classList.remove('invalid'));
      errEl.textContent = e.msg;
      errEl.hidden = false;
      if (e.key) {
        const w = form.querySelector(`[data-field="${e.key}"]`);
        if (w) { w.classList.add('invalid'); const c = w.querySelector('input:not([type=hidden]),select,textarea'); if (c) c.focus(); }
      }
    };
    let busy = false;
    const submit = async () => {
      if (busy) return;
      const data = readFields(form, fields);
      const err = validateFields(fields, data);
      if (err) return showErr(err);
      busy = true;
      try {
        fields.forEach(f => { if (f.type === 'category' && data[f.key]) data[f.key] = ensureCategory(data[f.key]); });
        const r = await onSubmit(data, m);
        if (r && (typeof r === 'string' || r.msg)) showErr(r);
        else if (r !== false) m.close();
      } catch (e) { showErr(e.message || String(e)); } finally { busy = false; }
    };
    form.addEventListener('submit', e => { e.preventDefault(); submit(); });
    m.el.querySelector('[data-submit]').addEventListener('click', submit);
    return m;
  }

  /* ================================================================
   * CSV export & printing
   * ================================================================ */
  function csvCell(v) {
    let s = str(v);
    if (/^[=+@\t\r]/.test(s) || /^-[^\d]/.test(s)) s = "'" + s; // guard against spreadsheet formula injection
    return '"' + s.replace(/"/g, '""') + '"';
  }
  const toCSV = rows => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
  function downloadFile(name, content, type = 'text/csv;charset=utf-8') {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  const fileSafe = s => str(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 50) || 'export';
  function exportCSV(filename, headers, rows, sectioned) {
    const data = sectioned ? rows : [headers, ...rows];
    downloadFile(filename, toCSV(data));
    const count = sectioned ? '' : ` ${plural(rows.length, 'record')}`;
    toast(`Exported${count} to ${filename}`);
  }
  function printTableHTML(headers, rows) {
    return `<table class="ptable"><thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${headers.length}">No records match.</td></tr>`}</tbody></table>`;
  }
  function printHTML(title, html, sub = '') {
    const root = $('#printRoot');
    root.innerHTML = `<div class="print-doc">
      <header class="print-head"><h1>${esc(title)}</h1>
      <p>${sub ? esc(sub) + ' · ' : ''}Employee Training Record and Resume Tracker · Generated ${esc(new Date().toLocaleString())}</p></header>
      ${html}</div>`;
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); root.innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => { window.print(); }, 60);
    toast('Print view opened. Choose “Save as PDF” in the print dialog to keep a copy.', 'info');
  }

  /* ================================================================
   * UI state & router
   * ================================================================ */
  const ui = {
    home: { q: '', pos: '', dept: '', status: '', sort: 'name', limit: PAGE_SIZE },
    sections: {},
    timeline: 'All',
    training: { q: '', cat: '', status: '', year: '', from: '', to: '', sort: 'date-desc' },
    history: { q: '', courseQ: '', status: '', cat: '', year: '', dept: '', pos: '', empId: '', courseId: '', sort: 'date', dir: 'desc', limit: 100 },
    reports: { tab: 'training', year: '', empId: '', dept: '' },
    drafts: {},
    attFilters: {}
  };
  let lastRouteKey = '';
  const view = () => $('#view');

  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').map(p => { try { return decodeURIComponent(p); } catch (e) { return p; } });
    const page = parts[0] || 'home';
    let nav = page;
    if (page === 'employee') { nav = 'home'; renderEmployee(parts[1], parts[2] || 'overview'); }
    else if (page === 'course') { nav = 'training'; renderCourse(parts[1]); }
    else if (page === 'training') renderTraining();
    else if (page === 'history') renderHistory();
    else if (page === 'reports') renderReports();
    else { nav = 'home'; renderHome(); }
    $$('[data-nav]').forEach(a => {
      const on = a.dataset.nav === nav;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const key = page + '/' + (parts[1] || '');
    if (key !== lastRouteKey) { window.scrollTo(0, 0); lastRouteKey = key; }
  }
  const go = hash => { if (location.hash === hash) route(); else location.hash = hash; };

  function buildNav() {
    const items = [['home', 'Home', 'users'], ['training', 'Training Records', 'book'], ['history', 'Attendance History', 'history'], ['reports', 'Reports', 'chart']];
    const html = items.map(([k, l, i]) => `<a href="#/${k}" data-nav="${k}">${icon(i)}<span>${l}</span></a>`).join('');
    $('#sideNav').innerHTML = html;
    $('#bottomNav').innerHTML = items.map(([k, l, i]) => `<a href="#/${k}" data-nav="${k}">${icon(i)}<span>${k === 'training' ? 'Training' : k === 'history' ? 'Attendance' : l}</span></a>`).join('');
    $$('[data-action="data-menu"]').forEach(b => b.addEventListener('click', openDataMenu));
  }

  /* ================================================================
   * HOME — Employee directory
   * ================================================================ */
  function renderHome() {
    const s = ui.home;
    const viewMode = db.prefs.homeView === 'table' ? 'table' : 'cards';
    const emps = db.employees;
    const positions = uniqSorted(emps.map(e => e.position));
    const depts = uniqSorted(emps.map(e => e.department));
    const statuses = uniqSorted(emps.map(e => e.status));
    if (s.pos && !positions.includes(s.pos)) s.pos = '';
    if (s.dept && !depts.includes(s.dept)) s.dept = '';
    if (s.status && !statuses.includes(s.status)) s.status = '';
    const sampleCount = emps.filter(e => e.isSample).length;
    const posCount = p => emps.filter(e => e.position === p).length;

    view().innerHTML =
      pageHeader('Employee Directory',
        `${plural(emps.length, 'employee')} · ${plural(depts.length, 'department')}${sampleCount ? ` · ${sampleTag(true)} ${sampleCount} fictional sample records` : ''}`,
        `<button type="button" class="btn btn-primary" id="addEmpBtn">${icon('plus')}<span>Add Employee</span></button>`) +
      `<section class="card toolbar-card">
        <div class="toolbar">
          ${searchBox('id="empSearch"', 'Search by name, employee ID, position, or department', s.q)}
          <select id="fDept" aria-label="Filter by department">${optionList(depts, s.dept, 'All departments')}</select>
          <select id="fStatus" aria-label="Filter by employment status">${optionList(statuses, s.status, 'All employment statuses')}</select>
          <select id="fSort" aria-label="Sort employees">${optionList([
            { value: 'name', label: 'Sort: Name (A–Z)' }, { value: 'name-desc', label: 'Sort: Name (Z–A)' },
            { value: 'id', label: 'Sort: Employee ID' }, { value: 'hired', label: 'Sort: Date hired (newest)' },
            { value: 'recent', label: 'Sort: Recently added' }], s.sort)}</select>
          <div class="seg" role="group" aria-label="Layout">
            <button type="button" data-viewmode="cards" class="${viewMode === 'cards' ? 'on' : ''}" aria-pressed="${viewMode === 'cards'}" title="Card view">${icon('grid')}<span class="sr-only">Cards</span></button>
            <button type="button" data-viewmode="table" class="${viewMode === 'table' ? 'on' : ''}" aria-pressed="${viewMode === 'table'}" title="Table view">${icon('list')}<span class="sr-only">Table</span></button>
          </div>
        </div>
        <div class="chips" role="group" aria-label="Filter by position">
          <button type="button" class="chip" data-pos="">All employees <span class="chip-count">${emps.length}</span></button>
          ${positions.map(p => `<button type="button" class="chip" data-pos="${esc(p)}">${esc(p)} <span class="chip-count">${posCount(p)}</span></button>`).join('')}
        </div>
      </section>
      <div class="result-line" id="resultLine" aria-live="polite"></div>
      <div id="empResults"></div>`;

    const draw = () => {
      const q = norm(s.q);
      let list = emps.filter(e =>
        (!q || [e.name, e.empId, e.position, e.department].some(v => norm(v).includes(q))) &&
        (!s.pos || e.position === s.pos) && (!s.dept || e.department === s.dept) && (!s.status || e.status === s.status));
      const sorters = {
        name: (a, b) => a.name.localeCompare(b.name), 'name-desc': (a, b) => b.name.localeCompare(a.name),
        id: (a, b) => a.empId.localeCompare(b.empId, undefined, { numeric: true }),
        hired: byDateDesc('dateHired'), recent: (a, b) => b.createdAt - a.createdAt
      };
      list.sort(sorters[s.sort] || sorters.name);
      $$('[data-pos]').forEach(ch => { const on = ch.dataset.pos === s.pos; ch.classList.toggle('on', on); ch.setAttribute('aria-pressed', on); });
      const filtered = s.q || s.pos || s.dept || s.status;
      $('#resultLine').innerHTML = `Showing <strong>${list.length}</strong> of ${emps.length} employees${filtered ? ' <button type="button" class="link-btn" id="clearFilters">Clear search and filters</button>' : ''}`;
      const shown = list.slice(0, s.limit);
      const out = $('#empResults');
      if (!emps.length) {
        out.innerHTML = emptyState('No employees yet', 'Add your first employee to start building the directory.', `<button type="button" class="btn btn-primary" data-add-first>${icon('plus')} Add Employee</button>`);
      } else if (!list.length) {
        out.innerHTML = emptyState('No matching employees', 'Try a different name, employee ID, position, or department — or clear the filters.');
      } else if (viewMode === 'table') {
        out.innerHTML = `<div class="card flush"><div class="table-wrap"><table class="table table-cards">
          <thead><tr><th>Employee</th><th>Employee ID</th><th>Position</th><th>Department</th><th>Status</th><th>Trainings</th><th class="col-actions"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${shown.map(e => `<tr data-open="${esc(e.id)}" class="row-click">
            <td data-label="Employee"><div class="person">${avatar(e, 'sm')}<div><a href="#/employee/${esc(e.id)}" class="strong-link">${esc(e.name)}</a> ${sampleTag(e.isSample)}</div></div></td>
            <td data-label="Employee ID" class="mono">${esc(e.empId)}</td>
            <td data-label="Position">${esc(e.position)}</td><td data-label="Department">${esc(e.department)}</td>
            <td data-label="Status">${statusBadge(e.status)}</td><td data-label="Trainings">${e.trainings.length}</td>
            <td class="col-actions">${rowActions(e.id)}</td></tr>`).join('')}</tbody></table></div></div>${moreButton(shown.length, list.length)}`;
      } else {
        out.innerHTML = `<div class="emp-grid">${shown.map(e => `
          <article class="emp-card" data-open="${esc(e.id)}" tabindex="0" aria-label="${esc(e.name)}, ${esc(e.position)}. Open profile.">
            <div class="emp-card-top">${avatar(e, 'lg')}${sampleTag(e.isSample)}</div>
            <h3 class="emp-name">${esc(e.name)}</h3>
            <p class="emp-pos">${esc(e.position) || '<span class="muted">No position</span>'}</p>
            <p class="emp-dept">${icon('building')}${esc(e.department) || '—'}</p>
            <div class="emp-meta"><span class="mono">${esc(e.empId)}</span>${statusBadge(e.status)}</div>
            <div class="emp-card-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-open="${esc(e.id)}">View profile</button>
              ${rowActions(e.id)}
            </div>
          </article>`).join('')}</div>${moreButton(shown.length, list.length)}`;
      }
    };

    $('#addEmpBtn').addEventListener('click', () => openEmployeeForm());
    $('#empSearch').addEventListener('input', debounce(e => { s.q = e.target.value; s.limit = PAGE_SIZE; draw(); }, 80));
    $('#fDept').addEventListener('change', e => { s.dept = e.target.value; draw(); });
    $('#fStatus').addEventListener('change', e => { s.status = e.target.value; draw(); });
    $('#fSort').addEventListener('change', e => { s.sort = e.target.value; draw(); });
    $$('[data-viewmode]').forEach(b => b.addEventListener('click', () => { db.prefs.homeView = b.dataset.viewmode; saveDB(); renderHome(); }));
    $$('[data-pos]').forEach(ch => ch.addEventListener('click', () => { s.pos = ch.dataset.pos; s.limit = PAGE_SIZE; draw(); }));
    $('#resultLine').addEventListener('click', ev => {
      if (ev.target.closest('#clearFilters')) { Object.assign(s, { q: '', pos: '', dept: '', status: '' }); renderHome(); }
    });
    $('#empResults').addEventListener('click', ev => {
      const t = ev.target;
      if (t.closest('[data-add-first]')) return openEmployeeForm();
      if (t.closest('[data-more]')) { s.limit += PAGE_SIZE; return draw(); }
      const ed = t.closest('[data-edit]'); if (ed) { ev.preventDefault(); return openEmployeeForm(empById(ed.dataset.edit)); }
      const dl = t.closest('[data-del]'); if (dl) { ev.preventDefault(); return deleteEmployee(empById(dl.dataset.del)); }
      if (t.closest('a')) return;
      const op = t.closest('[data-open]'); if (op) go('#/employee/' + op.dataset.open);
    });
    $('#empResults').addEventListener('keydown', ev => {
      const card = ev.target.closest('.emp-card');
      if (card && ev.target === card && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); go('#/employee/' + card.dataset.open); }
    });
    draw();
  }

  /* ---------- Employee CRUD ---------- */
  function nextEmpId() {
    let max = 0;
    db.employees.forEach(e => { const m = e.empId.match(/(\d+)\s*$/); if (m) max = Math.max(max, +m[1]); });
    return 'EMP-' + String(max + 1).padStart(4, '0');
  }
  function openEmployeeForm(emp) {
    const isNew = !emp;
    const fields = [
      { key: 'photo', label: 'Profile picture', type: 'photo', full: true },
      { key: 'name', label: 'Full name', required: true },
      { key: 'empId', label: 'Employee ID', required: true, placeholder: 'e.g. EMP-0013' },
      { key: 'position', label: 'Current position', required: true, suggestions: uniqSorted(db.employees.map(e => e.position)) },
      { key: 'department', label: 'Department', required: true, suggestions: uniqSorted(db.employees.map(e => e.department)) },
      { key: 'status', label: 'Employment status', type: 'select', options: EMP_STATUSES },
      { key: 'dateHired', label: 'Date hired', type: 'date' },
      { key: 'email', label: 'Email address', type: 'email', placeholder: 'name@company.com' },
      { key: 'phone', label: 'Contact number', type: 'tel', placeholder: '+63 9XX XXX XXXX' },
      { key: 'address', label: 'Address', full: true },
      { key: 'emergency', label: 'Emergency contact', full: true, placeholder: 'Name, relationship, contact number' },
      { key: 'notes', label: 'Other relevant information', type: 'textarea', full: true }
    ];
    formModal({
      title: isNew ? 'Add Employee' : 'Edit Employee', fields, size: 'lg',
      values: emp || { status: 'Regular', empId: nextEmpId() },
      submitLabel: isNew ? 'Add Employee' : 'Save Changes',
      onSubmit(d) {
        if (db.employees.some(e => e !== emp && norm(e.empId) === norm(d.empId))) return { key: 'empId', msg: 'That employee ID is already used by another employee.' };
        if (isNew) {
          const e = normEmp({ ...d, id: uid('emp'), createdAt: Date.now() });
          db.employees.push(e);
          saveDB();
          toast(`${e.name} was added to the directory.`);
          go('#/employee/' + e.id);
        } else {
          Object.assign(emp, d);
          saveDB();
          toast('Employee information updated.');
          route();
        }
      }
    });
  }
  async function deleteEmployee(emp) {
    if (!emp) return;
    const courses = db.courses.filter(c => c.registered.includes(emp.id));
    const ok = await confirmDialog({
      title: 'Delete employee?', danger: true, confirmLabel: 'Delete employee',
      message: `<p>Delete <strong>${esc(emp.name)}</strong> (${esc(emp.empId)})?</p>
        <p>This removes their profile, resume, and all professional development records${courses.length ? `, and removes them from ${plural(courses.length, 'training course attendance list')}` : ''}. This cannot be undone.</p>`
    });
    if (!ok) return;
    db.employees = db.employees.filter(e => e !== emp);
    db.courses.forEach(c => {
      c.registered = c.registered.filter(id => id !== emp.id);
      if (db.attendance[c.id]) delete db.attendance[c.id][emp.id];
      if (ui.drafts[c.id]) delete ui.drafts[c.id].map[emp.id];
    });
    if (ui.history.empId === emp.id) ui.history.empId = '';
    if (ui.reports.empId === emp.id) ui.reports.empId = '';
    saveDB();
    toast(`${emp.name} was deleted.`);
    if (location.hash.startsWith('#/employee/')) go('#/home'); else route();
  }

  /* ================================================================
   * EMPLOYEE PROFILE
   * ================================================================ */
  const PROFILE_TABS = [
    ['overview', 'Overview'], ['info', 'Information'], ['resume', 'Resume'], ['training', 'Training Records'],
    ['conferences', 'Conferences'], ['certifications', 'Certifications'], ['organizations', 'Organizations'],
    ['projects', 'Special Projects'], ['others', 'Others']
  ];
  function renderEmployee(id, tab) {
    const emp = empById(id);
    if (!emp) {
      view().innerHTML = `<a href="#/home" class="back-link">${icon('back')} Employee Directory</a>` +
        emptyState('Employee not found', 'This employee may have been deleted.', '<a class="btn btn-primary" href="#/home">Back to directory</a>');
      return;
    }
    if (!PROFILE_TABS.some(t => t[0] === tab)) tab = 'overview';
    const counts = {
      training: emp.trainings.length, conferences: emp.conferences.length, certifications: emp.certifications.length,
      organizations: emp.organizations.length, projects: emp.projects.length, others: emp.others.length
    };
    view().innerHTML = `
      <a href="#/home" class="back-link">${icon('back')} Employee Directory</a>
      <section class="card profile-head">
        <div class="profile-avatar">${avatar(emp, 'xl')}</div>
        <div class="profile-id">
          <div class="profile-name-row"><h1>${esc(emp.name)}</h1>${sampleTag(emp.isSample)}</div>
          <p class="profile-role">${esc(emp.position) || '—'} <span class="sep">·</span> ${esc(emp.department) || '—'}</p>
          <div class="profile-meta"><span class="mono">${esc(emp.empId)}</span>${statusBadge(emp.status)}
            ${emp.dateHired ? `<span class="meta-item">${icon('calendar')}Hired ${esc(fmtDate(emp.dateHired))}</span>` : ''}
            ${emp.email ? `<a class="meta-item" href="mailto:${esc(emp.email)}">${esc(emp.email)}</a>` : ''}</div>
        </div>
        <div class="profile-actions">
          <button type="button" class="btn btn-primary" id="pEdit">${icon('edit')}<span>Edit Profile</span></button>
          <button type="button" class="btn btn-secondary" id="pExport">${icon('download')}<span>Export history</span></button>
          <button type="button" class="btn btn-ghost" id="pPrint">${icon('print')}<span>Print</span></button>
          <button type="button" class="btn btn-ghost danger" id="pDelete">${icon('trash')}<span>Delete</span></button>
        </div>
      </section>
      <nav class="tabs" aria-label="Profile sections">
        ${PROFILE_TABS.map(([k, l]) => `<a href="#/employee/${esc(emp.id)}/${k}" class="tab${k === tab ? ' active' : ''}"${k === tab ? ' aria-current="page"' : ''}>${l}${counts[k] ? `<span class="tab-count">${counts[k]}</span>` : ''}</a>`).join('')}
      </nav>
      <div id="tabBody" class="tab-body"></div>`;
    $('#pEdit').addEventListener('click', () => openEmployeeForm(emp));
    $('#pDelete').addEventListener('click', () => deleteEmployee(emp));
    $('#pExport').addEventListener('click', () => {
      const ex = buildExport({ type: 'histories', empId: emp.id });
      exportCSV(`training-history-${fileSafe(emp.name)}-${todayISO()}.csv`, ex.headers, ex.rows);
    });
    $('#pPrint').addEventListener('click', () => printHTML(`Employee Report — ${emp.name}`, employeeReportHTML(emp), `${emp.empId} · ${emp.position} · ${emp.department}`));
    const activeTab = $('.tab.active');
    if (activeTab && activeTab.scrollIntoView) activeTab.scrollIntoView({ block: 'nearest', inline: 'center' });
    const body = $('#tabBody');
    const renderers = {
      overview: renderOverviewTab, info: renderInfoTab, resume: renderResumeTab,
      training: (b, e) => renderRecordSection(b, e, 'trainings'),
      conferences: (b, e) => renderRecordSection(b, e, 'conferences'),
      certifications: (b, e) => renderRecordSection(b, e, 'certifications'),
      organizations: (b, e) => renderRecordSection(b, e, 'organizations'),
      projects: renderProjectsTab, others: renderOthersTab
    };
    renderers[tab](body, emp);
  }

  /* ---------- Overview (professional development) ---------- */
  function timelineItems(emp) {
    const it = [];
    emp.trainings.forEach(t => it.push({ type: 'Training', date: t.date, title: t.title, sub: [t.category, t.courseId ? `Attendance: ${t.attendance}` : 'Manual entry'].filter(Boolean).join(' · ') }));
    emp.certifications.forEach(c => it.push({ type: 'Certification', date: c.date, title: c.name, sub: c.provider }));
    emp.conferences.forEach(c => it.push({ type: 'Conference', date: c.date, title: c.title, sub: c.category }));
    emp.organizations.forEach(o => it.push({ type: 'Organization', date: o.joined, title: `Joined ${o.name}`, sub: o.status }));
    emp.projects.forEach(p => it.push({ type: 'Project', date: p.start, title: p.title, sub: [p.role, p.status].filter(Boolean).join(' · ') }));
    return it.sort((a, b) => dateKey(b.date).localeCompare(dateKey(a.date)));
  }
  function renderOverviewTab(body, emp) {
    const sum = devSummary(emp);
    const cards = [
      ['Training courses attended', sum.trainings, 'training'], ['Certifications', sum.certifications, 'certifications'],
      ['Conferences attended', sum.conferences, 'conferences'], ['Organizations', sum.organizations, 'organizations'],
      ['Special projects', sum.projects, 'projects']
    ];
    const catCounts = {};
    emp.trainings.forEach(t => { const k = t.category || 'Uncategorized'; catCounts[k] = (catCounts[k] || 0) + 1; });
    const types = ['All', 'Training', 'Certification', 'Conference', 'Organization', 'Project'];
    body.innerHTML = `
      <div class="stat-grid">
        ${cards.map(([l, v, t]) => `<a class="stat-card link" href="#/employee/${esc(emp.id)}/${t}"><span class="stat-label">${l}</span><span class="stat-value">${v}</span></a>`).join('')}
        <div class="stat-card stat-wide"><span class="stat-label">Most recent training course</span>
          ${sum.latest ? `<span class="stat-title">${esc(sum.latest.title)}</span><span class="muted small">${esc(fmtDate(sum.latest.date))} · ${esc(sum.latest.category)}</span>` : '<span class="muted">No training recorded yet</span>'}
        </div>
      </div>
      <div class="grid-2">
        <section class="card">
          <div class="section-head"><div><h2>Professional development timeline</h2><p class="muted small">Chronological, newest first. Filter by record type.</p></div></div>
          <div class="chips" role="group" aria-label="Filter timeline by category">${types.map(t => `<button type="button" class="chip${ui.timeline === t ? ' on' : ''}" data-tl="${t}" aria-pressed="${ui.timeline === t}">${t === 'All' ? 'All records' : t}</button>`).join('')}</div>
          <div data-timeline></div>
        </section>
        <section class="card">
          <div class="section-head"><div><h2>Training by category</h2><p class="muted small">Completed training records.</p></div></div>
          ${barList(Object.entries(catCounts).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value })), { empty: 'No training records yet.' })}
          <div class="divider"></div>
          <h3 class="h3">Resume at a glance</h3>
          <dl class="mini-dl">
            <div><dt>Education</dt><dd>${plural(emp.resume.education.length, 'entry', 'entries')}</dd></div>
            <div><dt>Previous employment</dt><dd>${plural(emp.resume.employment.length, 'record')}</dd></div>
            <div><dt>Skills listed</dt><dd>${emp.resume.skills.length}</dd></div>
            <div><dt>Resume file</dt><dd>${emp.resume.file ? esc(emp.resume.file.name) : 'None uploaded'}</dd></div>
          </dl>
          <a class="btn btn-ghost btn-sm" href="#/employee/${esc(emp.id)}/resume">Open resume</a>
        </section>
      </div>`;
    const drawTimeline = () => {
      const items = timelineItems(emp).filter(i => ui.timeline === 'All' || i.type === ui.timeline);
      const tl = $('[data-timeline]', body);
      if (!items.length) { tl.innerHTML = `<p class="muted small">No ${ui.timeline === 'All' ? '' : ui.timeline.toLowerCase() + ' '}records yet.</p>`; return; }
      let lastYear = null;
      tl.innerHTML = `<ol class="timeline">${items.map(i => {
        const y = yearOf(i.date) || 'Undated';
        const head = y !== lastYear ? `<li class="tl-year">${esc(y)}</li>` : '';
        lastYear = y;
        return `${head}<li class="tl-item tl-${slug(i.type)}"><span class="tl-dot" aria-hidden="true"></span>
          <div class="tl-body"><div class="tl-top"><span class="tl-type">${esc(i.type)}</span><span class="tl-date">${esc(fmtDate(i.date))}</span></div>
          <div class="tl-title">${esc(i.title)}</div>${i.sub ? `<div class="tl-sub">${esc(i.sub)}</div>` : ''}</div></li>`;
      }).join('')}</ol>`;
    };
    $$('[data-tl]', body).forEach(b => b.addEventListener('click', () => {
      ui.timeline = b.dataset.tl;
      $$('[data-tl]', body).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      drawTimeline();
    }));
    drawTimeline();
  }

  /* ---------- Information ---------- */
  function renderInfoTab(body, emp) {
    const rows = [
      ['Full name', emp.name], ['Employee ID', emp.empId], ['Current position', emp.position], ['Department', emp.department],
      ['Employment status', emp.status], ['Date hired', fmtDate(emp.dateHired)], ['Email address', emp.email],
      ['Contact number', emp.phone], ['Address', emp.address], ['Emergency contact', emp.emergency]
    ];
    body.innerHTML = `<section class="card">
      <div class="section-head"><div><h2>Employee Information</h2><p class="muted small">Personal and employment details.</p></div>
        <button type="button" class="btn btn-primary" data-editinfo>${icon('edit')}<span>Edit Profile</span></button></div>
      <div class="info-layout">
        <div class="info-photo">${avatar(emp, 'xxl')}<button type="button" class="btn btn-ghost btn-sm" data-editinfo>Change picture</button></div>
        <dl class="info-grid">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v && v !== '—' ? esc(v) : '<span class="muted">Not provided</span>'}</dd></div>`).join('')}
          <div class="full"><dt>Other relevant information</dt><dd class="pre">${emp.notes ? esc(emp.notes) : '<span class="muted">None</span>'}</dd></div></dl>
      </div></section>`;
    $$('[data-editinfo]', body).forEach(b => b.addEventListener('click', () => openEmployeeForm(emp)));
  }

  /* ---------- Generic sub-record helpers ---------- */
  function editSubRecord({ list, item, fields, singular, dupCheck, intro, size }) {
    formModal({
      title: (item ? 'Edit ' : 'Add ') + singular, fields, values: item || {}, intro, size,
      submitLabel: item ? 'Save Changes' : 'Add ' + singular,
      onSubmit(d) {
        if (dupCheck) { const msg = dupCheck(d, item); if (msg) return msg; }
        if (item) Object.assign(item, d);
        else list.push({ id: uid('r'), ...d, createdAt: Date.now() });
        saveDB();
        toast(`${singular} ${item ? 'updated' : 'added'}.`);
        route();
      }
    });
  }
  async function deleteSubRecord(list, item, label, singular = 'record') {
    const ok = await confirmDialog({ title: `Delete ${singular}?`, danger: true, confirmLabel: 'Delete', message: `<p>Delete <strong>${esc(label)}</strong>? This cannot be undone.</p>` });
    if (!ok) return;
    const i = list.indexOf(item);
    if (i >= 0) list.splice(i, 1);
    saveDB();
    toast(`${singular[0].toUpperCase() + singular.slice(1)} deleted.`);
    route();
  }
  const dupBy = (list, keyA, keyB, msg) => (d, item) =>
    list.some(x => x !== item && norm(x[keyA]) === norm(d[keyA]) && norm(x[keyB]) === norm(d[keyB])) ? msg : '';

  /* ---------- Record sections: trainings, conferences, certifications, organizations ---------- */
  const SECTIONS = {
    trainings: {
      title: 'Employee Training Records', singular: 'Training Record', titleKey: 'title', dateKey: 'date', catFilter: true,
      intro: 'Courses where this employee is marked Present or Late are added automatically and stay in sync with Training Records.',
      searchKeys: ['title', 'category', 'notes'],
      sortOptions: [['date-desc', 'Newest first'], ['date-asc', 'Oldest first'], ['title-asc', 'Course (A–Z)'], ['title-desc', 'Course (Z–A)']],
      columns: [
        { key: 'title', label: 'Training Course', strong: true },
        { key: 'date', label: 'Date/Year Completed', fmt: 'date' },
        { key: 'category', label: 'Training Category' },
        { key: 'notes', label: 'Notes', cls: 'col-notes' },
        { key: '_src', label: 'Source', render: t => t.courseId ? `<a class="src-link" href="#/course/${esc(t.courseId)}">${statusBadge(t.attendance)} <span class="small">Linked course</span></a>` : badge('Manual entry', 'neutral') }
      ]
    },
    conferences: {
      title: 'Conferences Attended', singular: 'Conference', titleKey: 'title', dateKey: 'date', catFilter: true,
      searchKeys: ['title', 'category', 'notes'],
      sortOptions: [['date-desc', 'Newest first'], ['date-asc', 'Oldest first'], ['title-asc', 'Title (A–Z)'], ['title-desc', 'Title (Z–A)']],
      columns: [
        { key: 'title', label: 'Training Course / Conference Title', strong: true },
        { key: 'date', label: 'Date/Year Completed', fmt: 'date' },
        { key: 'category', label: 'Training Category' }, { key: 'notes', label: 'Notes', cls: 'col-notes' }],
      fields: () => [
        { key: 'title', label: 'Training course / conference title', required: true, full: true },
        { key: 'date', label: 'Date or year completed', type: 'datey', required: true },
        { key: 'category', label: 'Training category', type: 'category', required: true },
        { key: 'notes', label: 'Notes', type: 'textarea', full: true }]
    },
    certifications: {
      title: 'Certifications', singular: 'Certification', titleKey: 'name', dateKey: 'date',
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
      title: 'Organizations', singular: 'Organization', titleKey: 'name', dateKey: 'joined', statusFilter: ORG_STATUSES,
      searchKeys: ['name', 'status', 'notes'],
      sortOptions: [['title-asc', 'Organization (A–Z)'], ['title-desc', 'Organization (Z–A)'], ['date-desc', 'Date joined (newest)'], ['date-asc', 'Date joined (oldest)']],
      columns: [
        { key: 'name', label: 'Organization', strong: true }, { key: 'joined', label: 'Date Joined', fmt: 'date' },
        { key: 'status', label: 'Status', render: o => `<label class="sr-only" for="os_${esc(o.id)}">Membership status for ${esc(o.name)}</label><select class="inline-select st-${slug(o.status)}" id="os_${esc(o.id)}" data-orgstatus="${esc(o.id)}">${optionList(ORG_STATUSES.includes(o.status) ? ORG_STATUSES : [...ORG_STATUSES, o.status], o.status)}</select>` },
        { key: 'notes', label: 'Notes', cls: 'col-notes' }],
      fields: () => [
        { key: 'name', label: 'Organization name', required: true, full: true },
        { key: 'joined', label: 'Date joined', type: 'datey', required: true },
        { key: 'status', label: 'Membership status', type: 'select', options: ORG_STATUSES },
        { key: 'notes', label: 'Notes', type: 'textarea', full: true, placeholder: 'Position held, membership number, committees…' }]
    }
  };
  function cellHTML(col, item) {
    if (col.render) return col.render(item);
    const v = item[col.key];
    if (col.fmt === 'date') return esc(fmtDate(v));
    if (!v) return '<span class="muted">—</span>';
    return col.strong ? `<strong>${esc(v)}</strong>` : esc(v);
  }
  function renderRecordSection(body, emp, key) {
    const def = SECTIONS[key];
    const st = ui.sections[key] || (ui.sections[key] = { q: '', sort: def.sortOptions[0][0], cat: '', status: '' });
    const list = () => emp[key];
    const cats = uniqSorted(list().map(x => x.category));
    if (st.cat && !cats.includes(st.cat)) st.cat = '';
    body.innerHTML = `<section class="card">
      <div class="section-head"><div><h2>${def.title}</h2>${def.intro ? `<p class="muted small">${def.intro}</p>` : ''}</div>
        <div class="section-actions">
          ${key === 'trainings' ? `<button type="button" class="btn btn-ghost btn-sm" data-viewhist>${icon('history')}<span>Attendance history</span></button>` : ''}
          <button type="button" class="btn btn-primary" data-add>${icon('plus')}<span>Add ${def.singular}</span></button></div></div>
      <div class="toolbar">
        ${searchBox('data-q', 'Search ' + def.title.toLowerCase(), st.q)}
        ${def.catFilter ? `<select data-cat aria-label="Filter by training category">${optionList(cats, st.cat, 'All categories')}</select>` : ''}
        ${def.statusFilter ? `<select data-status aria-label="Filter by status">${optionList(def.statusFilter, st.status, 'All statuses')}</select>` : ''}
        <select data-sort aria-label="Sort records">${optionList(def.sortOptions.map(([value, label]) => ({ value, label: 'Sort: ' + label })), st.sort)}</select>
      </div>
      <div data-rows></div></section>`;
    const draw = () => {
      const q = norm(st.q);
      let items = list().filter(x =>
        (!q || def.searchKeys.some(k => norm(x[k]).includes(q))) &&
        (!st.cat || x.category === st.cat) && (!st.status || x.status === st.status));
      const [field, dir] = st.sort.split('-');
      items.sort((a, b) => {
        const r = field === 'date' ? dateKey(a[def.dateKey]).localeCompare(dateKey(b[def.dateKey])) || str(a[def.titleKey]).localeCompare(str(b[def.titleKey]))
          : str(a[def.titleKey]).localeCompare(str(b[def.titleKey]));
        return dir === 'desc' ? -r : r;
      });
      const rows = $('[data-rows]', body);
      if (!list().length) { rows.innerHTML = emptyState(`No ${def.title.toLowerCase()} yet`, `Use “Add ${def.singular}” to create the first one.`); return; }
      if (!items.length) { rows.innerHTML = emptyState('No matching records', 'Try a different search or filter.'); return; }
      rows.innerHTML = `<p class="muted small result-count">${plural(items.length, 'record')}</p><div class="table-wrap"><table class="table table-cards">
        <thead><tr>${def.columns.map(c => `<th>${esc(c.label)}</th>`).join('')}<th class="col-actions"><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>${items.map(it => `<tr>${def.columns.map(c => `<td data-label="${esc(c.label)}" class="${c.cls || ''}">${cellHTML(c, it)}</td>`).join('')}<td class="col-actions">${rowActions(it.id)}</td></tr>`).join('')}</tbody></table></div>`;
    };
    $('[data-q]', body).addEventListener('input', debounce(e => { st.q = e.target.value; draw(); }, 80));
    const catSel = $('[data-cat]', body); if (catSel) catSel.addEventListener('change', e => { st.cat = e.target.value; draw(); });
    const stSel = $('[data-status]', body); if (stSel) stSel.addEventListener('change', e => { st.status = e.target.value; draw(); });
    $('[data-sort]', body).addEventListener('change', e => { st.sort = e.target.value; draw(); });
    const vh = $('[data-viewhist]', body);
    if (vh) vh.addEventListener('click', () => { resetHistoryFilters(); ui.history.empId = emp.id; go('#/history'); });
    const add = item => {
      if (key === 'trainings') return openTrainingRecordForm(emp, item);
      const d = SECTIONS[key];
      editSubRecord({
        list: emp[key], item, fields: d.fields(), singular: d.singular,
        dupCheck: dupBy(emp[key], d.titleKey, d.dateKey, `This ${d.singular.toLowerCase()} is already recorded with the same date.`)
      });
    };
    $('[data-add]', body).addEventListener('click', () => add());
    body.addEventListener('click', ev => {
      const ed = ev.target.closest('[data-edit]');
      if (ed) return add(list().find(x => x.id === ed.dataset.edit));
      const dl = ev.target.closest('[data-del]');
      if (dl) {
        const item = list().find(x => x.id === dl.dataset.del);
        if (key === 'trainings') return deleteTrainingRecord(emp, item);
        return deleteSubRecord(emp[key], item, item[def.titleKey], def.singular.toLowerCase());
      }
    });
    body.addEventListener('change', ev => {
      const sel = ev.target.closest('[data-orgstatus]');
      if (!sel) return;
      const o = emp.organizations.find(x => x.id === sel.dataset.orgstatus);
      if (!o) return;
      o.status = sel.value;
      sel.className = `inline-select st-${slug(o.status)}`;
      saveDB();
      toast(`Membership status for ${o.name} set to ${o.status}.`);
    });
    draw();
  }

  /* ---------- Training records (with course linking) ---------- */
  function openTrainingRecordForm(emp, rec) {
    const courses = [...db.courses].sort(byDateDesc('date'));
    const fields = [
      { key: 'courseId', label: 'Link to a training course', type: 'select', full: true,
        options: [{ value: '', label: '— Not linked (external or earlier training) —' }, ...courses.map(c => ({ value: c.id, label: `${c.title} · ${fmtDate(c.date)}` }))],
        help: 'Linking records this employee’s attendance in that course. The course and this record then stay in sync.' },
      { key: 'attendance', label: 'Attendance status', type: 'select', options: ATTENDED, showIf: d => !!d.courseId },
      { key: 'title', label: 'Training course title', required: true, full: true },
      { key: 'date', label: 'Date or year completed', type: 'datey', required: true },
      { key: 'category', label: 'Training category', type: 'category', required: true },
      { key: 'notes', label: 'Notes or additional information', type: 'textarea', full: true }
    ];
    formModal({
      title: rec ? 'Edit Training Record' : 'Add Training Record', fields, size: 'lg',
      values: rec ? { ...rec, attendance: rec.attendance || 'Present' } : { attendance: 'Present' },
      submitLabel: rec ? 'Save Changes' : 'Add Training Record',
      onReady(form) {
        form.elements.courseId.addEventListener('change', () => {
          const c = courseById(form.elements.courseId.value);
          if (!c) return;
          form.elements.title.value = c.title;
          form.elements.date.value = c.date;
          const cs = form.elements.category;
          if (![...cs.options].some(o => o.value === c.category)) cs.insertAdjacentHTML('afterbegin', `<option value="${esc(c.category)}">${esc(c.category)}</option>`);
          cs.value = c.category;
          cs.dispatchEvent(new Event('change', { bubbles: true }));
        });
      },
      async onSubmit(d) {
        const prevCourse = rec ? rec.courseId : null;
        if (d.courseId) {
          const c = courseById(d.courseId);
          if (!c) return 'That training course no longer exists.';
          const changed = c.title !== d.title || c.date !== d.date || c.category !== d.category;
          if (changed) {
            const others = Math.max(0, courseStats(c).attended - (c.registered.includes(emp.id) && ATTENDED.includes((db.attendance[c.id] || {})[emp.id]) ? 1 : 0));
            const ok = await confirmDialog({
              title: 'Update the linked course?', confirmLabel: 'Update course',
              message: `<p>The title, date, or category you entered differs from the course <strong>${esc(c.title)}</strong>.</p>
                <p>Saving will update the course in Training Records${others ? ` and the matching record of ${plural(others, 'other attendee')}` : ''}, so every copy stays consistent.</p>`
            });
            if (!ok) return false;
            if (!validDateOrYear(d.date)) return { key: 'date', msg: 'Enter a valid date.' };
            Object.assign(c, { title: d.title, date: d.date, category: d.category });
          }
          if (prevCourse && prevCourse !== d.courseId) setAttendance(prevCourse, emp.id, '');
          if (rec && !prevCourse) emp.trainings = emp.trainings.filter(t => t !== rec);
          const existed = emp.trainings.some(t => t.courseId === c.id);
          setAttendance(c.id, emp.id, d.attendance || 'Present');
          syncCourse(c.id);
          const linked = emp.trainings.find(t => t.courseId === c.id);
          if (linked) linked.notes = d.notes;
          saveDB();
          toast(!rec && existed ? 'This course was already in the employee’s records, so the existing record was updated.' : 'Training record saved and synced with the course attendance.');
        } else {
          if (emp.trainings.some(t => t !== rec && norm(t.title) === norm(d.title) && t.date === d.date))
            return { key: 'title', msg: 'A training record with this title and date already exists for this employee.' };
          if (prevCourse) setAttendance(prevCourse, emp.id, '');
          if (rec && !prevCourse) Object.assign(rec, { title: d.title, date: d.date, category: d.category, notes: d.notes });
          else emp.trainings.push({ id: uid('tr'), courseId: null, title: d.title, date: d.date, category: d.category, notes: d.notes, createdAt: Date.now() });
          saveDB();
          toast(prevCourse ? 'Record unlinked from the course and saved as a manual entry.' : `Training record ${rec ? 'updated' : 'added'}.`);
        }
        route();
      }
    });
  }
  async function deleteTrainingRecord(emp, rec) {
    if (!rec) return;
    const c = rec.courseId ? courseById(rec.courseId) : null;
    const ok = await confirmDialog({
      title: 'Delete training record?', danger: true, confirmLabel: 'Delete record',
      message: c ? `<p><strong>${esc(rec.title)}</strong> comes from the attendance list of a training course.</p><p>Deleting it will clear ${esc(emp.name)}’s attendance mark for that course so the two records stay consistent.</p>`
        : `<p>Delete <strong>${esc(rec.title)}</strong> (${esc(fmtDate(rec.date))})? This cannot be undone.</p>`
    });
    if (!ok) return;
    if (c) setAttendance(c.id, emp.id, '');
    emp.trainings = emp.trainings.filter(t => t !== rec);
    saveDB();
    toast('Training record deleted.');
    route();
  }

  /* ---------- Resume ---------- */
  function renderResumeTab(body, emp) {
    const r = emp.resume;
    const skillsBy = t => r.skills.filter(s => (s.type || 'Other Competency') === t);
    body.innerHTML = `
      <section class="card">
        <div class="section-head"><div><h2>Professional Summary</h2><p class="muted small">Summary, career objectives, and relevant background.</p></div>
          <button type="button" class="btn btn-secondary" data-act="summary">${icon('edit')}<span>Edit summary</span></button></div>
        <div class="resume-summary">
          <div><h3 class="h3">Professional summary</h3><p class="pre">${r.summary ? esc(r.summary) : '<span class="muted">Not provided yet.</span>'}</p></div>
          <div><h3 class="h3">Career objectives</h3><p class="pre">${r.objective ? esc(r.objective) : '<span class="muted">Not provided.</span>'}</p></div>
          <div><h3 class="h3">Relevant professional background</h3><p class="pre">${r.background ? esc(r.background) : '<span class="muted">Not provided.</span>'}</p></div>
        </div>
      </section>

      <section class="card">
        <div class="section-head"><div><h2>Resume file</h2><p class="muted small">Upload an existing resume (PDF, DOC, DOCX, RTF or TXT, up to 2 MB). Stored in this browser.</p></div>
          <label class="btn btn-secondary file-btn">${icon('upload')}<span>${r.file ? 'Replace file' : 'Upload resume'}</span><input type="file" accept=".pdf,.doc,.docx,.rtf,.txt" data-resume-file class="visually-hidden-input"></label></div>
        ${r.file ? `<div class="file-row">${icon('file', 'file-ico')}<div class="file-info"><strong>${esc(r.file.name)}</strong><span class="muted small">${fmtBytes(r.file.size || 0)}${r.file.uploadedAt ? ' · uploaded ' + esc(new Date(r.file.uploadedAt).toLocaleDateString()) : ''}</span></div>
          <div class="row-actions">${/\.pdf$/i.test(r.file.name) ? `<button type="button" class="btn btn-ghost btn-sm" data-act="viewfile">${icon('eye')}<span>Open</span></button>` : ''}
          <button type="button" class="btn btn-ghost btn-sm" data-act="dlfile">${icon('download')}<span>Download</span></button>
          <button type="button" class="btn btn-ghost btn-sm danger" data-act="rmfile">${icon('trash')}<span>Remove</span></button></div></div>`
        : '<p class="muted small">No resume file uploaded.</p>'}
      </section>

      <section class="card">
        <div class="section-head"><div><h2>Educational Background</h2></div>
          <button type="button" class="btn btn-primary btn-sm" data-act="add-edu">${icon('plus')}<span>Add education</span></button></div>
        ${r.education.length ? `<div class="table-wrap"><table class="table table-cards"><thead><tr><th>School / Institution</th><th>Degree / Qualification</th><th>Field of Study</th><th>Year Completed</th><th class="col-actions"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${[...r.education].sort(byDateDesc('year')).map(x => `<tr><td data-label="School"><strong>${esc(x.school)}</strong></td><td data-label="Degree">${esc(x.degree)}</td><td data-label="Field of study">${esc(x.field) || '—'}</td><td data-label="Year completed">${esc(x.year) || '—'}</td>
            <td class="col-actions">${rowActions('edu:' + x.id)}</td></tr>`).join('')}</tbody></table></div>`
        : '<p class="muted small">No education entries yet.</p>'}
      </section>

      <section class="card">
        <div class="section-head"><div><h2>Previous Employment Record</h2></div>
          <button type="button" class="btn btn-primary btn-sm" data-act="add-job">${icon('plus')}<span>Add employment</span></button></div>
        ${r.employment.length ? `<div class="job-list">${r.employment.map(x => `<article class="job">
            <div class="job-head"><div><h3>${esc(x.position)}</h3><p class="muted">${esc(x.company)}${x.period ? ' · ' + esc(x.period) : ''}</p></div>${rowActions('job:' + x.id)}</div>
            ${x.responsibilities ? `<h4 class="h4">Job responsibilities</h4><p class="pre">${esc(x.responsibilities)}</p>` : ''}
            ${x.experience ? `<h4 class="h4">Relevant work experience</h4><p class="pre">${esc(x.experience)}</p>` : ''}</article>`).join('')}</div>`
        : '<p class="muted small">No previous employment recorded.</p>'}
      </section>

      <section class="card">
        <div class="section-head"><div><h2>Relevant Skills</h2><p class="muted small">Select a skill to edit it.</p></div>
          <button type="button" class="btn btn-primary btn-sm" data-act="add-skill">${icon('plus')}<span>Add skill</span></button></div>
        <div class="skill-groups">${SKILL_TYPES.map(t => `<div class="skill-group"><h3 class="h3">${t === 'Other Competency' ? 'Other competencies' : t + ' skills'}</h3>
          <div class="skill-chips">${skillsBy(t).map(s => `<span class="skill-chip"><button type="button" class="skill-name" data-edit="skill:${esc(s.id)}" title="Edit skill">${esc(s.name)}${s.level ? `<span class="skill-level">${esc(s.level)}</span>` : ''}</button><button type="button" class="skill-x" data-del="skill:${esc(s.id)}" aria-label="Remove ${esc(s.name)}">${icon('x')}</button></span>`).join('') || '<span class="muted small">None listed</span>'}</div></div>`).join('')}</div>
      </section>`;

    const eduFields = [
      { key: 'school', label: 'School or institution', required: true, full: true },
      { key: 'degree', label: 'Degree or qualification', required: true },
      { key: 'field', label: 'Field of study' },
      { key: 'year', label: 'Year completed', type: 'datey', placeholder: 'YYYY' }];
    const jobFields = [
      { key: 'company', label: 'Previous company or organization', required: true },
      { key: 'position', label: 'Previous position', required: true },
      { key: 'period', label: 'Employment period', placeholder: 'e.g. 2016 – 2019', full: true },
      { key: 'responsibilities', label: 'Job responsibilities', type: 'textarea', full: true },
      { key: 'experience', label: 'Relevant work experience', type: 'textarea', full: true }];
    const skillFields = [
      { key: 'type', label: 'Skill type', type: 'select', options: SKILL_TYPES },
      { key: 'level', label: 'Proficiency (optional)', type: 'select', options: ['Beginner', 'Intermediate', 'Advanced', 'Expert'], blank: 'Not specified' },
      { key: 'name', label: 'Skill', required: true, full: true }];
    const sub = (kind, id) => {
      if (kind === 'edu') return { list: r.education, fields: eduFields, singular: 'Education', label: x => x.school };
      if (kind === 'job') return { list: r.employment, fields: jobFields, singular: 'Employment Record', label: x => `${x.position} at ${x.company}` };
      return { list: r.skills, fields: skillFields, singular: 'Skill', label: x => x.name };
    };
    body.addEventListener('click', async ev => {
      const act = ev.target.closest('[data-act]');
      if (act) {
        const a = act.dataset.act;
        if (a === 'summary') {
          return formModal({
            title: 'Edit Professional Summary', size: 'lg', values: r, fields: [
              { key: 'summary', label: 'Professional summary', type: 'textarea', rows: 4, full: true },
              { key: 'objective', label: 'Career objectives (optional)', type: 'textarea', full: true },
              { key: 'background', label: 'Relevant professional background', type: 'textarea', rows: 4, full: true }],
            onSubmit(d) { Object.assign(r, d); saveDB(); toast('Professional summary saved.'); route(); }
          });
        }
        if (a === 'add-edu') return editSubRecord({ ...sub('edu'), dupCheck: dupBy(r.education, 'school', 'degree', 'This education entry already exists.') });
        if (a === 'add-job') return editSubRecord({ ...sub('job'), size: 'lg' });
        if (a === 'add-skill') return editSubRecord({ ...sub('skill'), dupCheck: (d, it) => r.skills.some(s => s !== it && norm(s.name) === norm(d.name)) ? 'This skill is already listed.' : '' });
        if (a === 'dlfile' || a === 'viewfile') {
          try {
            const blob = await (await fetch(r.file.data)).blob();
            if (a === 'dlfile') return downloadFile(r.file.name, blob);
            const url = URL.createObjectURL(blob);
            window.open(url, '_blank', 'noopener');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          } catch (e) { toast('The stored file could not be opened.', 'error'); }
          return;
        }
        if (a === 'rmfile') {
          if (await confirmDialog({ title: 'Remove resume file?', danger: true, confirmLabel: 'Remove', message: `<p>Remove <strong>${esc(r.file.name)}</strong> from this profile?</p>` })) {
            r.file = null; saveDB(); toast('Resume file removed.'); route();
          }
          return;
        }
      }
      const ed = ev.target.closest('[data-edit]');
      const dl = ev.target.closest('[data-del]');
      const ref = (ed || dl);
      if (!ref) return;
      const [kind, id] = (ed ? ed.dataset.edit : dl.dataset.del).split(':');
      const s = sub(kind);
      const item = s.list.find(x => x.id === id);
      if (!item) return;
      if (ed) editSubRecord({ ...s, item, size: kind === 'job' ? 'lg' : '' });
      else deleteSubRecord(s.list, item, s.label(item), s.singular.toLowerCase());
    });
    const fileInput = $('[data-resume-file]', body);
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      if (!file) return;
      if (!/\.(pdf|docx?|rtf|txt)$/i.test(file.name)) return toast('Please choose a PDF, DOC, DOCX, RTF, or TXT file.', 'error');
      if (file.size > 2 * 1024 * 1024) return toast('That file is larger than 2 MB, which is too large for browser storage in this prototype.', 'error', 5000);
      const fr = new FileReader();
      fr.onload = () => {
        const prev = r.file;
        r.file = { name: file.name, size: file.size, type: file.type, data: fr.result, uploadedAt: Date.now() };
        if (!saveDB()) { r.file = prev; return; }
        toast('Resume file uploaded.');
        route();
      };
      fr.onerror = () => toast('The file could not be read.', 'error');
      fr.readAsDataURL(file);
    });
  }

  /* ---------- Special projects ---------- */
  function renderProjectsTab(body, emp) {
    const st = ui.sections.projects || (ui.sections.projects = { q: '', status: '', cat: '' });
    const cats = uniqSorted([...PROJECT_CATEGORIES, ...emp.projects.map(p => p.category)]);
    body.innerHTML = `<section class="card">
      <div class="section-head"><div><h2>Special Projects</h2><p class="muted small">Passion projects, internal initiatives, process improvements, research, and innovation work.</p></div>
        <button type="button" class="btn btn-primary" data-add>${icon('plus')}<span>Add Project</span></button></div>
      <div class="toolbar">${searchBox('data-q', 'Search projects', st.q)}
        <select data-cat aria-label="Filter by project category">${optionList(cats, st.cat, 'All categories')}</select>
        <select data-status aria-label="Filter by project status">${optionList(PROJECT_STATUSES, st.status, 'All statuses')}</select></div>
      <div data-rows></div></section>`;
    const fields = [
      { key: 'title', label: 'Project title', required: true, full: true },
      { key: 'category', label: 'Project category', required: true, suggestions: cats },
      { key: 'role', label: 'Employee’s role', required: true, placeholder: 'e.g. Project Lead' },
      { key: 'start', label: 'Date started', type: 'date' },
      { key: 'end', label: 'Date completed', type: 'date', validate: (v, d) => v && d.start && v < d.start ? 'Date completed cannot be earlier than the date started.' : '' },
      { key: 'status', label: 'Project status', type: 'select', options: PROJECT_STATUSES },
      { key: 'description', label: 'Project description', type: 'textarea', full: true },
      { key: 'contributions', label: 'Contributions and achievements', type: 'textarea', full: true },
      { key: 'notes', label: 'Notes', type: 'textarea', full: true, rows: 2 }];
    const draw = () => {
      const q = norm(st.q);
      const items = emp.projects.filter(p =>
        (!q || ['title', 'description', 'category', 'role', 'contributions', 'notes'].some(k => norm(p[k]).includes(q))) &&
        (!st.status || p.status === st.status) && (!st.cat || p.category === st.cat)).sort(byDateDesc('start'));
      const out = $('[data-rows]', body);
      if (!emp.projects.length) { out.innerHTML = emptyState('No special projects yet', 'Document initiatives and notable projects with “Add Project”.'); return; }
      if (!items.length) { out.innerHTML = emptyState('No matching projects'); return; }
      out.innerHTML = `<div class="project-grid">${items.map(p => `<article class="project">
        <div class="project-head"><div><span class="tag">${esc(p.category || 'Uncategorized')}</span><h3>${esc(p.title)}</h3></div>${statusBadge(p.status || 'Planned')}</div>
        <p class="project-meta">${icon('user')}<span>${esc(p.role) || '—'}</span>${icon('calendar')}<span>${esc(fmtDate(p.start))} – ${p.end ? esc(fmtDate(p.end)) : (p.status === 'Completed' ? '—' : 'present')}</span></p>
        ${p.description ? `<p class="pre">${esc(p.description)}</p>` : ''}
        ${p.contributions ? `<h4 class="h4">Contributions and achievements</h4><p class="pre">${esc(p.contributions)}</p>` : ''}
        ${p.notes ? `<h4 class="h4">Notes</h4><p class="pre muted">${esc(p.notes)}</p>` : ''}
        <div class="project-foot">${rowActions(p.id)}</div></article>`).join('')}</div>`;
    };
    $('[data-q]', body).addEventListener('input', debounce(e => { st.q = e.target.value; draw(); }, 80));
    $('[data-status]', body).addEventListener('change', e => { st.status = e.target.value; draw(); });
    $('[data-cat]', body).addEventListener('change', e => { st.cat = e.target.value; draw(); });
    const open = item => editSubRecord({ list: emp.projects, item, fields, singular: 'Project', size: 'lg', dupCheck: (d, it) => emp.projects.some(p => p !== it && norm(p.title) === norm(d.title)) ? 'A project with this title already exists.' : '' });
    $('[data-add]', body).addEventListener('click', () => open());
    body.addEventListener('click', ev => {
      const ed = ev.target.closest('[data-edit]');
      if (ed) return open(emp.projects.find(p => p.id === ed.dataset.edit));
      const dl = ev.target.closest('[data-del]');
      if (dl) { const p = emp.projects.find(x => x.id === dl.dataset.del); deleteSubRecord(emp.projects, p, p.title, 'project'); }
    });
    draw();
  }

  /* ---------- Others ---------- */
  function renderOthersTab(body, emp) {
    const fields = [
      { key: 'category', label: 'Category', type: 'select', options: OTHER_CATEGORIES },
      { key: 'title', label: 'Entry', required: true, placeholder: 'e.g. Marathon running' },
      { key: 'date', label: 'Date or year (optional)', type: 'datey' },
      { key: 'details', label: 'Details', type: 'textarea', full: true }];
    const groups = OTHER_CATEGORIES.map(cat => ({ cat, items: emp.others.filter(o => (o.category || 'Other') === cat) }));
    body.innerHTML = `<section class="card">
      <div class="section-head"><div><h2>Others</h2><p class="muted small">Hobbies, personal interests, relevant skills, personal development activities, and other professional information.</p></div>
        <button type="button" class="btn btn-primary" data-add>${icon('plus')}<span>Add Entry</span></button></div>
      <div class="others-grid">${groups.map(g => `<div class="others-group">
        <div class="others-head"><h3 class="h3">${esc(g.cat === 'Hobby' ? 'Hobbies' : g.cat === 'Other' ? 'Other information' : g.cat + (g.cat.endsWith('s') ? '' : 's'))}</h3>
          <button type="button" class="icon-btn" data-addcat="${esc(g.cat)}" title="Add to ${esc(g.cat)}" aria-label="Add to ${esc(g.cat)}">${icon('plus')}</button></div>
        ${g.items.length ? `<ul class="others-list">${g.items.map(o => `<li><div><strong>${esc(o.title)}</strong>${o.date ? `<span class="muted small"> · ${esc(fmtDate(o.date))}</span>` : ''}${o.details ? `<p class="small pre">${esc(o.details)}</p>` : ''}</div>${rowActions(o.id)}</li>`).join('')}</ul>`
        : '<p class="muted small">Nothing added yet.</p>'}</div>`).join('')}</div></section>`;
    const open = (item, cat) => editSubRecord({ list: emp.others, item: item, fields: item ? fields : fields.map(f => f.key === 'category' ? { ...f, default: cat || 'Hobby' } : f), singular: 'Entry', dupCheck: (d, it) => emp.others.some(o => o !== it && o.category === d.category && norm(o.title) === norm(d.title)) ? 'This entry already exists in that category.' : '' });
    $('[data-add]', body).addEventListener('click', () => open());
    body.addEventListener('click', ev => {
      const ac = ev.target.closest('[data-addcat]');
      if (ac) return open(null, ac.dataset.addcat);
      const ed = ev.target.closest('[data-edit]');
      if (ed) return open(emp.others.find(o => o.id === ed.dataset.edit));
      const dl = ev.target.closest('[data-del]');
      if (dl) { const o = emp.others.find(x => x.id === dl.dataset.del); deleteSubRecord(emp.others, o, o.title, 'entry'); }
    });
  }

  /* ================================================================
   * TRAINING RECORDS — course directory
   * ================================================================ */
  function renderTraining() {
    const s = ui.training;
    const all = db.courses;
    const years = uniqSorted(all.map(c => yearOf(c.date))).reverse();
    const cats = uniqSorted([...db.categories, ...all.map(c => c.category)]);
    const totals = all.reduce((a, c) => { const st = courseStats(c); a.marked += st.marked; a.attended += st.attended; a.registered += st.registered; return a; }, { marked: 0, attended: 0, registered: 0 });
    view().innerHTML =
      pageHeader('Training Records', 'Manage training courses, registrations, and attendance. Attendance automatically updates each employee’s training history.',
        `<button type="button" class="btn btn-ghost" id="catBtn">${icon('tag')}<span>Categories</span></button>
         <button type="button" class="btn btn-secondary" id="exportBtn">${icon('download')}<span>Export Records</span></button>
         <button type="button" class="btn btn-primary" id="addCourseBtn">${icon('plus')}<span>Add Training Course</span></button>`) +
      `<div class="stat-grid stat-grid-4">
        <div class="stat-card"><span class="stat-label">Training courses</span><span class="stat-value">${all.length}</span></div>
        <div class="stat-card"><span class="stat-label">Upcoming</span><span class="stat-value">${all.filter(c => c.status === 'Upcoming').length}</span></div>
        <div class="stat-card"><span class="stat-label">Completed</span><span class="stat-value">${all.filter(c => c.status === 'Completed').length}</span></div>
        <div class="stat-card"><span class="stat-label">Overall attendance rate</span><span class="stat-value">${pct(totals.attended, totals.registered)}%</span><span class="muted small">${totals.attended} attended of ${totals.registered} registrations</span></div>
      </div>
      <section class="card">
        <div class="toolbar toolbar-wrap">
          ${searchBox('id="cSearch"', 'Search courses, providers, venues', s.q)}
          <select id="cCat" aria-label="Filter by category">${optionList(cats, s.cat, 'All categories')}</select>
          <select id="cStatus" aria-label="Filter by status">${optionList(COURSE_STATUSES, s.status, 'All statuses')}</select>
          <select id="cYear" aria-label="Filter by year">${optionList(years, s.year, 'All years')}</select>
          <label class="inline-label">From <input type="date" id="cFrom" value="${esc(s.from)}"></label>
          <label class="inline-label">To <input type="date" id="cTo" value="${esc(s.to)}"></label>
          <select id="cSort" aria-label="Sort courses">${optionList([
            { value: 'date-desc', label: 'Sort: Date (newest)' }, { value: 'date-asc', label: 'Sort: Date (oldest)' },
            { value: 'title', label: 'Sort: Title (A–Z)' }, { value: 'rate', label: 'Sort: Attendance rate' }], s.sort)}</select>
          <button type="button" class="link-btn" id="cClear">Clear filters</button>
        </div>
        <div id="courseRows"></div>
      </section>`;
    const draw = () => {
      const q = norm(s.q);
      const list = all.filter(c =>
        (!q || ['title', 'description', 'provider', 'venue', 'category', 'notes'].some(k => norm(c[k]).includes(q))) &&
        (!s.cat || c.category === s.cat) && (!s.status || c.status === s.status) && (!s.year || yearOf(c.date) === s.year) &&
        (!s.from || (c.date && c.date >= s.from)) && (!s.to || (c.date && c.date <= s.to)));
      const sorters = {
        'date-desc': byDateDesc('date'), 'date-asc': (a, b) => dateKey(a.date).localeCompare(dateKey(b.date)),
        title: byText('title'), rate: (a, b) => courseStats(b).rate - courseStats(a).rate
      };
      list.sort(sorters[s.sort] || sorters['date-desc']);
      const out = $('#courseRows');
      if (!all.length) { out.innerHTML = emptyState('No training courses yet', 'Add a training course to start tracking attendance.'); return; }
      if (!list.length) { out.innerHTML = emptyState('No matching training courses', 'Try a different search, category, status, or date range.'); return; }
      out.innerHTML = `<p class="muted small result-count">${plural(list.length, 'course')}</p><div class="table-wrap"><table class="table table-cards course-table">
        <thead><tr><th>Training Course</th><th>Category</th><th>Date &amp; Time</th><th>Venue</th><th>Status</th><th class="num">Registered</th><th class="num">Attended</th><th>Attendance</th><th class="col-actions"><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>${list.map(c => {
          const st = courseStats(c);
          return `<tr data-open="${esc(c.id)}" class="row-click">
            <td data-label="Training Course"><a class="strong-link" href="#/course/${esc(c.id)}">${esc(c.title)}</a> ${sampleTag(c.isSample)}<div class="muted small">${esc(c.provider) || 'No provider listed'}</div></td>
            <td data-label="Category">${esc(c.category)}</td>
            <td data-label="Date &amp; Time">${esc(fmtDate(c.date))}<div class="muted small">${esc(timeRange(c))}</div></td>
            <td data-label="Venue">${esc(c.venue) || '—'}</td>
            <td data-label="Status">${statusBadge(c.status)}</td>
            <td data-label="Registered" class="num">${st.registered}</td>
            <td data-label="Attended" class="num">${st.attended}</td>
            <td data-label="Attendance"><div class="mini-progress" title="${st.rate}% attended"><div style="width:${st.rate}%"></div></div><span class="small">${st.marked ? st.rate + '%' : '<span class="muted">Not taken</span>'}</span></td>
            <td class="col-actions"><div class="row-actions"><a class="icon-btn" href="#/course/${esc(c.id)}" title="View details &amp; attendance" aria-label="View ${esc(c.title)}">${icon('eye')}</a>${rowActions(c.id).replace('<div class="row-actions">', '').replace(/<\/div>$/, '')}</div></td>
          </tr>`;
        }).join('')}</tbody></table></div>`;
    };
    $('#cSearch').addEventListener('input', debounce(e => { s.q = e.target.value; draw(); }, 80));
    [['#cCat', 'cat'], ['#cStatus', 'status'], ['#cYear', 'year'], ['#cFrom', 'from'], ['#cTo', 'to'], ['#cSort', 'sort']].forEach(([sel, k]) =>
      $(sel).addEventListener('change', e => { s[k] = e.target.value; draw(); }));
    $('#cClear').addEventListener('click', () => { Object.assign(s, { q: '', cat: '', status: '', year: '', from: '', to: '' }); renderTraining(); });
    $('#addCourseBtn').addEventListener('click', () => openCourseForm());
    $('#exportBtn').addEventListener('click', () => openExportModal());
    $('#catBtn').addEventListener('click', openCategoriesModal);
    $('#courseRows').addEventListener('click', ev => {
      const ed = ev.target.closest('[data-edit]'); if (ed) return openCourseForm(courseById(ed.dataset.edit));
      const dl = ev.target.closest('[data-del]'); if (dl) return deleteCourse(courseById(dl.dataset.del));
      if (ev.target.closest('a')) return;
      const r = ev.target.closest('[data-open]'); if (r) go('#/course/' + r.dataset.open);
    });
    draw();
  }

  function openCourseForm(c) {
    const isNew = !c;
    const fields = [
      { key: 'title', label: 'Training course title', required: true, full: true },
      { key: 'category', label: 'Training category', type: 'category', required: true },
      { key: 'status', label: 'Training status', type: 'select', options: COURSE_STATUSES },
      { key: 'description', label: 'Description', type: 'textarea', full: true },
      { key: 'provider', label: 'Training provider or organizer', suggestions: uniqSorted(db.courses.map(x => x.provider)) },
      { key: 'venue', label: 'Venue or location', suggestions: uniqSorted(db.courses.map(x => x.venue)) },
      { key: 'date', label: 'Training date', type: 'date', required: true },
      { key: 'start', label: 'Start time', type: 'time' },
      { key: 'end', label: 'End time', type: 'time', validate: (v, d) => v && d.start && v <= d.start ? 'End time must be later than the start time.' : '' },
      { key: 'notes', label: 'Additional notes', type: 'textarea', full: true, help: 'Notes are copied to the training records of employees who attend.' }];
    formModal({
      title: isNew ? 'Add Training Course' : 'Edit Training Course', fields, size: 'lg',
      values: c || { status: 'Upcoming', category: 'Technical Training' },
      submitLabel: isNew ? 'Add Training Course' : 'Save Changes',
      onReady(form) {
        if (!isNew) return;
        form.elements.date.addEventListener('change', () => { form.elements.status.value = suggestStatus(form.elements.date.value); });
      },
      onSubmit(d) {
        const dup = db.courses.find(x => x !== c && norm(x.title) === norm(d.title) && x.date === d.date);
        if (dup) return { key: 'title', msg: 'A training course with this title is already scheduled on that date.' };
        if (isNew) {
          const nc = normCourse({ ...d, id: uid('crs'), registered: [], createdAt: Date.now() });
          db.courses.push(nc);
          db.attendance[nc.id] = {};
          saveDB();
          toast('Training course added. Next, choose the registered employees.');
          go('#/course/' + nc.id);
          setTimeout(() => openRegistrantsModal(nc), 120);
        } else {
          Object.assign(c, d);
          syncCourse(c.id);
          saveDB();
          toast('Training course updated. Linked employee training records were refreshed.');
          route();
        }
      }
    });
  }
  async function deleteCourse(c) {
    if (!c) return;
    const st = courseStats(c);
    const ok = await confirmDialog({
      title: 'Delete training course?', danger: true, confirmLabel: 'Delete course',
      message: `<p>Delete <strong>${esc(c.title)}</strong> (${esc(fmtDate(c.date))}) and its attendance list of ${plural(st.registered, 'employee')}?</p>
        ${st.attended ? `<p>The ${plural(st.attended, 'training record')} created from this course will be kept in employee profiles as manual entries, so completed training history is not lost.</p>` : ''}`
    });
    if (!ok) return;
    db.courses = db.courses.filter(x => x !== c);
    delete db.attendance[c.id];
    delete ui.drafts[c.id];
    db.employees.forEach(e => e.trainings.forEach(t => { if (t.courseId === c.id) { t.courseId = null; delete t.attendance; } }));
    if (ui.history.courseId === c.id) ui.history.courseId = '';
    saveDB();
    toast('Training course deleted.');
    if (location.hash.startsWith('#/course/')) go('#/training'); else route();
  }

  function openCategoriesModal() {
    const usage = cat => db.courses.filter(c => c.category === cat).length +
      db.employees.reduce((n, e) => n + e.trainings.filter(t => t.category === cat && !t.courseId).length + e.conferences.filter(x => x.category === cat).length, 0);
    const m = openModal({
      title: 'Training Categories', size: 'md',
      body: `<p class="muted">Categories are shared by training courses, training records, and conference records.</p>
        <div class="cat-add"><input type="text" data-newcat placeholder="New category name" aria-label="New category name"><button type="button" class="btn btn-primary" data-addcat>${icon('plus')}<span>Add</span></button></div>
        <ul class="cat-list" data-list></ul>`,
      footer: '<button type="button" class="btn btn-primary" data-close>Done</button>'
    });
    const list = $('[data-list]', m.el);
    const draw = () => {
      list.innerHTML = db.categories.map((c, i) => `<li><span>${esc(c)}</span><span class="muted small">${plural(usage(c), 'use')}</span>
        <div class="row-actions"><button type="button" class="icon-btn" data-ren="${i}" title="Rename" aria-label="Rename ${esc(c)}">${icon('edit')}</button>
        <button type="button" class="icon-btn danger" data-rm="${i}" title="Delete" aria-label="Delete ${esc(c)}">${icon('trash')}</button></div></li>`).join('');
    };
    const input = $('[data-newcat]', m.el);
    const addCat = () => {
      const v = input.value.trim();
      if (!v) return input.focus();
      if (db.categories.some(c => norm(c) === norm(v))) return toast('That category already exists.', 'warn');
      db.categories.push(v); saveDB(); input.value = ''; draw(); toast(`Category “${v}” added.`);
    };
    $('[data-addcat]', m.el).addEventListener('click', addCat);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addCat(); } });
    const replaceCategory = (from, to) => {
      db.courses.forEach(c => { if (c.category === from) c.category = to; });
      db.employees.forEach(e => { e.trainings.forEach(t => { if (t.category === from) t.category = to; }); e.conferences.forEach(x => { if (x.category === from) x.category = to; }); });
      syncAll();
    };
    list.addEventListener('click', async ev => {
      const ren = ev.target.closest('[data-ren]');
      if (ren) {
        const old = db.categories[+ren.dataset.ren];
        return formModal({
          title: 'Rename Category', size: 'sm', values: { name: old }, fields: [{ key: 'name', label: 'Category name', required: true, full: true }],
          onSubmit(d) {
            if (d.name !== old && db.categories.some(c => norm(c) === norm(d.name) && c !== old)) return 'Another category already uses that name.';
            db.categories[db.categories.indexOf(old)] = d.name;
            replaceCategory(old, d.name);
            saveDB(); draw(); toast('Category renamed everywhere it is used.');
            if (!location.hash.startsWith('#/employee')) route();
          }
        });
      }
      const rm = ev.target.closest('[data-rm]');
      if (rm) {
        const cat = db.categories[+rm.dataset.rm];
        const n = usage(cat);
        if (cat === 'Other' && n) return toast('“Other” is the fallback category and is in use, so it cannot be deleted.', 'warn');
        const ok = await confirmDialog({ title: 'Delete category?', danger: true, confirmLabel: 'Delete category',
          message: `<p>Delete the category <strong>${esc(cat)}</strong>?</p>${n ? `<p>${plural(n, 'course or record uses', 'courses and records use')} it; they will be moved to “Other”.</p>` : ''}` });
        if (!ok) return;
        db.categories = db.categories.filter(c => c !== cat);
        if (n) { ensureCategory('Other'); replaceCategory(cat, 'Other'); }
        saveDB(); draw(); toast('Category deleted.');
        route();
      }
    });
    draw();
  }

  /* ================================================================
   * COURSE DETAIL — attendance checking
   * ================================================================ */
  function getDraft(c) {
    return ui.drafts[c.id] || (ui.drafts[c.id] = { map: { ...(db.attendance[c.id] || {}) } });
  }
  function draftChanges(c) {
    const d = ui.drafts[c.id];
    if (!d) return [];
    const saved = db.attendance[c.id] || {};
    return c.registered.filter(id => (d.map[id] || '') !== (saved[id] || '')).map(id => ({ id, from: saved[id] || '', to: d.map[id] || '' }));
  }
  function renderCourse(id) {
    const c = courseById(id);
    if (!c) {
      view().innerHTML = `<a href="#/training" class="back-link">${icon('back')} Training Records</a>` +
        emptyState('Training course not found', 'It may have been deleted.', '<a class="btn btn-primary" href="#/training">Back to Training Records</a>');
      return;
    }
    const draft = getDraft(c);
    const af = ui.attFilters[c.id] || (ui.attFilters[c.id] = { q: '', pos: '', dept: '', status: '' });
    const selected = new Set();
    const regEmps = () => c.registered.map(empById).filter(Boolean);
    view().innerHTML = `
      <a href="#/training" class="back-link">${icon('back')} Training Records</a>
      <section class="card course-head">
        <div class="course-head-main">
          <div class="course-badges"><span class="tag">${esc(c.category)}</span>${statusBadge(c.status)}${sampleTag(c.isSample)}</div>
          <h1>${esc(c.title)}</h1>
          <div class="course-meta">
            <span>${icon('calendar')}${esc(fmtDate(c.date))}</span>
            ${timeRange(c) ? `<span>${icon('clock')}${esc(timeRange(c))}</span>` : ''}
            ${c.venue ? `<span>${icon('pin')}${esc(c.venue)}</span>` : ''}
            ${c.provider ? `<span>${icon('building')}${esc(c.provider)}</span>` : ''}
          </div>
          ${c.description ? `<p class="course-desc pre">${esc(c.description)}</p>` : ''}
          ${c.notes ? `<p class="course-notes"><strong>Notes:</strong> ${esc(c.notes)}</p>` : ''}
        </div>
        <div class="profile-actions">
          <button type="button" class="btn btn-secondary" id="cEdit">${icon('edit')}<span>Edit course</span></button>
          <button type="button" class="btn btn-ghost" id="cExport">${icon('download')}<span>Export list</span></button>
          <button type="button" class="btn btn-ghost" id="cPrint">${icon('print')}<span>Print</span></button>
          <button type="button" class="btn btn-ghost" id="cHist">${icon('history')}<span>History</span></button>
          <button type="button" class="btn btn-ghost danger" id="cDelete">${icon('trash')}<span>Delete</span></button>
        </div>
      </section>
      <section class="card" id="attSummary" aria-live="polite"></section>
      <section class="card">
        <div class="section-head"><div><h2>Attendance Checklist</h2><p class="muted small">Mark each registered employee, then save. Present and Late count as attended and are added to the employee’s training records.</p></div>
          <button type="button" class="btn btn-secondary" id="manageReg">${icon('users')}<span>Manage registrants (${c.registered.length})</span></button></div>
        <div class="toolbar toolbar-wrap">
          ${searchBox('id="aSearch"', 'Search name or employee ID', af.q)}
          <select id="aPos" aria-label="Filter by position">${optionList(uniqSorted(regEmps().map(e => e.position)), af.pos, 'All positions')}</select>
          <select id="aDept" aria-label="Filter by department">${optionList(uniqSorted(regEmps().map(e => e.department)), af.dept, 'All departments')}</select>
          <select id="aStatus" aria-label="Filter by attendance status">${optionList([...ATT_STATUSES, { value: 'none', label: 'Not marked' }], af.status, 'All attendance statuses')}</select>
        </div>
        <div class="bulk-bar" id="bulkBar"></div>
        <div id="attRows"></div>
      </section>
      <div class="save-bar" id="saveBar" hidden></div>`;

    const filtered = () => {
      const q = norm(af.q);
      return regEmps().filter(e => (!q || norm(e.name).includes(q) || norm(e.empId).includes(q)) &&
        (!af.pos || e.position === af.pos) && (!af.dept || e.department === af.dept) &&
        (!af.status || (af.status === 'none' ? !draft.map[e.id] : draft.map[e.id] === af.status)))
        .sort((a, b) => a.name.localeCompare(b.name));
    };
    const drawSummary = () => {
      const st = courseStats(c, draft.map);
      const dirty = draftChanges(c).length > 0;
      const segs = [['Present', st.Present], ['Late', st.Late], ['Excused', st.Excused], ['Absent', st.Absent], ['Not marked', st.unmarked]];
      const R = 34, C = 2 * Math.PI * R;
      $('#attSummary').innerHTML = `<div class="section-head"><div><h2>Attendance Summary</h2><p class="muted small">${dirty ? '<strong class="warn-text">Preview includes unsaved changes.</strong> ' : ''}Attendance rate counts Present and Late.</p></div></div>
        <div class="summary-layout">
          <div class="ring-wrap" role="img" aria-label="Attendance rate ${st.rate} percent">
            <svg viewBox="0 0 80 80" class="ring"><circle cx="40" cy="40" r="${R}" class="ring-bg"/>${st.rate > 0 ? `<circle cx="40" cy="40" r="${R}" class="ring-fg" stroke-dasharray="${(st.rate / 100) * C} ${C}" transform="rotate(-90 40 40)"/>` : ''}</svg>
            <div class="ring-label"><strong>${st.rate}%</strong><span>attended</span></div>
          </div>
          <div class="summary-main">
            <div class="mini-stats">
              <div><span class="ms-val">${st.registered}</span><span class="ms-lbl">Registered</span></div>
              <div class="ms-present"><span class="ms-val">${st.Present}</span><span class="ms-lbl">Present</span></div>
              <div class="ms-absent"><span class="ms-val">${st.Absent}</span><span class="ms-lbl">Absent</span></div>
              <div class="ms-late"><span class="ms-val">${st.Late}</span><span class="ms-lbl">Late</span></div>
              <div class="ms-excused"><span class="ms-val">${st.Excused}</span><span class="ms-lbl">Excused</span></div>
              <div class="ms-none"><span class="ms-val">${st.unmarked}</span><span class="ms-lbl">Not marked</span></div>
            </div>
            <div class="stack-bar" aria-hidden="true">${st.registered ? segs.filter(x => x[1]).map(([k, v]) => `<div class="seg-${slug(k)}" style="width:${(v / st.registered) * 100}%" title="${k}: ${v}"></div>`).join('') : ''}</div>
            <div class="stack-legend">${segs.map(([k, v]) => `<span><i class="dot seg-${slug(k)}"></i>${k} ${v}${st.registered ? ` (${pct(v, st.registered)}%)` : ''}</span>`).join('')}</div>
          </div>
        </div>`;
    };
    const drawBulk = () => {
      const rows = filtered();
      const allSel = rows.length > 0 && rows.every(e => selected.has(e.id));
      $('#bulkBar').innerHTML = rows.length ? `
        <label class="check-label"><input type="checkbox" id="selAll" ${allSel ? 'checked' : ''}> Select all shown</label>
        <span class="muted small">${selected.size} selected</span>
        <div class="bulk-actions">
          <span class="small">Mark selected:</span>
          ${ATT_STATUSES.map(s => `<button type="button" class="btn btn-sm btn-ghost st-btn-${slug(s)}" data-bulk="${s}" ${selected.size ? '' : 'disabled'}>${s}</button>`).join('')}
          <button type="button" class="btn btn-sm btn-secondary" data-allpresent title="Marks every employee shown who is not yet marked">${icon('check')}<span>Mark unmarked shown as Present</span></button>
        </div>` : '';
    };
    const drawRows = () => {
      const rows = filtered();
      const out = $('#attRows');
      if (!c.registered.length) { out.innerHTML = emptyState('No registered employees', 'Register employees for this course to take attendance.', '<button type="button" class="btn btn-primary" data-openreg>Manage registrants</button>'); return; }
      if (!rows.length) { out.innerHTML = emptyState('No matching employees', 'Try a different search or filter.'); return; }
      const saved = db.attendance[c.id] || {};
      out.innerHTML = `<div class="table-wrap"><table class="table att-table">
        <thead><tr><th class="col-check"><span class="sr-only">Select</span></th><th>Employee</th><th>Employee ID</th><th>Position</th><th>Department</th><th>Attendance Status</th></tr></thead>
        <tbody>${rows.map(e => {
          const cur = draft.map[e.id] || '';
          const changed = cur !== (saved[e.id] || '');
          return `<tr class="${changed ? 'changed' : ''}">
            <td class="col-check"><input type="checkbox" data-sel="${esc(e.id)}" ${selected.has(e.id) ? 'checked' : ''} aria-label="Select ${esc(e.name)}"></td>
            <td data-label="Employee"><div class="person">${avatar(e, 'sm')}<div><a class="strong-link" href="#/employee/${esc(e.id)}/training">${esc(e.name)}</a>${changed ? '<span class="changed-tag">Unsaved</span>' : ''}</div></div></td>
            <td data-label="Employee ID" class="mono">${esc(e.empId)}</td>
            <td data-label="Position">${esc(e.position)}</td>
            <td data-label="Department">${esc(e.department)}</td>
            <td data-label="Attendance"><div class="att-seg" role="radiogroup" aria-label="Attendance for ${esc(e.name)}">
              ${ATT_STATUSES.map(s => `<button type="button" role="radio" aria-checked="${cur === s}" class="att-btn att-${slug(s)}${cur === s ? ' on' : ''}" data-mark="${s}" data-emp="${esc(e.id)}">${s}</button>`).join('')}
            </div></td></tr>`;
        }).join('')}</tbody></table></div>`;
    };
    const drawSaveBar = () => {
      const ch = draftChanges(c);
      const bar = $('#saveBar');
      bar.hidden = !ch.length;
      bar.innerHTML = ch.length ? `<span><strong>${plural(ch.length, 'unsaved change')}</strong> to attendance</span>
        <div class="save-actions"><button type="button" class="btn btn-ghost" data-discard>Discard</button>
        <button type="button" class="btn btn-primary" data-save>${icon('check')}<span>Save Attendance</span></button></div>` : '';
    };
    const redraw = () => { drawSummary(); drawBulk(); drawRows(); drawSaveBar(); };
    const mark = (ids, status) => {
      ids.forEach(id => { if (status) draft.map[id] = status; else delete draft.map[id]; });
      redraw();
    };

    $('#aSearch').addEventListener('input', debounce(e => { af.q = e.target.value; drawBulk(); drawRows(); }, 80));
    [['#aPos', 'pos'], ['#aDept', 'dept'], ['#aStatus', 'status']].forEach(([sel, k]) => $(sel).addEventListener('change', e => { af[k] = e.target.value; drawBulk(); drawRows(); }));
    $('#cEdit').addEventListener('click', () => openCourseForm(c));
    $('#cDelete').addEventListener('click', () => deleteCourse(c));
    $('#manageReg').addEventListener('click', () => openRegistrantsModal(c));
    $('#cHist').addEventListener('click', () => { resetHistoryFilters(); ui.history.courseId = c.id; go('#/history'); });
    $('#cExport').addEventListener('click', () => {
      if (draftChanges(c).length) toast('Exporting saved attendance only — save your changes first to include them.', 'warn', 4500);
      const ex = buildExport({ type: 'course', courseId: c.id });
      exportCSV(`attendance-${fileSafe(c.title)}-${c.date || todayISO()}.csv`, ex.headers, ex.rows);
    });
    $('#cPrint').addEventListener('click', () => {
      const ex = buildExport({ type: 'course', courseId: c.id });
      const st = courseStats(c);
      printHTML(`Attendance List — ${c.title}`, `<p class="print-meta">${esc([c.category, fmtDate(c.date), timeRange(c), c.venue, c.provider].filter(Boolean).join(' · '))}</p>
        <p class="print-meta">Registered ${st.registered} · Present ${st.Present} · Late ${st.Late} · Absent ${st.Absent} · Excused ${st.Excused} · Not marked ${st.unmarked} · Attendance rate ${st.rate}%</p>` +
        printTableHTML(ex.headers, ex.rows));
    });
    view().querySelector('#attRows').addEventListener('click', ev => {
      if (ev.target.closest('[data-openreg]')) return openRegistrantsModal(c);
      const b = ev.target.closest('[data-mark]');
      if (!b) return;
      const cur = draft.map[b.dataset.emp];
      mark([b.dataset.emp], cur === b.dataset.mark ? '' : b.dataset.mark); // clicking the active status clears it
    });
    view().querySelector('#attRows').addEventListener('change', ev => {
      const cb = ev.target.closest('[data-sel]');
      if (!cb) return;
      if (cb.checked) selected.add(cb.dataset.sel); else selected.delete(cb.dataset.sel);
      drawBulk();
    });
    $('#bulkBar').addEventListener('change', ev => {
      if (ev.target.id !== 'selAll') return;
      filtered().forEach(e => (ev.target.checked ? selected.add(e.id) : selected.delete(e.id)));
      drawBulk(); drawRows();
    });
    $('#bulkBar').addEventListener('click', ev => {
      const b = ev.target.closest('[data-bulk]');
      if (b) { const n = selected.size; mark([...selected], b.dataset.bulk); selected.clear(); drawBulk(); drawRows(); return toast(`${plural(n, 'employee')} marked ${b.dataset.bulk}. Remember to save.`, 'info'); }
      if (ev.target.closest('[data-allpresent]')) {
        const ids = filtered().filter(e => !draft.map[e.id]).map(e => e.id);
        if (!ids.length) return toast('Everyone shown already has an attendance status.', 'info');
        mark(ids, 'Present');
        toast(`${plural(ids.length, 'employee')} marked Present. Remember to save.`, 'info');
      }
    });
    $('#saveBar').addEventListener('click', async ev => {
      if (ev.target.closest('[data-discard]')) {
        if (await confirmDialog({ title: 'Discard changes?', danger: true, confirmLabel: 'Discard', message: '<p>Discard all unsaved attendance changes for this course?</p>' })) {
          delete ui.drafts[c.id]; route(); toast('Unsaved changes discarded.', 'info');
        }
        return;
      }
      if (!ev.target.closest('[data-save]')) return;
      const ch = draftChanges(c);
      const toAttended = ch.filter(x => ATTENDED.includes(x.to) && !ATTENDED.includes(x.from)).length;
      const fromAttended = ch.filter(x => ATTENDED.includes(x.from) && !ATTENDED.includes(x.to)).length;
      const tally = ATT_STATUSES.map(s => [s, ch.filter(x => x.to === s).length]).filter(x => x[1]).map(([s, n]) => `${n} ${s}`);
      const cleared = ch.filter(x => !x.to).length;
      if (cleared) tally.push(`${cleared} cleared`);
      const ok = await confirmDialog({
        title: 'Save attendance?', confirmLabel: 'Save attendance',
        message: `<p>Save ${plural(ch.length, 'change')} for <strong>${esc(c.title)}</strong>: ${tally.join(', ')}.</p>
          <ul class="confirm-list">${toAttended ? `<li>${plural(toAttended, 'employee')} will get this course added to their training records.</li>` : ''}
          ${fromAttended ? `<li>${plural(fromAttended, 'employee')} will have this course removed from their completed training records.</li>` : ''}
          <li>Absent and Excused employees are not recorded as having completed the training.</li></ul>`
      });
      if (!ok) return;
      const clean = {};
      c.registered.forEach(id => { if (ATT_STATUSES.includes(draft.map[id])) clean[id] = draft.map[id]; });
      db.attendance[c.id] = clean;
      syncCourse(c.id);
      if (!saveDB()) return;
      delete ui.drafts[c.id];
      toast(`Attendance saved. ${toAttended + fromAttended ? plural(toAttended + fromAttended, 'employee training history', 'employee training histories') + ' updated.' : ''}`);
      route();
    });
    redraw();
  }

  function openRegistrantsModal(c) {
    const sel = new Set(c.registered);
    let q = '', dept = '';
    const depts = uniqSorted(db.employees.map(e => e.department));
    const m = openModal({
      title: 'Manage Registrants', size: 'lg',
      body: `<p class="muted">Choose the employees registered for <strong>${esc(c.title)}</strong>. Only registered employees appear on the attendance list.</p>
        <div class="toolbar">${searchBox('data-q', 'Search employees')}<select data-dept aria-label="Filter by department">${optionList(depts, '', 'All departments')}</select></div>
        <div class="reg-tools"><button type="button" class="btn btn-sm btn-ghost" data-all>Select all shown</button><button type="button" class="btn btn-sm btn-ghost" data-none>Clear all shown</button><span class="muted small" data-count></span></div>
        <div class="reg-list" data-list></div>`,
      footer: '<button type="button" class="btn btn-ghost" data-close>Cancel</button><button type="button" class="btn btn-primary" data-save>Save registrants</button>'
    });
    const list = $('[data-list]', m.el);
    const shown = () => db.employees.filter(e => (!q || norm(e.name).includes(q) || norm(e.empId).includes(q) || norm(e.position).includes(q)) && (!dept || e.department === dept)).sort((a, b) => a.name.localeCompare(b.name));
    const count = () => { $('[data-count]', m.el).textContent = `${sel.size} of ${db.employees.length} employees selected`; };
    const draw = () => {
      const rows = shown();
      list.innerHTML = rows.map(e => `<label class="reg-item"><input type="checkbox" value="${esc(e.id)}" ${sel.has(e.id) ? 'checked' : ''}>${avatar(e, 'sm')}
        <span class="reg-text"><strong>${esc(e.name)}</strong><span class="muted small">${esc(e.empId)} · ${esc(e.position)} · ${esc(e.department)}</span></span></label>`).join('') ||
        '<p class="muted small">No employees match.</p>';
      count();
    };
    $('[data-q]', m.el).addEventListener('input', e => { q = norm(e.target.value); draw(); });
    $('[data-dept]', m.el).addEventListener('change', e => { dept = e.target.value; draw(); });
    list.addEventListener('change', e => { if (e.target.checked) sel.add(e.target.value); else sel.delete(e.target.value); count(); });
    $('[data-all]', m.el).addEventListener('click', () => { shown().forEach(e => sel.add(e.id)); draw(); });
    $('[data-none]', m.el).addEventListener('click', () => { shown().forEach(e => sel.delete(e.id)); draw(); });
    $('[data-save]', m.el).addEventListener('click', async () => {
      const removed = c.registered.filter(id => !sel.has(id));
      const att = db.attendance[c.id] || {};
      const marked = removed.filter(id => att[id]);
      if (marked.length) {
        const ok = await confirmDialog({
          title: 'Remove marked employees?', danger: true, confirmLabel: 'Remove and save',
          message: `<p>${plural(marked.length, 'employee')} you unselected already ${marked.length === 1 ? 'has' : 'have'} an attendance mark. Removing them clears that mark and removes this course from their training records if they attended.</p>`
        });
        if (!ok) return;
      }
      c.registered = db.employees.filter(e => sel.has(e.id)).map(e => e.id);
      removed.forEach(id => { delete att[id]; if (ui.drafts[c.id]) delete ui.drafts[c.id].map[id]; });
      syncCourse(c.id);
      saveDB();
      m.close();
      toast(`Registrants saved: ${plural(c.registered.length, 'employee')} registered.`);
      route();
    });
    draw();
  }

  /* ================================================================
   * ATTENDANCE HISTORY
   * ================================================================ */
  function resetHistoryFilters() {
    Object.assign(ui.history, { q: '', courseQ: '', status: '', cat: '', year: '', dept: '', pos: '', empId: '', courseId: '', limit: 100 });
  }
  function filterHistory(rows, s) {
    const q = norm(s.q), cq = norm(s.courseQ);
    return rows.filter(r =>
      (!q || norm(r.emp.name).includes(q) || norm(r.emp.empId).includes(q)) &&
      (!cq || norm(r.course.title).includes(cq)) &&
      (!s.status || r.status === s.status) && (!s.cat || r.course.category === s.cat) &&
      (!s.year || yearOf(r.course.date) === s.year) && (!s.dept || r.emp.department === s.dept) &&
      (!s.pos || r.emp.position === s.pos) && (!s.empId || r.emp.id === s.empId) && (!s.courseId || r.course.id === s.courseId));
  }
  function sortHistory(rows, s) {
    const key = { name: r => r.emp.name, position: r => r.emp.position, course: r => r.course.title, date: r => dateKey(r.course.date), category: r => r.course.category, status: r => r.status }[s.sort] || (r => dateKey(r.course.date));
    const dir = s.dir === 'asc' ? 1 : -1;
    return rows.sort((a, b) => dir * str(key(a)).localeCompare(str(key(b))) || a.emp.name.localeCompare(b.emp.name));
  }
  const historyHeaders = ['Employee Name', 'Employee ID', 'Position', 'Department', 'Training Course', 'Training Category', 'Date', 'Attendance Status', 'Notes'];
  const historyRow = r => [r.emp.name, r.emp.empId, r.emp.position, r.emp.department, r.course.title, r.course.category, r.course.date, r.status, r.notes];

  function renderHistory() {
    const s = ui.history;
    if (s.empId && !empById(s.empId)) s.empId = '';
    if (s.courseId && !courseById(s.courseId)) s.courseId = '';
    const all = attendanceRows();
    const opts = {
      cats: uniqSorted(all.map(r => r.course.category)), years: uniqSorted(all.map(r => yearOf(r.course.date))).reverse(),
      depts: uniqSorted(db.employees.map(e => e.department)), pos: uniqSorted(db.employees.map(e => e.position))
    };
    view().innerHTML = pageHeader('Attendance History', 'Every recorded attendance mark across all training courses. Select an employee or course name to focus on it.',
      `<button type="button" class="btn btn-ghost" id="hPrint">${icon('print')}<span>Print</span></button>
       <button type="button" class="btn btn-secondary" id="hExport">${icon('download')}<span>Export CSV</span></button>`) +
      `<section class="card">
        <div class="filters-grid">
          ${searchBox('data-f="q"', 'Search employee name or ID', s.q)}
          ${searchBox('data-f="courseQ"', 'Search training course', s.courseQ)}
          <select data-f="status" aria-label="Attendance status">${optionList(ATT_STATUSES, s.status, 'All attendance statuses')}</select>
          <select data-f="cat" aria-label="Training category">${optionList(opts.cats, s.cat, 'All categories')}</select>
          <select data-f="year" aria-label="Year">${optionList(opts.years, s.year, 'All years')}</select>
          <select data-f="dept" aria-label="Department">${optionList(opts.depts, s.dept, 'All departments')}</select>
          <select data-f="pos" aria-label="Position">${optionList(opts.pos, s.pos, 'All positions')}</select>
          <button type="button" class="link-btn" data-reset>Reset filters</button>
        </div>
        <div class="focus-chips" data-focus></div>
        <div class="history-summary" data-summary aria-live="polite"></div>
        <div data-rows></div>
      </section>`;
    const draw = () => {
      const rows = sortHistory(filterHistory(all, s), s);
      const fe = s.empId && empById(s.empId), fc = s.courseId && courseById(s.courseId);
      $('[data-focus]').innerHTML = (fe ? `<span class="focus-chip">${avatar(fe, 'xs')}Employee: <strong>${esc(fe.name)}</strong> <a href="#/employee/${esc(fe.id)}/training" class="small">Open profile</a><button type="button" class="icon-btn" data-unfocus="emp" aria-label="Show all employees">${icon('x')}</button></span>` : '') +
        (fc ? `<span class="focus-chip">${icon('book')}Course: <strong>${esc(fc.title)}</strong> <a href="#/course/${esc(fc.id)}" class="small">Open course</a><button type="button" class="icon-btn" data-unfocus="course" aria-label="Show all courses">${icon('x')}</button></span>` : '');
      const counts = ATT_STATUSES.map(st => [st, rows.filter(r => r.status === st).length]);
      const att = rows.filter(r => ATTENDED.includes(r.status)).length;
      $('[data-summary]').innerHTML = `<span><strong>${rows.length}</strong> of ${all.length} records</span>${counts.map(([k, v]) => `${badge(k, slug(k))}<span class="small">${v}</span>`).join('')}<span class="small muted">Attendance rate ${pct(att, rows.length)}%</span>`;
      const out = $('[data-rows]');
      if (!all.length) { out.innerHTML = emptyState('No attendance recorded yet', 'Open a training course in Training Records to check attendance.'); return; }
      if (!rows.length) { out.innerHTML = emptyState('No matching attendance records', 'Try different filters or reset them.'); return; }
      const th = (k, l) => `<th aria-sort="${s.sort === k ? (s.dir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button type="button" class="th-sort${s.sort === k ? ' on' : ''}" data-sort="${k}">${l}<span class="sort-ind" aria-hidden="true">${s.sort === k ? (s.dir === 'asc' ? '▲' : '▼') : '↕'}</span></button></th>`;
      const shown = rows.slice(0, s.limit);
      out.innerHTML = `<div class="table-wrap"><table class="table table-cards">
        <thead><tr>${th('name', 'Employee Name')}${th('position', 'Position')}${th('course', 'Training Course')}${th('date', 'Date')}${th('category', 'Category')}${th('status', 'Attendance Status')}</tr></thead>
        <tbody>${shown.map(r => `<tr>
          <td data-label="Employee"><div class="person">${avatar(r.emp, 'sm')}<div><button type="button" class="link-btn strong" data-femp="${esc(r.emp.id)}" title="Show this employee’s attendance history">${esc(r.emp.name)}</button><div class="muted small">${esc(r.emp.empId)} · ${esc(r.emp.department)}</div></div></div></td>
          <td data-label="Position">${esc(r.emp.position)}</td>
          <td data-label="Training Course"><button type="button" class="link-btn" data-fcourse="${esc(r.course.id)}" title="Show attendance history of this course">${esc(r.course.title)}</button></td>
          <td data-label="Date">${esc(fmtDate(r.course.date))}</td>
          <td data-label="Category">${esc(r.course.category)}</td>
          <td data-label="Attendance">${statusBadge(r.status)}</td></tr>`).join('')}</tbody></table></div>${moreButton(shown.length, rows.length)}`;
    };
    const card = view();
    $$('input[data-f]', card).forEach(el => el.addEventListener('input', debounce(() => { s[el.dataset.f] = el.value; s.limit = 100; draw(); }, 80)));
    $$('select[data-f]', card).forEach(el => el.addEventListener('change', () => { s[el.dataset.f] = el.value; s.limit = 100; draw(); }));
    $('[data-reset]', card).addEventListener('click', () => { resetHistoryFilters(); renderHistory(); });
    $('[data-rows]', card).addEventListener('click', ev => {
      const so = ev.target.closest('[data-sort]');
      if (so) { if (s.sort === so.dataset.sort) s.dir = s.dir === 'asc' ? 'desc' : 'asc'; else { s.sort = so.dataset.sort; s.dir = so.dataset.sort === 'date' ? 'desc' : 'asc'; } return draw(); }
      const fe = ev.target.closest('[data-femp]'); if (fe) { s.empId = fe.dataset.femp; s.limit = 100; return draw(); }
      const fc = ev.target.closest('[data-fcourse]'); if (fc) { s.courseId = fc.dataset.fcourse; s.limit = 100; return draw(); }
      if (ev.target.closest('[data-more]')) { s.limit += 100; draw(); }
    });
    $('[data-focus]', card).addEventListener('click', ev => {
      const u = ev.target.closest('[data-unfocus]');
      if (!u) return;
      if (u.dataset.unfocus === 'emp') s.empId = ''; else s.courseId = '';
      draw();
    });
    const current = () => sortHistory(filterHistory(all, s), s);
    $('#hExport').addEventListener('click', () => {
      const rows = current();
      if (!rows.length) return toast('No records match the current filters, so there is nothing to export.', 'warn');
      exportCSV(`attendance-history-${todayISO()}.csv`, historyHeaders, rows.map(historyRow));
    });
    $('#hPrint').addEventListener('click', () => printHTML('Attendance History', `<p class="print-meta">${esc(historyFilterSummary(s))}</p>` + printTableHTML(historyHeaders, current().map(historyRow))));
    draw();
  }
  function historyFilterSummary(s) {
    const parts = [];
    if (s.empId) parts.push('Employee: ' + (empById(s.empId) || {}).name);
    if (s.courseId) parts.push('Course: ' + (courseById(s.courseId) || {}).title);
    if (s.q) parts.push(`Employee search “${s.q}”`);
    if (s.courseQ) parts.push(`Course search “${s.courseQ}”`);
    [['status', 'Status'], ['cat', 'Category'], ['year', 'Year'], ['dept', 'Department'], ['pos', 'Position']].forEach(([k, l]) => { if (s[k]) parts.push(`${l}: ${s[k]}`); });
    return parts.length ? 'Filters — ' + parts.join(' · ') : 'All records';
  }

  /* ================================================================
   * EXPORT
   * ================================================================ */
  function buildExport(o) {
    const yearOk = d => !o.year || yearOf(d) === o.year;
    const empOk = e => (!o.dept || e.department === o.dept) && (!o.pos || e.position === o.pos);
    const parts = [];
    [['cat', 'Category'], ['year', 'Year'], ['dept', 'Department'], ['pos', 'Position'], ['status', 'Attendance status'], ['cstatus', 'Course status']].forEach(([k, l]) => { if (o[k]) parts.push(`${l}: ${o[k]}`); });
    const filterText = parts.length ? 'Filters — ' + parts.join(' · ') : 'No filters applied (all records)';

    if (o.type === 'courses') {
      const list = db.courses.filter(c => (!o.cat || c.category === o.cat) && yearOk(c.date) && (!o.cstatus || c.status === o.cstatus)).sort(byDateDesc('date'));
      return {
        title: 'Training Course Records', filterText, filename: `training-courses-${todayISO()}.csv`,
        headers: ['Training Course', 'Training Category', 'Description', 'Provider / Organizer', 'Training Date', 'Start Time', 'End Time', 'Venue', 'Training Status', 'Registered', 'Present', 'Late', 'Absent', 'Excused', 'Not Marked', 'Attendance %', 'Notes'],
        rows: list.map(c => { const st = courseStats(c); return [c.title, c.category, c.description, c.provider, c.date, fmtTime(c.start), fmtTime(c.end), c.venue, c.status, st.registered, st.Present, st.Late, st.Absent, st.Excused, st.unmarked, st.rate + '%', c.notes]; })
      };
    }
    if (o.type === 'course') {
      const c = courseById(o.courseId);
      if (!c) return { title: 'Course attendance list', filterText, headers: historyHeaders, rows: [], filename: 'attendance.csv' };
      const att = db.attendance[c.id] || {};
      const rows = c.registered.map(empById).filter(Boolean).filter(empOk)
        .filter(e => !o.status || (o.status === 'Not marked' ? !att[e.id] : att[e.id] === o.status))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(e => { const rec = e.trainings.find(t => t.courseId === c.id); return [e.name, e.empId, e.position, e.department, c.title, c.category, c.date, att[e.id] || 'Not marked', rec ? rec.notes : '']; });
      return { title: `Attendance List — ${c.title}`, filterText, headers: historyHeaders, rows, filename: `attendance-${fileSafe(c.title)}-${c.date || todayISO()}.csv` };
    }
    if (o.type === 'histories') {
      const emps = o.empId ? [empById(o.empId)].filter(Boolean) : db.employees;
      const rows = [];
      emps.filter(empOk).sort((a, b) => a.name.localeCompare(b.name)).forEach(e => {
        [...e.trainings].sort(byDateDesc('date')).forEach(t => {
          if (o.cat && t.category !== o.cat) return;
          if (!yearOk(t.date)) return;
          const status = t.courseId ? t.attendance : 'Recorded (manual entry)';
          if (o.status && status !== o.status) return;
          rows.push([e.name, e.empId, e.position, e.department, t.title, t.category, t.date, status, t.courseId ? 'Training course attendance' : 'Manual entry', t.notes]);
        });
      });
      const one = o.empId && emps[0];
      return {
        title: one ? `Training History — ${one.name}` : 'Employee Training Histories', filterText,
        filename: one ? `training-history-${fileSafe(one.name)}-${todayISO()}.csv` : `employee-training-histories-${todayISO()}.csv`,
        headers: ['Employee Name', 'Employee ID', 'Position', 'Department', 'Training Course', 'Training Category', 'Date/Year Completed', 'Attendance Status', 'Source', 'Notes'], rows
      };
    }
    // consolidated attendance
    const rows = filterHistory(attendanceRows(), { status: o.status, cat: o.cat, year: o.year, dept: o.dept, pos: o.pos })
      .sort((a, b) => dateKey(b.course.date).localeCompare(dateKey(a.course.date)) || a.emp.name.localeCompare(b.emp.name));
    return { title: 'Consolidated Employee Attendance Records', filterText, headers: historyHeaders, rows: rows.map(historyRow), filename: `consolidated-attendance-${todayISO()}.csv` };
  }

  function openExportModal(preset = {}) {
    const o = { type: 'attendance', courseId: '', empId: '', cat: '', year: '', dept: '', pos: '', status: '', cstatus: '', ...preset };
    const courses = [...db.courses].sort(byDateDesc('date'));
    if (!o.courseId && courses[0]) o.courseId = courses[0].id;
    const years = uniqSorted([...db.courses.map(c => yearOf(c.date)), ...db.employees.flatMap(e => e.trainings.map(t => yearOf(t.date)))]).reverse();
    const sel = (k, label, options, all, forTypes) => `<div class="field" data-for="${forTypes}"><label for="ex_${k}">${label}</label><select id="ex_${k}" data-k="${k}">${optionList(options, o[k], all)}</select></div>`;
    const m = openModal({
      title: 'Export Records', size: 'lg',
      body: `<p class="muted">Choose what to export, narrow it down with filters, then download an Excel-compatible CSV file or open a print-friendly report.</p>
        <div class="form-grid">
          <div class="field full"><label for="ex_type">Records to export</label><select id="ex_type" data-k="type">${optionList([
            { value: 'attendance', label: 'Consolidated employee attendance records' },
            { value: 'course', label: 'Individual training course attendance list' },
            { value: 'courses', label: 'Complete training course records' },
            { value: 'histories', label: 'Employee training histories' }], o.type)}</select></div>
          ${sel('courseId', 'Training course', courses.map(c => ({ value: c.id, label: `${c.title} · ${fmtDate(c.date)}` })), undefined, 'course').replace('class="field"', 'class="field full"')}
          ${sel('empId', 'Employee', [...db.employees].sort((a, b) => a.name.localeCompare(b.name)).map(e => ({ value: e.id, label: `${e.name} (${e.empId})` })), 'All employees', 'histories').replace('class="field"', 'class="field full"')}
          ${sel('cat', 'Training category', uniqSorted([...db.categories]), 'All categories', 'attendance courses histories')}
          ${sel('year', 'Year', years, 'All years', 'attendance courses histories')}
          ${sel('dept', 'Department', uniqSorted(db.employees.map(e => e.department)), 'All departments', 'attendance course histories')}
          ${sel('pos', 'Position', uniqSorted(db.employees.map(e => e.position)), 'All positions', 'attendance course histories')}
          ${sel('status', 'Attendance status', [...ATT_STATUSES], 'All attendance statuses', 'attendance')}
          <div class="field" data-for="course"><label for="ex_status2">Attendance status</label><select id="ex_status2" data-k="status">${optionList([...ATT_STATUSES, 'Not marked'], o.status, 'All attendance statuses')}</select></div>
          ${sel('cstatus', 'Training status', COURSE_STATUSES, 'All training statuses', 'courses')}
        </div>
        <div class="export-preview" data-preview></div>`,
      footer: `<button type="button" class="btn btn-ghost" data-close>Cancel</button>
        <button type="button" class="btn btn-secondary" data-print>${icon('print')}<span>Print report</span></button>
        <button type="button" class="btn btn-primary" data-csv>${icon('download')}<span>Download CSV</span></button>`
    });
    const update = () => {
      $$('[data-for]', m.el).forEach(f => { f.hidden = !f.dataset.for.split(' ').includes(o.type); });
      const ex = buildExport(o);
      const pv = $('[data-preview]', m.el);
      pv.innerHTML = `<div class="preview-head"><strong>${esc(ex.title)}</strong><span>${plural(ex.rows.length, 'record')} will be exported</span></div>
        <p class="muted small">${esc(ex.filterText)}</p>
        ${ex.rows.length ? `<div class="table-wrap preview-table"><table class="table"><thead><tr>${ex.headers.slice(0, 8).map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
          <tbody>${ex.rows.slice(0, 5).map(r => `<tr>${r.slice(0, 8).map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
          ${ex.rows.length > 5 ? `<p class="muted small">Showing the first 5 rows${ex.headers.length > 8 ? ' and 8 columns' : ''} as a preview.</p>` : ''}`
        : '<p class="warn-text">No records match these filters.</p>'}`;
      $('[data-csv]', m.el).disabled = !ex.rows.length;
      $('[data-print]', m.el).disabled = !ex.rows.length;
    };
    m.el.addEventListener('change', e => {
      const k = e.target.dataset.k;
      if (!k) return;
      o[k] = e.target.value;
      if (k === 'type') { o.status = ''; $$('[data-k="status"]', m.el).forEach(s => { s.value = ''; }); }
      update();
    });
    $('[data-csv]', m.el).addEventListener('click', () => {
      const ex = buildExport(o);
      exportCSV(ex.filename, ex.headers, ex.rows);
      m.close();
    });
    $('[data-print]', m.el).addEventListener('click', () => {
      const ex = buildExport(o);
      m.close();
      printHTML(ex.title, `<p class="print-meta">${esc(ex.filterText)} · ${plural(ex.rows.length, 'record')}</p>` + printTableHTML(ex.headers, ex.rows));
    });
    update();
  }

  /* ================================================================
   * REPORTS
   * ================================================================ */
  function trainingReportData(year) {
    const courses = db.courses.filter(c => !year || yearOf(c.date) === year);
    const per = courses.map(c => ({ c, st: courseStats(c) }));
    const totals = { Present: 0, Absent: 0, Late: 0, Excused: 0, registered: 0 };
    per.forEach(({ st }) => { ATT_STATUSES.forEach(k => { totals[k] += st[k]; }); totals.registered += st.registered; });
    const marked = ATT_STATUSES.reduce((a, k) => a + totals[k], 0);
    const attended = totals.Present + totals.Late;
    const group = keyFn => {
      const map = {};
      db.employees.forEach(e => { const k = keyFn(e) || 'Unassigned'; (map[k] || (map[k] = { attended: 0, emps: new Set(), headcount: 0 })).headcount++; });
      per.forEach(({ c }) => {
        const att = db.attendance[c.id] || {};
        c.registered.forEach(id => {
          if (!ATTENDED.includes(att[id])) return;
          const e = empById(id); if (!e) return;
          const g = map[keyFn(e) || 'Unassigned']; g.attended++; g.emps.add(id);
        });
      });
      return Object.entries(map).map(([label, g]) => ({ label, value: g.attended, participants: g.emps.size, headcount: g.headcount }))
        .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
    };
    const catMap = {};
    db.employees.forEach(e => e.trainings.forEach(t => { if (year && yearOf(t.date) !== year) return; const k = t.category || 'Uncategorized'; catMap[k] = (catMap[k] || 0) + 1; }));
    const yearMap = {};
    db.courses.forEach(c => {
      const y = yearOf(c.date); if (!y) return;
      const st = courseStats(c);
      const o = yearMap[y] || (yearMap[y] = { courses: 0, Present: 0, Late: 0, Absent: 0, Excused: 0 });
      o.courses++; ATT_STATUSES.forEach(k => { o[k] += st[k]; });
    });
    return {
      courses, totals, marked, attended,
      conducted: courses.filter(c => c.status === 'Completed' || c.status === 'Ongoing').length,
      most: per.filter(x => x.st.attended).sort((a, b) => b.st.attended - a.st.attended || b.st.rate - a.st.rate).slice(0, 8),
      byDept: group(e => e.department), byPos: group(e => e.position),
      byCat: Object.entries(catMap).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
      byYear: Object.entries(yearMap).sort((a, b) => a[0].localeCompare(b[0]))
    };
  }

  function renderReports() {
    const s = ui.reports;
    if (s.empId && !empById(s.empId)) s.empId = '';
    view().innerHTML = pageHeader('Reports', 'Training statistics and employee professional development summaries.',
      `<button type="button" class="btn btn-ghost" id="rPrint">${icon('print')}<span>Print</span></button>
       <button type="button" class="btn btn-secondary" id="rExport">${icon('download')}<span>Export CSV</span></button>`) +
      `<div class="seg seg-tabs" role="tablist" aria-label="Report type">
        <button type="button" role="tab" data-rtab="training" class="${s.tab === 'training' ? 'on' : ''}" aria-selected="${s.tab === 'training'}">Training Reports</button>
        <button type="button" role="tab" data-rtab="employee" class="${s.tab === 'employee' ? 'on' : ''}" aria-selected="${s.tab === 'employee'}">Employee Reports</button>
      </div><div id="reportBody"></div>`;
    $$('[data-rtab]').forEach(b => b.addEventListener('click', () => { s.tab = b.dataset.rtab; renderReports(); }));
    if (s.tab === 'training') drawTrainingReport(); else drawEmployeeReport();
    $('#rExport').addEventListener('click', () => {
      if (s.tab === 'training') {
        const d = trainingReportData(s.year);
        exportCSV(`training-report${s.year ? '-' + s.year : ''}-${todayISO()}.csv`, null, trainingReportCSV(d, s.year), true);
      } else if (s.empId) {
        const e = empById(s.empId);
        exportCSV(`employee-report-${fileSafe(e.name)}-${todayISO()}.csv`, null, employeeReportCSV(e), true);
      } else {
        const rows = employeeSummaryRows(s.dept);
        exportCSV(`employee-development-summary-${todayISO()}.csv`, employeeSummaryHeaders, rows.map(r => r.cells));
      }
    });
    $('#rPrint').addEventListener('click', () => {
      if (s.tab === 'training') {
        const d = trainingReportData(s.year);
        const sections = trainingReportCSV(d, s.year);
        printHTML(`Training Report${s.year ? ' — ' + s.year : ''}`, sectionsToPrint(sections));
      } else if (s.empId) {
        const e = empById(s.empId);
        printHTML(`Employee Report — ${e.name}`, employeeReportHTML(e), `${e.empId} · ${e.position} · ${e.department}`);
      } else {
        printHTML('Employee Professional Development Summary', `<p class="print-meta">${s.dept ? 'Department: ' + esc(s.dept) : 'All departments'}</p>` + printTableHTML(employeeSummaryHeaders, employeeSummaryRows(s.dept).map(r => r.cells)));
      }
    });
  }
  function trainingReportCSV(d, year) {
    const out = [];
    out.push(['Training Report', year ? `Year: ${year}` : 'All years', `Generated ${new Date().toLocaleString()}`], []);
    out.push(['Summary'], ['Metric', 'Value'],
      ['Training courses (in scope)', d.courses.length], ['Training courses conducted (Completed or Ongoing)', d.conducted],
      ['Total registrations', d.totals.registered], ['Total employee attendance records (marked)', d.marked],
      ['Attended (Present + Late)', d.attended], ['Present', d.totals.Present], ['Late', d.totals.Late], ['Absent', d.totals.Absent], ['Excused', d.totals.Excused],
      ['Overall attendance rate', pct(d.attended, d.totals.registered) + '%'], []);
    out.push(['Most attended training courses'], ['Training Course', 'Category', 'Date', 'Registered', 'Attended', 'Attendance %'],
      ...d.most.map(({ c, st }) => [c.title, c.category, c.date, st.registered, st.attended, st.rate + '%']), []);
    out.push(['Training participation by department'], ['Department', 'Attendance records (Present + Late)', 'Employees who participated', 'Headcount', 'Participation %'],
      ...d.byDept.map(g => [g.label, g.value, g.participants, g.headcount, pct(g.participants, g.headcount) + '%']), []);
    out.push(['Training participation by position'], ['Position', 'Attendance records (Present + Late)', 'Employees who participated', 'Headcount', 'Participation %'],
      ...d.byPos.map(g => [g.label, g.value, g.participants, g.headcount, pct(g.participants, g.headcount) + '%']), []);
    out.push(['Training records by category'], ['Training Category', 'Employee training records'], ...d.byCat.map(g => [g.label, g.value]), []);
    out.push(['Training attendance trends by year'], ['Year', 'Courses', 'Present', 'Late', 'Absent', 'Excused', 'Attendance % of marked'],
      ...d.byYear.map(([y, o]) => { const m = o.Present + o.Late + o.Absent + o.Excused; return [y, o.courses, o.Present, o.Late, o.Absent, o.Excused, pct(o.Present + o.Late, m) + '%']; }));
    return out;
  }
  function sectionsToPrint(rows) {
    // Convert a sectioned CSV-style array into printable tables
    let html = '', i = 0;
    while (i < rows.length) {
      const r = rows[i];
      if (!r.length) { i++; continue; }
      if (r.length === 1 && rows[i + 1] && rows[i + 1].length > 1) {
        const headers = rows[i + 1]; const body = [];
        i += 2;
        while (i < rows.length && rows[i].length) body.push(rows[i++]);
        html += `<h2 class="print-h2">${esc(r[0])}</h2>` + printTableHTML(headers, body);
      } else { html += `<p class="print-meta">${esc(r.join(' · '))}</p>`; i++; }
    }
    return html;
  }
  function drawTrainingReport() {
    const s = ui.reports;
    const years = uniqSorted(db.courses.map(c => yearOf(c.date))).reverse();
    if (s.year && !years.includes(s.year)) s.year = '';
    const d = trainingReportData(s.year);
    const maxYear = Math.max(1, ...d.byYear.map(([, o]) => o.Present + o.Late + o.Absent + o.Excused));
    $('#reportBody').innerHTML = `
      <div class="toolbar report-toolbar"><label class="inline-label">Year <select id="rYear">${optionList(years, s.year, 'All years')}</select></label></div>
      <div class="stat-grid stat-grid-4">
        <div class="stat-card"><span class="stat-label">Training courses conducted</span><span class="stat-value">${d.conducted}</span><span class="muted small">${plural(d.courses.length, 'course')} in scope</span></div>
        <div class="stat-card"><span class="stat-label">Employee attendance records</span><span class="stat-value">${d.marked}</span><span class="muted small">${d.totals.registered} registrations</span></div>
        <div class="stat-card"><span class="stat-label">Attended (Present + Late)</span><span class="stat-value">${d.attended}</span><span class="muted small">${d.totals.Absent} absent · ${d.totals.Excused} excused</span></div>
        <div class="stat-card"><span class="stat-label">Overall attendance rate</span><span class="stat-value">${pct(d.attended, d.totals.registered)}%</span><div class="mini-progress"><div style="width:${pct(d.attended, d.totals.registered)}%"></div></div></div>
      </div>
      <div class="grid-2">
        <section class="card"><h2>Most attended training courses</h2>
          ${barList(d.most.map(({ c, st }) => ({ label: c.title, value: st.attended, sub: `· ${st.rate}%` })), { empty: 'No attendance recorded yet.' })}</section>
        <section class="card"><h2>Training records by category</h2><p class="muted small">Completed training records in employee profiles, including manual entries.</p>
          ${barList(d.byCat, { empty: 'No training records yet.' })}</section>
        <section class="card"><h2>Training participation by department</h2><p class="muted small">Attendance records, with employees who participated out of headcount.</p>
          ${barList(d.byDept.map(g => ({ label: g.label, value: g.value, sub: `· ${g.participants}/${g.headcount} staff` })))}</section>
        <section class="card"><h2>Training participation by position</h2><p class="muted small">Attendance records, with employees who participated out of headcount.</p>
          ${barList(d.byPos.slice(0, 12).map(g => ({ label: g.label, value: g.value, sub: `· ${g.participants}/${g.headcount}` })))}</section>
      </div>
      <section class="card"><div class="section-head"><div><h2>Training attendance trends by year</h2><p class="muted small">All years. Bars show marked attendance; the darker part is Present + Late.</p></div></div>
        ${d.byYear.length ? `<div class="col-chart" role="img" aria-label="Attendance by year">${d.byYear.map(([y, o]) => {
          const m = o.Present + o.Late + o.Absent + o.Excused; const a = o.Present + o.Late;
          return `<div class="col"><div class="col-val">${a}/${m}</div><div class="col-bar" style="height:${(m / maxYear) * 160}px"><div class="col-fill" style="height:${m ? (a / m) * 100 : 0}%"></div></div><div class="col-lbl">${y}</div><div class="col-sub">${plural(o.courses, 'course')} · ${pct(a, m)}%</div></div>`;
        }).join('')}</div>` : '<p class="muted small">No dated courses yet.</p>'}
      </section>`;
    $('#rYear').addEventListener('change', e => { s.year = e.target.value; drawTrainingReport(); });
  }

  const employeeSummaryHeaders = ['Employee Name', 'Employee ID', 'Position', 'Department', 'Training Courses', 'Certifications', 'Conferences', 'Organizations', 'Special Projects', 'Most Recent Training', 'Most Recent Training Date'];
  function employeeSummaryRows(dept) {
    return db.employees.filter(e => !dept || e.department === dept).sort((a, b) => a.name.localeCompare(b.name)).map(e => {
      const s = devSummary(e);
      return { e, cells: [e.name, e.empId, e.position, e.department, s.trainings, s.certifications, s.conferences, s.organizations, s.projects, s.latest ? s.latest.title : '', s.latest ? s.latest.date : ''] };
    });
  }
  function drawEmployeeReport() {
    const s = ui.reports;
    const emps = [...db.employees].sort((a, b) => a.name.localeCompare(b.name));
    const depts = uniqSorted(db.employees.map(e => e.department));
    $('#reportBody').innerHTML = `
      <div class="toolbar report-toolbar">
        <label class="inline-label grow">Employee <select id="rEmp">${optionList(emps.map(e => ({ value: e.id, label: `${e.name} (${e.empId})` })), s.empId, 'All employees — summary table')}</select></label>
        ${s.empId ? `<a class="btn btn-ghost btn-sm" href="#/employee/${esc(s.empId)}">Open profile</a>` : `<label class="inline-label">Department <select id="rDept">${optionList(depts, s.dept, 'All departments')}</select></label>`}
      </div><div id="empReport"></div>`;
    $('#rEmp').addEventListener('change', e => { s.empId = e.target.value; drawEmployeeReport(); });
    const rd = $('#rDept'); if (rd) rd.addEventListener('change', e => { s.dept = e.target.value; drawEmployeeReport(); });
    const out = $('#empReport');
    if (s.empId) { out.innerHTML = `<div class="report-doc">${employeeReportHTML(empById(s.empId))}</div>`; return; }
    const rows = employeeSummaryRows(s.dept);
    out.innerHTML = `<section class="card"><h2>Employee professional development summary</h2><p class="muted small">Select an employee to see their full report: training history, certifications, conferences, development summary, and resume information.</p>
      ${rows.length ? `<div class="table-wrap"><table class="table table-cards"><thead><tr><th>Employee</th><th>Department</th><th class="num">Trainings</th><th class="num">Certifications</th><th class="num">Conferences</th><th class="num">Organizations</th><th class="num">Projects</th><th>Most recent training</th></tr></thead>
      <tbody>${rows.map(({ e, cells }) => `<tr class="row-click" data-pick="${esc(e.id)}"><td data-label="Employee"><div class="person">${avatar(e, 'sm')}<div><button type="button" class="link-btn strong" data-pick="${esc(e.id)}">${esc(e.name)}</button><div class="muted small">${esc(e.position)}</div></div></div></td>
        <td data-label="Department">${esc(e.department)}</td>${cells.slice(4, 9).map((v, i) => `<td class="num" data-label="${employeeSummaryHeaders[4 + i]}">${v}</td>`).join('')}
        <td data-label="Most recent training">${cells[9] ? `${esc(cells[9])}<div class="muted small">${esc(fmtDate(cells[10]))}</div>` : '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table></div>` : emptyState('No employees in this department')}</section>`;
    out.addEventListener('click', ev => { const p = ev.target.closest('[data-pick]'); if (p) { s.empId = p.dataset.pick; drawEmployeeReport(); window.scrollTo(0, 0); } });
  }
  function employeeReportHTML(e) {
    const s = devSummary(e);
    const r = e.resume;
    const tbl = (headers, rows, empty) => rows.length ? `<div class="table-wrap"><table class="table ptable">${`<thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>`}<tbody>${rows.map(row => `<tr>${row.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="muted small">${empty}</p>`;
    return `
      <section class="card report-section"><div class="report-id">${avatar(e, 'lg')}<div><h2>${esc(e.name)} ${sampleTag(e.isSample)}</h2>
        <p class="muted">${esc(e.position)} · ${esc(e.department)} · ${esc(e.empId)} · ${esc(e.status)}${e.dateHired ? ' · Hired ' + esc(fmtDate(e.dateHired)) : ''}</p>
        <p class="muted small">${[e.email, e.phone].filter(Boolean).map(esc).join(' · ')}</p></div></div></section>
      <section class="card report-section"><h2>Professional development summary</h2>
        <div class="stat-grid stat-grid-6 compact">
          <div class="stat-card"><span class="stat-label">Training courses</span><span class="stat-value">${s.trainings}</span></div>
          <div class="stat-card"><span class="stat-label">Certifications</span><span class="stat-value">${s.certifications}</span></div>
          <div class="stat-card"><span class="stat-label">Conferences</span><span class="stat-value">${s.conferences}</span></div>
          <div class="stat-card"><span class="stat-label">Organizations</span><span class="stat-value">${s.organizations}</span></div>
          <div class="stat-card"><span class="stat-label">Special projects</span><span class="stat-value">${s.projects}</span></div>
          <div class="stat-card"><span class="stat-label">Most recent training</span><span class="stat-title small">${s.latest ? esc(s.latest.title) : '—'}</span><span class="muted small">${s.latest ? esc(fmtDate(s.latest.date)) : ''}</span></div>
        </div></section>
      <section class="card report-section"><h2>Training history</h2>
        ${tbl(['Training Course', 'Date/Year Completed', 'Training Category', 'Attendance', 'Notes'], [...e.trainings].sort(byDateDesc('date')).map(t => [t.title, fmtDate(t.date), t.category, t.courseId ? t.attendance : 'Manual entry', t.notes]), 'No training records.')}</section>
      <section class="card report-section"><h2>Certifications</h2>
        ${tbl(['Certification', 'Date/Year Completed', 'Provider', 'Notes'], [...e.certifications].sort(byDateDesc('date')).map(c => [c.name, fmtDate(c.date), c.provider, c.notes]), 'No certifications.')}</section>
      <section class="card report-section"><h2>Conferences attended</h2>
        ${tbl(['Conference', 'Date/Year Completed', 'Training Category', 'Notes'], [...e.conferences].sort(byDateDesc('date')).map(c => [c.title, fmtDate(c.date), c.category, c.notes]), 'No conferences.')}</section>
      <section class="card report-section"><h2>Organizations</h2>
        ${tbl(['Organization', 'Date Joined', 'Status', 'Notes'], e.organizations.map(o => [o.name, fmtDate(o.joined), o.status, o.notes]), 'No organizations.')}</section>
      <section class="card report-section"><h2>Special projects</h2>
        ${tbl(['Project', 'Category', 'Role', 'Period', 'Status'], [...e.projects].sort(byDateDesc('start')).map(p => [p.title, p.category, p.role, `${fmtDate(p.start)} – ${p.end ? fmtDate(p.end) : 'present'}`, p.status]), 'No special projects.')}</section>
      <section class="card report-section"><h2>Resume information</h2>
        <h3 class="h3">Professional summary</h3><p class="pre">${r.summary ? esc(r.summary) : '<span class="muted">Not provided.</span>'}</p>
        ${r.objective ? `<h3 class="h3">Career objectives</h3><p class="pre">${esc(r.objective)}</p>` : ''}
        ${r.background ? `<h3 class="h3">Relevant professional background</h3><p class="pre">${esc(r.background)}</p>` : ''}
        <h3 class="h3">Educational background</h3>
        ${tbl(['School / Institution', 'Degree / Qualification', 'Field of Study', 'Year Completed'], r.education.map(x => [x.school, x.degree, x.field, x.year]), 'No education entries.')}
        <h3 class="h3">Previous employment</h3>
        ${tbl(['Company / Organization', 'Position', 'Employment Period', 'Responsibilities'], r.employment.map(x => [x.company, x.position, x.period, x.responsibilities]), 'No previous employment recorded.')}
        <h3 class="h3">Relevant skills</h3>
        ${SKILL_TYPES.map(t => { const list = r.skills.filter(x => (x.type || 'Other Competency') === t); return list.length ? `<p><strong>${t === 'Other Competency' ? 'Other competencies' : t + ' skills'}:</strong> ${list.map(x => esc(x.name) + (x.level ? ` (${esc(x.level)})` : '')).join(', ')}</p>` : ''; }).join('') || '<p class="muted small">No skills listed.</p>'}
      </section>`;
  }
  function employeeReportCSV(e) {
    const s = devSummary(e), r = e.resume;
    return [
      ['Employee Report', e.name, `Generated ${new Date().toLocaleString()}`], [],
      ['Employee information'], ['Field', 'Value'],
      ['Employee Name', e.name], ['Employee ID', e.empId], ['Position', e.position], ['Department', e.department], ['Employment Status', e.status],
      ['Date Hired', e.dateHired], ['Email', e.email], ['Contact Number', e.phone], [],
      ['Professional development summary'], ['Metric', 'Value'],
      ['Training courses attended', s.trainings], ['Certifications', s.certifications], ['Conferences attended', s.conferences],
      ['Organizations', s.organizations], ['Special projects', s.projects], ['Most recent training', s.latest ? `${s.latest.title} (${s.latest.date})` : ''], [],
      ['Training history'], ['Training Course', 'Date/Year Completed', 'Training Category', 'Attendance Status', 'Notes'],
      ...[...e.trainings].sort(byDateDesc('date')).map(t => [t.title, t.date, t.category, t.courseId ? t.attendance : 'Manual entry', t.notes]), [],
      ['Certifications'], ['Certification', 'Date/Year Completed', 'Provider', 'Notes'], ...e.certifications.map(c => [c.name, c.date, c.provider, c.notes]), [],
      ['Conferences attended'], ['Conference', 'Date/Year Completed', 'Training Category', 'Notes'], ...e.conferences.map(c => [c.title, c.date, c.category, c.notes]), [],
      ['Organizations'], ['Organization', 'Date Joined', 'Status', 'Notes'], ...e.organizations.map(o => [o.name, o.joined, o.status, o.notes]), [],
      ['Special projects'], ['Project', 'Category', 'Role', 'Date Started', 'Date Completed', 'Status', 'Contributions'], ...e.projects.map(p => [p.title, p.category, p.role, p.start, p.end, p.status, p.contributions]), [],
      ['Resume — summary'], ['Section', 'Text'], ['Professional summary', r.summary], ['Career objectives', r.objective], ['Professional background', r.background], [],
      ['Resume — education'], ['School / Institution', 'Degree / Qualification', 'Field of Study', 'Year Completed'], ...r.education.map(x => [x.school, x.degree, x.field, x.year]), [],
      ['Resume — previous employment'], ['Company', 'Position', 'Period', 'Responsibilities', 'Relevant Experience'], ...r.employment.map(x => [x.company, x.position, x.period, x.responsibilities, x.experience]), [],
      ['Resume — skills'], ['Skill', 'Type', 'Proficiency'], ...r.skills.map(x => [x.name, x.type, x.level])
    ];
  }

  /* ================================================================
   * Data menu (sample data, backup, reset)
   * ================================================================ */
  function openDataMenu() {
    const bytes = (() => { try { return new Blob([JSON.stringify(db)]).size; } catch (e) { return 0; } })();
    const sE = db.employees.filter(e => e.isSample).length, sC = db.courses.filter(c => c.isSample).length;
    const m = openModal({
      title: 'Data & Sample Records', size: 'md',
      body: `<p>All records are saved in this browser using LocalStorage. They stay after refreshing or reopening, but they are not shared with other browsers or devices.</p>
        <dl class="mini-dl data-dl"><div><dt>Employees</dt><dd>${db.employees.length} (${sE} sample)</dd></div><div><dt>Training courses</dt><dd>${db.courses.length} (${sC} sample)</dd></div>
          <div><dt>Storage used</dt><dd>${fmtBytes(bytes)} of about 5 MB</dd></div></dl>
        <p class="muted small">Fictional sample records are marked with a ${sampleTag(true)} tag. You can edit or delete any of them individually, or remove them all here.</p>
        <div class="data-actions">
          <button type="button" class="btn btn-secondary" data-a="rm-sample" ${sE + sC ? '' : 'disabled'}>Remove all sample data</button>
          <button type="button" class="btn btn-secondary" data-a="restore-sample">Restore sample data</button>
          <button type="button" class="btn btn-secondary" data-a="backup">${icon('download')}<span>Download backup (JSON)</span></button>
          <label class="btn btn-secondary file-btn">${icon('upload')}<span>Restore from backup</span><input type="file" accept=".json,application/json" data-a-file class="visually-hidden-input"></label>
          <button type="button" class="btn btn-danger" data-a="reset">Reset everything</button>
        </div>
        <p class="muted small">For real deployment with several users and uploaded files, use a backend database and file storage instead of LocalStorage.</p>`,
      footer: '<button type="button" class="btn btn-primary" data-close>Done</button>'
    });
    m.el.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-a]');
      if (!b) return;
      const a = b.dataset.a;
      if (a === 'rm-sample') {
        if (!await confirmDialog({ title: 'Remove sample data?', danger: true, confirmLabel: 'Remove sample data', message: `<p>Delete ${plural(sE, 'sample employee')} and ${plural(sC, 'sample training course')}? Your own records are kept.</p><p>Your employees’ training records from sample courses are kept as manual entries.</p>` })) return;
        const ids = new Set(db.employees.filter(e => e.isSample).map(e => e.id));
        db.employees = db.employees.filter(e => !e.isSample);
        db.courses.filter(c => c.isSample).forEach(c => { delete db.attendance[c.id]; delete ui.drafts[c.id]; });
        db.courses = db.courses.filter(c => !c.isSample);
        db.courses.forEach(c => { c.registered = c.registered.filter(id => !ids.has(id)); ids.forEach(id => { if (db.attendance[c.id]) delete db.attendance[c.id][id]; }); });
        resetHistoryFilters(); ui.reports.empId = '';
        syncAll(); saveDB(); m.close(); toast('Sample data removed.'); go('#/home');
      } else if (a === 'restore-sample') {
        const sample = buildSampleData();
        const haveE = new Set(db.employees.map(e => e.id)), haveC = new Set(db.courses.map(c => c.id));
        const addE = sample.employees.filter(e => !haveE.has(e.id)), addC = sample.courses.filter(c => !haveC.has(c.id));
        if (!addE.length && !addC.length) return toast('All sample records are already present.', 'info');
        db.employees.push(...addE);
        addC.forEach(c => { c.registered = c.registered.filter(id => empById(id)); db.courses.push(c); db.attendance[c.id] = {}; c.registered.forEach(id => { const v = sample.attendance[c.id][id]; if (v) db.attendance[c.id][id] = v; }); });
        sample.categories.forEach(ensureCategory);
        syncAll(); saveDB(); m.close(); toast(`Restored ${plural(addE.length, 'sample employee')} and ${plural(addC.length, 'sample course')}.`); route();
      } else if (a === 'backup') {
        downloadFile(`training-tracker-backup-${todayISO()}.json`, JSON.stringify(db, null, 2), 'application/json');
        toast('Backup downloaded.');
      } else if (a === 'reset') {
        if (!await confirmDialog({ title: 'Reset everything?', danger: true, confirmLabel: 'Reset all data', message: '<p>This deletes <strong>all</strong> employees, courses, and attendance records in this browser and reloads the sample data. Download a backup first if you need your data.</p>' })) return;
        db = buildSampleData(); syncAll(); ui.drafts = {}; resetHistoryFilters(); ui.reports.empId = '';
        saveDB(); m.close(); toast('All data was reset to the sample records.'); go('#/home');
      }
    });
    $('[data-a-file]', m.el).addEventListener('change', ev => {
      const f = ev.target.files[0];
      if (!f) return;
      const fr = new FileReader();
      fr.onload = async () => {
        let data;
        try { data = normalizeDB(JSON.parse(fr.result)); } catch (e) { return toast('That file is not a valid backup from this application.', 'error'); }
        if (!await confirmDialog({ title: 'Restore backup?', danger: true, confirmLabel: 'Replace with backup', message: `<p>Replace all current data with the backup (${plural(data.employees.length, 'employee')}, ${plural(data.courses.length, 'course')})?</p>` })) return;
        db = data; syncAll(); ui.drafts = {}; resetHistoryFilters();
        if (saveDB()) toast('Backup restored.');
        m.close(); go('#/home');
      };
      fr.readAsText(f);
    });
  }

  /* ================================================================
   * Sample data (fictional)
   * ================================================================ */
  function buildSampleData() {
    const E = n => 'sample-emp-' + String(n).padStart(2, '0');
    const people = [
      [1, 'Andrea Villanueva', 'Human Resources Manager', 'Human Resources', 'Regular', '2016-06-13'],
      [2, 'Marco Dela Cruz', 'Senior Software Engineer', 'Information Technology', 'Regular', '2018-03-05'],
      [3, 'Bea Ramos', 'Training Specialist', 'Training and Development', 'Regular', '2019-08-19'],
      [4, 'Joshua Tan', 'Accountant', 'Finance', 'Regular', '2020-01-20'],
      [5, 'Kristine Mendoza', 'Marketing Coordinator', 'Marketing', 'Regular', '2021-02-01'],
      [6, 'Paolo Reyes', 'Operations Supervisor', 'Operations', 'Regular', '2015-11-09'],
      [7, 'Liza Navarro', 'Human Resources Assistant', 'Human Resources', 'Probationary', '2026-07-01'],
      [8, 'Daniel Ocampo', 'IT Support Specialist', 'Information Technology', 'Regular', '2022-05-16'],
      [9, 'Camille Aquino', 'Administrative Officer', 'Administration', 'Regular', '2017-09-25'],
      [10, 'Ramon Bautista', 'Safety Officer', 'Operations', 'Regular', '2019-04-08'],
      [11, 'Trisha Garcia', 'Software Engineer', 'Information Technology', 'Contractual', '2024-01-15'],
      [12, 'Nathan Lim', 'Finance Manager', 'Finance', 'On Leave', '2014-02-17']
    ];
    const D = {
      1: {
        summary: 'People leader with ten years of experience in talent management, employee relations, and HR policy. Builds practical systems that make development visible and fair.',
        objective: 'Strengthen the organization’s competency framework and succession planning.',
        background: 'Led the rollout of the current performance management cycle and the company’s first learning needs analysis.',
        edu: [['Northfield State University', 'Master of Arts', 'Industrial and Organizational Psychology', '2015'], ['Northfield State University', 'Bachelor of Science', 'Psychology', '2010']],
        jobs: [['Brightline Retail Corp. (fictional)', 'HR Generalist', '2011 – 2016', 'Recruitment, onboarding, payroll coordination, and employee relations for 300 staff across five branches.', 'Designed a structured interview guide that cut time-to-hire by about a third.']],
        skills: [['Technical', 'HRIS administration', 'Advanced'], ['Technical', 'Compensation benchmarking', 'Intermediate'], ['Professional', 'Employee relations', 'Expert'], ['Professional', 'Policy writing', 'Advanced'], ['Other Competency', 'Mediation', '']],
        conf: [['Regional HR Leaders Summit', '2025', 'Leadership and Management', 'Panel speaker on hybrid-work policies.'], ['People Analytics Forum', '2024-09', 'Professional Development', '']],
        cert: [['Certified Human Resource Professional', '2019', 'HR Certification Board (fictional)', 'Renewal due 2027.'], ['Workplace Investigation Certificate', '2022-03-10', 'Institute of Labor Practice (fictional)', '']],
        org: [['National HR Practitioners Network', '2016', 'Active', 'Chapter secretary 2024–2026.']],
        proj: [['Competency Framework 2.0', 'Rebuilt the competency matrix for all job families and linked it to training plans.', 'Internal Initiative', 'Project Lead', '2025-02-03', '2025-11-28', 'Completed', 'Defined 42 competencies; adopted by every department.', '']],
        others: [['Hobby', 'Long-distance running', 'Completed two half marathons.', ''], ['Personal Development', 'Leadership book club', 'Facilitates a monthly session for managers.', '2025']],
        manual: [['Strategic HR Management Program', '2018', 'Leadership and Management', 'Completed before joining the training tracker.']]
      },
      2: {
        summary: 'Backend engineer focused on reliable internal systems, data integrations, and mentoring junior developers.',
        objective: 'Grow into a technical lead role for the internal platforms team.',
        background: 'Maintains the payroll integration and the employee self-service portal.',
        edu: [['Eastbay Institute of Technology', 'Bachelor of Science', 'Computer Science', '2017']],
        jobs: [['Pixelworks Studio (fictional)', 'Junior Developer', '2017 – 2018', 'Built REST APIs and automated tests for client web apps.', '']],
        skills: [['Technical', 'Python', 'Expert'], ['Technical', 'PostgreSQL', 'Advanced'], ['Technical', 'Cloud deployment', 'Intermediate'], ['Professional', 'Code review and mentoring', 'Advanced']],
        conf: [['DevCon Philippines Regional Meetup', '2025-07', 'Technical Training', 'Attended sessions on API security.']],
        cert: [['Cloud Practitioner Foundations', '2023', 'CloudLearn Academy (fictional)', ''], ['Secure Coding Essentials', '2025-05-20', 'AppSec Institute (fictional)', '']],
        org: [['Software Engineers Guild (fictional)', '2019', 'Active', '']],
        proj: [['Self-Service Leave Portal', 'Replaced paper leave forms with an internal web portal.', 'Process Improvement', 'Lead Developer', '2024-03-01', '2024-09-15', 'Completed', 'Cut leave processing from three days to same-day approval.', ''],
          ['Open-source scheduling library', 'Personal project for shift scheduling in small clinics.', 'Passion Project', 'Maintainer', '2025-01-10', '', 'In Progress', '', '']],
        others: [['Hobby', 'Chess', '', ''], ['Relevant Skill', 'Technical writing', 'Writes the team’s engineering handbook.', '']],
        manual: []
      },
      3: {
        summary: 'Training specialist who designs blended learning programs and measures their impact on performance.',
        objective: '', background: 'Coordinates the annual training calendar and the onboarding program.',
        edu: [['Southridge College', 'Bachelor of Secondary Education', 'English', '2016']],
        jobs: [['LearnWell Tutorial Center (fictional)', 'Instructional Designer', '2016 – 2019', 'Developed modules and assessments for adult learners.', 'Introduced micro-learning videos for review sessions.']],
        skills: [['Technical', 'E-learning authoring tools', 'Advanced'], ['Professional', 'Facilitation', 'Expert'], ['Professional', 'Training needs analysis', 'Advanced'], ['Other Competency', 'Public speaking', '']],
        conf: [['Learning and Development Conference', '2025-10', 'Professional Development', ''], ['Instructional Design Week', '2024', 'Professional Development', 'Workshop on evaluating training ROI.']],
        cert: [['Certified Training Facilitator', '2021', 'Training Professionals Association (fictional)', '']],
        org: [['Training Professionals Association (fictional)', '2020', 'Active', ''], ['Toastmasters-style Speakers Club (fictional)', '2018', 'Inactive', '']],
        proj: [['New Hire Onboarding Revamp', 'Redesigned the first 30 days of onboarding with buddy assignments and checkpoints.', 'Internal Initiative', 'Program Designer', '2025-06-02', '', 'In Progress', '', 'Pilot with Operations first.']],
        others: [['Personal Interest', 'Podcasting', 'Hosts an internal learning podcast.', ''], ['Personal Development', 'Coaching certification (in progress)', '', '2026']],
        manual: [['Train-the-Trainer Workshop', '2020', 'Professional Development', '']]
      },
      4: {
        summary: 'Accountant handling payables, reconciliations, and monthly close with a focus on accuracy and controls.',
        objective: 'Prepare for the CPA board exam and move into financial analysis.', background: '',
        edu: [['Northfield State University', 'Bachelor of Science', 'Accountancy', '2019']],
        jobs: [],
        skills: [['Technical', 'Spreadsheet modeling', 'Advanced'], ['Technical', 'Accounting software', 'Intermediate'], ['Professional', 'Attention to detail', '']],
        conf: [], cert: [['Bookkeeping NC III (fictional)', '2019', 'Skills Authority (fictional)', '']],
        org: [['Junior Accountants Circle (fictional)', '2020', 'Active', '']],
        proj: [['Month-end Close Checklist', 'Standardized the close checklist and reconciliation templates.', 'Process Improvement', 'Contributor', '2025-01-06', '2025-03-31', 'Completed', 'Close now finishes two days earlier.', '']],
        others: [['Hobby', 'Basketball', '', '']], manual: []
      },
      5: {
        summary: 'Marketing coordinator managing campaigns, content calendars, and brand consistency across channels.',
        objective: '', background: '',
        edu: [['Southridge College', 'Bachelor of Arts', 'Communication', '2020']],
        jobs: [['Kite Media Agency (fictional)', 'Social Media Associate', '2020 – 2021', 'Managed posting schedules and community replies for retail clients.', '']],
        skills: [['Technical', 'Graphic design tools', 'Intermediate'], ['Technical', 'Web analytics', 'Intermediate'], ['Professional', 'Copywriting', 'Advanced']],
        conf: [['Digital Marketing Expo', '2025-03', 'Professional Development', '']],
        cert: [['Content Marketing Fundamentals', '2024', 'MarketSkills Online (fictional)', '']],
        org: [], proj: [['Employer Branding Campaign', 'Careers page refresh and employee story series.', 'Internal Initiative', 'Campaign Coordinator', '2026-01-12', '', 'In Progress', '', '']],
        others: [['Hobby', 'Photography', 'Shoots internal event photos.', '']], manual: []
      },
      6: {
        summary: 'Operations supervisor overseeing daily warehouse operations, shift planning, and safety compliance for 40 staff.',
        objective: '', background: 'Ten years in logistics operations.',
        edu: [['Eastbay Institute of Technology', 'Bachelor of Science', 'Industrial Engineering', '2014']],
        jobs: [['Swiftmove Logistics (fictional)', 'Shift Lead', '2014 – 2015', 'Coordinated loading schedules and inventory counts.', '']],
        skills: [['Technical', 'Lean operations', 'Advanced'], ['Professional', 'Team leadership', 'Advanced'], ['Professional', 'Shift planning', 'Expert']],
        conf: [['Supply Chain Operations Forum', '2024-11', 'Technical Training', '']],
        cert: [['Lean Six Sigma Yellow Belt', '2021', 'Quality Institute (fictional)', '']],
        org: [['Logistics Professionals Society (fictional)', '2017', 'Lapsed', 'Renew membership in 2027.']],
        proj: [['5S Warehouse Program', 'Introduced 5S audits in the main warehouse.', 'Process Improvement', 'Project Lead', '2023-05-01', '2023-12-15', 'Completed', 'Picking errors dropped noticeably after six months.', '']],
        others: [['Hobby', 'Woodworking', '', '']], manual: []
      },
      7: {
        summary: 'HR assistant supporting recruitment, onboarding paperwork, and records management.', objective: 'Build a career in learning and development.', background: '',
        edu: [['Southridge College', 'Bachelor of Science', 'Psychology', '2026']],
        jobs: [], skills: [['Technical', 'Office productivity tools', 'Advanced'], ['Professional', 'Records management', 'Intermediate']],
        conf: [], cert: [], org: [], proj: [],
        others: [['Personal Interest', 'Volunteer tutoring', 'Weekend reading program for children.', '']], manual: []
      },
      8: {
        summary: 'IT support specialist handling device setup, help desk tickets, and user training.', objective: '', background: '',
        edu: [['Eastbay Institute of Technology', 'Diploma', 'Information Technology', '2021']],
        jobs: [['Cornerstone Computers (fictional)', 'Technician', '2021 – 2022', 'Hardware repair and network setup for small offices.', '']],
        skills: [['Technical', 'Network troubleshooting', 'Advanced'], ['Technical', 'Endpoint management', 'Intermediate'], ['Professional', 'Customer service', 'Advanced']],
        conf: [], cert: [['IT Support Fundamentals', '2022', 'TechPath Academy (fictional)', '']],
        org: [], proj: [['Help Desk Knowledge Base', 'Wrote 60 self-help articles for common issues.', 'Internal Initiative', 'Author', '2025-08-04', '', 'In Progress', '', '']],
        others: [['Hobby', 'Building custom keyboards', '', '']], manual: []
      },
      9: {
        summary: 'Administrative officer coordinating procurement, facilities, and document control.', objective: '', background: '',
        edu: [['Northfield State University', 'Bachelor of Science', 'Office Administration', '2016']],
        jobs: [], skills: [['Technical', 'Document management systems', 'Advanced'], ['Professional', 'Vendor coordination', 'Advanced']],
        conf: [], cert: [['Records Management Certificate', '2020', 'Archives Institute (fictional)', '']],
        org: [['Office Professionals Association (fictional)', '2018', 'Active', '']], proj: [],
        others: [['Hobby', 'Baking', '', ''], ['Personal Development', 'Spanish lessons', 'Evening classes.', '2026']], manual: []
      },
      10: {
        summary: 'Safety officer responsible for hazard assessments, incident investigation, and safety training.', objective: '', background: '',
        edu: [['Eastbay Institute of Technology', 'Bachelor of Science', 'Environmental Science', '2018']],
        jobs: [['Greenbuild Contractors (fictional)', 'Safety Inspector', '2018 – 2019', 'Site inspections and toolbox talks.', '']],
        skills: [['Technical', 'Hazard identification', 'Expert'], ['Technical', 'Incident investigation', 'Advanced'], ['Professional', 'Training delivery', 'Advanced']],
        conf: [['Occupational Safety Congress', '2025-05', 'Safety and Compliance', '']],
        cert: [['Basic Occupational Safety and Health', '2019', 'Safety Council (fictional)', ''], ['Standard First Aid Instructor', '2023', 'Red Shield Training (fictional)', 'Valid until 2026-12.']],
        org: [['Safety Practitioners League (fictional)', '2019', 'Active', '']],
        proj: [['Near-Miss Reporting App', 'Simple form and dashboard for near-miss reports.', 'Innovation', 'Product Owner', '2024-02-05', '2024-06-28', 'Completed', 'Near-miss reports tripled in the first quarter.', '']],
        others: [['Hobby', 'Mountain hiking', '', '']], manual: []
      },
      11: {
        summary: 'Software engineer building front-end features for internal tools.', objective: 'Deepen accessibility and testing skills.', background: '',
        edu: [['Northfield State University', 'Bachelor of Science', 'Information Technology', '2023']],
        jobs: [], skills: [['Technical', 'JavaScript', 'Advanced'], ['Technical', 'Accessibility testing', 'Intermediate'], ['Professional', 'Agile collaboration', '']],
        conf: [['Front-End Developers Meetup', '2026-04', 'Software and Technology', '']], cert: [], org: [],
        proj: [['Design System Starter', 'Shared component library for internal apps.', 'Innovation', 'Developer', '2026-05-04', '', 'In Progress', '', '']],
        others: [['Hobby', 'Digital illustration', '', '']], manual: []
      },
      12: {
        summary: 'Finance manager leading budgeting, financial reporting, and audit coordination.', objective: '', background: 'Fifteen years in corporate finance.',
        edu: [['Northfield State University', 'Master in Business Administration', 'Finance', '2012'], ['Northfield State University', 'Bachelor of Science', 'Accountancy', '2008']],
        jobs: [['Harborview Holdings (fictional)', 'Senior Financial Analyst', '2009 – 2014', 'Budget consolidation and variance analysis.', '']],
        skills: [['Technical', 'Financial reporting', 'Expert'], ['Professional', 'Budget planning', 'Expert'], ['Professional', 'Stakeholder communication', 'Advanced']],
        conf: [['Finance Leaders Roundtable', '2024', 'Leadership and Management', '']],
        cert: [['Certified Public Accountant (fictional sample)', '2008', 'Board of Accountancy (fictional)', '']],
        org: [['Finance Executives Circle (fictional)', '2015', 'Active', '']], proj: [], others: [], manual: [['Advanced Budgeting Seminar', '2017', 'Professional Development', '']]
      }
    };
    const employees = people.map(([n, name, position, department, status, dateHired]) => {
      const d = D[n];
      const first = name.split(' ')[0].toLowerCase(), last = name.split(' ').slice(-1)[0].toLowerCase();
      const r = (p, i) => `${p}-${n}-${i}`;
      return normEmp({
        id: E(n), empId: 'EMP-' + String(n).padStart(4, '0'), name, position, department, status, dateHired,
        email: `${first}.${last}@example.com`, phone: `+63 917 000 ${String(n).padStart(4, '0')}`,
        address: 'Sample address — fictional', emergency: '', notes: 'Fictional sample record for demonstration.',
        isSample: true, createdAt: 1700000000000 + n,
        resume: {
          summary: d.summary, objective: d.objective, background: d.background,
          education: d.edu.map((x, i) => ({ id: r('edu', i), school: x[0], degree: x[1], field: x[2], year: x[3] })),
          employment: d.jobs.map((x, i) => ({ id: r('job', i), company: x[0], position: x[1], period: x[2], responsibilities: x[3], experience: x[4] })),
          skills: d.skills.map((x, i) => ({ id: r('sk', i), type: x[0], name: x[1], level: x[2] }))
        },
        conferences: d.conf.map((x, i) => ({ id: r('cf', i), title: x[0], date: x[1], category: x[2], notes: x[3] })),
        certifications: d.cert.map((x, i) => ({ id: r('ct', i), name: x[0], date: x[1], provider: x[2], notes: x[3] })),
        organizations: d.org.map((x, i) => ({ id: r('og', i), name: x[0], joined: x[1], status: x[2], notes: x[3] })),
        projects: d.proj.map((x, i) => ({ id: r('pj', i), title: x[0], description: x[1], category: x[2], role: x[3], start: x[4], end: x[5], status: x[6], contributions: x[7], notes: x[8] })),
        others: d.others.map((x, i) => ({ id: r('ot', i), category: x[0], title: x[1], details: x[2], date: x[3] })),
        trainings: d.manual.map((x, i) => ({ id: r('mt', i), courseId: null, title: x[0], date: x[1], category: x[2], notes: x[3] }))
      });
    });
    const ALL = people.map(p => p[0]);
    // [id, title, category, description, provider, date, start, end, venue, status, notes, registered (numbers), attendance letters]
    const C = [
      ['01', 'Workplace Safety and Emergency Preparedness', 'Safety and Compliance', 'Fire safety, evacuation routes, incident reporting, and the emergency response plan for all staff.', 'Safety Office', '2026-02-18', '08:30', '12:00', 'Main Conference Hall', 'Completed', 'Annual mandatory refresher.', ALL, 'PPLPPPPPAPPE'],
      ['02', 'Data Privacy Compliance Essentials', 'Safety and Compliance', 'Handling personal information, consent, data breach response, and records retention.', 'Legal and Compliance Unit', '2026-04-22', '13:00', '16:30', 'Training Room A', 'Completed', '', [1, 2, 3, 4, 7, 8, 9, 11, 12], 'PPPLPPAPE'],
      ['03', 'Leading High-Performance Teams', 'Leadership and Management', 'Goal setting, delegation, and running effective one-on-ones for people managers.', 'Peak Leadership Partners (fictional)', '2026-06-10', '09:00', '17:00', 'Executive Boardroom', 'Completed', 'Includes a 30-day action plan.', [1, 2, 6, 10, 12], 'PPPLE'],
      ['04', 'Business Writing and Email Etiquette', 'Communication Skills', 'Clear, concise writing for emails, memos, and reports.', 'Training and Development', '2026-08-05', '13:30', '16:30', 'Training Room B', 'Completed', '', [3, 4, 5, 7, 9, 11], 'PPLPAP'],
      ['05', 'Advanced Spreadsheets for Reporting', 'Software and Technology', 'Lookups, pivot tables, and dashboards for monthly reporting.', 'Training and Development', '2025-10-15', '09:00', '12:00', 'Computer Lab', 'Completed', '', [1, 4, 5, 9, 12], 'PPPAP'],
      ['06', 'Cloud Fundamentals Workshop', 'Technical Training', 'Core cloud concepts, shared responsibility, and cost basics.', 'CloudLearn Academy (fictional)', '2026-11-26', '09:00', '16:00', 'Computer Lab', 'Completed', 'Hands-on lab included.', [2, 8, 11], 'PLP'],
      ['07', 'Coaching and Feedback Skills', 'Professional Development', 'Practical coaching conversations and giving balanced feedback.', 'Training and Development', '2026-12-13', '13:00', '17:00', 'Training Room A', 'Ongoing', '', [1, 3, 6, 7, 10], 'PP L '],
      ['08', 'Standard First Aid and Basic Life Support', 'Safety and Compliance', 'Two-day certification course on first aid and CPR.', 'Red Shield Training (fictional)', '2027-01-21', '08:00', '17:00', 'Main Conference Hall', 'Upcoming', 'Wear comfortable clothes.', [6, 7, 9, 10, 11], ''],
      ['09', 'Mindfulness and Stress Management', 'Personal Development', 'Simple techniques for focus, rest, and managing workload stress.', 'Wellness Committee', '2025-11-20', '15:00', '17:00', 'Training Room B', 'Completed', '', [2, 3, 5, 6, 8, 12], 'PAPPLE'],
      ['10', 'Records Management Procedures', 'Administrative Training', 'Filing standards, retention schedules, and document control.', 'Administration', '2026-03-11', '09:00', '11:00', 'Training Room A', 'Cancelled', 'Cancelled due to venue conflict; to be rescheduled.', [7, 9], '']
    ];
    const map = { P: 'Present', A: 'Absent', L: 'Late', E: 'Excused' };
    const attendance = {};
    const courses = C.map(([id, title, category, description, provider, date, start, end, venue, status, notes, reg, marks]) => {
      const cid = 'sample-crs-' + id;
      attendance[cid] = {};
      reg.forEach((n, i) => { const s = map[(marks || '')[i]]; if (s) attendance[cid][E(n)] = s; });
      return normCourse({ id: cid, title, category, description, provider, date, start, end, venue, status, notes, registered: reg.map(E), isSample: true, createdAt: 1700000000000 + +id });
    });
    return { version: 1, employees, courses, attendance, categories: [...DEFAULT_CATEGORIES], prefs: {} };
  }

  /* ================================================================
   * Init
   * ================================================================ */
  function init() {
    loadDB();
    buildNav();
    window.addEventListener('hashchange', route);
    window.addEventListener('beforeunload', e => {
      const dirty = db.courses.some(c => draftChanges(c).length);
      if (dirty) { e.preventDefault(); e.returnValue = ''; }
    });
    // Re-read storage if another tab changes the data
    window.addEventListener('storage', e => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try { db = normalizeDB(JSON.parse(e.newValue)); syncAll(); route(); toast('Data was updated in another tab.', 'info'); } catch (_) { /* ignore */ }
    });
    route();
    if (startupNotice) toast(startupNotice, 'warn', 8000);
    if (!storageOK) toast('Browser storage is unavailable, so changes will not be kept after this page closes.', 'warn', 8000);
  }
  init();
})();
