"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Public apply action. Runs as the anon role (no session). The résumé is
 * uploaded to the PRIVATE 'resumes' bucket under an org-scoped path (so only
 * that org's members can later read it via a signed URL), and the candidate +
 * application are created via the `apply_to_posting` SECURITY DEFINER function,
 * which validates that the posting is published. No service-role key required.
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

  const supabase = createSupabaseServerClient();

  // Resolve the org for this published posting (anon can read published rows).
  const { data: posting } = await supabase
    .from("job_postings")
    .select("org_id")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (!posting) throw new Error("This role is no longer open.");

  // Upload résumé to an org-prefixed path in the private bucket; store the PATH.
  let resumePath = "";
  if (resume && resume instanceof File && resume.size > 0) {
    const ext = (resume.name.split(".").pop() ?? "pdf").replace(/[^a-z0-9]/gi, "").slice(0, 8) || "pdf";
    const path = `${posting.org_id}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("resumes")
      .upload(path, resume, { contentType: resume.type || "application/octet-stream" });
    if (!upErr) resumePath = path;
  }

  const { data, error } = await supabase.rpc("apply_to_posting", {
    p_slug: slug,
    p_name: name,
    p_email: email,
    p_phone: phone,
    p_resume_url: resumePath,
  } as never);
  if (error) throw new Error(error.message);

  redirect(`/apply/${data as unknown as string}`);
}
