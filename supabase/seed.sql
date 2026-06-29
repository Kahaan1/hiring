-- ============================================================================
-- Demo seed data. Runs automatically on `supabase db reset` (local dev).
-- Creates a login (demo@example.com / demo-password-123), an org, job board
-- connections, a published posting with screening questions, and one candidate
-- that has already been screened + referred — so every screen has live data.
-- ============================================================================

-- Fixed UUIDs so the data is stable across resets.
-- org:        11111111-1111-1111-1111-111111111111
-- user:       22222222-2222-2222-2222-222222222222
-- posting:    33333333-3333-3333-3333-333333333333
-- candidate:  44444444-4444-4444-4444-444444444444
-- application:55555555-5555-5555-5555-555555555555

-- Create the demo auth user (best-effort: tolerant of GoTrue schema variations).
do $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data
  )
  values (
    '00000000-0000-0000-0000-000000000000',
    '22222222-2222-2222-2222-222222222222',
    'authenticated', 'authenticated', 'demo@example.com',
    crypt('demo-password-123', gen_salt('bf')),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Demo Recruiter"}'::jsonb
  )
  on conflict (id) do nothing;

  insert into auth.identities (
    provider_id, user_id, identity_data, provider, last_sign_in_at,
    created_at, updated_at
  )
  values (
    '22222222-2222-2222-2222-222222222222',
    '22222222-2222-2222-2222-222222222222',
    '{"sub":"22222222-2222-2222-2222-222222222222","email":"demo@example.com"}'::jsonb,
    'email', now(), now(), now()
  )
  on conflict do nothing;
exception when others then
  raise notice 'Skipping demo auth user creation (%).', sqlerrm;
end $$;

-- Organization
insert into public.organizations (id, name, slug, screening_threshold)
values ('11111111-1111-1111-1111-111111111111', 'Acme Robotics', 'acme-robotics', 70)
on conflict (id) do nothing;

-- Make the demo user an owner (only if the auth user exists)
insert into public.memberships (org_id, user_id, role)
select '11111111-1111-1111-1111-111111111111',
       '22222222-2222-2222-2222-222222222222', 'owner'
where exists (select 1 from auth.users where id = '22222222-2222-2222-2222-222222222222')
on conflict (org_id, user_id) do nothing;

-- Job board connections (hosted careers page is always on)
insert into public.job_board_connections (org_id, provider, label, config, enabled)
values
  ('11111111-1111-1111-1111-111111111111', 'hosted', 'Acme Careers Page', '{}'::jsonb, true),
  ('11111111-1111-1111-1111-111111111111', 'rss', 'Public Jobs Feed', '{}'::jsonb, true),
  ('11111111-1111-1111-1111-111111111111', 'slack', 'Recruiting Slack', '{"webhook_url":""}'::jsonb, false),
  ('11111111-1111-1111-1111-111111111111', 'email', 'Talent Newsletter', '{"recipients":["talent@example.com"]}'::jsonb, false)
on conflict do nothing;

-- A published posting
insert into public.job_postings (
  id, org_id, title, slug, description, requirements, location,
  employment_type, comp_min, comp_max, comp_currency, status,
  created_by, published_at
)
values (
  '33333333-3333-3333-3333-333333333333',
  '11111111-1111-1111-1111-111111111111',
  'Senior Backend Engineer',
  'senior-backend-engineer-demo1',
  E'## About the role\n\nWe are building the control plane for autonomous warehouse robots. You will own backend services that coordinate fleets in real time.\n\n## What you will do\n\n- Design and ship fault-tolerant Go/TypeScript services\n- Own data models in Postgres and event pipelines\n- Partner with robotics and hardware teams',
  array['5+ years backend experience', 'Strong with Postgres', 'Distributed systems', 'Go or TypeScript'],
  'Remote (US)',
  'Full-time',
  160000, 210000, 'USD',
  'published',
  null,
  now()
)
on conflict (id) do nothing;

-- Screening questions for the posting
insert into public.screening_questions (org_id, posting_id, prompt, weight, position)
values
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333',
   'Describe a distributed system you designed and the hardest failure mode you had to handle.', 2, 0),
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333',
   'How many years have you worked with Postgres in production, and what is the largest dataset you have operated?', 1, 1),
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333',
   'Are you authorized to work in the US and comfortable with a remote role?', 1, 2)
on conflict do nothing;

-- A candidate that has already been screened + referred
insert into public.candidates (id, org_id, name, email, phone, source)
values (
  '44444444-4444-4444-4444-444444444444',
  '11111111-1111-1111-1111-111111111111',
  'Jordan Rivera', 'jordan.rivera@example.com', '+1-555-0142', 'hosted'
)
on conflict (id) do nothing;

insert into public.applications (id, org_id, posting_id, candidate_id, status, score, summary)
values (
  '55555555-5555-5555-5555-555555555555',
  '11111111-1111-1111-1111-111111111111',
  '33333333-3333-3333-3333-333333333333',
  '44444444-4444-4444-4444-444444444444',
  'referred', 84,
  'Strong distributed-systems background; 7 yrs Postgres at scale; US-authorized and remote-ready. Recommended for hiring-manager review.'
)
on conflict (id) do nothing;
