/* View: in-app previews of documents, so viewing a resume never triggers a download.
 * - PDFs use the browser's built-in viewer when it has one (navigator.pdfViewerEnabled).
 * - Word (.docx), RTF and plain-text files are converted to simple HTML here.
 * - Anything else shows a message; downloading only happens when the user clicks Download. */
(function (App) {
  'use strict';
  const { esc } = App.core.utils;
  const { icon } = App.views.components;

  const canShowPdf = () => navigator.pdfViewerEnabled !== false;
  const extOf = name => (/\.([a-z0-9]+)$/i.exec(name || '') || [])[1]?.toLowerCase() || '';

  /** Largest document text to unpack: a small file can be made to expand until the browser runs out of memory. */
  const MAX_TEXT = 20 * 1024 * 1024;
  async function readLimited(stream) {
    const reader = stream.getReader(), dec = new TextDecoder();
    let text = '', size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + dec.decode();
      size += value.length;
      if (size > MAX_TEXT) { reader.cancel(); throw new Error('Document is too large to preview'); }
      text += dec.decode(value, { stream: true });
    }
  }

  /* ---------- DOCX (a zip file containing word/document.xml) ---------- */
  async function unzipEntry(buf, wanted) {
    const v = new DataView(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) {
      if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Not a zip file');
    let p = v.getUint32(eocd + 16, true);
    const count = v.getUint16(eocd + 10, true);
    const dec = new TextDecoder();
    for (let k = 0; k < count; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
      const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true);
      const local = v.getUint32(p + 42, true);
      const name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
      if (name === wanted) {
        const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
        const data = new Uint8Array(buf, start, size);
        if (method === 0) return dec.decode(data);
        return await readLimited(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')));
      }
      p += 46 + nameLen + extraLen + commentLen;
    }
    throw new Error('Document text not found');
  }
  function docxToHtml(xml) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const kids = (el, name) => [...el.childNodes].filter(n => n.localName === name && n.namespaceURI === W);
    const attr = (el, a) => el && (el.getAttributeNS(W, a) || el.getAttribute('w:' + a));
    const runs = p => {
      let html = '';
      p.querySelectorAll('*').forEach(n => {
        if (n.namespaceURI !== W) return;
        if (n.localName === 't') {
          const r = n.parentNode;
          const rPr = r && kids(r, 'rPr')[0];
          const b = rPr && kids(rPr, 'b').length && attr(kids(rPr, 'b')[0], 'val') !== '0';
          const it = rPr && kids(rPr, 'i').length && attr(kids(rPr, 'i')[0], 'val') !== '0';
          let t = esc(n.textContent);
          if (b) t = `<strong>${t}</strong>`;
          if (it) t = `<em>${t}</em>`;
          html += t;
        } else if (n.localName === 'tab') html += ' &emsp;';
        else if (n.localName === 'br') html += '<br>';
      });
      return html;
    };
    const para = p => {
      const pPr = kids(p, 'pPr')[0];
      const style = (pPr && attr(kids(pPr, 'pStyle')[0], 'val')) || '';
      const list = pPr && kids(pPr, 'numPr').length;
      const inner = runs(p);
      if (/^title$/i.test(style)) return `<h1>${inner}</h1>`;
      const h = /heading\s*([1-6])/i.exec(style);
      if (h) return `<h${Math.min(6, +h[1] + 1)}>${inner}</h${Math.min(6, +h[1] + 1)}>`;
      if (list) return `<li>${inner}</li>`;
      return inner ? `<p>${inner}</p>` : '<p class="doc-gap"></p>';
    };
    const body = doc.getElementsByTagNameNS(W, 'body')[0];
    if (!body) throw new Error('Empty document');
    let out = '', inList = false;
    [...body.childNodes].forEach(n => {
      if (n.namespaceURI !== W) return;
      let piece = '';
      if (n.localName === 'p') piece = para(n);
      else if (n.localName === 'tbl') {
        piece = `<table>${kids(n, 'tr').map(tr => `<tr>${kids(tr, 'tc').map(tc => `<td>${kids(tc, 'p').map(runs).join('<br>')}</td>`).join('')}</tr>`).join('')}</table>`;
      }
      const isLi = piece.startsWith('<li>');
      if (isLi && !inList) { out += '<ul>'; inList = true; }
      if (!isLi && inList) { out += '</ul>'; inList = false; }
      out += piece;
    });
    return out + (inList ? '</ul>' : '');
  }

  /* ---------- RTF / text ---------- */
  function rtfToText(rtf) {
    return rtf
      .replace(/\{\\\*[^{}]*\}/g, '')
      .replace(/\{\\(fonttbl|colortbl|stylesheet|info)[\s\S]*?\}\s*\}/g, '')
      .replace(/\\par[d]?\b ?/g, '\n').replace(/\\line\b ?/g, '\n').replace(/\\tab\b ?/g, '\t')
      .replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\u(-?\d+)\??/g, (_, d) => String.fromCharCode((+d + 65536) % 65536))
      .replace(/\\[a-z]+-?\d* ?/gi, '').replace(/\\([{}\\])/g, '$1').replace(/[{}]/g, '')
      .replace(/\n{3,}/g, '\n\n').trim();
  }
  const textToHtml = t => t.split(/\n{2,}/).map(par => `<p>${esc(par).replace(/\n/g, '<br>')}</p>`).join('');

  /** Turn a stored file into preview HTML (null when the format can't be previewed). */
  async function fileToHtml(blob, name) {
    const ext = extOf(name);
    if (ext === 'docx') return docxToHtml(await unzipEntry(await blob.arrayBuffer(), 'word/document.xml'));
    if (ext === 'txt') return textToHtml(await blob.text());
    if (ext === 'rtf') return textToHtml(rtfToText(await blob.text()));
    return null;
  }

  /** Modal showing an HTML "page". actions: [{ label, icon, primary, run }] */
  function page({ title, html, note = '', actions = [] }) {
    const m = App.views.modal.open({
      title, size: 'xl',
      body: `${note ? `<p class="doc-note">${icon('info')}<span>${note}</span></p>` : ''}<div class="doc-stage"><article class="doc-page">${html}</article></div>`,
      footer: actions.map((a, i) => `<button type="button" class="btn ${a.primary ? 'btn-primary' : 'btn-ghost'}" data-doc-act="${i}">${a.icon ? icon(a.icon) : ''}<span>${esc(a.label)}</span></button>`).join('')
    });
    m.el.querySelectorAll('[data-doc-act]').forEach(b => b.addEventListener('click', () => actions[+b.dataset.docAct].run()));
    return m;
  }

  App.views.docPreview = { canShowPdf, extOf, fileToHtml, page };
})(window.App);
