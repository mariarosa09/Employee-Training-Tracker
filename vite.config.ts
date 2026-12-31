import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * The page's Content-Security-Policy allows network requests only to this site and, when .env names one,
 * the Supabase project (https for data, wss for live updates). The dev server also needs its own websocket.
 */
function contentSecurity(connect: string[], supabase: string): Plugin {
  return {
    name: 'content-security-policy',
    transformIndexHtml: html => html.replace('%CONNECT_SRC%', connect.join(' '))
      // Employee photos are shown from Supabase Storage (signed links).
      .replace("img-src 'self' data: blob:", `img-src 'self' data: blob:${supabase ? ' ' + supabase : ''}`)
      // Open the connection to Supabase while the page loads, so logging in does not wait for it.
      .replace('<!--%PRECONNECT%-->', supabase ? `<link rel="preconnect" href="${supabase}" crossorigin>` : '')
  };
}

/** Publish THIRD-PARTY-NOTICES.md as the page /third-party-notices.html, in the same design as the Privacy Policy.
 *  The open-source licences ask for their notices to travel with every copy, and the website is one. The Markdown
 *  file stays the only source; this turns its few kinds of lines (headings, paragraphs, tables, licence texts)
 *  into HTML. */
function notices(): Plugin {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const inline = (t: string) => esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/(^|[\s(])(https:\/\/[^\s)<]+)/g, '$1<a href="$2">$2</a>');
  function toHtml(md: string): string {
    const lines = md.replace(/\r/g, '').split('\n'), out: string[] = [];
    for (let i = 0; i < lines.length;) {
      const l = lines[i];
      if (!l.trim() || l.startsWith('# ')) { i++; continue; } // the page has its own title
      if (l.startsWith('```')) {
        const code: string[] = [];
        for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i]);
        i++;
        out.push(`<pre class="licence" tabindex="0">${esc(code.join('\n').trim())}</pre>`);
      } else if (/^#{2,3} /.test(l)) {
        out.push(l.startsWith('## ') ? `<h2>${inline(l.slice(3))}</h2>` : `<h3>${inline(l.slice(4))}</h3>`); i++;
      } else if (l.startsWith('|')) {
        const rows: string[][] = [];
        for (; i < lines.length && lines[i].startsWith('|'); i++) {
          if (!/^\|[\s|:-]+\|$/.test(lines[i])) rows.push(lines[i].slice(1, -1).split('|').map(c => c.trim()));
        }
        const [head, ...body] = rows;
        out.push(`<div class="table-scroll"><table><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr>${body.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</table></div>`);
      } else {
        const para: string[] = [];
        for (; i < lines.length && lines[i].trim() && !/^(#|```|\|)/.test(lines[i]); i++) para.push(lines[i]);
        out.push(`<p>${inline(para.join(' '))}</p>`);
      }
    }
    return out.join('\n  ');
  }
  const page = () => readFileSync('src/notices-page.html', 'utf8')
    .replace('<!--%NOTICES%-->', toHtml(readFileSync('THIRD-PARTY-NOTICES.md', 'utf8')));
  return {
    name: 'third-party-notices',
    configureServer(server) {
      server.middlewares.use('/third-party-notices.html', (_req, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(page()); });
    },
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'third-party-notices.html', source: page() }); }
  };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const connect = ["'self'"];
  let supabase = '';
  if (env.VITE_SUPABASE_URL) {
    const url = new URL(env.VITE_SUPABASE_URL);
    connect.push(url.origin, `wss://${url.host}`);
    supabase = url.origin;
  }
  if (command === 'serve') connect.push('ws://localhost:*', 'ws://127.0.0.1:*');
  return {
    plugins: [contentSecurity(connect, supabase), notices()],
    server: { host: '127.0.0.1', port: 5173 },
    preview: { host: '127.0.0.1', port: 4173 },
    build: { target: 'es2022', sourcemap: false, assetsDir: 'build', chunkSizeWarningLimit: 1000 } // public/assets keeps its own folder; the sample photos load separately (src/samples.ts)
  };
});
