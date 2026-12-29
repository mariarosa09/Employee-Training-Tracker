import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * The page's Content-Security-Policy allows network requests only to this site and, when .env names one,
 * the Supabase project (https for data, wss for live updates). The dev server also needs its own websocket.
 */
function contentSecurity(connect: string[]): Plugin {
  return {
    name: 'content-security-policy',
    transformIndexHtml: html => html.replace('%CONNECT_SRC%', connect.join(' '))
  };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const connect = ["'self'"];
  if (env.VITE_SUPABASE_URL) {
    const url = new URL(env.VITE_SUPABASE_URL);
    connect.push(url.origin, `wss://${url.host}`);
  }
  if (command === 'serve') connect.push('ws://localhost:*', 'ws://127.0.0.1:*');
  return {
    plugins: [contentSecurity(connect)],
    server: { host: '127.0.0.1', port: 5173 },
    preview: { host: '127.0.0.1', port: 4173 },
    build: { target: 'es2022', sourcemap: false, assetsDir: 'build', chunkSizeWarningLimit: 1000 } // most of the script is the built-in sample photos // public/assets keeps its own folder
  };
});
