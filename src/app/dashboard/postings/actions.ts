"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { publishPosting } from "@/lib/boards/publish";
import { generateScreeningQuestions } from "@/lib/screening";
import { slugify } from "@/lib/utils";

export async function createDraftPosting(formData: FormData) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  const title = String(formData.get("title") ?? "").trim() || "Untitled role";

  const { data, error } = await supabase
    .from("job_postings")
    .insert({
      org_id: session.org.id,
      title,
      slug: slugify(title),
      description: String(formData.get("description") ?? ""),
      location: String(formData.get("location") ?? "") || null,
      employment_type: String(formData.get("employment_type") ?? "") || null,
      status: "draft",
      created_by: session.user.id,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  redirect(`/dashboard/postings/${data.id}`);
}

export async function updatePosting(id: string, formData: FormData) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  const requirements = String(formData.get("requirements") ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

  await supabase
    .from("job_postings")
    .update({
      title: String(formData.get("title") ?? "").trim(),
      description: String(formData.get("description") ?? ""),
      location: String(formData.get("location") ?? "") || null,
      employment_type: String(formData.get("employment_type") ?? "") || null,
      comp_min: numberOrNull(formData.get("comp_min")),
      comp_max: numberOrNull(formData.get("comp_max")),
      requirements,
    })
    .eq("id", id)
    .eq("org_id", session.org.id);
  revalidatePath(`/dashboard/postings/${id}`);
}

export async function publishPostingAction(id: string) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  await publishPosting(supabase, { postingId: id, orgId: session.org.id });
  revalidatePath(`/dashboard/postings/${id}`);
}

export async function closePosting(id: string) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  await supabase
    .from("job_postings")
    .update({ status: "closed" })
    .eq("id", id)
    .eq("org_id", session.org.id);
  revalidatePath(`/dashboard/postings/${id}`);
}

export async function generateQuestionsAction(id: string) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  await generateScreeningQuestions(supabase, {
    postingId: id,
    orgId: session.org.id,
    regenerate: true,
  });
  revalidatePath(`/dashboard/postings/${id}`);
}

function numberOrNull(v: FormDataEntryValue | null): number | null {
  const n = Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}
