begin;
-- Keep the existing owner policy and grants. Legacy price_alerts remain intact.
alter table public.alerts
  add column kind text not null default 'price'
    check (kind in ('price','entry','stop','profit','reference')),
  add column upper_price numeric,
  add column observed_price numeric check (observed_price > 0),
  add column observed_at bigint,
  add column expires_at bigint,
  add constraint entry_bounds check (
    kind <> 'entry' or (target_price is not null and upper_price is not null
      and upper_price >= target_price and expires_at is not null and expires_at > created)
  );
notify pgrst, 'reload schema';
commit;
