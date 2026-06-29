import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { env } from "@/lib/env";
import type { Database } from "@/lib/db/types";
import type { AppSupabaseClient } from "./admin";

/**
 * Supabase client bound to the request's auth cookies. Use in Server
 * Components, Server Actions and Route Handlers. Respects RLS as the
 * signed-in user.
 *
 * Typed as `AppSupabaseClient` (the core supabase-js client type) so query
 * results resolve against our `Database` types — `@supabase/ssr` infers a
 * structurally-identical but nominally-different client generic that otherwise
 * makes every result `never`.
 */
export function createSupabaseServerClient(): AppSupabaseClient {
  const cookieStore = cookies();
  return createServerClient<Database>(
    env.supabaseUrl(),
    env.supabaseAnonKey(),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // `setAll` is called from a Server Component where cookies are
            // read-only. Middleware refreshes the session, so this is safe.
          }
        },
      },
    },
  ) as unknown as AppSupabaseClient;
}
