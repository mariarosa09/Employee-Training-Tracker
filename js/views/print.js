/* View: print layouts and file downloads. */
(function (App) {
  'use strict';
  const { $, esc, plural, toCSV, fmtDate } = App.core.utils;
  const { toast } = App.views.components;

  const isoDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  /** One printable cell: app date format, and status values as coloured pills. */
  function cell(v, statusCol, blank) {
    const tone = statusCol && App.views.pdf && App.views.pdf.toneOf(v);
    if (tone) return `<span class="pbadge pb-${tone}">${esc(v)}</span>`;
    const text = isoDate(v) ? fmtDate(v) : (v == null ? '' : String(v));
    return text.trim() ? esc(text) : blank ?? '<span class="pnone">Not set</span>';
  }
  /** blank: HTML for an empty cell (default "Not set"). */
  function table(headers, rows, cls = 'ptable', blank) {
    const status = headers.map(App.core.utils.isPillColumn);
    return `<table class="${cls}"><thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map((v, i) => `<td>${cell(v, status[i], blank)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${headers.length}">No records match.</td></tr>`}</tbody></table>`;
  }
  /** Convert a sectioned CSV-style array into printable tables. */
  function sections(rows) {
    let html = '', i = 0;
    while (i < rows.length) {
      const r = rows[i];
      if (!r.length) { i++; continue; }
      if (r.length === 1 && rows[i + 1] && rows[i + 1].length > 1) {
        const headers = rows[i + 1]; const body = [];
        i += 2;
        while (i < rows.length && rows[i].length) body.push(rows[i++]);
        html += `<h2 class="print-h2">${esc(r[0])}</h2>` + table(headers, body);
      } else { html += `<p class="print-meta">${esc(r.join(' · '))}</p>`; i++; }
    }
    return html;
  }
  function print(title, html, sub = '') {
    const root = $('#printRoot');
    const stamp = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    root.innerHTML = `<div class="print-doc">
      <div class="print-banner"><span class="pb-logo">TR</span><span class="pb-name"><strong>Training Record</strong><span>&amp; Resume Tracker</span></span>
        <span class="pb-stamp">Generated ${esc(stamp)}</span></div>
      <header class="print-head"><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</header>
      ${html}
      <footer class="print-foot">Training Record &amp; Resume Tracker · ${esc(title)} · ${esc(new Date().toLocaleString())}</footer></div>`;
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); root.innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => { window.print(); }, 60);
    toast('Print view opened. Choose “Save as PDF” in the print dialog to keep a copy.', 'info');
  }

  function download(name, content, type = 'text/csv;charset=utf-8') {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  /** CSV files use the same labels and date format as the app (e.g. Dec 13, 2026). */
  function exportCSV(filename, headers, rows, sectioned) {
    const appRows = rows.map(r => r.map(v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtDate(v) : v)));
    download(filename, toCSV(sectioned ? appRows : [headers, ...appRows]));
    toast(`Exported${sectioned ? '' : ' ' + plural(rows.length, 'record')} to ${filename}`);
  }

  /**
   * Styled Excel workbook (.xlsx): brand title band, blue header row, zebra rows, coloured statuses.
   * opts: { title, sub }. Same arguments as exportCSV otherwise; a .csv filename becomes .xlsx.
   */
  function exportExcel(filename, headers, rows, sectioned, opts = {}) {
    const appRows = rows.map(r => r.map(v => (isoDate(v) ? fmtDate(v) : v)));
    const X = App.views.xlsx;
    const blocks = sectioned ? X.blocksFromSections(appRows) : [{ kind: 'table', headers, rows: appRows }];
    const name = filename.replace(/\.csv$/i, '') + '.xlsx';
    download(name, X.build({ title: opts.title || 'Export', sub: opts.sub, blocks }));
    toast(`Exported${sectioned ? '' : ' ' + plural(rows.length, 'record')} to ${name}`);
  }
  /** Export as 'xlsx' or 'csv' with one call (kind comes from the Export menu). */
  function exportSheet(kind, filename, headers, rows, sectioned, opts) {
    return kind === 'xlsx' ? exportExcel(filename, headers, rows, sectioned, opts) : exportCSV(filename, headers, rows, sectioned);
  }

  App.views.print = { table, sections, print, download, exportCSV, exportExcel, exportSheet };
})(window.App);
