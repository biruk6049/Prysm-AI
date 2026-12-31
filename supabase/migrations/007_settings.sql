begin;
-- The verified identity is either an auth UUID or a provider-prefixed ID.
create table public.user_settings (
  owner text primary key check(length(owner) between 1 and 512),
  preferences jsonb not null default '{}' check (jsonb_typeof(preferences)='object' and octet_length(preferences::text) <= 16384),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.watchlists (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  name text not null check (length(trim(name)) between 1 and 48),
  position integer not null default 0,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique(owner,id)
);
create unique index watchlists_named on public.watchlists(owner, lower(trim(name)));
create unique index watchlists_default on public.watchlists(owner) where is_default;
create table public.watchlist_items (
  owner text not null,
  watchlist_id uuid not null,
  symbol text not null check(length(symbol) between 1 and 32),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  primary key(owner,watchlist_id,symbol),
  foreign key(owner,watchlist_id) references public.watchlists(owner,id) on delete cascade
);
create index watchlist_items_ordered on public.watchlist_items(owner,watchlist_id,position);
create table public.alerts (
  id text primary key default gen_random_uuid()::text,
  owner text not null,
  symbol text not null check(length(symbol) between 1 and 32),
  condition text not null check(condition in ('above','below','signal','change')),
  target_price numeric check(target_price > 0),
  target_action text check(target_action in ('BUY','SELL','HOLD','WAIT')),
  active boolean not null default true,
  created bigint not null default (extract(epoch from now()) * 1000)::bigint,
  triggered boolean not null default false,
  triggered_at bigint,
  read_at timestamptz,
  email_sent_at timestamptz,
  check(case when condition='signal' then target_action is not null else target_price is not null end)
);
create index alerts_by_owner on public.alerts(owner, created desc);
create index alerts_waiting on public.alerts(symbol) where active and not triggered;
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  action text not null check (action in ('login','password_change','plan_change','export','deletion_requested','deletion_cancelled','mfa_enabled','mfa_disabled','sessions_revoked')),
  created_at timestamptz not null default now()
);
create index audit_recent on public.audit_log(owner,created_at desc);
do $$
declare t text;
begin
  foreach t in array array['user_settings','watchlists','watchlist_items','alerts','audit_log'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role',t);
    execute format('create policy owner_read on public.%I for select to authenticated using ((select auth.uid())::text = owner)',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('grant select,insert on public.%I to service_role',t);
  end loop;
end $$;
-- All writes go through verified server routes, including plan/risk checks.
grant update,delete on public.user_settings,public.watchlists,public.watchlist_items,public.alerts to service_role;
notify pgrst, 'reload schema';
commit;
