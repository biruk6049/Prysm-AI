begin;

-- Only the server may create payments, grant access or change usage counts.
drop policy if exists "Users manage own memberships" on public.memberships_v1;
drop policy if exists "Users manage own usage" on public.usage;
revoke all on public.memberships_v1, public.usage from public, anon, authenticated;
grant select, insert, update on public.memberships_v1, public.usage to service_role;
create unique index if not exists memberships_review on public.memberships_v1(owner)
  where status = 'Review';

create or replace view public.billing_orders with (security_invoker = true)
  as select * from public.memberships_v1;
revoke all on public.billing_orders from public, anon, authenticated;
grant select, insert, update on public.billing_orders to service_role;

-- A question with a chart consumes both allowances or neither.
create or replace function public.consume_question(
  member_id text, with_image boolean, message_limit integer, image_limit integer
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
  messages integer;
begin
  insert into public.usage(day, owner, kind, n) values (today, member_id, 'messages', 1)
    on conflict(day, owner, kind) do update set n = public.usage.n + 1
    where public.usage.n < message_limit returning n into messages;
  if not found then return -1; end if;
  if with_image then
    insert into public.usage(day, owner, kind, n) values (today, member_id, 'images', 1)
      on conflict(day, owner, kind) do update set n = public.usage.n + 1
      where public.usage.n < image_limit;
    if not found then raise exception 'Chart limit reached' using errcode = 'P0001'; end if;
  end if;
  return messages;
exception when raise_exception then
  return -1;
end;
$$;
revoke all on function public.consume_question(text, boolean, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_question(text, boolean, integer, integer) to service_role;
commit;
