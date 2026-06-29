"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { scoreApplication } from "@/lib/screening";
import { referCandidate } from "@/lib/referrals";

export async function scoreApplicationAction(id: string) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  await scoreApplication(supabase, { applicationId: id, orgId: session.org.id });
  revalidatePath(`/dashboard/applications/${id}`);
}

export async function referApplicationAction(id: string, formData: FormData) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  const managerId = String(formData.get("manager_id") ?? "") || undefined;
  const note = String(formData.get("note") ?? "") || undefined;
  await referCandidate(supabase, {
    applicationId: id,
    orgId: session.org.id,
    managerId,
    note,
  });
  revalidatePath(`/dashboard/applications/${id}`);
}

export async function rejectApplicationAction(id: string) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  await supabase
    .from("applications")
    .update({ status: "rejected" })
    .eq("id", id)
    .eq("org_id", session.org.id);
  revalidatePath(`/dashboard/applications/${id}`);
}
