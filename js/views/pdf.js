/* View: small dependency-free PDF writer (A4, Helvetica, text, tables, JPEG images).
 * Used for every "Download PDF" option, so files are real PDFs rather than print dialogs. */
(function (App) {
  'use strict';

  const A4 = [595.28, 841.89];
  const COLORS = {
    ink: '#0f172a', ink2: '#334155', muted: '#64748b', line: '#e2e8f0', accent: '#2563eb',
    accentSoft: '#eff4ff', head: '#f1f5f9', zebra: '#f8fafc', white: '#ffffff'
  };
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
    let ops = null;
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
    /** Section heading with a thin accent rule. */
    doc.heading = (str, { size = 13 } = {}) => {
      doc.ensure(size + 40);
      doc.y += 8;
      doc.text(M, doc.y + size, str, { size, bold: true, color: COLORS.ink });
      doc.y += size + 6;
      doc.line(M, doc.y, M + 28, doc.y, { color: COLORS.accent, lw: 2 });
      doc.line(M + 30, doc.y, W - M, doc.y, { color: COLORS.line, lw: 0.6 });
      doc.y += 10;
    };
    doc.subheading = str => {
      doc.ensure(40);
      doc.text(M, doc.y + 10, str, { size: 10, bold: true, color: COLORS.ink });
      doc.y += 16;
    };
    doc.muted = (str, opts2 = {}) => doc.para(str, { size: 9, color: COLORS.muted, ...opts2 });

    /** Document title block (first page). */
    doc.titleBlock = (title, sub, meta) => {
      doc.text(M, doc.y + 8, 'EMPLOYEE TRAINING RECORD AND RESUME TRACKER', { size: 7.5, bold: true, color: COLORS.accent });
      doc.y += 16;
      doc.wrap(title, 20, true, W - M * 2).forEach(l => { doc.text(M, doc.y + 20, l, { size: 20, bold: true }); doc.y += 25; });
      if (sub) doc.para(sub, { size: 10.5, color: COLORS.ink2, after: 2 });
      (meta || []).filter(Boolean).forEach(m => doc.para(m, { size: 9, color: COLORS.muted, after: 1 }));
      doc.y += 6;
      doc.line(M, doc.y, W - M, doc.y, { color: COLORS.line });
      doc.y += 12;
    };

    /**
     * Table with wrapped cells, zebra rows and a header repeated on every page.
     * opts: { size, widths (relative weights) }
     */
    doc.table = (headers, rows, o = {}) => {
      const size = o.size || (headers.length > 10 ? 6.5 : headers.length > 7 ? 7.5 : 8.5);
      const pad = 4, lh = size * 1.3, total = W - M * 2;
      let cols;
      if (o.widths) {
        const sum = o.widths.reduce((a, b) => a + b, 0);
        cols = o.widths.map(w => w / sum * total);
      } else {
        // Natural width of each column: its longest value (headers may wrap at spaces).
        const natural = headers.map((h, i) => {
          const sample = rows.slice(0, 80).map(r => clean(r[i]));
          const head = Math.max(...String(h).split(' ').map(word => widthOf(word, size, true)));
          return Math.max(head, ...sample.map(v => widthOf(v, size, false))) + pad * 2 + 1;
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
          const sumOpen = natural.reduce((a, w, i) => a + (fixed[i] ? 0 : w), 0);
          cols = natural.map((w, i) => (fixed[i] ? w : remaining * w / sumOpen));
        }
      }
      const cellLines = (vals, bold) => vals.map((v, i) => doc.wrap(clean(v), size, bold, cols[i] - pad * 2));
      const drawRow = (vals, kind) => {
        const lines = cellLines(vals, kind === 'head');
        const h = Math.max(...lines.map(l => l.length)) * lh + pad * 2;
        if (kind !== 'head' && doc.ensure(h)) drawRow(headers, 'head');
        let x = M;
        if (kind === 'head') doc.rect(M, doc.y, total, h, { fill: COLORS.head });
        else if (kind === 'zebra') doc.rect(M, doc.y, total, h, { fill: COLORS.zebra });
        lines.forEach((ls, i) => {
          ls.forEach((l, j) => doc.text(x + pad, doc.y + pad + size + j * lh - 1.5, l, { size, bold: kind === 'head', color: kind === 'head' ? COLORS.ink : COLORS.ink2 }));
          x += cols[i];
        });
        doc.y += h;
        doc.line(M, doc.y, M + total, doc.y, { color: COLORS.line, lw: 0.5 });
      };
      if (!rows.length) { doc.muted(o.empty || 'No records.'); return; }
      doc.ensure(lh * 3 + pad * 4);
      drawRow(headers, 'head');
      rows.forEach((r, i) => drawRow(r, i % 2 ? 'zebra' : 'row'));
      doc.y += 12;
    };

    /** Row of small statistic boxes. items: [[label, value], …] */
    doc.stats = items => {
      const gap = 8, w = (W - M * 2 - gap * (items.length - 1)) / items.length, h = 46;
      doc.ensure(h + 10);
      items.forEach(([label, value], i) => {
        const x = M + i * (w + gap);
        doc.rect(x, doc.y, w, h, { fill: COLORS.accentSoft });
        doc.text(x + 9, doc.y + 15, doc.wrap(label, 7.5, true, w - 14)[0], { size: 7.5, bold: true, color: COLORS.muted });
        doc.text(x + 9, doc.y + 36, String(value), { size: 16, bold: true, color: COLORS.accent });
      });
      doc.y += h + 12;
    };

    /** Finish: add footers and return a Blob. */
    doc.toBlob = () => {
      const stamp = new Date().toLocaleString();
      pages.forEach((p, i) => {
        ops = p;
        doc.line(M, H - M + 6, W - M, H - M + 6, { color: COLORS.line });
        doc.text(M, H - M + 20, `${doc.title}  ·  Generated ${stamp}`, { size: 7.5, color: COLORS.muted });
        const label = `Page ${i + 1} of ${pages.length}`;
        doc.text(W - M - widthOf(label, 7.5, false), H - M + 20, label, { size: 7.5, color: COLORS.muted });
      });
      const objs = [null, null];
      const add = s => { objs.push(s); return objs.length; };
      const fR = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      const fB = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
      const imgRefs = images.map(im => add(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.data.length} >>\nstream\n${im.data}\nendstream`));
      const xo = images.length ? `/XObject << ${images.map((im, i) => `/${im._name} ${imgRefs[i]} 0 R`).join(' ')} >>` : '';
      const kids = pages.map(p => {
        const content = p.join('\n');
        const c = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
        return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(W)} ${n(H)}] /Resources << /Font << /F1 ${fR} 0 R /F2 ${fB} 0 R >> ${xo} >> /Contents ${c} 0 R >>`);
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

  App.views.pdf = { create, loadImage, COLORS };
})(window.App);
