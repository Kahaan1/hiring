import { requireSession } from "@/lib/auth";
import { hasAnthropicKey } from "@/lib/env";
import Chat from "./Chat";

export const dynamic = "force-dynamic";

export default async function AgentPage() {
  await requireSession();

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Hiring agent</h1>
      <p className="mt-1 text-slate-600">
        Your agent can research the market, draft and publish jobs, screen
        applicants and refer the best ones to a manager.
      </p>

      {!hasAnthropicKey() ? (
        <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          The agent needs <code>ANTHROPIC_API_KEY</code>. Add it to your environment
          and reload. Everything else (publishing, the careers page, feeds) works
          without it.
        </div>
      ) : (
        <div className="mt-4">
          <Chat />
        </div>
      )}
    </div>
  );
}
