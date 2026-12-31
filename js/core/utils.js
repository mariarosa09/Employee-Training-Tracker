/* Core utilities: small pure helpers shared by models, views and controllers. */
(function (App) {
  'use strict';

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
    if (!s) return '';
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
  /** "2012-2016", or "Started 2012" / "Ended 2016" when only one year is known. */
  function yearSpan(start, end, endWord = 'Ended') {
    const from = yearOf(start), to = yearOf(end);
    return from && to ? `${from}-${to}` : from ? `Started ${from}` : to ? `${endWord} ${to}` : '';
  }
  /** Start and end year of a job. Older records hold one typed text ("2016 – 2019"), so the years are read from it. */
  function jobYears(x) {
    if (x.yearStart || x.year) return { yearStart: yearOf(x.yearStart), year: yearOf(x.year) };
    const found = str(x.period).match(/\b(19|20)\d{2}\b/g) || [];
    return { yearStart: found[0] || '', year: found.length > 1 ? found[found.length - 1] : '' };
  }
  /** Employment period as shown. Older text with months or words in it ("Jan 2016 – Mar 2019") stays as typed until edited. */
  function jobPeriod(x) {
    const typed = str(x.period).trim();
    if (typed && !x.yearStart && !x.year && !/^\d{4}\s*[-–—]\s*\d{4}$/.test(typed)) return typed;
    const y = jobYears(x);
    return yearSpan(y.yearStart, y.year);
  }
  /** The three lines of an education entry: "Degree (Field of Study)", "Started-Ended" years, "University, country". Missing parts are left out. */
  function educationLines(x) {
    return {
      title: x.degree && x.field ? `${x.degree} (${x.field})` : str(x.degree || x.field),
      years: yearSpan(x.yearStart, x.year, 'Completed'),
      place: [x.school, x.country].filter(Boolean).join(', ')
    };
  }
  /** Education entries, newest first; one without an end year counts by its start year. */
  const newestEducation = list => [...list].sort((a, b) => dateKey(b.year || b.yearStart).localeCompare(dateKey(a.year || a.yearStart)));
  const byDateDesc = key => (a, b) => dateKey(b[key]).localeCompare(dateKey(a[key]));
  const byText = key => (a, b) => str(a[key]).localeCompare(str(b[key]));
  const byName = (a, b) => a.name.localeCompare(b.name);

  /* CSV helpers */
  function csvCell(v) {
    let s = str(v);
    if (/^[=+@\t\r]/.test(s) || /^-[^\d]/.test(s)) s = "'" + s; // guard against spreadsheet formula injection
    return '"' + s.replace(/"/g, '""') + '"';
  }
  const toCSV = rows => '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
  const fileSafe = s => str(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 24).replace(/-$/, '') || 'export';
  /** A long file name shortened in the middle, so its ending and file type stay visible. */
  const shortFile = (name, max = 26) => (str(name).length <= max ? str(name) : str(name).slice(0, max - 11).trimEnd() + '…' + str(name).slice(-10));

  /* Avatar colour + initials (deterministic per employee) */
  // Modern SaaS palette; white initials are 5:1+ on every colour (WCAG AA).
  const AVATAR_COLORS = ['#1c3a72', '#0f766e', '#7c3aed', '#c2410c', '#be185d', '#15803d', '#4f46e5', '#0369a1'];
  function hashStr(s) { let h = 0; for (const c of str(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
  const colorFor = id => AVATAR_COLORS[hashStr(id) % AVATAR_COLORS.length];
  function initials(name) {
    return str(name).split(/\s+/).filter(Boolean).filter((w, i, a) => i === 0 || i === a.length - 1)
      .map(w => w[0].toUpperCase()).join('') || '?';
  }

  /** Split a multi-line text into list items (one per line; typed bullets such as "-" or "•" are dropped). */
  const listLines = v => str(v).split('\n').map(l => l.replace(/^\s*[-*•·–]\s+/, '').trim()).filter(Boolean);

  /** Why a file can't be stored as a resume ('' when it is fine). */
  function resumeFileError(file) {
    if (!/\.(pdf|docx?|rtf|txt)$/i.test(file.name)) return 'Please choose a PDF, DOCX, DOC, RTF, or TXT file.';
    if (file.size > 2 * 1024 * 1024) return 'That file is larger than 2 MB, which is too large for browser storage in this prototype.';
    return '';
  }

  /* ---------- Sorting ---------- */
  /** Sorted copy of a list. valueOf returns text or a number; blank values always go last, whatever the direction. */
  function sortRows(list, valueOf, dir = 'asc', tie) {
    const sign = dir === 'desc' ? -1 : 1, blank = v => v === '' || v == null;
    return [...list].sort((a, b) => {
      const x = valueOf(a), y = valueOf(b);
      let r;
      if (blank(x) || blank(y)) r = blank(x) - blank(y);
      else r = sign * (typeof x === 'number' && typeof y === 'number' ? x - y : str(x).localeCompare(str(y)));
      return r || (tie ? tie(a, b) : 0);
    });
  }
  /** "date-desc" as { sort: 'date', dir: 'desc' }. */
  const splitSort = v => { const [sort, dir = 'asc'] = str(v).split('-'); return { sort, dir }; };

  /* ---------- Pagination ---------- */
  /** Entries per page in every list. The directory's photo cards set their own size. */
  const LIST_PAGE_SIZE = 15;
  /** Slice one page out of a list: { items, page, pages, total, from, to }. */
  function paginate(list, page = 1, per = LIST_PAGE_SIZE) {
    const pages = Math.max(1, Math.ceil(list.length / per));
    const p = Math.min(Math.max(1, Math.floor(page) || 1), pages);
    return { items: list.slice((p - 1) * per, p * per), page: p, pages, total: list.length, from: list.length ? (p - 1) * per + 1 : 0, to: Math.min(p * per, list.length) };
  }
  /** Current page held on a state object; it returns to page 1 whenever the filter key changes. */
  function pageFor(holder, filterKey) {
    if (holder._pageKey !== filterKey) { holder._pageKey = filterKey; holder.page = 1; }
    return holder.page || 1;
  }

  /** Dates of a special project: "Feb 3, 2025 – Nov 28, 2025", or "From Feb 3, 2025" without an end date. */
  function projectPeriod(p, none = 'Not set') {
    if (p.start && p.end) return `${fmtDate(p.start)} – ${fmtDate(p.end)}`;
    if (p.start) return `From ${fmtDate(p.start)}`;
    return p.end ? `Until ${fmtDate(p.end)}` : none;
  }
  /** Export columns whose values are drawn as coloured status pills. Organization membership stays plain text. */
  const isPillColumn = header => /status|attendance/i.test(header) && !/membership/i.test(header);
  /* The colour of a status pill (on screen, in print, PDF and Excel), matching the app's .badge-* colours. */
  const STATUS_TONE = {
    present: 'green', completed: 'green', active: 'green', regular: 'green', absent: 'red',
    late: 'amber', ongoing: 'amber', 'on-leave': 'amber', lapsed: 'amber', 'on-hold': 'amber', 'in-progress': 'amber',
    excused: 'slate', probationary: 'slate', planned: 'slate', upcoming: 'blue', honorary: 'blue',
    contractual: 'purple', 'part-time': 'purple', cancelled: 'gray', resigned: 'gray', inactive: 'gray', 'not-marked': 'gray'
  };
  const toneOf = v => STATUS_TONE[String(v || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')];
  /* With Supabase, employee photos and resume files live in Supabase Storage and the records keep only a reference:
     "sb:" + the file's path, "<team id>/photos|files/<random id>.<ext>" (see src/backend/supabase.ts). */
  const FILE_REF = /^sb:[0-9a-f-]{36}\/(photos|files)\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/;
  /** What an <img> shows for a stored photo: the photo itself (data URL), or the signed address of a stored file
   *  ('' until it is known, and the initials are shown meanwhile). */
  const photoSrc = v => (!v ? '' : FILE_REF.test(v) ? ((App.models.backend && App.models.backend.fileUrl && App.models.backend.fileUrl(v)) || '') : v);

  App.core.utils = {
    projectPeriod, educationLines, jobYears, jobPeriod, newestEducation, isPillColumn, toneOf, FILE_REF, photoSrc,
    sortRows, splitSort, LIST_PAGE_SIZE, paginate, pageFor, listLines, resumeFileError,
    $, $$, uid, str, norm, esc, pct, plural, uniqSorted, slug, todayISO, yearOf, dateKey,
    validDateOrYear, fmtDate, fmtTime, timeRange, fmtBytes, debounce, byDateDesc, byText, byName,
    csvCell, toCSV, fileSafe, shortFile, colorFor, initials
  };
})(window.App);
