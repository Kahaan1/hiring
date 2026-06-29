"use client";

import { useRef, useState } from "react";
import { Button, Textarea } from "@/components/ui";

type ChatItem =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string }
  | { kind: "tool"; tool: string; status: "running" | "ok" | "error"; detail?: string };

const SUGGESTIONS = [
  "Draft a job posting for a senior backend engineer, remote US, ~$190k, then add screening questions.",
  "Research typical salary for a product designer in NYC.",
  "List my applicants and tell me who to refer.",
];

export default function Chat() {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const runId = useRef<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  function push(item: ChatItem) {
    setItems((prev) => [...prev, item]);
    queueMicrotask(() => scroller.current?.scrollTo({ top: 1e9, behavior: "smooth" }));
  }

  async function send(message: string) {
    if (!message.trim() || busy) return;
    setBusy(true);
    push({ kind: "user", text: message });
    setInput("");

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, runId: runId.current }),
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}));
        push({ kind: "assistant", text: `⚠️ ${err.error ?? "Agent error."}` });
        setBusy(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          handleEvent(JSON.parse(line));
        }
      }
    } catch (err) {
      push({ kind: "assistant", text: `⚠️ ${(err as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  function handleEvent(ev: Record<string, unknown>) {
    switch (ev.type) {
      case "run":
        runId.current = String(ev.runId);
        break;
      case "text":
        push({ kind: "assistant", text: String(ev.text) });
        break;
      case "tool_call":
        push({ kind: "tool", tool: String(ev.tool), status: "running" });
        break;
      case "tool_result":
        setItems((prev) => {
          const copy = [...prev];
          for (let i = copy.length - 1; i >= 0; i--) {
            const it = copy[i];
            if (it.kind === "tool" && it.tool === ev.tool && it.status === "running") {
              copy[i] = { ...it, status: ev.ok ? "ok" : "error" };
              break;
            }
          }
          return copy;
        });
        break;
      case "error":
        push({ kind: "assistant", text: `⚠️ ${String(ev.message)}` });
        break;
    }
  }

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col">
      <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4">
        {items.length === 0 && (
          <div className="py-10 text-center">
            <p className="text-slate-500">Ask your hiring agent to do something.</p>
            <div className="mx-auto mt-4 flex max-w-lg flex-col gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-left text-sm text-slate-700 hover:border-brand-300 hover:bg-slate-50"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {items.map((it, i) => {
          if (it.kind === "user")
            return (
              <div key={i} className="ml-auto max-w-[80%] rounded-lg bg-brand-600 px-3 py-2 text-sm text-white">
                {it.text}
              </div>
            );
          if (it.kind === "assistant")
            return (
              <div key={i} className="max-w-[85%] whitespace-pre-wrap rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-800">
                {it.text}
              </div>
            );
          return (
            <div key={i} className="text-xs text-slate-500">
              {it.status === "running" ? "⏳" : it.status === "ok" ? "✓" : "✗"}{" "}
              <span className="font-mono">{it.tool}</span>
              {it.status === "running" ? " …" : ""}
            </div>
          );
        })}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="mt-3 flex gap-2"
      >
        <Textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          placeholder="Message your hiring agent…"
          disabled={busy}
        />
        <Button type="submit" disabled={busy}>
          {busy ? "…" : "Send"}
        </Button>
      </form>
    </div>
  );
}
