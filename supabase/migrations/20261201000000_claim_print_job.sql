create or replace function public.claim_print_job(
  p_worker text, p_session uuid default null, p_after timestamptz default null
) returns setof public.print_jobs
language sql security definer set search_path = '' as $$
  update public.print_jobs j
  set status='printing', claimed_by=p_worker,
      lease_expires_at=now()+interval '5 minutes', error_message=null
  where j.session_id=(
    select q.session_id from public.print_jobs q
    where q.status='queued' and (p_session is null or q.session_id=p_session)
      and (p_after is null or q.created_at>=p_after)
    order by q.created_at,q.session_id for update skip locked limit 1
  ) returning j.*
$$;
revoke all on function public.claim_print_job(text,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.claim_print_job(text,uuid,timestamptz) to service_role;
