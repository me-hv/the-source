import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "@/lib/config/data-mode";
import type { Database } from "@/types/database.types";

export function createClient() {
  const { url, publishableKey } = getSupabaseConfig();
  return createBrowserClient<Database>(url, publishableKey);
}
