import { notFound } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, CardBody, Button, Textarea, Label } from "@/components/ui";
import { submitScreening } from "./actions";

export const dynamic = "force-dynamic";

type Screening = {
  application_id: string;
  status: string;
  posting_title: string;
  candidate_name: string;
  answered: boolean;
  questions: { id: string; prompt: string }[];
};

export default async function ScreeningPortalPage({
  params,
}: {
  params: { appId: string };
}) {
  const supabase = createSupabaseServerClient();
  const { data } = await supabase.rpc("get_screening", {
    p_application_id: params.appId,
  } as never);

  const screening = data as unknown as Screening | null;
  if (!screening || !screening.application_id) notFound();

  const { posting_title, candidate_name, answered, status, questions } = screening;

  // Already submitted → thank-you screen.
  if (answered || status === "screened" || status === "referred") {
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <Card>
          <CardBody>
            <h1 className="text-2xl font-bold text-slate-900">Thanks, {candidate_name}!</h1>
            <p className="mt-3 text-slate-600">
              Your application for <strong>{posting_title}</strong> and your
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
        Screening questions — {posting_title}
      </h1>
      <p className="mt-2 text-slate-600">
        A few quick questions. Answer in a couple of sentences each.
      </p>

      <form action={action} className="mt-6 space-y-5">
        {questions.length === 0 && (
          <Card>
            <CardBody className="text-sm text-slate-600">
              No screening questions have been set for this role yet. You can
              submit and the team will follow up.
            </CardBody>
          </Card>
        )}
        {questions.map((q, i) => (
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
