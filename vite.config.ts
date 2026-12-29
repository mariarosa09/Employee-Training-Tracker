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
      // Open the connection to Supabase while the page loads, so logging in does not wait for it.
      .replace('<!--%PRECONNECT%-->', supabase ? `<link rel="preconnect" href="${supabase}" crossorigin>` : '')
  };
}

/** Publish THIRD-PARTY-NOTICES.md as /third-party-notices.txt: the open-source licences ask for their notices
 *  to travel with every copy, and the website is one. */
function notices(): Plugin {
  const text = () => readFileSync('THIRD-PARTY-NOTICES.md', 'utf8');
  return {
    name: 'third-party-notices',
    configureServer(server) {
      server.middlewares.use('/third-party-notices.txt', (_req, res) => { res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.end(text()); });
    },
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'third-party-notices.txt', source: text() }); }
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
