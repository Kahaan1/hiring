-- ============================================================================
-- Public, sessionless flows (apply + screening) without a service-role key.
--
-- The careers site and screening portal are used by candidates who are not
-- signed in (anon role). Instead of handing the app a service-role secret, we
-- expose narrow SECURITY DEFINER functions that validate input and perform the
-- writes with elevated rights. The anon role is granted EXECUTE on just these.
-- ============================================================================

-- Create/return an application for a published posting, upserting the candidate.
create or replace function public.apply_to_posting(
  p_slug text,
  p_name text,
  p_email text,
  p_phone text,
  p_resume_url text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_posting public.job_postings;
  v_candidate_id uuid;
  v_app_id uuid;
begin
  select * into v_posting
  from public.job_postings
  where slug = p_slug and status = 'published';
  if not found then
    raise exception 'This role is not open';
  end if;

  select id into v_candidate_id
  from public.candidates
  where org_id = v_posting.org_id and email = lower(p_email);

  if v_candidate_id is null then
    insert into public.candidates (org_id, name, email, phone, resume_url, source)
    values (v_posting.org_id, p_name, lower(p_email), nullif(p_phone, ''), nullif(p_resume_url, ''), 'hosted')
    returning id into v_candidate_id;
  else
    update public.candidates
    set name = p_name,
        phone = nullif(p_phone, ''),
        resume_url = coalesce(nullif(p_resume_url, ''), resume_url)
    where id = v_candidate_id;
  end if;

  insert into public.applications (org_id, posting_id, candidate_id, status)
  values (v_posting.org_id, v_posting.id, v_candidate_id, 'screening')
  on conflict (posting_id, candidate_id)
    do update set status = case
      when public.applications.status = 'applied' then 'screening'
      else public.applications.status end
  returning id into v_app_id;

  return v_app_id;
end;
$$;

-- Read just what the screening portal needs for one application.
create or replace function public.get_screening(p_application_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare result jsonb;
begin
  select jsonb_build_object(
    'application_id', a.id,
    'status', a.status,
    'posting_title', p.title,
    'candidate_name', c.name,
    'answered', exists (
      select 1 from public.screening_responses r
      where r.application_id = a.id and length(trim(r.answer)) > 0
    ),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'prompt', q.prompt) order by q.position)
      from public.screening_questions q
      where q.posting_id = a.posting_id
    ), '[]'::jsonb)
  ) into result
  from public.applications a
  join public.job_postings p on p.id = a.posting_id
  join public.candidates c on c.id = a.candidate_id
  where a.id = p_application_id;

  return result;
end;
$$;

-- Store a candidate's answers and mark the application screened.
create or replace function public.submit_screening(
  p_application_id uuid,
  p_answers jsonb
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_app public.applications;
  item jsonb;
begin
  select * into v_app from public.applications where id = p_application_id;
  if not found then
    raise exception 'Application not found';
  end if;

  for item in select * from jsonb_array_elements(p_answers) loop
    insert into public.screening_responses (org_id, application_id, question_id, answer)
    values (
      v_app.org_id,
      p_application_id,
      (item->>'question_id')::uuid,
      coalesce(item->>'answer', '')
    )
    on conflict (application_id, question_id) do update set answer = excluded.answer;
  end loop;

  update public.applications
  set status = 'screened'
  where id = p_application_id and status in ('applied', 'screening');
end;
$$;

grant execute on function public.apply_to_posting(text, text, text, text, text) to anon, authenticated;
grant execute on function public.get_screening(uuid) to anon, authenticated;
grant execute on function public.submit_screening(uuid, jsonb) to anon, authenticated;

-- Allow anon résumé uploads to the public bucket (reads are already public).
create policy "anon can upload resumes" on storage.objects
  for insert to anon with check (bucket_id = 'resumes');
