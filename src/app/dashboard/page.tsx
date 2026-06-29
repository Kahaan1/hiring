import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasAnthropicKey } from "@/lib/env";
import { Card, CardBody, Button } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function DashboardOverview() {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();

  const [postings, published, applicants, referred] = await Promise.all([
    supabase.from("job_postings").select("id", { count: "exact", head: true }).eq("org_id", session.org.id),
    supabase.from("job_postings").select("id", { count: "exact", head: true }).eq("org_id", session.org.id).eq("status", "published"),
    supabase.from("applications").select("id", { count: "exact", head: true }).eq("org_id", session.org.id),
    supabase.from("applications").select("id", { count: "exact", head: true }).eq("org_id", session.org.id).eq("status", "referred"),
  ]);

  const stats = [
    { label: "Job postings", value: postings.count ?? 0 },
    { label: "Published", value: published.count ?? 0 },
    { label: "Applicants", value: applicants.count ?? 0 },
    { label: "Referred", value: referred.count ?? 0 },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Overview</h1>
      <p className="mt-1 text-slate-600">Welcome back. Here&apos;s your hiring pipeline.</p>

      {!hasAnthropicKey() && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <strong>Agent disabled:</strong> set <code>ANTHROPIC_API_KEY</code> to enable
          drafting, screening and the chat agent. Publishing and the careers page work
          without it.
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardBody>
              <p className="text-3xl font-bold text-slate-900">{s.value}</p>
              <p className="mt-1 text-sm text-slate-600">{s.label}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/dashboard/agent">
          <Button>Ask the hiring agent</Button>
        </Link>
        <Link href="/dashboard/postings/new">
          <Button variant="secondary">New job posting</Button>
        </Link>
        <Link href="/dashboard/applications">
          <Button variant="secondary">Review applicants</Button>
        </Link>
      </div>
    </div>
  );
}
