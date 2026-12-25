begin;
set local role authenticated;
select set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
select count(*) as other_accounts_visible from public.workspaces;
rollback;
