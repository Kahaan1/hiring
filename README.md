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

## Browser posting agent (posts to real job boards)

Beyond the built-in adapters, the platform can post a job to **any board with a
"post a job" page** by driving a real browser:

- **Configure a board** under *Job boards → Browser-agent boards*: the post-a-job
  URL, optional login URL + username, and a password (encrypted at rest with
  AES-256-GCM via `CREDENTIALS_ENC_KEY`; the DB only ever holds ciphertext).
- **Publish** a posting → for each enabled browser board a durable **Trigger.dev**
  job (`src/trigger/postJobToBoard.ts`) opens a **stealth browser**
  (Browserbase by default; `src/lib/browser/session.ts`) and runs the
  **board-poster agent** (`src/lib/agent/board-poster.ts`) — a Claude tool-use loop
  that reads the page (accessibility "set of marks" + screenshots) and fills/submits
  the form.
- **Human-in-the-loop:** on a CAPTCHA / 2FA / ambiguity the run enters
  `needs_human`; *Posting Runs → run* shows the **live browser view** and a resume
  button. The password is fed to the page via a `<SECRET_PASSWORD>` token so it never
  enters the LLM context.

Setup:

```bash
# 1. Trigger.dev project (durable jobs)
npx trigger.dev@latest login
npm run trigger:dev      # local worker while developing
npm run trigger:deploy   # deploy the worker

# 2. Env — app (Vercel) needs:
#    TRIGGER_SECRET_KEY, TRIGGER_PROJECT_REF, CREDENTIALS_ENC_KEY,
#    BROWSER_PROVIDER, BROWSERBASE_API_KEY, BROWSERBASE_PROJECT_ID, ANTHROPIC_API_KEY
# 3. Env — Trigger.dev worker environment ALSO needs:
#    SUPABASE_SERVICE_ROLE_KEY (service role lives ONLY here, not in Vercel)
#    + ANTHROPIC/BROWSERBASE/CREDENTIALS_ENC_KEY (same values)
```

Test the full loop locally without real boards: set `BROWSER_PROVIDER=local`
(uses the bundled Chromium), run `npm run dev` + `npm run trigger:dev`, add a
browser board pointing at `http://localhost:3000/dev/mock-board`, and publish. The
agent fills the mock board and records the resulting URL; add `?require_code=1` to
the board URL to exercise the human-in-the-loop pause.

## Security notes

- **RLS everywhere**, org-scoped; internal helper functions are revoked from `anon`
  and kept off the REST surface. Run `supabase` advisors after migrations.
- **Credentials** (board logins) are AES-256-GCM encrypted; the key lives only in
  server/worker env. The **service-role key** lives only in the Trigger.dev worker —
  the web app runs on the anon key + `SECURITY DEFINER` RPCs.
- **Résumés** are in a **private** bucket; recruiters read them via short-lived
  signed URLs scoped to their org.
- **Validation** via `zod` on browser-board config; passwords are never returned to
  the client.

## Extending job boards

Add a file in `src/lib/boards/` implementing `JobBoardAdapter` (see
`hosted.ts` / `slack.ts`) and register it in `registry.ts`. The connections UI and
publish flow pick it up automatically. The LinkedIn/Indeed/Greenhouse stubs in
`stubs.ts` show where to drop real partner-API calls once you have credentials.
