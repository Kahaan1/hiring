import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { MemberRole, Membership, Organization, Profile } from "@/lib/db/types";

export interface SessionContext {
  user: { id: string; email: string };
  profile: Profile | null;
  membership: Membership;
  org: Organization;
}

/** Returns the signed-in user or null. */
export async function getUser() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  return { id: user.id, email: user.email ?? "" };
}

/**
 * Resolves the active organization for the signed-in user. A user belongs to
 * an org via `memberships`; we pick their first membership. Redirects to
 * /login or /onboarding when prerequisites are missing.
 */
export async function requireSession(): Promise<SessionContext> {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("memberships")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/onboarding");

  const { data: org } = await supabase
    .from("organizations")
    .select("*")
    .eq("id", membership.org_id)
    .single();

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return {
    user: { id: user.id, email: user.email ?? "" },
    profile: profile ?? null,
    membership,
    org: org!,
  };
}

export function roleAtLeast(role: MemberRole, min: MemberRole): boolean {
  const order: Record<MemberRole, number> = {
    hiring_manager: 1,
    recruiter: 2,
    owner: 3,
  };
  return order[role] >= order[min];
}
