import { task } from "@trigger.dev/sdk/v3";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { decryptSecret } from "@/lib/crypto";
import { getBrowserProvider } from "@/lib/browser/session";
import { runBoardPoster, type BoardPosterResult } from "@/lib/agent/board-poster";

interface Payload {
  runId: string;
  orgId: string;
  postingId: string;
  connectionId: string;
}

// Service-role client — this worker is the only place the service key lives.
function admin() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

const RESUME_TIMEOUT_MS = 10 * 60 * 1000; // wait up to 10 min for a human
const POLL_MS = 3000;

/**
 * Durable browser posting job. Opens a stealth browser, drives the board-poster
 * agent to submit the job, and parks in `needs_human` (polling for a resume
 * signal set by /api/runs/[id]/resume) when a CAPTCHA/2FA/ambiguity is hit.
 */
export const postJobToBoard = task({
  id: "post-job-to-board",
  maxDuration: 900,
  run: async (payload: Payload) => {
    const db = admin();
    const { runId, orgId, postingId, connectionId } = payload;

    const event = (type: string, message: string, screenshot_url?: string) =>
      db.from("posting_run_events").insert({ run_id: runId, org_id: orgId, type, message, screenshot_url: screenshot_url ?? null });
    const setRun = (patch: Record<string, unknown>) =>
      db.from("posting_runs").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", runId);

    const [{ data: posting }, { data: connection }, { data: cred }] = await Promise.all([
      db.from("job_postings").select("*").eq("id", postingId).single(),
      db.from("job_board_connections").select("*").eq("id", connectionId).single(),
      db.from("board_credentials").select("*").eq("connection_id", connectionId).maybeSingle(),
    ]);
    if (!posting || !connection) {
      await setRun({ status: "failed", error: "Posting or connection not found" });
      return { status: "failed" as const };
    }

    let credentials: { username?: string; password?: string } | undefined;
    if (connection.username || cred) {
      let password: string | undefined;
      if (cred) {
        try {
          password = decryptSecret({ ciphertext: cred.secret_ciphertext, nonce: cred.nonce, authTag: cred.auth_tag });
        } catch {
          password = undefined;
        }
      }
      credentials = { username: connection.username ?? undefined, password };
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const applyUrl = `${appUrl.replace(/\/$/, "")}/jobs/${posting.slug}`;

    const session = await getBrowserProvider().open();
    await setRun({ status: "running", live_view_url: session.liveViewUrl });
    await event("started", `Browser session ${session.sessionId} opened`);

    try {
      let resumeNote: string | undefined;
      // Up to 3 human handoffs.
      for (let attempt = 0; attempt < 4; attempt++) {
        const result: BoardPosterResult = await runBoardPoster({
          page: session.page,
          posting,
          connection,
          credentials,
          applyUrl,
          resumeNote,
          onEvent: (e) => void event(e.type, e.message),
        });

        if (result.status === "succeeded") {
          await setRun({ status: "succeeded", external_url: result.externalUrl });
          await db
            .from("job_distributions")
            .update({ status: "published", url: result.externalUrl, detail: result.note })
            .eq("posting_id", postingId)
            .eq("connection_id", connectionId);
          await event("succeeded", result.note);
          return { status: "succeeded" as const, url: result.externalUrl };
        }

        if (result.status === "failed") {
          await setRun({ status: "failed", error: result.error });
          await db
            .from("job_distributions")
            .update({ status: "failed", detail: result.error })
            .eq("posting_id", postingId)
            .eq("connection_id", connectionId);
          await event("failed", result.error);
          return { status: "failed" as const };
        }

        // needs_human → park and poll for a resume signal.
        await setRun({ status: "needs_human", error: result.reason });
        await event("needs_human", result.reason);
        const resumed = await waitForResume(db, runId);
        if (!resumed.ok) {
          await setRun({ status: resumed.canceled ? "canceled" : "failed", error: resumed.canceled ? "Canceled by user" : "Timed out waiting for human" });
          await event(resumed.canceled ? "canceled" : "failed", resumed.canceled ? "Canceled" : "Timed out waiting for human");
          return { status: "failed" as const };
        }
        resumeNote = resumed.note ?? "The human completed the manual step. Continue.";
        await setRun({ status: "running" });
        await event("resumed", resumeNote);
      }

      await setRun({ status: "failed", error: "Too many human handoffs" });
      return { status: "failed" as const };
    } finally {
      await session.close();
    }
  },
});

async function waitForResume(
  db: ReturnType<typeof admin>,
  runId: string,
): Promise<{ ok: boolean; canceled?: boolean; note?: string }> {
  const deadline = Date.now() + RESUME_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    const { data } = await db.from("posting_runs").select("status").eq("id", runId).single();
    if (!data) return { ok: false };
    if (data.status === "canceled") return { ok: false, canceled: true };
    if (data.status === "running") {
      // A resume event carries the note.
      const { data: ev } = await db
        .from("posting_run_events")
        .select("message")
        .eq("run_id", runId)
        .eq("type", "resume")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return { ok: true, note: ev?.message ?? undefined };
    }
  }
  return { ok: false };
}
