"use client";

import { createBrowserClient } from "@supabase/ssr";
import { env } from "@/lib/env";
import type { Database } from "@/lib/db/types";

/** Browser-side Supabase client (RLS as the signed-in user). */
export function createSupabaseBrowserClient() {
  return createBrowserClient<Database>(
    env.supabaseUrl(),
    env.supabaseAnonKey(),
  );
}
