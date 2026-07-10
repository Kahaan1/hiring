import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Human-in-the-loop control for a browser posting run. The signed-in member
 * either resumes a `needs_human` run (optionally with a note about what they
 * did) or cancels it. The worker polls `posting_runs.status` and reacts.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await requireSession();
  const supabase = createSupabaseServerClient();
  const body = (await req.json().catch(() => ({}))) as { action?: string; note?: string };

  const { data: run } = await supabase
    .from("posting_runs")
    .select("id, org_id, status")
    .eq("id", params.id)
    .eq("org_id", session.org.id)
    .maybeSingle();
  if (!run) return Response.json({ error: "Run not found" }, { status: 404 });

  if (body.action === "cancel") {
    await supabase.from("posting_runs").update({ status: "canceled" }).eq("id", run.id);
    return Response.json({ ok: true, status: "canceled" });
  }

  // Resume: record the note, then flip to running for the worker to pick up.
  await supabase.from("posting_run_events").insert({
    run_id: run.id,
    org_id: run.org_id,
    type: "resume",
    message: body.note?.slice(0, 500) ?? "Human completed the manual step.",
  });
  await supabase.from("posting_runs").update({ status: "running" }).eq("id", run.id);
  return Response.json({ ok: true, status: "running" });
}
