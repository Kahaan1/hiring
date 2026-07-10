import type { JobBoardConnection, JobPosting } from "@/lib/db/types";
import type { AppSupabaseClient } from "@/lib/supabase/admin";
import { env, hasTrigger } from "@/lib/env";
import { getAdapter } from "./registry";
import { hostedAdapter } from "./hosted";
import type { PublishContext } from "./types";

export interface DistributionOutcome {
  connectionId: string | null;
  provider: string;
  label: string;
  status: "published" | "failed" | "skipped" | "pending";
  url: string | null;
  detail: string;
}

export interface PublishOutcome {
  posting: JobPosting;
  results: DistributionOutcome[];
}

type DB = AppSupabaseClient;

/**
 * Core "one-button publish": flips the posting to published and distributes it
 * across the org's enabled job-board connections, recording one
 * `job_distributions` row per channel. The hosted careers page is always
 * included. Safe to re-run (it replaces prior distribution rows for the posting).
 *
 * The caller is responsible for authorization. Pass either an RLS-scoped member
 * client or the service-role admin client (the agent uses the latter).
 */
export async function publishPosting(
  supabase: DB,
  opts: { postingId: string; orgId: string; connectionIds?: string[] },
): Promise<PublishOutcome> {
  const { data: posting, error: postingErr } = await supabase
    .from("job_postings")
    .select("*")
    .eq("id", opts.postingId)
    .eq("org_id", opts.orgId)
    .single();
  if (postingErr || !posting) {
    throw new Error(`Posting not found: ${postingErr?.message ?? opts.postingId}`);
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("*")
    .eq("id", opts.orgId)
    .single();
  if (!org) throw new Error("Organization not found");

  // Mark published.
  const { data: updated } = await supabase
    .from("job_postings")
    .update({
      status: "published",
      published_at: posting.published_at ?? new Date().toISOString(),
    })
    .eq("id", posting.id)
    .select("*")
    .single();
  const livePosting = updated ?? { ...posting, status: "published" as const };

  // Load enabled connections (optionally filtered).
  let query = supabase
    .from("job_board_connections")
    .select("*")
    .eq("org_id", opts.orgId)
    .eq("enabled", true);
  if (opts.connectionIds && opts.connectionIds.length > 0) {
    query = query.in("id", opts.connectionIds);
  }
  const { data: connections } = await query;
  const conns: JobBoardConnection[] = connections ?? [];

  // Always ensure the hosted careers page is part of the distribution.
  const hasHosted = conns.some((c) => c.provider === "hosted");

  const ctx: PublishContext = {
    posting: livePosting,
    org,
    appUrl: env.appUrl(),
  };

  const outcomes: DistributionOutcome[] = [];

  const runOne = async (
    connectionId: string | null,
    provider: string,
    config: Record<string, unknown>,
    label: string,
  ) => {
    const adapter = getAdapter(provider);
    if (!adapter) {
      outcomes.push({
        connectionId,
        provider,
        label,
        status: "failed",
        url: null,
        detail: `No adapter for provider "${provider}"`,
      });
      return;
    }
    try {
      const result = await adapter.publish(ctx, config);
      outcomes.push({
        connectionId,
        provider,
        label,
        status: result.status,
        url: result.url ?? null,
        detail: result.detail,
      });
    } catch (err) {
      outcomes.push({
        connectionId,
        provider,
        label,
        status: "failed",
        url: null,
        detail: (err as Error).message,
      });
    }
  };

  const enqueueBrowser = async (c: JobBoardConnection) => {
    const label = c.label || c.provider;
    if (!hasTrigger()) {
      outcomes.push({
        connectionId: c.id,
        provider: c.provider,
        label,
        status: "skipped",
        url: null,
        detail: "Browser posting requires Trigger.dev (TRIGGER_SECRET_KEY) — not configured.",
      });
      return;
    }
    const { data: run } = await supabase
      .from("posting_runs")
      .insert({
        org_id: opts.orgId,
        posting_id: posting.id,
        connection_id: c.id,
        status: "queued",
      })
      .select("id")
      .single();
    try {
      const { tasks } = await import("@trigger.dev/sdk/v3");
      const handle = await tasks.trigger("post-job-to-board", {
        runId: run!.id,
        orgId: opts.orgId,
        postingId: posting.id,
        connectionId: c.id,
      });
      await supabase.from("posting_runs").update({ trigger_run_id: handle.id }).eq("id", run!.id);
      outcomes.push({
        connectionId: c.id,
        provider: c.provider,
        label,
        status: "pending",
        url: null,
        detail: "Browser agent queued to post this job.",
      });
    } catch (err) {
      await supabase
        .from("posting_runs")
        .update({ status: "failed", error: (err as Error).message })
        .eq("id", run!.id);
      outcomes.push({
        connectionId: c.id,
        provider: c.provider,
        label,
        status: "failed",
        url: null,
        detail: `Could not queue browser agent: ${(err as Error).message}`,
      });
    }
  };

  if (!hasHosted) {
    await runOne(null, hostedAdapter.provider, {}, hostedAdapter.label);
  }
  for (const c of conns) {
    if (c.kind === "browser") {
      await enqueueBrowser(c);
    } else {
      await runOne(c.id, c.provider, c.config ?? {}, c.label || c.provider);
    }
  }

  // Persist: replace prior distribution rows for this posting.
  await supabase.from("job_distributions").delete().eq("posting_id", posting.id);
  if (outcomes.length > 0) {
    await supabase.from("job_distributions").insert(
      outcomes.map((o) => ({
        org_id: opts.orgId,
        posting_id: posting.id,
        connection_id: o.connectionId,
        provider: o.provider,
        url: o.url,
        status: o.status,
        detail: o.detail,
      })),
    );
  }

  return { posting: livePosting, results: outcomes };
}
