import { notFound } from "next/navigation";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PostingRun, PostingRunEvent } from "@/lib/db/types";
import RunDetail from "./RunDetail";

export const dynamic = "force-dynamic";

export default async function RunPage({ params }: { params: { id: string } }) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();

  const { data: run } = await supabase
    .from("posting_runs")
    .select("*,job_postings(title),job_board_connections(label)")
    .eq("id", params.id)
    .eq("org_id", session.org.id)
    .maybeSingle();
  if (!run) notFound();

  const { data: events } = await supabase
    .from("posting_run_events")
    .select("*")
    .eq("run_id", params.id)
    .order("created_at", { ascending: true });

  const typedRun = run as unknown as PostingRun & {
    job_postings: { title: string } | null;
    job_board_connections: { label: string } | null;
  };

  return (
    <div>
      <Link href="/dashboard/runs" className="text-sm text-brand-600 hover:underline">
        ← All runs
      </Link>
      <RunDetail run={typedRun} events={(events ?? []) as PostingRunEvent[]} />
    </div>
  );
}
