# Hiring Assistant

An AI **hiring agent** platform. Brief the agent in plain language and it will:

1. **Connect to job boards** — a pluggable adapter system (hosted careers page,
   RSS feed, Slack, Discord, email distribution) plus credential-ready stubs for
   LinkedIn, Indeed and Greenhouse.
2. **Draft job postings** and **publish to every connected board with one button**.
3. **Auto-screen applicants** — generates preliminary screening questions, scores
   answers, and ranks candidates (a screening, not a full interview).
4. **Refer strong candidates to a real hiring manager** by email.
5. **Browse the web** (salary benchmarks, competitor postings) as part of its work.

## Stack

- **Next.js 14** (App Router, TypeScript) + Tailwind — UI, server actions, API routes
- **Supabase** — Postgres, Auth, Row-Level Security, Storage (résumés)
- **Claude Agent** — Anthropic SDK tool-use loop (`@anthropic-ai/sdk`)
- **Resend** — transactional/distribution email (console fallback in dev)
- **Playwright (optional)** — JS-rendered web browsing for the agent

Chosen for agentic coding: end-to-end TypeScript with typed DB access, small
single-responsibility modules (`lib/boards`, `lib/agent/tools`, `lib/screening`),
and conventional Next.js + Supabase patterns.

## How it fits together

```
Recruiter ── chat ──▶ Hiring Agent (lib/agent) ──▶ tools:
                                                   ├─ draft_job_posting      → job_postings (draft)
                                                   ├─ publish_posting        → lib/boards adapters → job_distributions
                                                   ├─ generate_screening_questions
                                                   ├─ web_search / browse_url (lib/browser)
                                                   ├─ score_application      → lib/screening
                                                   └─ refer_candidate        → lib/referrals → email

Candidate ── public /jobs/[slug] ─▶ apply ─▶ /apply/[appId] screening ─▶ scored ─▶ auto-referred if above threshold
```

Every agent action is logged to `agent_events` for auditability. All data is
org-scoped and protected by RLS (`supabase/migrations/0001_init.sql`).

## Setup

### 1. Install

```bash
npm install
cp .env.example .env.local   # then fill in values
```

### 2. Database (local Supabase)

Requires the [Supabase CLI](https://supabase.com/docs/guides/local-development).

```bash
supabase start          # boots Postgres + Auth + Studio locally
supabase db reset       # applies migrations + seed.sql (demo data)
```

`supabase start` prints your local `API URL`, `anon key` and `service_role key` —
put them in `.env.local`. To use Supabase Cloud instead, create a project, run
the migration in the SQL editor (or `supabase db push`), and copy the keys.

### 3. Environment

Minimum to run the app + publishing + careers page:

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

To enable the agent (drafting, screening, chat) add `ANTHROPIC_API_KEY`.
To actually send email add `RESEND_API_KEY` (otherwise emails log to the console).

### 4. Run

```bash
npm run dev
```

The seed creates a demo login: **demo@example.com / demo-password-123**
(org "Acme Robotics" with a published role and one referred candidate).

## Verifying end to end

1. Sign in (or sign up + create an org at `/onboarding`).
2. **Agent** tab → "Draft a job posting for a senior backend engineer, remote US,
   ~$190k, then add screening questions." Watch the tool calls.
3. Open the posting → **Publish to all boards**. Confirm the distribution list and
   the live page at `/jobs/[slug]`, and that it appears in `/api/feed.xml`.
4. In an incognito window, open the public posting and **apply**; answer the
   screening questions at `/apply/[appId]`.
5. Back in the dashboard, **Applicants** shows the scored, ranked candidate; if they
   clear the org threshold they're auto-referred (manager email is sent or logged).

## Tests & checks

```bash
npm run test       # vitest unit tests (adapters, JSON parsing)
npm run typecheck  # tsc --noEmit
npm run build      # production build
```

## Deploy

Deploy to **Vercel**, set the same environment variables in the project settings,
and point `NEXT_PUBLIC_APP_URL` at the deployed URL. Use a Supabase Cloud project
for the database. For Playwright-backed browsing in production set
`WEB_BROWSE_MODE=playwright` and `PLAYWRIGHT_CHROMIUM_PATH` (the default `fetch`
mode needs no extra setup).

## Extending job boards

Add a file in `src/lib/boards/` implementing `JobBoardAdapter` (see
`hosted.ts` / `slack.ts`) and register it in `registry.ts`. The connections UI and
publish flow pick it up automatically. The LinkedIn/Indeed/Greenhouse stubs in
`stubs.ts` show where to drop real partner-API calls once you have credentials.
