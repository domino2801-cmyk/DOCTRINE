create or replace function public.update_candidate_year(
    p_user_id uuid,
    p_new_year integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null or not public.doctrine_is_admin() then
        raise exception 'Administrator access required' using errcode = '42501';
    end if;

    if p_user_id is null or p_new_year is null or p_new_year < 2000 or p_new_year > 2100 then
        raise exception 'Année de session BM4 invalide';
    end if;

    update public.profiles
    set annee = p_new_year,
        updated_at = now()
    where id = p_user_id;

    if not found then
        raise exception 'Profil candidat introuvable';
    end if;

    return jsonb_build_object(
        'user_id', p_user_id,
        'annee', p_new_year,
        'updated_at', now()::text
    );
end;
$$;

revoke all on function public.update_candidate_year(uuid, integer) from public, anon;
grant execute on function public.update_candidate_year(uuid, integer) to authenticated;

notify pgrst, 'reload schema';
