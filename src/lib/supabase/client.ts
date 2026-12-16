import { createBrowserClient } from '@supabase/ssr';
import { getSupabaseConfig } from './config';

export function createClient() {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error('Supabase не настроен: укажите NEXT_PUBLIC_SUPABASE_URL и ключ');
  }
  return createBrowserClient(cfg.url, cfg.key);
}
