begin;

-- Explicit grants are required on new projects with restricted Data API defaults.
grant usage on schema public to service_role, authenticated;
revoke all on public.assets, public.observations, public.public_insights,
  public.firebase_sessions_v1, public.firebase_workspaces_v1, public.google_nonces,
  public.pk_challenges, public.pk_sessions, public.pk_credentials, public.rate_limits,
  public.portfolio_positions, public.price_alerts from public, anon, authenticated;
grant select, insert, update, delete on public.assets, public.observations, public.public_insights,
  public.firebase_sessions_v1, public.firebase_workspaces_v1, public.google_nonces,
  public.pk_challenges, public.pk_sessions, public.pk_credentials, public.rate_limits,
  public.portfolio_positions, public.price_alerts to service_role;
drop policy if exists "Users create own insights" on public.public_insights;
alter table public.public_insights alter column created type bigint;
alter table public.pk_sessions add constraint pk_sessions_credential
  foreign key (owner) references public.pk_credentials(owner) on delete cascade;
create index if not exists pk_sessions_owner on public.pk_sessions(owner);
create index if not exists observations_created on public.observations(created_at desc);

create or replace function public.increment_likes(p_id text) returns boolean
language sql security invoker set search_path = '' as $$
  with changed as (
    update public.public_insights set likes = coalesce(likes, 0) + 1
    where id = p_id returning id
  )
  select exists(select 1 from changed);
$$;
revoke all on function public.increment_likes(text) from public, anon, authenticated;
grant execute on function public.increment_likes(text) to service_role;
notify pgrst, 'reload schema';
commit;
