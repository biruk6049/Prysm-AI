begin;
-- Keep the exact UTF-8 JSON representation. jsonb alone would reorder keys.
create table public.signal_log (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  body text not null check (jsonb_typeof(body::jsonb) = 'object'),
  hash text not null check (hash = encode(sha256(convert_to(body, 'UTF8')), 'hex')),
  reason text,
  created_at timestamptz not null default now(),
  unique(owner, hash)
);
create index signal_log_recent on public.signal_log(owner, created_at desc);
alter table public.signal_log enable row level security;
create policy "Read own signals" on public.signal_log for select to authenticated
  using ((select auth.uid())::text = owner);
revoke all on public.signal_log from public, anon, authenticated, service_role;
grant select, insert on public.signal_log to service_role;
grant select on public.signal_log to authenticated;

create function public.reject_signal_change() returns trigger language plpgsql
  set search_path = '' as $$
begin
  raise exception 'Signal log is append-only';
end;
$$;
revoke all on function public.reject_signal_change() from public, anon, authenticated;
create trigger immutable_signals before update or delete or truncate on public.signal_log
  for each statement execute function public.reject_signal_change();

create table public.paper_trades (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  signal_hash text not null,
  units numeric not null check (units > 0),
  entry numeric not null check (entry > 0),
  opened_at timestamptz not null default now(),
  foreign key (owner, signal_hash) references public.signal_log(owner, hash),
  unique(owner, signal_hash)
);
create index paper_trades_recent on public.paper_trades(owner, opened_at desc);
alter table public.paper_trades enable row level security;
create policy "Read own paper trades" on public.paper_trades for select to authenticated
  using ((select auth.uid())::text = owner);
revoke all on public.paper_trades from public, anon, authenticated, service_role;
grant select, insert on public.paper_trades to service_role;
grant select on public.paper_trades to authenticated;
notify pgrst, 'reload schema';
commit;
