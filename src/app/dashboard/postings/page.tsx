import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, CardBody, Button, Badge } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PostingsPage() {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  const { data: postings } = await supabase
    .from("job_postings")
    .select("*")
    .eq("org_id", session.org.id)
    .order("created_at", { ascending: false });

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Job postings</h1>
        <Link href="/dashboard/postings/new">
          <Button>New posting</Button>
        </Link>
      </div>

      <div className="mt-6 space-y-3">
        {(postings ?? []).length === 0 && (
          <Card>
            <CardBody className="text-slate-600">
              No postings yet. Create one or ask the hiring agent to draft it.
            </CardBody>
          </Card>
        )}
        {(postings ?? []).map((p) => (
          <Link key={p.id} href={`/dashboard/postings/${p.id}`}>
            <Card className="transition hover:border-brand-300">
              <CardBody className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-slate-900">{p.title}</p>
                  <p className="text-sm text-slate-500">
                    {[p.location, p.employment_type].filter(Boolean).join(" • ") || "—"} ·
                    created {formatDate(p.created_at)}
                  </p>
                </div>
                <Badge>{p.status}</Badge>
              </CardBody>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
