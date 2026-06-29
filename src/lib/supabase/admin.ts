import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import type { Database } from "@/lib/db/types";

/**
 * Shared client type used by domain helpers. Derived from the concrete client
 * factory so its generic params line up exactly — both the service-role client
 * and the cookie-bound server client are assignable to it, so helpers accept
 * either without fighting Supabase's generic inference.
 */
export type AppSupabaseClient = ReturnType<typeof createSupabaseAdminClient>;

/**
 * Privileged service-role client that BYPASSES Row-Level Security.
 *
 * Only ever use this on the server, in code paths that perform their own
 * authorization (e.g. the agent acting on behalf of a verified org member, or
 * the public apply flow inserting candidates). Never import this into client
 * components.
 */
export function createSupabaseAdminClient() {
  return createClient<Database>(env.supabaseUrl(), env.supabaseServiceKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
