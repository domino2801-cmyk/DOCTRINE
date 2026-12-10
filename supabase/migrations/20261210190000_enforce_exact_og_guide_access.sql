-- Align OG correction access with the strict role + profile specialty rule.
-- Keep RLS enabled; this only tightens the shared authorization predicate.
begin;

create or replace function public.doctrine_is_guide()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(
        (auth.jwt() -> 'app_metadata' ->> 'role') in ('guide', 'officier_guide')
        and exists (
            select 1
            from public.profiles profile
            where profile.id = auth.uid()
              and to_jsonb(profile) ->> 'speciality' = 'OG'
        ),
        false
    );
$$;

revoke all on function public.doctrine_is_guide() from public, anon;
grant execute on function public.doctrine_is_guide() to authenticated;

notify pgrst, 'reload schema';
commit;
