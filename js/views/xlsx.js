/* View: small dependency-free Excel (.xlsx) writer with the app's look.
 * One worksheet: a brand-gradient title band, a filter/subtitle line, then one or more tables
 * with a blue header row, zebra rows, bold first column and status values as coloured cells.
 * Single-table sheets also get a frozen header row and Excel's filter buttons. */
(function (App) {
  'use strict';

  /* ---------- Styles (indexes into styles.xml cellXfs) ---------- */
  const TONES = ['green', 'red', 'amber', 'slate', 'blue', 'purple', 'gray'];
  const TONE_FG = ['15803D', 'B91C1C', '92400E', '475569', '1D4ED8', '7E22CE', '52525B'];
  const TONE_BG = ['DCFCE7', 'FEE2E2', 'FEF3C7', 'E2E8F0', 'DFE6F1', 'F3E8FF', 'F1F5F9'];
  const X = { title: 1, meta: 2, head: 3, body: 4, bodyZ: 5, first: 6, firstZ: 7, section: 8, note: 9, stamp: 10, tone: 11 };

  const color = hex => `<color rgb="FF${hex}"/>`;
  const font = (sz, hex, { b, i } = {}) => `<font>${b ? '<b/>' : ''}${i ? '<i/>' : ''}<sz val="${sz}"/>${color(hex)}<name val="Calibri"/><family val="2"/></font>`;
  const solid = hex => `<fill><patternFill patternType="solid"><fgColor rgb="FF${hex}"/><bgColor indexed="64"/></patternFill></fill>`;
  const side = hex => `<left style="thin">${color(hex)}</left><right style="thin">${color(hex)}</right><top style="thin">${color(hex)}</top><bottom style="thin">${color(hex)}</bottom>`;

  const STYLES = (() => {
    const fonts = [
      font(11, '334155'),                 // 0 body
      font(10, 'FFFFFF', { b: true }),    // 1 header (white on navy)
      font(16, 'FFFFFF', { b: true }),    // 2 title
      font(10, '475569', { i: true }),    // 3 meta
      font(11, '0F172A', { b: true }),    // 4 first column
      font(12, '17305E', { b: true }),    // 5 section heading
      font(10, '475569'),                 // 6 note
      ...TONE_FG.map(c => font(10, c, { b: true })) // 7.. tones
    ];
    const fills = [
      '<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>',
      solid('0E2143'),                                                    // 2 header
      // 3 title band: the app's navy gradient
      '<fill><gradientFill degree="0"><stop position="0">' + color('0E2143') + '</stop><stop position="1">' + color('1C3A72') + '</stop></gradientFill></fill>',
      solid('F6F7F9'),                                                    // 4 zebra
      ...TONE_BG.map(solid)                                               // 5.. tones
    ];
    const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>', `<border>${side('E2E8F0')}<diagonal/></border>`, `<border>${side('17305E')}<diagonal/></border>`];
    const xf = (f, fill, b, align = '') => `<xf numFmtId="0" fontId="${f}" fillId="${fill}" borderId="${b}" applyFont="1" applyFill="${fill ? 1 : 0}" applyBorder="${b ? 1 : 0}" applyAlignment="1"><alignment ${align}/></xf>`;
    const top = 'vertical="top" wrapText="1"';
    const xfs = [
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>',
      xf(2, 3, 0, 'vertical="center" indent="1"'),          // title
      xf(3, 0, 0, 'vertical="center"'),                      // meta
      xf(1, 2, 2, 'vertical="center" wrapText="1"'),         // header
      xf(0, 0, 1, top), xf(0, 4, 1, top),                    // body, zebra
      xf(4, 0, 1, top), xf(4, 4, 1, top),                    // first column
      xf(5, 0, 0, 'vertical="center"'),                      // section
      xf(6, 0, 0, 'vertical="top" wrapText="1"'),            // note
      xf(1, 2, 0, 'vertical="center" horizontal="right" indent="1"'), // date on the title band: white on the band's end colour
      ...TONES.map((_, i) => xf(7 + i, 5 + i, 1, 'vertical="top" horizontal="center"'))
    ];
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills>
<borders count="${borders.length}">${borders.join('')}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  })();

  /* ---------- Sheet building ---------- */
  const xml = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colName = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const isNum = v => typeof v === 'number' && isFinite(v);

  /**
   * Build the workbook. blocks: [{ kind: 'table', title?, headers, rows } | { kind: 'note', text }]
   * Returns a Blob.
   */
  function build({ title, sub, blocks, sheetName }) {
    const tables = blocks.filter(b => b.kind === 'table');
    const ncol = Math.max(2, ...tables.map(t => t.headers.length));
    const toneOf = App.views.pdf ? App.views.pdf.toneOf : () => null;
    const rowsXml = [], merges = [], widths = new Array(ncol).fill(10);
    let r = 0, filterRef = '', freezeAt = 0;
    const fit = (i, v) => {
      const longest = Math.max(...String(v ?? '').split('\n').map(l => l.length));
      widths[i] = Math.min(60, Math.max(widths[i], longest * 1.1 + 3));
    };
    const cellXml = (c, v, s) => {
      const ref = colName(c) + r;
      if (v == null || v === '') return `<c r="${ref}" s="${s}"/>`;
      if (isNum(v)) return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
      return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
    };
    const row = (cells, { ht } = {}) => { r++; rowsXml.push(`<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cells()}</row>`); };
    const mergeRow = () => merges.push(`A${r}:${colName(ncol - 1)}${r}`);

    // Title band (gradient) with the generated date on the right, then the subtitle line.
    const stamp = 'Generated ' + new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    row(() => cellXml(0, title, X.title) + Array.from({ length: ncol - 2 }, (_, i) => cellXml(i + 1, '', X.title)).join('') + cellXml(ncol - 1, stamp, X.stamp), { ht: 34 });
    merges.push(`A${r}:${colName(ncol - 2)}${r}`);
    row(() => cellXml(0, `Plant Construction  ·  Training Record & Resume Tracker${sub ? '  ·  ' + sub : ''}`, X.meta), { ht: 20 }); mergeRow();
    row(() => '', { ht: 8 });

    blocks.forEach(b => {
      if (b.kind === 'note') { row(() => cellXml(0, b.text, X.note)); mergeRow(); return; }
      if (b.title) { row(() => cellXml(0, b.title, X.section), { ht: 22 }); mergeRow(); }
      const status = b.headers.map(App.core.utils.isPillColumn);
      row(() => b.headers.map((h, i) => { fit(i, h); return cellXml(i, h, X.head); }).join(''), { ht: 24 });
      const headRow = r;
      if (!b.rows.length) { row(() => cellXml(0, 'No records.', X.note)); mergeRow(); }
      b.rows.forEach((vals, k) => {
        const z = k % 2 === 1;
        row(() => b.headers.map((_, i) => {
          const v = vals[i];
          fit(i, v);
          const tone = status[i] && toneOf(v);
          const s = tone ? X.tone + TONES.indexOf(tone) : i === 0 ? (z ? X.firstZ : X.first) : (z ? X.bodyZ : X.body);
          return cellXml(i, v, s);
        }).join(''));
      });
      if (tables.length === 1) { freezeAt = headRow; filterRef = `A${headRow}:${colName(b.headers.length - 1)}${Math.max(r, headRow + 1)}`; }
      row(() => '', { ht: 10 });
    });

    const name = (sheetName || title || 'Sheet1').replace(/[[\]:*?/\\]/g, ' ').slice(0, 31).trim() || 'Sheet1';
    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><tabColor rgb="FFFDB713"/><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${colName(ncol - 1)}${r}"/>
<sheetViews><sheetView workbookViewId="0" showGridLines="0" zoomScale="100">${freezeAt ? `<pane ySplit="${freezeAt}" topLeftCell="A${freezeAt + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${freezeAt + 1}" sqref="A${freezeAt + 1}"/>` : ''}</sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="18"/>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w.toFixed(1)}" customWidth="1"/>`).join('')}</cols>
<sheetData>${rowsXml.join('')}</sheetData>
${filterRef ? `<autoFilter ref="${filterRef}"/>` : ''}
${merges.length ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
    const quoted = `'${name.replace(/'/g, "''")}'`;
    const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${xml(name)}" sheetId="1" r:id="rId1"/></sheets>
<definedNames>${filterRef ? `<definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(quoted)}!${filterRef.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>` : ''}${freezeAt ? `<definedName name="_xlnm.Print_Titles" localSheetId="0">${xml(quoted)}!$${freezeAt}:$${freezeAt}</definedName>` : ''}</definedNames>
</workbook>`;
    return zip([
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
      ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(title)}</dc:title><dc:creator>Training Record &amp; Resume Tracker</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`],
      ['xl/workbook.xml', workbook],
      ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', STYLES],
      ['xl/worksheets/sheet1.xml', sheet]
    ]);
  }

  /** Turn sectioned CSV-style rows (title row, header row, data rows, blank row …) into blocks. */
  function blocksFromSections(rows) {
    const blocks = [];
    let i = 0;
    while (i < rows.length) {
      const r = rows[i];
      if (!r.length) { i++; continue; }
      if (r.length === 1 && rows[i + 1] && rows[i + 1].length > 1) {
        const headers = rows[i + 1], body = [];
        i += 2;
        while (i < rows.length && rows[i].length) body.push(rows[i++]);
        blocks.push({ kind: 'table', title: r[0], headers, rows: body });
      } else { blocks.push({ kind: 'note', text: r.join(' · ') }); i++; }
    }
    return blocks;
  }

  /* ---------- Minimal ZIP (stored, no compression) ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let offset = 0;
    files.forEach(([name, text]) => {
      const nameB = enc.encode(name), data = enc.encode(text), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nameB.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nameB, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nameB.length, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), nameB);
      offset += 30 + nameB.length + data.length;
    });
    const size = central.reduce((a, b) => a + b.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, size, true); e.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  App.views.xlsx = { build, blocksFromSections };
})(window.App);
