import { notFound } from "next/navigation";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasAnthropicKey } from "@/lib/env";
import type { Application, Candidate, MemberRole, Referral, ScreeningResponse } from "@/lib/db/types";
import { Card, CardBody, Button, Textarea, Label, Badge, ScoreBadge } from "@/components/ui";
import {
  scoreApplicationAction,
  referApplicationAction,
  rejectApplicationAction,
} from "../actions";

type AppRow = Application & {
  candidates: Candidate | null;
  job_postings: { title: string; slug: string } | null;
};
type ResponseRow = ScreeningResponse & {
  screening_questions: { prompt: string; weight: number } | null;
};
type MemberRow = {
  user_id: string;
  role: MemberRole;
  profiles: { email: string; full_name: string | null } | null;
};

export const dynamic = "force-dynamic";

export default async function ApplicationDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();

  const { data: appRaw } = await supabase
    .from("applications")
    .select("*,candidates(*),job_postings(title,slug)")
    .eq("id", params.id)
    .eq("org_id", session.org.id)
    .maybeSingle();
  const app = appRaw as AppRow | null;
  if (!app) notFound();

  const [{ data: responsesRaw }, { data: referralRaw }, { data: membersRaw }] = await Promise.all([
    supabase
      .from("screening_responses")
      .select("*,screening_questions(prompt,weight)")
      .eq("application_id", params.id),
    supabase.from("referrals").select("*").eq("application_id", params.id).maybeSingle(),
    supabase.from("memberships").select("user_id,role,profiles(email,full_name)").eq("org_id", session.org.id),
  ]);
  const responses = (responsesRaw ?? []) as ResponseRow[];
  const referral = referralRaw as Referral | null;
  const members = (membersRaw ?? []) as MemberRow[];

  const candidate = app.candidates;
  const posting = app.job_postings;

  // Résumé is stored as a private-bucket path; sign a short-lived URL.
  let resumeUrl: string | null = null;
  if (candidate?.resume_url) {
    const { data: signed } = await supabase.storage
      .from("resumes")
      .createSignedUrl(candidate.resume_url, 300);
    resumeUrl = signed?.signedUrl ?? null;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{candidate?.name}</h1>
          <p className="text-slate-600">
            {candidate?.email}
            {candidate?.phone ? ` · ${candidate.phone}` : ""}
          </p>
          <p className="mt-1 text-sm text-slate-500">Applied for {posting?.title}</p>
          {resumeUrl && (
            <a href={resumeUrl} target="_blank" className="mt-1 inline-block text-sm text-brand-600 hover:underline">
              Download résumé ↗
            </a>
          )}
        </div>
        <div className="text-right">
          <div className="text-3xl"><ScoreBadge score={app.score} /></div>
          <div className="mt-1"><Badge>{app.status}</Badge></div>
        </div>
      </div>

      {app.summary && (
        <Card>
          <CardBody>
            <h2 className="font-semibold text-slate-900">Screening summary</h2>
            <p className="mt-2 text-slate-700">{app.summary}</p>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardBody>
          <h2 className="font-semibold text-slate-900">Screening answers</h2>
          <div className="mt-3 space-y-4">
            {(responses ?? []).length === 0 && (
              <p className="text-sm text-slate-500">No answers submitted yet.</p>
            )}
            {(responses ?? []).map((r) => {
              const q = (r as { screening_questions?: { prompt: string } }).screening_questions;
              return (
                <div key={r.id} className="border-b border-slate-100 pb-3 last:border-0">
                  <p className="text-sm font-medium text-slate-800">{q?.prompt}</p>
                  <p className="mt-1 text-sm text-slate-600">{r.answer || "—"}</p>
                  {r.score !== null && (
                    <p className="mt-1 text-xs text-slate-500">
                      Score <ScoreBadge score={r.score} /> — {r.rationale}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-4">
          <h2 className="font-semibold text-slate-900">Actions</h2>

          {hasAnthropicKey() && app.status !== "rejected" && (
            <form action={scoreApplicationAction.bind(null, app.id)}>
              <Button type="submit" variant="secondary" size="sm">
                {app.score === null ? "Score answers" : "Re-score answers"}
              </Button>
            </form>
          )}

          {referral ? (
            <div className="rounded-md bg-green-50 p-3 text-sm text-green-800">
              Referred to a hiring manager · status <Badge>{referral.status}</Badge>
              {referral.note ? <p className="mt-1 italic">{referral.note}</p> : null}
            </div>
          ) : (
            app.status !== "rejected" && (
              <form action={referApplicationAction.bind(null, app.id)} className="space-y-2">
                <Label htmlFor="manager_id">Refer to hiring manager</Label>
                <select
                  id="manager_id"
                  name="manager_id"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Auto (first manager/owner)</option>
                  {(members ?? []).map((m) => {
                    const p = (m as { profiles?: { email: string; full_name: string | null } }).profiles;
                    return (
                      <option key={m.user_id} value={m.user_id}>
                        {p?.full_name || p?.email} ({m.role})
                      </option>
                    );
                  })}
                </select>
                <Textarea name="note" rows={2} placeholder="Note for the hiring manager (optional)" />
                <Button type="submit" size="sm">Refer to hiring manager</Button>
              </form>
            )
          )}

          {app.status !== "rejected" && (
            <form action={rejectApplicationAction.bind(null, app.id)}>
              <Button type="submit" variant="ghost" size="sm">Reject</Button>
            </form>
          )}
        </CardBody>
      </Card>

      <Link href="/dashboard/applications" className="text-sm text-brand-600 hover:underline">
        ← Back to applicants
      </Link>
    </div>
  );
}
