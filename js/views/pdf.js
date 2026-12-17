/* View: small dependency-free PDF writer (A4, Helvetica, text, tables, JPEG images).
 * Used for every "Download PDF" option, so files are real PDFs rather than print dialogs. */
(function (App) {
  'use strict';

  const A4 = [595.28, 841.89];
  /* Same palette as the app (style.css tokens). */
  const COLORS = {
    ink: '#0f172a', ink2: '#334155', muted: '#475569', faint: '#64748b', line: '#e2e8f0', accent: '#2563eb',
    accentStrong: '#1d4ed8', accentSoft: '#eff4ff', head: '#f8fafc', zebra: '#f6f8ff', white: '#ffffff',
    onBrand: '#ffffff'
  };
  /* The app's brand gradient (--brand): deep blue -> blue -> light blue. */
  const BRAND = ['#1e3a8a', '#1e40af', '#2563eb']; // ends at #2563eb so white text stays at 4.5:1 or better
  /* Status pills, matching the app's .badge-* colours: [text, background]. */
  const TONES = {
    green: ['#15803d', '#dcfce7'], red: ['#b91c1c', '#fee2e2'], amber: ['#92400e', '#fef3c7'], slate: ['#475569', '#e2e8f0'],
    blue: ['#1d4ed8', '#dbeafe'], purple: ['#7e22ce', '#f3e8ff'], gray: ['#52525b', '#f1f5f9']
  };
  const STATUS_TONE = {
    present: 'green', completed: 'green', active: 'green', regular: 'green', absent: 'red',
    late: 'amber', ongoing: 'amber', 'on-leave': 'amber', lapsed: 'amber', 'on-hold': 'amber', 'in-progress': 'amber',
    excused: 'slate', probationary: 'slate', planned: 'slate', upcoming: 'blue', honorary: 'blue',
    contractual: 'purple', 'part-time': 'purple', cancelled: 'gray', resigned: 'gray', inactive: 'gray', 'not-marked': 'gray'
  };
  const toneOf = v => STATUS_TONE[String(v || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')];
  const measure = document.createElement('canvas').getContext('2d');
  const widthOf = (s, size, bold) => {
    measure.font = `${bold ? 'bold ' : ''}100px Helvetica, Arial, sans-serif`;
    return measure.measureText(s).width / 100 * size;
  };

  /* WinAnsi (cp1252) codes for the common non-Latin-1 characters. */
  const WIN = {
    0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88,
    0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93,
    0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B,
    0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F
  };
  const FALLBACK = { 0x2212: '-', 0x2192: '->', 0x2190: '<-', 0x2264: '<=', 0x2265: '>=', 0x2713: 'v', 0x2715: 'x', 0x00A0: ' ' };
  function pdfString(s) {
    let out = '';
    for (const ch of String(s)) {
      const c = ch.codePointAt(0);
      let b;
      if (c >= 32 && c < 127) b = ch;
      else if (c >= 0xA1 && c <= 0xFF) b = String.fromCharCode(c);
      else if (WIN[c] !== undefined) b = String.fromCharCode(WIN[c]);
      else if (FALLBACK[c]) b = FALLBACK[c];
      else b = c < 32 ? ' ' : '?';
      out += b.replace(/[()\\]/g, m => '\\' + m);
    }
    return out;
  }
  const n = v => (Math.round(v * 100) / 100).toString();
  /** Blend two hex colours (t = 0..1). */
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const rgb = hex => { const h = hex.replace('#', ''); return [0, 2, 4].map(i => n(parseInt(h.slice(i, i + 2), 16) / 255)).join(' '); };
  const clean = v => (v == null ? '' : String(v)).replace(/\r\n?/g, '\n').replace(/\t/g, ' ');

  /** Load any image URL (including SVG data URLs) as a square, centre-cropped JPEG. */
  /** SVGs without width/height have no reliable intrinsic size; add it from the viewBox. */
  function sizedSvg(src) {
    const m = /^data:image\/svg\+xml(;charset=[^,;]+)?(;base64)?,/i.exec(src);
    if (!m) return src;
    try {
      let svg = m[2] ? atob(src.slice(m[0].length)) : decodeURIComponent(src.slice(m[0].length));
      const tag = /<svg\b[^>]*>/i.exec(svg);
      const vb = tag && /viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/i.exec(tag[0]);
      if (!vb || /\swidth=/i.test(tag[0])) return src;
      svg = svg.replace(/<svg\b/i, `<svg width="${vb[1]}" height="${vb[2]}"`);
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    } catch (e) { return src; }
  }

  function loadImage(src, px = 240) {
    src = src && sizedSvg(src);
    return new Promise(resolve => {
      if (!src) return resolve(null);
      const img = new Image();
      img.onload = () => {
        try {
          const cv = document.createElement('canvas');
          cv.width = cv.height = px;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, px, px);
          const w = img.naturalWidth || img.width || px, h = img.naturalHeight || img.height || px;
          const s = Math.min(w, h);
          ctx.drawImage(img, (w - s) / 2, Math.max(0, (h - s) / 4), s, s, 0, 0, px, px);
          const b64 = cv.toDataURL('image/jpeg', 0.9).split(',')[1];
          resolve({ data: atob(b64), w: px, h: px });
        } catch (e) { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  /**
   * Create a document. opts: { title, landscape }
   * Coordinates are in points from the top-left corner; y is the current write position.
   */
  function create(opts = {}) {
    const [W, H] = opts.landscape ? [A4[1], A4[0]] : A4;
    const M = 40, FOOT = 30;
    const pages = [], images = [];
    let ops = null, useAlpha = false;
    /** Circle path (centre cx, cy in top-left coordinates). */
    const circle = (cx, cy, r) => {
      const k = 0.5523 * r, X = cx, Yc = H - cy;
      return `${n(X + r)} ${n(Yc)} m ${n(X + r)} ${n(Yc + k)} ${n(X + k)} ${n(Yc + r)} ${n(X)} ${n(Yc + r)} c ${n(X - k)} ${n(Yc + r)} ${n(X - r)} ${n(Yc + k)} ${n(X - r)} ${n(Yc)} c ` +
        `${n(X - r)} ${n(Yc - k)} ${n(X - k)} ${n(Yc - r)} ${n(X)} ${n(Yc - r)} c ${n(X + k)} ${n(Yc - r)} ${n(X + r)} ${n(Yc - k)} ${n(X + r)} ${n(Yc)} c h`;
    };
    const doc = { W, H, M, y: M, width: W - M * 2, title: opts.title || 'Document' };

    doc.addPage = () => { ops = []; pages.push(ops); doc.y = M; };
    doc.addPage();
    const Y = y => n(H - y);

    doc.text = (x, y, str, { size = 10, bold = false, color = COLORS.ink } = {}) => {
      ops.push(`BT /${bold ? 'F2' : 'F1'} ${n(size)} Tf ${rgb(color)} rg ${n(x)} ${Y(y)} Td (${pdfString(str)}) Tj ET`);
    };
    doc.rect = (x, y, w, h, { fill, stroke, lw = 0.6 } = {}) => {
      const p = `${n(x)} ${Y(y + h)} ${n(w)} ${n(h)} re`;
      if (fill && stroke) ops.push(`${rgb(fill)} rg ${rgb(stroke)} RG ${n(lw)} w ${p} B`);
      else if (fill) ops.push(`${rgb(fill)} rg ${p} f`);
      else ops.push(`${rgb(stroke || COLORS.line)} RG ${n(lw)} w ${p} S`);
    };
    /** Rounded rectangle (cards, pills, the logo). */
    const roundPath = (x, y, w, h, r) => {
      r = Math.min(r, w / 2, h / 2);
      const k = 0.5523 * r, L = x, R = x + w, T = H - y, B = H - y - h;
      return `${n(L + r)} ${n(T)} m ${n(R - r)} ${n(T)} l ${n(R - r + k)} ${n(T)} ${n(R)} ${n(T - r + k)} ${n(R)} ${n(T - r)} c ` +
        `${n(R)} ${n(B + r)} l ${n(R)} ${n(B + r - k)} ${n(R - r + k)} ${n(B)} ${n(R - r)} ${n(B)} c ${n(L + r)} ${n(B)} l ` +
        `${n(L + r - k)} ${n(B)} ${n(L)} ${n(B + r - k)} ${n(L)} ${n(B + r)} c ${n(L)} ${n(T - r)} l ${n(L)} ${n(T - r + k)} ${n(L + r - k)} ${n(T)} ${n(L + r)} ${n(T)} c h`;
    };
    doc.roundRect = (x, y, w, h, r, { fill, stroke, lw = 0.7 } = {}) => {
      const p = roundPath(x, y, w, h, r);
      if (fill && stroke) ops.push(`${rgb(fill)} rg ${rgb(stroke)} RG ${n(lw)} w ${p} B`);
      else if (fill) ops.push(`${rgb(fill)} rg ${p} f`);
      else ops.push(`${rgb(stroke || COLORS.line)} RG ${n(lw)} w ${p} S`);
    };
    /**
     * Left-to-right gradient (the app's brand gradient by default), drawn as thin overlapping
     * strips and clipped to a rounded rectangle.
     */
    doc.gradient = (x, y, w, h, r = 0, stops = BRAND) => {
      const steps = Math.max(24, Math.min(96, Math.round(w / 4))), sw = w / steps;
      const out = [`q ${roundPath(x, y, w, h, r)} W n`];
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(t));
        out.push(`${rgb(mix(stops[k], stops[k + 1], t - k))} rg ${n(x + i * sw)} ${Y(y + h)} ${n(sw + 0.6)} ${n(h)} re f`);
      }
      out.push('Q');
      ops.push(out.join('\n'));
    };
    /** Status pill like the app's badges (bold label, no dot). Returns its width. */
    doc.pill = (x, y, label, tone, size = 7) => {
      const [fg, bg] = TONES[tone] || TONES.gray;
      const w = widthOf(label, size, true) + 14, h = size + 8;
      doc.roundRect(x, y, w, h, h / 2, { fill: bg });
      doc.text(x + 7, y + h / 2 + size * 0.36, label, { size, bold: true, color: fg });
      return w;
    };
    /** Upper-case, letter-spaced label (like the app's table headers and stat labels). */
    doc.headerText = (x, y, str, { size = 6.8, color = COLORS.muted, spacing = 0.15 } = {}) => {
      ops.push(`BT /F2 ${n(size)} Tf ${n(spacing)} Tc ${rgb(color)} rg ${n(x)} ${Y(y)} Td (${pdfString(String(str))}) Tj 0 Tc ET`);
    };
    const headerWidth = (s, size, spacing = 0.15) => widthOf(String(s), size, true) + spacing * String(s).length;
    doc.line = (x1, y1, x2, y2, { color = COLORS.line, lw = 0.6 } = {}) => {
      ops.push(`${rgb(color)} RG ${n(lw)} w ${n(x1)} ${Y(y1)} m ${n(x2)} ${Y(y2)} l S`);
    };
    /** Draw a loaded image, optionally clipped to a circle. */
    doc.image = (img, x, y, size, round) => {
      if (!img) return;
      let name = img._name;
      if (!name) { name = img._name = 'Im' + (images.length + 1); images.push(img); }
      const k = 0.5523 * size / 2, r = size / 2, cx = x + r, cy = H - (y + r);
      const clip = round ? `${n(cx + r)} ${n(cy)} m ${n(cx + r)} ${n(cy + k)} ${n(cx + k)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} c ` +
        `${n(cx - k)} ${n(cy + r)} ${n(cx - r)} ${n(cy + k)} ${n(cx - r)} ${n(cy)} c ${n(cx - r)} ${n(cy - k)} ${n(cx - k)} ${n(cy - r)} ${n(cx)} ${n(cy - r)} c ` +
        `${n(cx + k)} ${n(cy - r)} ${n(cx + r)} ${n(cy - k)} ${n(cx + r)} ${n(cy)} c W n ` : '';
      ops.push(`q ${clip}${n(size)} 0 0 ${n(size)} ${n(x)} ${Y(y + size)} cm /${name} Do Q`);
    };

    /** Split text into lines that fit maxW. */
    doc.wrap = (str, size, bold, maxW) => {
      const lines = [];
      clean(str).split('\n').forEach(par => {
        const words = par.split(/ +/);
        let line = '';
        words.forEach(word => {
          const tryLine = line ? line + ' ' + word : word;
          if (widthOf(tryLine, size, bold) <= maxW) { line = tryLine; return; }
          if (line) lines.push(line);
          // Break words that are longer than the whole line.
          let w = word;
          while (widthOf(w, size, bold) > maxW && w.length > 1) {
            let i = w.length - 1;
            while (i > 1 && widthOf(w.slice(0, i), size, bold) > maxW) i--;
            lines.push(w.slice(0, i));
            w = w.slice(i);
          }
          line = w;
        });
        lines.push(line);
      });
      return lines;
    };
    doc.ensure = h => { if (doc.y + h > H - M - FOOT) { doc.addPage(); return true; } return false; };
    doc.space = h => { doc.y += h; };

    /** Paragraph at the current position; wraps and breaks across pages. */
    doc.para = (str, { size = 10, bold = false, color = COLORS.ink2, x = M, width = W - M * 2, lh = 1.45, after = 6 } = {}) => {
      if (!clean(str).trim()) return;
      const lines = doc.wrap(str, size, bold, width);
      const step = size * lh;
      lines.forEach(l => { doc.ensure(step); doc.text(x, doc.y + size, l, { size, bold, color }); doc.y += step; });
      doc.y += after;
    };
    /** Section heading, styled like the app's card titles. */
    doc.heading = (str, { size = 12.5 } = {}) => {
      doc.ensure(size + 44);
      doc.y += 10;
      doc.gradient(M, doc.y + 1, 3.5, size + 1, 1.75, [BRAND[0], BRAND[2]]);
      doc.text(M + 10, doc.y + size, str, { size, bold: true, color: COLORS.ink });
      doc.y += size + 10;
    };
    doc.subheading = str => {
      doc.ensure(40);
      doc.text(M, doc.y + 10, str, { size: 10, bold: true, color: COLORS.ink });
      doc.y += 16;
    };
    /** Bulleted list; long items wrap with a hanging indent. */
    doc.bullets = (items, { size = 10, color = COLORS.ink2, lh = 1.45, after = 6 } = {}) => {
      const step = size * lh, indent = 14;
      items.filter(t => clean(t).trim()).forEach(t => {
        doc.wrap(t, size, false, W - M * 2 - indent).forEach((l, i) => {
          doc.ensure(step);
          if (!i) doc.roundRect(M + 4, doc.y + size * 0.52, 3.2, 3.2, 1.6, { fill: COLORS.accent });
          doc.text(M + indent, doc.y + size, l, { size, color });
          doc.y += step;
        });
      });
      doc.y += after;
    };
    doc.muted = (str, opts2 = {}) => doc.para(str, { size: 9, color: COLORS.faint, ...opts2 });

    /** App brand bar (logo tile + name) and the page title, like the app's page header. */
    doc.brandBar = () => {
      const y0 = doc.y - 12, h = 50, x0 = M, w0 = W - M * 2;
      doc.gradient(x0, y0, w0, h, 12);
      // Soft highlight circles, like the app's hero cards.
      ops.push(`q ${roundPath(x0, y0, w0, h, 12)} W n 1 1 1 rg /GS1 gs ${circle(x0 + w0 - 60, y0 - 8, 52)} f ${circle(x0 + w0 - 150, y0 + h + 20, 40)} f Q`);
      useAlpha = true;
      doc.roundRect(x0 + 14, y0 + 12, 26, 26, 8, { fill: COLORS.white });
      doc.text(x0 + 27 - widthOf('TR', 9.5, true) / 2, y0 + 28.6, 'TR', { size: 9.5, bold: true, color: COLORS.accentStrong });
      doc.text(x0 + 50, y0 + 22.5, 'Training Record', { size: 10.5, bold: true, color: COLORS.white });
      doc.text(x0 + 50, y0 + 34, '& Resume Tracker', { size: 8, color: COLORS.onBrand });
      const stamp = 'Generated ' + new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
      doc.text(x0 + w0 - 16 - widthOf(stamp, 8.5, true), y0 + 29, stamp, { size: 8.5, bold: true, color: COLORS.white });
      doc.y = y0 + h + 22;
    };
    doc.titleBlock = (title, sub, meta) => {
      doc.brandBar();
      doc.wrap(title, 20, true, W - M * 2).forEach(l => { doc.text(M, doc.y + 20, l, { size: 20, bold: true }); doc.y += 25; });
      if (sub) doc.para(sub, { size: 10, color: COLORS.muted, after: 2 });
      const chips = (meta || []).filter(Boolean);
      if (chips.length) {
        doc.y += 4;
        let x = M;
        chips.forEach(m => {
          const w = widthOf(m, 7.5, true) + 16;
          if (x + w > W - M) { x = M; doc.y += 20; }
          doc.roundRect(x, doc.y, w, 15, 7.5, { fill: COLORS.accentSoft });
          doc.text(x + 8, doc.y + 10.3, m, { size: 7.5, bold: true, color: COLORS.accentStrong });
          x += w + 6;
        });
        doc.y += 15;
      }
      doc.y += 16;
    };

    /**
     * Table styled like the app's tables: header on a blue band, row dividers,
     * bold first column, and status values as coloured pills. The header repeats on every page.
     * opts: { size, widths (relative weights), empty, blank (text for an empty cell, default "Not set") }
     */
    doc.table = (headers, rows, o = {}) => {
      const size = o.size || (headers.length > 10 ? 6.5 : headers.length > 7 ? 7.5 : 8.5);
      const hsize = Math.max(6.2, size - 0.7);
      const pad = 5, lh = size * 1.32, total = W - M * 2;
      const isStatusCol = headers.map(App.core.utils.isPillColumn);
      const pillW = v => widthOf(String(v), size - 1, true) + 14;
      let cols;
      if (o.widths) {
        const sum = o.widths.reduce((a, b) => a + b, 0);
        cols = o.widths.map(w => w / sum * total);
      } else {
        // Natural width of each column: its longest value (headers may wrap at spaces).
        const heads = [];
        const natural = headers.map((h, i) => {
          const sample = rows.slice(0, 80).map(r => clean(r[i]));
          const head = Math.max(...String(h).split(' ').map(word => headerWidth(word, hsize)));
          const cell = v => (isStatusCol[i] && toneOf(v) ? pillW(v) : Math.max(...v.split('\n').map(l => widthOf(l, size, i === 0))));
          heads[i] = head + pad * 2 + 4;
          return Math.max(heads[i], Math.max(0, ...sample.map(cell)) + pad * 2 + 1);
        });
        const sumN = natural.reduce((a, b) => a + b, 0);
        if (sumN <= total) cols = natural.map(w => w / sumN * total);
        else {
          // Short columns keep their full width; the remaining space is shared by the long ones.
          const fixed = new Array(natural.length).fill(false);
          let remaining = total, changed = true;
          while (changed) {
            changed = false;
            const open = fixed.filter(f => !f).length;
            if (!open) break;
            const share = remaining / open;
            natural.forEach((w, i) => { if (!fixed[i] && w <= share) { fixed[i] = true; remaining -= w; changed = true; } });
          }
          // Every long column first gets room for its header words, then a share of what is left
          // (by square root, so one very long column does not squeeze the others).
          const open = natural.map((w, i) => i).filter(i => !fixed[i]);
          const spare = Math.max(0, remaining - open.reduce((a, i) => a + heads[i], 0));
          const weight = i => Math.sqrt(natural[i] - heads[i] + 1);
          const sumW = open.reduce((a, i) => a + weight(i), 0);
          cols = natural.map((w, i) => (fixed[i] ? w : heads[i] + spare * weight(i) / sumW));
        }
      }
      let zebra = 0;
      const drawHead = () => {
        // Wrap at spaces only; allow for the letter spacing of the longest word.
        const lines = headers.map((h, i) => {
          const longest = Math.max(...String(h).split(' ').map(w => w.length));
          return doc.wrap(String(h), hsize, true, cols[i] - pad * 2 - longest * 0.15);
        });
        const h = Math.max(...lines.map(l => l.length)) * (hsize * 1.35) + pad * 2 + 2;
        doc.gradient(M, doc.y, total, h, 6);
        zebra = 0;
        let x = M;
        lines.forEach((ls, i) => {
          ls.forEach((l, j) => doc.headerText(x + pad, doc.y + pad + 1 + hsize + j * hsize * 1.35, l, { size: hsize, color: COLORS.white }));
          x += cols[i];
        });
        doc.y += h;
      };
      const drawRow = vals => {
        const pills = vals.map((v, i) => isStatusCol[i] && toneOf(v) && pillW(v) <= cols[i] - pad);
        const lines = vals.map((v, i) => (pills[i] ? [''] : doc.wrap(clean(v) || (o.blank ?? 'Not set'), size, i === 0, cols[i] - pad * 2)));
        const h = Math.max(size + 8, ...lines.map(l => l.length * lh)) + pad * 2;
        if (doc.ensure(h)) drawHead();
        if (zebra++ % 2) doc.rect(M, doc.y, total, h, { fill: COLORS.zebra });
        let x = M;
        vals.forEach((v, i) => {
          if (pills[i]) doc.pill(x + pad, doc.y + pad - 1, clean(v), toneOf(v), size - 1);
          else lines[i].forEach((l, j) => doc.text(x + pad, doc.y + pad + size + j * lh - 1, l, {
            size, bold: i === 0, color: i === 0 ? COLORS.ink : (clean(v) ? COLORS.ink2 : COLORS.faint)
          }));
          x += cols[i];
        });
        doc.y += h;
        doc.line(M + 2, doc.y, M + total - 2, doc.y, { color: COLORS.line, lw: 0.5 });
      };
      if (!rows.length) { doc.muted(o.empty || 'No records.'); return; }
      doc.ensure(lh * 3 + pad * 4 + 20);
      drawHead();
      rows.forEach(drawRow);
      doc.y += 14;
    };

    /** Row of stat cards like the app's (white card, thin border, muted label, large value). */
    doc.stats = items => {
      const gap = 8, per = Math.max(items.length, 3), w = (W - M * 2 - gap * (per - 1)) / per, h = 52;
      doc.ensure(h + 10);
      items.forEach(([label, value], i) => {
        const x = M + i * (w + gap);
        const lead = i === 0;
        if (lead) doc.gradient(x, doc.y, w, h, 9);
        else doc.roundRect(x, doc.y, w, h, 9, { fill: COLORS.white, stroke: COLORS.line });
        doc.text(x + 11, doc.y + 17, doc.wrap(label, 7.5, false, w - 18)[0], { size: 7.5, color: lead ? COLORS.onBrand : COLORS.muted });
        doc.text(x + 11, doc.y + 40, String(value), { size: 17, bold: true, color: lead ? COLORS.white : COLORS.ink });
      });
      doc.y += h + 12;
    };
    /** Finish: add footers and return a Blob. */
    doc.toBlob = () => {
      const stamp = new Date().toLocaleString();
      pages.forEach((p, i) => {
        ops = p;
        doc.line(M, H - M + 6, W - M, H - M + 6, { color: COLORS.accent, lw: 1.2 });
        doc.gradient(M, H - M + 13, 9, 9, 2.5);
        doc.text(M + 14, H - M + 20, `Training Record & Resume Tracker  ·  ${doc.title}  ·  ${stamp}`, { size: 7.5, color: COLORS.faint });
        const label = `Page ${i + 1} of ${pages.length}`;
        doc.text(W - M - widthOf(label, 7.5, true), H - M + 20, label, { size: 7.5, bold: true, color: COLORS.muted });
      });
      const objs = [null, null];
      const add = s => { objs.push(s); return objs.length; };
      const fR = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      const fB = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
      const imgRefs = images.map(im => add(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.data.length} >>\nstream\n${im.data}\nendstream`));
      const xo = images.length ? `/XObject << ${images.map((im, i) => `/${im._name} ${imgRefs[i]} 0 R`).join(' ')} >>` : '';
      const gs = useAlpha ? `/ExtGState << /GS1 ${add('<< /Type /ExtGState /ca 0.05 /CA 0.05 >>')} 0 R >>` : '';
      const kids = pages.map(p => {
        const content = p.join('\n');
        const c = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
        return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(W)} ${n(H)}] /Resources << /Font << /F1 ${fR} 0 R /F2 ${fB} 0 R >> ${xo} ${gs} >> /Contents ${c} 0 R >>`);
      });
      objs[0] = '<< /Type /Catalog /Pages 2 0 R >>';
      objs[1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
      const d = new Date(), p2 = v => String(v).padStart(2, '0');
      // Metadata strings use UTF-16 so any title (dashes, accents) shows correctly in viewers.
      const utf16 = s => '<FEFF' + [...String(s)].map(ch => { const c = ch.codePointAt(0); return c > 0xFFFF ? '003F' : c.toString(16).padStart(4, '0').toUpperCase(); }).join('') + '>';
      const info = add(`<< /Title ${utf16(doc.title)} /Producer (Employee Training Record and Resume Tracker) /CreationDate (D:${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}) >>`);
      let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
      const offsets = [];
      objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const xref = out.length;
      out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
      out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      const bytes = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xFF;
      return new Blob([bytes], { type: 'application/pdf' });
    };
    return doc;
  }

  App.views.pdf = { create, loadImage, COLORS, toneOf };
})(window.App);
