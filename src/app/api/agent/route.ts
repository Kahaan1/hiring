import type Anthropic from "@anthropic-ai/sdk";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasAnthropicKey } from "@/lib/env";
import { runAgent } from "@/lib/agent/runner";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Streams the hiring agent's response as newline-delimited JSON events.
 * Auth: the signed-in member's session establishes the org; tools then run as
 * that member under RLS (no service-role key needed).
 */
export async function POST(req: Request) {
  if (!hasAnthropicKey()) {
    return Response.json(
      { error: "Agent unavailable: ANTHROPIC_API_KEY is not set." },
      { status: 503 },
    );
  }

  const session = await requireSession();
  const body = (await req.json()) as { message?: string; runId?: string };
  const message = (body.message ?? "").trim();
  if (!message) return Response.json({ error: "Empty message" }, { status: 400 });

  const supabase = createSupabaseServerClient();

  // Resolve or create the conversation run.
  let runId = body.runId ?? null;
  if (runId) {
    const { data } = await supabase
      .from("agent_runs")
      .select("id")
      .eq("id", runId)
      .eq("org_id", session.org.id)
      .maybeSingle();
    if (!data) runId = null;
  }
  if (!runId) {
    const { data } = await supabase
      .from("agent_runs")
      .insert({ org_id: session.org.id, user_id: session.user.id, title: message.slice(0, 80) })
      .select("id")
      .single();
    runId = data!.id;
  }

  // Rebuild text-only history from prior message events.
  const { data: priorEvents } = await supabase
    .from("agent_events")
    .select("role,kind,content")
    .eq("run_id", runId)
    .eq("kind", "message")
    .order("created_at", { ascending: true });

  const history: Anthropic.MessageParam[] = (priorEvents ?? [])
    .filter((e) => e.role === "user" || e.role === "assistant")
    .map((e) => ({
      role: e.role as "user" | "assistant",
      content: (e.content as { text?: string }).text ?? "",
    }))
    .filter((m) => m.content);

  const ctx = {
    supabase,
    orgId: session.org.id,
    orgName: session.org.name,
    userId: session.user.id,
  };

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      // First event carries the runId so the client can continue the thread.
      controller.enqueue(encoder.encode(JSON.stringify({ type: "run", runId }) + "\n"));
      for await (const event of runAgent({ ctx, runId: runId!, history, userMessage: message })) {
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
