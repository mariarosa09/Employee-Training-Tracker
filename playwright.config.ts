import { defineConfig } from '@playwright/test';

/** Runs the app with its own dev server on port 5174, with Supabase switched off (records in the browser). */
export default defineConfig({
  testDir: 'tests',
  timeout: 60_000,
  use: { baseURL: 'http://127.0.0.1:5174', channel: 'chrome' },
  webServer: {
    command: 'npx vite --port 5174 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:5174',
    reuseExistingServer: false,
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }
  }
});
