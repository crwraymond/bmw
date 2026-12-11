begin;

create or replace function public.toko_ping()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select true;
$$;

revoke all on function public.toko_ping() from public, anon, authenticated;
grant execute on function public.toko_ping() to anon;

notify pgrst, 'reload schema';
commit;
