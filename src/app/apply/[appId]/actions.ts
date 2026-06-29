"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { scoreApplication } from "@/lib/screening";
import { referCandidate } from "@/lib/referrals";
import { hasAnthropicKey } from "@/lib/env";

/**
 * Candidate submits their screening answers. Saves responses, scores them with
 * the agent, and auto-refers to a hiring manager if the candidate clears the
 * org's threshold. Runs with the service-role client (public, sessionless).
 */
export async function submitScreening(appId: string, formData: FormData) {
  const supabase = createSupabaseAdminClient();

  const { data: app } = await supabase
    .from("applications")
    .select("*")
    .eq("id", appId)
    .single();
  if (!app) throw new Error("Application not found");

  const { data: questions } = await supabase
    .from("screening_questions")
    .select("*")
    .eq("posting_id", app.posting_id);

  for (const q of questions ?? []) {
    const answer = String(formData.get(`q_${q.id}`) ?? "").trim();
    await supabase.from("screening_responses").upsert(
      {
        org_id: app.org_id,
        application_id: appId,
        question_id: q.id,
        answer,
      },
      { onConflict: "application_id,question_id" },
    );
  }

  if (hasAnthropicKey()) {
    const result = await scoreApplication(supabase, { applicationId: appId, orgId: app.org_id });
    if (result.recommendation === "refer") {
      await referCandidate(supabase, {
        applicationId: appId,
        orgId: app.org_id,
        note: "Auto-referred: cleared screening threshold.",
      });
    }
  } else {
    // No agent key configured: store answers and mark as awaiting human review.
    await supabase.from("applications").update({ status: "screened" }).eq("id", appId);
  }

  revalidatePath(`/apply/${appId}`);
}
