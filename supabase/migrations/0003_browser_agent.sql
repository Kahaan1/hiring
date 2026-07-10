-- ============================================================================
-- Stage 2: browser-posting agent + security hardening.
--
-- Adds the tables the durable browser agent needs (encrypted credentials, run
-- tracking, live event timeline), extends job_board_connections with a browser
-- "kind", and hardens résumé storage to private + org-scoped signed reads.
-- ============================================================================

-- ---- Browser board connections -------------------------------------------
alter table public.job_board_connections
  add column if not exists kind text not null default 'api'
    check (kind in ('api', 'webhook', 'browser'));
alter table public.job_board_connections add column if not exists post_url text;
alter table public.job_board_connections add column if not exists login_url text;
alter table public.job_board_connections add column if not exists username text;
alter table public.job_board_connections
  add column if not exists field_hints jsonb not null default '{}'::jsonb;

-- Encrypted board credentials. The value is AES-256-GCM ciphertext produced
-- server-side (CREDENTIALS_ENC_KEY); the DB never sees plaintext. RLS scopes it
-- to org members, but the stored bytes are useless without the app key, which
-- lives only in the server/worker environment.
create table if not exists public.board_credentials (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  connection_id uuid not null references public.job_board_connections (id) on delete cascade,
  secret_ciphertext text not null,
  nonce text not null,
  auth_tag text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (connection_id)
);
alter table public.board_credentials enable row level security;
drop policy if exists credential_member_all on public.board_credentials;
create policy credential_member_all on public.board_credentials
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

-- ---- Posting runs (durable browser jobs) ---------------------------------
create table if not exists public.posting_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  posting_id uuid not null references public.job_postings (id) on delete cascade,
  connection_id uuid references public.job_board_connections (id) on delete set null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'needs_human', 'succeeded', 'failed', 'canceled')),
  trigger_run_id text,
  live_view_url text,
  external_url text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_posting_runs_org on public.posting_runs (org_id, created_at desc);
alter table public.posting_runs enable row level security;
drop policy if exists posting_run_member_all on public.posting_runs;
create policy posting_run_member_all on public.posting_runs
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create table if not exists public.posting_run_events (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.posting_runs (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  type text not null,
  message text,
  screenshot_url text,
  created_at timestamptz not null default now()
);
create index if not exists idx_run_events_run on public.posting_run_events (run_id, created_at);
alter table public.posting_run_events enable row level security;
drop policy if exists run_event_member_all on public.posting_run_events;
create policy run_event_member_all on public.posting_run_events
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

-- ---- Security hardening ----------------------------------------------------
-- Make the résumé bucket private and grant org-scoped read via signed URLs.
update storage.buckets set public = false where id = 'resumes';

create or replace function public.can_read_resume(p_name text)
returns boolean language plpgsql security definer stable
set search_path = public as $$
declare seg text; org uuid;
begin
  seg := (storage.foldername(p_name))[1];
  begin org := seg::uuid; exception when others then return false; end;
  return public.is_org_member(org);
end;
$$;
revoke execute on function public.can_read_resume(text) from anon;

drop policy if exists "resumes are publicly readable" on storage.objects;
drop policy if exists "resume member read" on storage.objects;
create policy "resume member read" on storage.objects
  for select to authenticated
  using (bucket_id = 'resumes' and public.can_read_resume(name));

-- Keep internal RLS/trigger helpers off the public REST surface.
revoke execute on function public.is_org_member(uuid) from anon;
revoke execute on function public.has_org_role(uuid, text[]) from anon;
revoke execute on function public.shares_org_with(uuid) from anon;
revoke execute on function public.create_org_with_owner(text, text) from anon;
revoke execute on function public.handle_new_user() from anon, authenticated, public;
