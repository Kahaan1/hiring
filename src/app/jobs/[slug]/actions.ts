"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Public apply action. Runs as the anon role (no session). The résumé is
 * uploaded to the public bucket and the candidate + application are created via
 * the `apply_to_posting` SECURITY DEFINER function, which validates that the
 * posting is published. No service-role key required.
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

  // Upload résumé if provided (anon insert into the public 'resumes' bucket).
  let resumeUrl = "";
  if (resume && resume instanceof File && resume.size > 0) {
    const ext = resume.name.split(".").pop() ?? "pdf";
    const path = `${slug}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("resumes")
      .upload(path, resume, { contentType: resume.type || "application/octet-stream" });
    if (!upErr) {
      const { data: pub } = supabase.storage.from("resumes").getPublicUrl(path);
      resumeUrl = pub.publicUrl;
    }
  }

  const { data, error } = await supabase.rpc("apply_to_posting", {
    p_slug: slug,
    p_name: name,
    p_email: email,
    p_phone: phone,
    p_resume_url: resumeUrl,
  } as never);
  if (error) throw new Error(error.message);

  redirect(`/apply/${data as unknown as string}`);
}
