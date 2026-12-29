/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase project URL, e.g. https://abcd1234.supabase.co. Empty: records stay encrypted in this browser. */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase anon (public) key. Safe in the browser; row level security protects the data. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** Optional: email of one shared Supabase account. Set it and people sign in with only that account's password (the access code). */
  readonly VITE_SUPABASE_ACCESS_EMAIL?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }

/** The shared namespace of the JavaScript files in js/ (not typed yet). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface Window { App: any }
