/* View: print layouts and file downloads. */
(function (App) {
  'use strict';
  const { $, esc, plural, toCSV } = App.core.utils;
  const { toast } = App.views.components;

  function table(headers, rows) {
    return `<table class="ptable"><thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${headers.length}">No records match.</td></tr>`}</tbody></table>`;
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

  function download(name, content, type = 'text/csv;charset=utf-8') {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function exportCSV(filename, headers, rows, sectioned) {
    download(filename, toCSV(sectioned ? rows : [headers, ...rows]));
    toast(`Exported${sectioned ? '' : ' ' + plural(rows.length, 'record')} to ${filename}`);
  }

  App.views.print = { table, sections, print, download, exportCSV };
})(window.App);
