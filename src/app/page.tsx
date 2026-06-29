import Link from "next/link";
import { Button } from "@/components/ui";

export default function HomePage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-20">
      <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-brand-600">
        Hiring Assistant
      </p>
      <h1 className="text-4xl font-bold leading-tight text-slate-900">
        An AI hiring agent that drafts jobs, posts them everywhere, and screens
        applicants for you.
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-slate-600">
        Brief your agent in plain language. It researches the market, drafts the
        posting, publishes to every connected board with one button, runs a
        preliminary screening on each applicant, and refers the strongest
        candidates to your hiring managers.
      </p>
      <div className="mt-8 flex gap-3">
        <Link href="/dashboard">
          <Button>Open the dashboard</Button>
        </Link>
        <Link href="/jobs">
          <Button variant="secondary">Browse open roles</Button>
        </Link>
      </div>

      <div className="mt-16 grid gap-4 sm:grid-cols-2">
        {[
          ["Connect job boards", "Hosted careers page, RSS, Slack, Discord, email — plus pluggable LinkedIn/Indeed/Greenhouse."],
          ["Draft & one-button publish", "The agent writes the JD; you publish to all channels at once."],
          ["Auto-screen applicants", "Preliminary questions, scored and ranked automatically."],
          ["Refer to a human", "Strong candidates are handed off to a hiring manager by email."],
        ].map(([title, body]) => (
          <div key={title} className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold text-slate-900">{title}</h3>
            <p className="mt-1 text-sm text-slate-600">{body}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
