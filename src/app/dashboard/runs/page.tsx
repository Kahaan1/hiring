import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Card, CardBody, Badge } from "@/components/ui";
import { formatDate } from "@/lib/utils";
import type { PostingRun } from "@/lib/db/types";

export const dynamic = "force-dynamic";

type Row = PostingRun & {
  job_postings: { title: string } | null;
  job_board_connections: { label: string } | null;
};

export default async function RunsPage() {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  const { data } = await supabase
    .from("posting_runs")
    .select("*,job_postings(title),job_board_connections(label)")
    .eq("org_id", session.org.id)
    .order("created_at", { ascending: false });
  const runs = (data ?? []) as unknown as Row[];

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Posting runs</h1>
      <p className="mt-1 text-slate-600">
        Browser-agent runs that post your jobs to external boards.
      </p>

      <div className="mt-6 space-y-3">
        {runs.length === 0 && (
          <Card>
            <CardBody className="text-slate-600">
              No runs yet. Add a browser board under Job boards, then publish a posting.
            </CardBody>
          </Card>
        )}
        {runs.map((r) => (
          <Link key={r.id} href={`/dashboard/runs/${r.id}`}>
            <Card className="transition hover:border-brand-300">
              <CardBody className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-slate-900">
                    {r.job_postings?.title ?? "Posting"} → {r.job_board_connections?.label ?? "board"}
                  </p>
                  <p className="text-sm text-slate-500">Started {formatDate(r.created_at)}</p>
                </div>
                <Badge>{r.status}</Badge>
              </CardBody>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
