import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { compLine } from "@/lib/boards/types";
import { Card, CardBody } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function PublicJobsPage() {
  const supabase = createSupabaseServerClient();
  const { data: postings } = await supabase
    .from("job_postings")
    .select("*")
    .eq("status", "published")
    .order("published_at", { ascending: false });

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="text-3xl font-bold text-slate-900">Open roles</h1>
      <p className="mt-2 text-slate-600">Browse and apply. Powered by Hiring Assistant.</p>

      <div className="mt-8 space-y-4">
        {(postings ?? []).length === 0 && (
          <p className="text-slate-500">No open roles right now.</p>
        )}
        {(postings ?? []).map((p) => (
          <Link key={p.id} href={`/jobs/${p.slug}`}>
            <Card className="transition hover:border-brand-300">
              <CardBody>
                <h2 className="text-lg font-semibold text-slate-900">{p.title}</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {[p.location, p.employment_type, compLine(p)].filter(Boolean).join(" • ")}
                </p>
              </CardBody>
            </Card>
          </Link>
        ))}
      </div>
    </main>
  );
}
