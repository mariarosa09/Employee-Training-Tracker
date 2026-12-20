/* View: charts for the reports, drawn with HTML and SVG. Values are printed beside the marks or shown on hover. */
(function (App) {
  'use strict';
  const { esc, pct, plural, slug } = App.core.utils;

  /** Attendance parts in a fixed order, so a status keeps its color and place in every chart. */
  const PARTS = ['Present', 'Late', 'Excused', 'Absent', 'Not marked'];
  const partsOf = o => PARTS.map(k => [k, k === 'Not marked' ? o.unmarked || 0 : o[k]]);
  const none = text => `<p class="muted small">${esc(text)}</p>`;
  const legend = names => `<ul class="ch-legend">${names.map(k => `<li><i class="ch-${slug(k)}"></i>${esc(k)}</li>`).join('')}</ul>`;
  const summary = o => partsOf(o).filter(x => x[1]).map(([k, v]) => `${k} ${v}`).join(', ');

  /** Ring of attendance parts with a figure in the middle and every value listed beside it. */
  function donut(o, value, label) {
    const list = partsOf(o).filter(([k, v]) => v || k !== 'Not marked'), total = list.reduce((a, x) => a + x[1], 0);
    if (!total) return none('No attendance recorded yet.');
    const R = 60, C = 2 * Math.PI * R, shown = list.filter(x => x[1]), gap = shown.length > 1 ? 3 : 0;
    let at = 0;
    const arcs = shown.map(([k, v]) => {
      const len = v / total * C, arc = `<circle cx="80" cy="80" r="${R}" class="ch-arc ch-${slug(k)}" stroke-dasharray="${Math.max(1, len - gap)} ${C}" stroke-dashoffset="${-at}" data-tip="${esc(`${k}: ${v} (${pct(v, total)}%)`)}"/>`;
      at += len;
      return arc;
    }).join('');
    return `<div class="ch-donut"><div class="ch-ring"><svg viewBox="0 0 160 160" role="img" aria-label="${esc(`${value} ${label}. ${summary(o)}`)}"><g transform="rotate(-90 80 80)">${arcs}</g></svg>
        <div class="ch-ring-label" aria-hidden="true"><strong>${esc(value)}</strong><span>${esc(label)}</span></div></div>
      <ul class="ch-values">${list.map(([k, v]) => `<li><i class="ch-${slug(k)}"></i><span>${k}</span><strong>${v}</strong><span class="muted">${pct(v, total)}%</span></li>`).join('')}</ul></div>`;
  }

  /** Round number at or above the largest value, with whole-number steps. */
  function scale(max) {
    const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find(s => max / s <= 4) || Math.ceil(max / 4);
    const top = Math.max(1, Math.ceil(max / step)) * step;
    return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
  }
  const axis = s => s.ticks.map(t => `<span class="ch-tick" style="bottom:${t / s.top * 100}%"><b>${t}</b></span>`).join('');

  /**
   * Curve through all points that never rises above or falls below them between two months
   * (monotone cubic, Fritsch-Carlson), so the line does not suggest values that are not in the data.
   */
  function smooth(p) {
    const f = v => v.toFixed(2), n = p.length, slope = [], m = [];
    for (let i = 0; i < n - 1; i++) slope.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
    for (let i = 0; i < n; i++) {
      const a = slope[i - 1], b = slope[i];
      m.push(a === undefined ? b || 0 : b === undefined ? a : a * b <= 0 ? 0 : 2 * a * b / (a + b));
    }
    return p.map(([x, y], i) => {
      if (!i) return `${f(x)},${f(y)}`;
      const [px, py] = p[i - 1], d = (x - px) / 3;
      return `C${f(px + d)},${f(py + m[i - 1] * d)} ${f(x - d)},${f(y - m[i] * d)} ${f(x)},${f(y)}`;
    }).join(' ');
  }

  /** points: [{ label, sub, value, tip }] in time order. */
  function line(points, name, empty) {
    if (!points.some(p => p.value)) return none(empty);
    const s = scale(Math.max(...points.map(p => p.value))), n = points.length;
    const x = i => (i + .5) / n * 100, y = v => 100 - v / s.top * 100;
    const path = smooth(points.map((p, i) => [x(i), y(p.value)]));
    const peak = points.reduce((b, p, i) => (p.value > points[b].value ? i : b), 0);
    return `<div class="ch-plot" role="img" aria-label="${esc(`${name}: ${points.map(p => `${p.label} ${p.sub} ${p.value}`).join(', ')}`)}">
        <div class="ch-area">${axis(s)}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="ch-wash" d="M${x(0)},100 L${path} L${x(n - 1)},100 Z"/><path class="ch-line" d="M${path}"/></svg>
          ${points.map((p, i) => `<span class="ch-hit" style="left:${i / n * 100}%;width:${100 / n}%" data-tip="${esc(p.tip)}"><i style="bottom:${p.value / s.top * 100}%">${i === peak ? `<b>${p.value}</b>` : p.value ? `<b class="ch-more">${p.value}</b>` : ''}</i></span>`).join('')}</div>
        <div class="ch-x">${points.map(p => `<span><span>${esc(p.label)}</span><small>${esc(p.sub)}</small></span>`).join('')}</div></div>`;
  }

  /** Stacked columns. cols: [{ label, sub, parts }], parts with the attendance statuses. */
  function columns(cols, empty) {
    const sum = c => partsOf(c.parts).reduce((a, x) => a + x[1], 0);
    if (!cols.some(sum)) return none(empty);
    const s = scale(Math.max(...cols.map(sum)));
    return `<div class="ch-plot" role="img" aria-label="${esc(cols.map(c => `${c.label}: ${summary(c.parts) || 'no attendance'}`).join('. '))}">
        <div class="ch-area">${axis(s)}<div class="ch-cols">${cols.map(c => `<div class="ch-col" style="height:${sum(c) / s.top * 100}%"><b>${sum(c)}</b>${partsOf(c.parts).filter(x => x[1]).map(([k, v]) =>
          `<span class="ch-${slug(k)}" style="flex-grow:${v}" data-tip="${esc(`${c.label}, ${k}: ${v} (${pct(v, sum(c))}%)`)}"></span>`).join('')}</div>`).join('')}</div></div>
        <div class="ch-x">${cols.map(c => `<span><span>${esc(c.label)}</span><small>${esc(c.sub)}</small></span>`).join('')}</div></div>${legend(PARTS.slice(0, 4))}`;
  }

  /** One stacked bar per row, as long as its number of registrations. rows: [{ label, parts, total, value, sub }] */
  function stacked(rows, max, empty) {
    if (!rows.length) return none(empty);
    return `<ul class="ch-rows">${rows.map(r => `<li><div class="ch-row-head"><span class="ch-name" title="${esc(r.label)}">${esc(r.label)}</span><span class="ch-num"><strong>${esc(r.value)}</strong> <span class="muted">${esc(r.sub)}</span></span></div>
        <div class="ch-stack" role="img" aria-label="${esc(summary(r.parts))}" style="width:${r.total / max * 100}%">${partsOf(r.parts).filter(x => x[1]).map(([k, v]) => `<span class="ch-${slug(k)}" style="flex-grow:${v}" data-tip="${esc(`${k}: ${v} of ${r.total}`)}"></span>`).join('')}</div></li>`).join('')}</ul>${legend(PARTS)}`;
  }

  /** Dot at the end of a thin line. rows: [{ label, value, picture? (HTML) }] on a shared scale from 0 to max. */
  function lollipop(rows, max, empty) {
    if (!rows.length) return none(empty);
    return `<ul class="ch-lolli">${rows.map(r => `<li><span class="ch-person">${r.picture || ''}<span class="ch-name" title="${esc(r.label)}">${esc(r.label)}</span></span><span class="ch-stem"><i style="width:${r.value / Math.max(1, max) * 100}%"></i></span><strong>${r.value}</strong></li>`).join('')}</ul>`;
  }

  /** Table whose cells get a stronger color with higher counts. rows: [{ label, cells: [numbers], total }] */
  function heatmap(head, cols, rows, empty) {
    if (!rows.length) return none(empty);
    const max = Math.max(1, ...rows.flatMap(r => r.cells));
    const level = v => (v ? Math.ceil(v / max * 5) : 0);
    return `<table class="ch-heat"><thead><tr><th scope="col">${esc(head)}</th>${cols.map(c => `<th scope="col">${esc(c)}</th>`).join('')}<th scope="col">Total</th></tr></thead>
      <tbody>${rows.map(r => `<tr><th scope="row">${esc(r.label)}</th>${r.cells.map((v, i) => `<td><span class="ch-h${level(v)}" data-tip="${esc(`${r.label}, ${cols[i]}: ${plural(v, 'record')}`)}">${v}</span></td>`).join('')}<td><strong>${r.total}</strong></td></tr>`).join('')}</tbody></table>`;
  }

  /** Shows the data-tip text of the mark under the pointer (or touched). */
  function wireTips(root) {
    const tip = document.createElement('div');
    tip.className = 'ch-tip';
    tip.hidden = true;
    tip.setAttribute('aria-hidden', 'true');
    root.appendChild(tip);
    const move = ev => {
      const mark = ev.target.closest('[data-tip]:not(.tip)');
      tip.hidden = !mark;
      if (!mark) return;
      tip.textContent = mark.dataset.tip;
      const w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.max(8, Math.min(ev.clientX - w / 2, document.documentElement.clientWidth - w - 8)) + 'px';
      tip.style.top = (ev.clientY - h - 14 < 8 ? ev.clientY + 18 : ev.clientY - h - 14) + 'px';
    };
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerdown', move);
    root.addEventListener('pointerleave', () => { tip.hidden = true; });
  }

  App.views.charts = { PARTS, partsOf, scale, smooth, donut, line, columns, stacked, lollipop, heatmap, wireTips };
})(window.App);
