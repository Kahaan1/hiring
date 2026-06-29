import type { Referral } from "@/lib/db/types";
import type { AppSupabaseClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email/send";
import { env } from "@/lib/env";

type DB = AppSupabaseClient;

/**
 * Refers a screened candidate to a hiring manager: creates a referral row,
 * marks the application `referred`, and emails the manager a link to review.
 * If no manager is specified, the first hiring_manager (or owner) in the org is
 * used.
 */
export async function referCandidate(
  supabase: DB,
  opts: { applicationId: string; orgId: string; managerId?: string; note?: string },
): Promise<{ referral: Referral; emailed: boolean; managerEmail: string | null }> {
  const { data: application } = await supabase
    .from("applications")
    .select("*")
    .eq("id", opts.applicationId)
    .single();
  if (!application) throw new Error("Application not found");

  // Resolve a hiring manager.
  let managerId = opts.managerId ?? null;
  if (!managerId) {
    const { data: managers } = await supabase
      .from("memberships")
      .select("*")
      .eq("org_id", opts.orgId)
      .in("role", ["hiring_manager", "owner"])
      .order("role", { ascending: true });
    managerId = managers?.[0]?.user_id ?? null;
  }

  const { data: referral, error } = await supabase
    .from("referrals")
    .insert({
      org_id: opts.orgId,
      application_id: opts.applicationId,
      hiring_manager_id: managerId,
      note: opts.note ?? null,
      status: "pending",
    })
    .select("*")
    .single();
  if (error || !referral) {
    throw new Error(`Failed to create referral: ${error?.message}`);
  }

  await supabase
    .from("applications")
    .update({ status: "referred" })
    .eq("id", opts.applicationId);

  // Email the manager.
  let emailed = false;
  let managerEmail: string | null = null;
  if (managerId) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", managerId)
      .maybeSingle();
    managerEmail = profile?.email ?? null;
  }

  if (managerEmail) {
    const [{ data: candidate }, { data: posting }] = await Promise.all([
      supabase.from("candidates").select("*").eq("id", application.candidate_id).single(),
      supabase.from("job_postings").select("*").eq("id", application.posting_id).single(),
    ]);
    const link = `${env.appUrl().replace(/\/$/, "")}/dashboard/applications/${opts.applicationId}`;
    const res = await sendEmail({
      to: managerEmail,
      subject: `Candidate referred: ${candidate?.name ?? "Candidate"} — ${posting?.title ?? "role"}`,
      html: `
        <p>A candidate cleared screening and has been referred to you.</p>
        <p><strong>${candidate?.name ?? ""}</strong> for <strong>${posting?.title ?? ""}</strong><br/>
        Score: ${application.score ?? "n/a"}/100</p>
        <p>${(application.summary ?? "").replace(/</g, "&lt;")}</p>
        ${opts.note ? `<p><em>Recruiter note: ${opts.note.replace(/</g, "&lt;")}</em></p>` : ""}
        <p><a href="${link}">Review candidate →</a></p>
      `,
    });
    emailed = res.delivered;
  }

  return { referral, emailed, managerEmail };
}
