import { notFound } from "next/navigation";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasAnthropicKey, env } from "@/lib/env";
import { Card, CardBody, Button, Input, Textarea, Label, Badge } from "@/components/ui";
import {
  updatePosting,
  publishPostingAction,
  closePosting,
  generateQuestionsAction,
} from "../actions";

export const dynamic = "force-dynamic";

export default async function PostingDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();

  const { data: posting } = await supabase
    .from("job_postings")
    .select("*")
    .eq("id", params.id)
    .eq("org_id", session.org.id)
    .maybeSingle();
  if (!posting) notFound();

  const [{ data: questions }, { data: distributions }] = await Promise.all([
    supabase.from("screening_questions").select("*").eq("posting_id", posting.id).order("position"),
    supabase.from("job_distributions").select("*").eq("posting_id", posting.id),
  ]);

  const publicUrl = `${env.appUrl().replace(/\/$/, "")}/jobs/${posting.slug}`;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{posting.title}</h1>
          <div className="mt-1 flex items-center gap-2">
            <Badge>{posting.status}</Badge>
            {posting.status === "published" && (
              <a href={publicUrl} target="_blank" className="text-sm text-brand-600 hover:underline">
                View public page ↗
              </a>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <form action={publishPostingAction.bind(null, posting.id)}>
            <Button type="submit">
              {posting.status === "published" ? "Re-publish to boards" : "Publish to all boards"}
            </Button>
          </form>
          {posting.status !== "closed" && (
            <form action={closePosting.bind(null, posting.id)}>
              <Button type="submit" variant="secondary">Close</Button>
            </form>
          )}
        </div>
      </div>

      <Card>
        <CardBody>
          <h2 className="mb-3 font-semibold text-slate-900">Posting details</h2>
          <form action={updatePosting.bind(null, posting.id)} className="space-y-3">
            <div>
              <Label htmlFor="title">Title</Label>
              <Input id="title" name="title" defaultValue={posting.title} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="location">Location</Label>
                <Input id="location" name="location" defaultValue={posting.location ?? ""} />
              </div>
              <div>
                <Label htmlFor="employment_type">Employment type</Label>
                <Input id="employment_type" name="employment_type" defaultValue={posting.employment_type ?? ""} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="comp_min">Comp min</Label>
                <Input id="comp_min" name="comp_min" defaultValue={posting.comp_min ?? ""} />
              </div>
              <div>
                <Label htmlFor="comp_max">Comp max</Label>
                <Input id="comp_max" name="comp_max" defaultValue={posting.comp_max ?? ""} />
              </div>
            </div>
            <div>
              <Label htmlFor="description">Description (markdown)</Label>
              <Textarea id="description" name="description" rows={10} defaultValue={posting.description} />
            </div>
            <div>
              <Label htmlFor="requirements">Requirements (one per line)</Label>
              <Textarea
                id="requirements"
                name="requirements"
                rows={4}
                defaultValue={(posting.requirements ?? []).join("\n")}
              />
            </div>
            <Button type="submit" variant="secondary">Save changes</Button>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardBody>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Screening questions</h2>
            {hasAnthropicKey() && (
              <form action={generateQuestionsAction.bind(null, posting.id)}>
                <Button type="submit" variant="secondary" size="sm">
                  {(questions ?? []).length ? "Regenerate" : "Generate with agent"}
                </Button>
              </form>
            )}
          </div>
          <ul className="mt-3 space-y-2">
            {(questions ?? []).length === 0 && (
              <li className="text-sm text-slate-500">
                No questions yet.{hasAnthropicKey() ? " Generate them with the agent." : " Set ANTHROPIC_API_KEY to generate."}
              </li>
            )}
            {(questions ?? []).map((q, i) => (
              <li key={q.id} className="text-sm text-slate-700">
                {i + 1}. {q.prompt}{" "}
                <span className="text-xs text-slate-400">(weight {q.weight})</span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Card>
        <CardBody>
          <h2 className="font-semibold text-slate-900">Distribution</h2>
          <p className="text-sm text-slate-500">Where this posting was sent on publish.</p>
          <ul className="mt-3 space-y-2">
            {(distributions ?? []).length === 0 && (
              <li className="text-sm text-slate-500">Not published yet.</li>
            )}
            {(distributions ?? []).map((d) => (
              <li key={d.id} className="flex items-center justify-between text-sm">
                <span className="font-medium capitalize">{d.provider}</span>
                <span className="flex items-center gap-2 text-slate-500">
                  <span className="max-w-xs truncate">{d.detail}</span>
                  <Badge>{d.status}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Link href="/dashboard/postings" className="text-sm text-brand-600 hover:underline">
        ← Back to postings
      </Link>
    </div>
  );
}
