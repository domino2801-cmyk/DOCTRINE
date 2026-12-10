-- Retrait administratif d'un candidat d'une cohorte Officier Guide.
-- Seul le rattachement guide_candidates ciblé est supprimé : compte, profil,
-- dépôts, résultats et progression du candidat restent inchangés.

create or replace function public.remove_admin_candidate_from_cohort(
    p_candidate_id uuid,
    p_guide_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null or not public.doctrine_is_admin() then
        raise exception 'Administrator access required' using errcode = '42501';
    end if;

    if p_candidate_id is null or p_guide_id is null or p_candidate_id = p_guide_id then
        raise exception 'Candidate or guide identifier is invalid' using errcode = '22023';
    end if;

    delete from public.guide_candidates assignment
    where assignment.candidate_id = p_candidate_id
      and assignment.guide_id = p_guide_id;

    return found;
end;
$$;

revoke all on function public.remove_admin_candidate_from_cohort(uuid, uuid) from public, anon, authenticated;
grant execute on function public.remove_admin_candidate_from_cohort(uuid, uuid) to authenticated;
