begin;

-- Les codes de rattachement sont secrets : aucun accès direct à la table n'est accordé.
-- Cette RPC ne les retourne qu'à un administrateur authentifié, pour les candidats
-- effectivement affichés dans son suivi global.
create or replace function public.get_admin_candidate_guide_codes(p_candidate_ids uuid[])
returns table (candidate_id uuid, code text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null or not public.doctrine_is_admin() then
        raise exception 'Administrator access required' using errcode = '42501';
    end if;

    if coalesce(cardinality(p_candidate_ids), 0) = 0 then
        return;
    end if;

    return query
    select code_row.candidate_id, code_row.code
    from public.doctrine_candidate_guide_codes code_row
    where code_row.candidate_id = any(p_candidate_ids);
end;
$$;

revoke all on function public.get_admin_candidate_guide_codes(uuid[]) from public, anon, authenticated;
grant execute on function public.get_admin_candidate_guide_codes(uuid[]) to authenticated;

notify pgrst, 'reload schema';
commit;
