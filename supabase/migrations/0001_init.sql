-- ============================================================================
-- Hiring Assistant — initial schema
-- Multi-tenant. Every domain row is scoped to an organization and protected by
-- Row-Level Security. Public flows (viewing published jobs, applying, screening)
-- are served either by an anon-readable policy (published postings) or by the
-- server-side service-role client which bypasses RLS and does its own checks.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  screening_threshold int not null default 70,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'recruiter'
    check (role in ('owner', 'recruiter', 'hiring_manager')),
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);

create table public.job_postings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  title text not null,
  slug text not null unique,
  description text not null default '',
  requirements text[] not null default '{}',
  location text,
  employment_type text,
  comp_min int,
  comp_max int,
  comp_currency text not null default 'USD',
  status text not null default 'draft'
    check (status in ('draft', 'published', 'closed')),
  created_by uuid references auth.users (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.job_board_connections (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  provider text not null,
  label text not null default '',
  config jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.job_distributions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  posting_id uuid not null references public.job_postings (id) on delete cascade,
  connection_id uuid references public.job_board_connections (id) on delete set null,
  provider text not null,
  external_id text,
  url text,
  status text not null default 'pending'
    check (status in ('pending', 'published', 'failed', 'skipped')),
  detail text,
  created_at timestamptz not null default now()
);

create table public.candidates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  email text not null,
  phone text,
  resume_url text,
  source text,
  created_at timestamptz not null default now()
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  posting_id uuid not null references public.job_postings (id) on delete cascade,
  candidate_id uuid not null references public.candidates (id) on delete cascade,
  status text not null default 'applied'
    check (status in ('applied', 'screening', 'screened', 'referred', 'rejected')),
  score numeric,
  summary text,
  created_at timestamptz not null default now(),
  unique (posting_id, candidate_id)
);

create table public.screening_questions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  posting_id uuid not null references public.job_postings (id) on delete cascade,
  prompt text not null,
  weight int not null default 1,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table public.screening_responses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  application_id uuid not null references public.applications (id) on delete cascade,
  question_id uuid not null references public.screening_questions (id) on delete cascade,
  answer text not null default '',
  score numeric,
  rationale text,
  created_at timestamptz not null default now(),
  unique (application_id, question_id)
);

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  application_id uuid not null references public.applications (id) on delete cascade,
  hiring_manager_id uuid references auth.users (id) on delete set null,
  note text,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);

create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  title text,
  created_at timestamptz not null default now()
);

create table public.agent_events (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.agent_runs (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'tool', 'system')),
  kind text not null check (kind in ('message', 'tool_call', 'tool_result')),
  tool_name text,
  content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Helpful indexes
create index on public.memberships (user_id);
create index on public.job_postings (org_id, status);
create index on public.applications (org_id, posting_id, status);
create index on public.applications (candidate_id);
create index on public.agent_events (run_id, created_at);

-- ----------------------------------------------------------------------------
-- Security-definer helpers (avoid recursive RLS on memberships)
-- ----------------------------------------------------------------------------

create or replace function public.is_org_member(p_org uuid)
returns boolean language sql security definer stable
set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = auth.uid()
  );
$$;

create or replace function public.has_org_role(p_org uuid, p_roles text[])
returns boolean language sql security definer stable
set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org and m.user_id = auth.uid()
      and m.role = any (p_roles)
  );
$$;

create or replace function public.shares_org_with(p_user uuid)
returns boolean language sql security definer stable
set search_path = public as $$
  select exists (
    select 1
    from public.memberships m1
    join public.memberships m2 on m1.org_id = m2.org_id
    where m1.user_id = auth.uid() and m2.user_id = p_user
  );
$$;

-- Atomically create an org and make the caller its owner.
create or replace function public.create_org_with_owner(p_name text, p_slug text)
returns public.organizations language plpgsql security definer
set search_path = public as $$
declare new_org public.organizations;
begin
  insert into public.organizations (name, slug)
  values (p_name, p_slug)
  returning * into new_org;

  insert into public.memberships (org_id, user_id, role)
  values (new_org.id, auth.uid(), 'owner');

  return new_org;
end;
$$;

-- Create a profile row whenever an auth user is created.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- Row-Level Security
-- ----------------------------------------------------------------------------

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.job_postings enable row level security;
alter table public.job_board_connections enable row level security;
alter table public.job_distributions enable row level security;
alter table public.candidates enable row level security;
alter table public.applications enable row level security;
alter table public.screening_questions enable row level security;
alter table public.screening_responses enable row level security;
alter table public.referrals enable row level security;
alter table public.agent_runs enable row level security;
alter table public.agent_events enable row level security;

-- organizations
create policy org_member_read on public.organizations
  for select using (public.is_org_member(id));
create policy org_owner_update on public.organizations
  for update using (public.has_org_role(id, array['owner']));

-- profiles
create policy profile_self_or_coworker_read on public.profiles
  for select using (id = auth.uid() or public.shares_org_with(id));
create policy profile_self_update on public.profiles
  for update using (id = auth.uid());

-- memberships
create policy membership_read on public.memberships
  for select using (public.is_org_member(org_id));
create policy membership_owner_write on public.memberships
  for all using (public.has_org_role(org_id, array['owner']))
  with check (public.has_org_role(org_id, array['owner']));

-- generic org-member policy applied to the operational tables
create policy posting_member_all on public.job_postings
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));
-- published postings are world-readable (public careers page + feeds)
create policy posting_public_read on public.job_postings
  for select using (status = 'published');

create policy connection_member_all on public.job_board_connections
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy distribution_member_all on public.job_distributions
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy candidate_member_all on public.candidates
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy application_member_all on public.applications
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy question_member_all on public.screening_questions
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy response_member_all on public.screening_responses
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy referral_member_all on public.referrals
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy agent_run_member_all on public.agent_runs
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy agent_event_member_all on public.agent_events
  for all using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

-- ----------------------------------------------------------------------------
-- Storage: public bucket for résumés (writes happen via service-role client)
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('resumes', 'resumes', true)
on conflict (id) do nothing;

create policy "resumes are publicly readable" on storage.objects
  for select using (bucket_id = 'resumes');
