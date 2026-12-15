begin;

-- First-party JS diagnostics. No request bodies/breadcrumbs; account deletion cascades.
create table public.app_error_reports (
  user_id uuid not null references public.profiles(id) on delete cascade,
  report_id text not null,
  received_at timestamptz not null default now(),
  report jsonb not null,
  primary key (user_id, report_id)
);
alter table public.app_error_reports enable row level security;
revoke all on public.app_error_reports from anon, authenticated;
grant select on public.app_error_reports to authenticated;
create policy app_error_reports_admin_read on public.app_error_reports for select to authenticated using (public.is_admin());
create index app_error_reports_received_idx on public.app_error_reports(received_at);

create function private.scrub_app_error_text(p_text text) returns text
language sql immutable set search_path = public, extensions as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
    coalesce(p_text,''), '(https?://[^[:space:]"<>?#]+)[?#][^[:space:]"<>]*', '\1', 'gi'),
    'Bearer[[:space:]]+[a-zA-Z0-9._~+/=-]+', 'Bearer [redacted]', 'gi'),
    'eyJ[a-zA-Z0-9_-]{5,}\.[a-zA-Z0-9_-]{5,}(\.[a-zA-Z0-9_-]*)?', '[redacted]', 'g'),
    'sb_(publishable|secret)_[a-zA-Z0-9_-]+', '[redacted]', 'g'),
    '(password|recovery[_ -]?code|token|api[_-]?key|signature)=[^&[:space:]"<>]+', '\1=[redacted]', 'gi');
$$;
revoke all on function private.scrub_app_error_text(text) from public, anon, authenticated;

create function public.record_app_error(p_report jsonb) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid:=auth.uid(); rid text:=p_report->>'id'; clean jsonb;
begin
  if uid is null then raise exception using errcode='42501',message='BEVI_UNAUTHORIZED'; end if;
  if jsonb_typeof(p_report)<>'object' or octet_length(p_report::text)>10000 or rid is null or rid !~ '^[A-Za-z0-9-]{8,80}$'
    or p_report->>'source' is null or p_report->>'source' not in ('query','mutation','render','unhandled','rejection','test')
    or p_report->>'platform' is null or p_report->>'platform' not in ('ios','web') or nullif(p_report->>'name','') is null
    or nullif(p_report->>'message','') is null then
    raise exception using errcode='22023',message='BEVI_VALIDATION: invalid error report';
  end if;
  if exists(select 1 from public.app_error_reports where user_id=uid and report_id=rid) then return rid; end if;
  perform public.assert_rate('record_app_error',60,interval '1 hour');
  clean:=jsonb_build_object('id',rid,
    'capturedAt',left(private.scrub_app_error_text(p_report->>'capturedAt'),40),
    'name',left(private.scrub_app_error_text(p_report->>'name'),100),
    'message',left(private.scrub_app_error_text(p_report->>'message'),1000),
    'stack',left(private.scrub_app_error_text(p_report->>'stack'),4000),
    'source',p_report->>'source','platform',p_report->>'platform',
    'appVersion',left(private.scrub_app_error_text(p_report->>'appVersion'),64),
    'build',left(private.scrub_app_error_text(p_report->>'build'),64),
    'runtimeVersion',left(private.scrub_app_error_text(p_report->>'runtimeVersion'),64));
  insert into public.app_error_reports(user_id,report_id,report) values(uid,rid,clean) on conflict do nothing;
  return rid;
end;
$$;
revoke all on function public.record_app_error(jsonb) from public, anon;
grant execute on function public.record_app_error(jsonb) to authenticated;
select cron.schedule('purge-app-error-reports','19 3 * * *',$$delete from public.app_error_reports where received_at < now()-interval '30 days'$$);

commit;
