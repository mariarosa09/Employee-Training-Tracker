/* View: the report graphs as a PDF. Draws the same list of graphs that reportsView prints (see reportsView.trainingGraphs). */
(function (App) {
  'use strict';
  const { pct, slug } = App.core.utils;
  const INK = '#0f172a', INK2 = '#334155', MUTED = '#475569', GRID = '#e2e8f0', TRACK = '#eef2f7', MARK = '#2563eb';
  /** Same status colours as the charts on screen (style.css, --ch-*). */
  const COLOR = { present: '#16803d', late: '#f59e0b', excused: '#64748b', absent: '#dc2626', 'not-marked': '#cbd5e1' };
  const colorOf = k => COLOR[slug(k)];
  const charts = () => App.views.charts;
  const width = (s, size, bold) => App.views.pdf.widthOf(String(s), size, bold);

  /** Text on one line, shortened with an ellipsis when it does not fit. */
  function fit(s, size, bold, max) {
    s = String(s);
    if (width(s, size, bold) <= max) return s;
    while (s.length > 1 && width(s + '…', size, bold) > max) s = s.slice(0, -1);
    return s.trimEnd() + '…';
  }
  const centered = (doc, x, y, s, o) => doc.text(x - width(s, o.size, o.bold) / 2, y, s, o);
  const right = (doc, x, y, s, o) => doc.text(x - width(s, o.size, o.bold), y, s, o);

  function legend(doc, names) {
    let x = doc.M;
    names.forEach(k => {
      doc.roundRect(x, doc.y + 1, 8, 8, 2, { fill: colorOf(k) });
      doc.text(x + 12, doc.y + 8, k, { size: 8, color: INK2 });
      x += 12 + width(k, 8) + 16;
    });
    doc.y += 14;
  }
  /** Grid lines with their values; returns the position of a value. */
  function axes(doc, s, left, h) {
    const y = v => doc.y + h - v / s.top * h;
    s.ticks.forEach(t => {
      doc.line(left, y(t), doc.W - doc.M, y(t), { color: GRID, lw: 0.6 });
      right(doc, left - 6, y(t) + 2.6, t, { size: 7.5, color: MUTED });
    });
    return y;
  }
  /** Labels under the columns or months. */
  function under(doc, items, x, w, h) {
    items.forEach((p, i) => {
      centered(doc, x(i), doc.y + h + 12, fit(p.label, 8, false, w - 4), { size: 8, color: INK2 });
      if (p.sub) centered(doc, x(i), doc.y + h + 22, fit(p.sub, 7, false, w - 4), { size: 7, color: MUTED });
    });
  }

  /* Each kind of graph: { height(data) without its heading, draw(doc, data) } */
  const KINDS = {
    donut: {
      height: () => 124,
      draw(doc, d) {
        const list = charts().partsOf(d.parts).filter(([k, v]) => v || k !== 'Not marked'), total = list.reduce((a, x) => a + x[1], 0);
        const cx = doc.M + 62, cy = doc.y + 58;
        let at = 0;
        list.filter(x => x[1]).forEach(([k, v]) => { doc.ring(cx, cy, 56, 38, at / total, (at + v) / total, colorOf(k)); at += v; });
        centered(doc, cx, cy + 4, d.value, { size: 18, bold: true, color: INK });
        centered(doc, cx, cy + 15, d.label, { size: 7.5, color: MUTED });
        const x = doc.M + 150;
        list.forEach(([k, v], i) => {
          const y = cy - list.length * 10 + 13 + i * 20;
          doc.roundRect(x, y - 8, 9, 9, 2, { fill: colorOf(k) });
          doc.text(x + 16, y, k, { size: 9.5, color: INK2 });
          right(doc, x + 130, y, v, { size: 9.5, bold: true, color: INK });
          right(doc, x + 170, y, pct(v, total) + '%', { size: 9.5, color: MUTED });
        });
        doc.y += 124;
      }
    },
    line: {
      height: () => 178,
      draw(doc, d) {
        const s = charts().scale(Math.max(...d.points.map(p => p.value))), h = 130, left = doc.M + 24, w = (doc.W - doc.M - left) / d.points.length;
        doc.y += 14;
        const y = axes(doc, s, left, h), x = i => left + (i + .5) * w;
        const at = d.points.map((p, i) => [x(i), y(p.value)]);
        const curve = charts().smooth(at);
        doc.path(curve, { fill: '#e3ecfd', close: [[at[at.length - 1][0], y(0)], [at[0][0], y(0)]] });
        doc.path(curve, { stroke: MARK, lw: 1.6 });
        at.forEach(([px, py], i) => {
          doc.roundRect(px - 2.6, py - 2.6, 5.2, 5.2, 2.6, { fill: MARK });
          if (d.points[i].value) centered(doc, px, py - 6, d.points[i].value, { size: 8, bold: true, color: INK });
        });
        under(doc, d.points, x, w, h);
        doc.y += h + 34;
      }
    },
    columns: {
      height: () => 194,
      draw(doc, d) {
        const sum = c => charts().partsOf(c.parts).reduce((a, x) => a + x[1], 0);
        const s = charts().scale(Math.max(...d.cols.map(sum))), h = 130, left = doc.M + 24, w = (doc.W - doc.M - left) / d.cols.length, bar = Math.min(28, w * .6);
        doc.y += 14;
        const y = axes(doc, s, left, h), x = i => left + (i + .5) * w;
        d.cols.forEach((c, i) => {
          let base = 0;
          charts().partsOf(c.parts).filter(p => p[1]).forEach(([k, v]) => {
            doc.rect(x(i) - bar / 2, y(base + v), bar, v / s.top * h, { fill: colorOf(k), stroke: '#ffffff', lw: 1 });
            base += v;
          });
          centered(doc, x(i), y(base) - 4, base, { size: 8, bold: true, color: INK });
        });
        under(doc, d.cols, x, w, h);
        doc.y += h + 32;
        legend(doc, charts().PARTS.slice(0, 4));
      }
    },
    stacked: {
      height: d => d.rows.length * 31 + 16,
      draw(doc, d) {
        d.rows.forEach(r => {
          doc.ensure(31);
          const value = `${r.value} ${r.sub}`, vw = width(value, 8.5, true);
          doc.text(doc.M, doc.y + 9, fit(r.label, 9, false, doc.width - vw - 16), { size: 9, color: INK2 });
          right(doc, doc.M + doc.width, doc.y + 9, value, { size: 8.5, bold: true, color: INK });
          let x = doc.M;
          charts().partsOf(r.parts).filter(p => p[1]).forEach(([k, v]) => {
            const w = v / d.max * doc.width;
            doc.rect(x, doc.y + 14, w, 10, { fill: colorOf(k), stroke: '#ffffff', lw: 1 });
            x += w;
          });
          doc.y += 31;
        });
        legend(doc, charts().PARTS);
      }
    },
    bars: {
      height: d => d.rows.length * 19 + 4,
      draw(doc, d) {
        const max = d.max || Math.max(1, ...d.rows.map(r => r.value)), left = doc.M + 176, notes = Math.max(...d.rows.map(r => width(r.sub || '', 8)));
        const room = doc.W - doc.M - left - 30 - notes;
        d.rows.forEach(r => {
          doc.ensure(19);
          doc.text(doc.M, doc.y + 11, fit(r.label, 9, false, 166), { size: 9, color: INK2 });
          doc.roundRect(left, doc.y + 3, room, 10, 5, { fill: TRACK });
          if (r.value) doc.roundRect(left, doc.y + 3, Math.max(10, r.value / max * room), 10, 5, { fill: MARK });
          doc.text(left + room + 8, doc.y + 11, r.value, { size: 9, bold: true, color: INK });
          if (r.sub) right(doc, doc.M + doc.width, doc.y + 11, r.sub, { size: 8, color: MUTED });
          doc.y += 19;
        });
        doc.y += 4;
      }
    }
  };

  /** graphs: [{ title, note, kind, data, empty }]; data is null when there is nothing to draw. */
  function build(title, sub, graphs) {
    const doc = App.views.pdf.create({ title });
    doc.titleBlock(title, sub);
    graphs.forEach(g => {
      const kind = KINDS[g.kind], need = 66 + (g.data ? kind.height(g.data) : 20);
      // A graph that fits on one page is not split over two; long bar lists continue on the next page.
      if (need < doc.H - doc.M * 2) doc.ensure(need);
      doc.heading(g.title);
      if (g.note) doc.para(g.note, { size: 8.5, color: MUTED, after: 8 });
      if (g.data) kind.draw(doc, g.data); else doc.muted(g.empty || 'No data yet.');
      doc.space(12);
    });
    return doc.toBlob();
  }

  App.views.pdfGraphs = { build };
})(window.App);
