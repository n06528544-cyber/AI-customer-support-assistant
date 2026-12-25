import { createClient } from "@supabase/supabase-js";
import { config } from "@/lib/config";

/**
 * Service-role client. BYPASSES row-level security — only use it in trusted
 * server code (document processing, widget lookups, admin tasks). Never import
 * this in a Client Component or expose SUPABASE_SERVICE_ROLE_KEY to the browser.
 */
export function createSupabaseAdmin() {
  return createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
