import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Application } from "@/lib/db/types";
import { Card, CardBody, Button, Textarea, Label } from "@/components/ui";
import { submitScreening } from "./actions";

export const dynamic = "force-dynamic";

export default async function ScreeningPortalPage({
  params,
}: {
  params: { appId: string };
}) {
  const supabase = createSupabaseAdminClient();

  const { data: appRaw } = await supabase
    .from("applications")
    .select("*,job_postings(title),candidates(name)")
    .eq("id", params.appId)
    .maybeSingle();
  const app = appRaw as
    | (Application & { job_postings: { title: string } | null; candidates: { name: string } | null })
    | null;
  if (!app) notFound();

  const { data: questions } = await supabase
    .from("screening_questions")
    .select("*")
    .eq("posting_id", app.posting_id)
    .order("position", { ascending: true });

  const { data: responses } = await supabase
    .from("screening_responses")
    .select("*")
    .eq("application_id", params.appId);

  const hasAnswered = (responses ?? []).some((r) => r.answer.trim().length > 0);
  const postingTitle = app.job_postings?.title ?? "the role";
  const candidateName = app.candidates?.name ?? "there";

  // Already submitted → thank-you screen.
  if (hasAnswered || app.status === "screened" || app.status === "referred") {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <Card>
          <CardBody>
            <h1 className="text-2xl font-bold text-slate-900">Thanks, {candidateName}!</h1>
            <p className="mt-3 text-slate-600">
              Your application for <strong>{postingTitle}</strong> and your
              screening answers have been received. Our team will review your
              responses and reach out about next steps.
            </p>
          </CardBody>
        </Card>
      </main>
    );
  }

  const action = submitScreening.bind(null, params.appId);

  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <h1 className="text-2xl font-bold text-slate-900">
        Screening questions — {postingTitle}
      </h1>
      <p className="mt-2 text-slate-600">
        A few quick questions. Answer in a couple of sentences each.
      </p>

      <form action={action} className="mt-6 space-y-5">
        {(questions ?? []).length === 0 && (
          <Card>
            <CardBody className="text-sm text-slate-600">
              No screening questions have been set for this role yet. You can
              submit and the team will follow up.
            </CardBody>
          </Card>
        )}
        {(questions ?? []).map((q, i) => (
          <div key={q.id}>
            <Label htmlFor={`q_${q.id}`}>
              {i + 1}. {q.prompt}
            </Label>
            <Textarea id={`q_${q.id}`} name={`q_${q.id}`} rows={3} required />
          </div>
        ))}
        <Button type="submit" className="w-full">
          Submit answers
        </Button>
      </form>
    </main>
  );
}
