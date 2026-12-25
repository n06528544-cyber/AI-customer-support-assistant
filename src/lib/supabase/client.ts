"use client";

import { createBrowserClient } from "@supabase/ssr";
import { config } from "@/lib/config";

/** Supabase client for use inside Client Components (forms, realtime, etc.). */
export function createSupabaseBrowserClient() {
  return createBrowserClient(config.supabaseUrl, config.supabaseAnonKey);
}
