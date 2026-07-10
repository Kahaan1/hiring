"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardBody, Button, Badge, Textarea } from "@/components/ui";
import type { PostingRun, PostingRunEvent } from "@/lib/db/types";

type Run = PostingRun & {
  job_postings: { title: string } | null;
  job_board_connections: { label: string } | null;
};

const LIVE_STATUSES = ["queued", "running", "needs_human"];

export default function RunDetail({ run, events }: { run: Run; events: PostingRunEvent[] }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  // Poll for updates while the run is active.
  useEffect(() => {
    if (!LIVE_STATUSES.includes(run.status)) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [run.status, router]);

  async function control(action: "resume" | "cancel") {
    setBusy(true);
    try {
      await fetch(`/api/runs/${run.id}/resume`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {run.job_postings?.title ?? "Posting"}
          </h1>
          <p className="text-slate-600">to {run.job_board_connections?.label ?? "board"}</p>
        </div>
        <Badge>{run.status}</Badge>
      </div>

      {run.external_url && (
        <div className="rounded-md bg-green-50 p-3 text-sm text-green-800">
          Posted:{" "}
          <a href={run.external_url} target="_blank" className="underline">
            {run.external_url}
          </a>
        </div>
      )}
      {run.error && run.status === "failed" && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-red-800">{run.error}</div>
      )}

      {run.status === "needs_human" && (
        <Card>
          <CardBody className="space-y-3">
            <h2 className="font-semibold text-amber-800">Needs your help</h2>
            <p className="text-sm text-slate-700">{run.error}</p>
            {run.live_view_url ? (
              <iframe
                src={run.live_view_url}
                className="h-[420px] w-full rounded-md border border-slate-200"
                allow="clipboard-read; clipboard-write"
              />
            ) : (
              <p className="text-sm text-slate-500">
                No live view available (local browser). Resume once the step is handled.
              </p>
            )}
            <Textarea
              rows={2}
              placeholder="Optional: what you did (e.g. 'solved the CAPTCHA')"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="flex gap-2">
              <Button onClick={() => control("resume")} disabled={busy}>
                I&apos;m done — resume
              </Button>
              <Button variant="ghost" onClick={() => control("cancel")} disabled={busy}>
                Cancel run
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardBody>
          <h2 className="font-semibold text-slate-900">Timeline</h2>
          <ol className="mt-3 space-y-2">
            {events.length === 0 && <li className="text-sm text-slate-500">No events yet.</li>}
            {events.map((e) => (
              <li key={e.id} className="flex gap-3 text-sm">
                <span className="w-24 shrink-0 font-mono text-xs text-slate-400">{e.type}</span>
                <span className="text-slate-700">{e.message}</span>
              </li>
            ))}
          </ol>
        </CardBody>
      </Card>
    </div>
  );
}
