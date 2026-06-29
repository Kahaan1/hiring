import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { compLine } from "@/lib/boards/types";
import { Card, CardBody, Button, Input, Label } from "@/components/ui";
import { applyToPosting } from "./actions";

export const dynamic = "force-dynamic";

export default async function JobDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  const supabase = createSupabaseServerClient();
  const { data: posting } = await supabase
    .from("job_postings")
    .select("*")
    .eq("slug", params.slug)
    .eq("status", "published")
    .maybeSingle();

  if (!posting) notFound();

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <a href="/jobs" className="text-sm text-brand-600 hover:underline">
        ← All roles
      </a>
      <h1 className="mt-3 text-3xl font-bold text-slate-900">{posting.title}</h1>
      <p className="mt-1 text-slate-600">
        {[posting.location, posting.employment_type, compLine(posting)]
          .filter(Boolean)
          .join(" • ")}
      </p>

      <div className="mt-6 grid gap-6 md:grid-cols-[1fr,320px]">
        <article className="prose-job text-slate-800">
          <ReactMarkdown>{posting.description}</ReactMarkdown>
          {posting.requirements?.length > 0 && (
            <>
              <h2>Requirements</h2>
              <ul>
                {posting.requirements.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </>
          )}
        </article>

        <Card className="h-fit">
          <CardBody>
            <h2 className="text-lg font-semibold">Apply</h2>
            <p className="mt-1 text-sm text-slate-600">
              You&apos;ll answer a few quick screening questions next.
            </p>
            <form action={applyToPosting} className="mt-4 space-y-3">
              <input type="hidden" name="slug" value={posting.slug} />
              <div>
                <Label htmlFor="name">Full name</Label>
                <Input id="name" name="name" required />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" required />
              </div>
              <div>
                <Label htmlFor="phone">Phone (optional)</Label>
                <Input id="phone" name="phone" />
              </div>
              <div>
                <Label htmlFor="resume">Résumé (optional)</Label>
                <input
                  id="resume"
                  name="resume"
                  type="file"
                  accept=".pdf,.doc,.docx,.txt"
                  className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm"
                />
              </div>
              <Button type="submit" className="w-full">
                Start application
              </Button>
            </form>
          </CardBody>
        </Card>
      </div>
    </main>
  );
}
