"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Candidate submits their screening answers (anon role). Answers are stored via
 * the `submit_screening` SECURITY DEFINER function, which also marks the
 * application screened. Scoring/referral is then done by a recruiter (or the
 * agent) from the dashboard, where the member's session provides access.
 */
export async function submitScreening(appId: string, formData: FormData) {
  const supabase = createSupabaseServerClient();

  const answers: { question_id: string; answer: string }[] = [];
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("q_")) {
      answers.push({ question_id: key.slice(2), answer: String(value).trim() });
    }
  }

  const { error } = await supabase.rpc("submit_screening", {
    p_application_id: appId,
    p_answers: answers,
  } as never);
  if (error) throw new Error(error.message);

  revalidatePath(`/apply/${appId}`);
}
