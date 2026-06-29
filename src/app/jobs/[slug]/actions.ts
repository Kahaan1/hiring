"use server";

import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateScreeningQuestions } from "@/lib/screening";
import { hasAnthropicKey } from "@/lib/env";

/**
 * Public apply action. Runs with the service-role client (no end-user session)
 * and performs its own scoping: it only touches the posting referenced by the
 * submitted slug and inserts a candidate + application for that posting's org.
 */
export async function applyToPosting(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const resume = formData.get("resume");

  if (!slug || !name || !email) {
    throw new Error("Name and email are required.");
  }

  const supabase = createSupabaseAdminClient();
  const { data: posting } = await supabase
    .from("job_postings")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .single();
  if (!posting) throw new Error("This role is no longer open.");

  // Upload résumé if provided.
  let resumeUrl: string | null = null;
  if (resume && resume instanceof File && resume.size > 0) {
    const ext = resume.name.split(".").pop() ?? "pdf";
    const path = `${posting.org_id}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("resumes")
      .upload(path, resume, { contentType: resume.type || "application/octet-stream" });
    if (!upErr) {
      const { data: pub } = supabase.storage.from("resumes").getPublicUrl(path);
      resumeUrl = pub.publicUrl;
    }
  }

  // Upsert candidate by email within the org.
  const { data: existing } = await supabase
    .from("candidates")
    .select("*")
    .eq("org_id", posting.org_id)
    .eq("email", email)
    .maybeSingle();

  let candidateId = existing?.id;
  if (candidateId) {
    await supabase
      .from("candidates")
      .update({ name, phone: phone || null, resume_url: resumeUrl ?? existing?.resume_url })
      .eq("id", candidateId);
  } else {
    const { data: created, error } = await supabase
      .from("candidates")
      .insert({
        org_id: posting.org_id,
        name,
        email,
        phone: phone || null,
        resume_url: resumeUrl,
        source: "hosted",
      })
      .select("id")
      .single();
    if (error || !created) throw new Error(`Could not save application: ${error?.message}`);
    candidateId = created.id;
  }

  // Create the application (or reuse if they already applied).
  const { data: app } = await supabase
    .from("applications")
    .upsert(
      {
        org_id: posting.org_id,
        posting_id: posting.id,
        candidate_id: candidateId!,
        status: "screening",
      },
      { onConflict: "posting_id,candidate_id" },
    )
    .select("id")
    .single();

  // Ensure screening questions exist (requires the agent key).
  if (hasAnthropicKey()) {
    try {
      await generateScreeningQuestions(supabase, {
        postingId: posting.id,
        orgId: posting.org_id,
      });
    } catch {
      // Non-fatal: the portal will show whatever questions exist.
    }
  }

  redirect(`/apply/${app!.id}`);
}
