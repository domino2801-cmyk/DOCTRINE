begin;

-- Expose la dernière connexion Auth uniquement dans le tableau de bord
-- déjà protégé par doctrine_is_admin/doctrine_is_guide et le périmètre de cohorte.
create or replace function public.get_guide_candidate_dashboard(p_candidate_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    full_payload jsonb;
    safe_candidates jsonb;
begin
    if auth.uid() is null or not (public.doctrine_is_admin() or public.doctrine_is_guide()) then
        raise exception 'Guide access required' using errcode = '42501';
    end if;
    if p_candidate_id is not null and not public.doctrine_can_access_candidate(p_candidate_id) then
        raise exception 'Candidat non rattaché à cet officier guide' using errcode = '42501';
    end if;

    full_payload := public.get_guide_candidate_dashboard_internal(p_candidate_id);

    select coalesce(jsonb_agg(
        jsonb_set(
            candidate.value,
            '{doctrine}',
            jsonb_set(
                case
                    when jsonb_typeof(candidate.value -> 'doctrine') = 'object'
                    then candidate.value -> 'doctrine'
                    else '{}'::jsonb
                end,
                '{last_sign_in_at}',
                coalesce(to_jsonb(account.last_sign_in_at), 'null'::jsonb),
                true
            ),
            true
        )
        order by candidate.value #>> '{candidate,name}'
    ), '[]'::jsonb)
      into safe_candidates
      from jsonb_array_elements(coalesce(full_payload -> 'candidates', '[]'::jsonb)) candidate(value)
      join public.profiles profile
        on profile.id = nullif(candidate.value #>> '{candidate,id}', '')::uuid
      left join auth.users account
        on account.id = profile.id;

    full_payload := jsonb_set(full_payload, '{candidates}', safe_candidates, true);

    if public.doctrine_is_admin() then
        return full_payload;
    end if;

    select coalesce(jsonb_agg(
        jsonb_set(
            jsonb_set(
                jsonb_set(
                    candidate.value,
                    '{candidate}',
                    (
                        (candidate.value -> 'candidate') - 'name' - 'grade' - 'unit' - 'matricule'
                        || jsonb_build_object('pseudo', candidate_pseudo, 'name', candidate_pseudo)
                    ),
                    true
                ),
                '{qcm,progress}',
                case
                    when jsonb_typeof(candidate.value #> '{qcm,progress}') = 'object'
                    then (candidate.value #> '{qcm,progress}') - 'user_id'
                    else coalesce(candidate.value #> '{qcm,progress}', '{}'::jsonb)
                end,
                true
            ),
            '{admission}',
            case
                when jsonb_typeof(candidate.value -> 'admission') = 'object'
                then (candidate.value -> 'admission') - 'id' - 'candidate_id'
                else coalesce(candidate.value -> 'admission', '{}'::jsonb)
            end,
            true
        )
        order by pseudo.candidate_pseudo
    ), '[]'::jsonb)
    into safe_candidates
    from jsonb_array_elements(coalesce(full_payload -> 'candidates', '[]'::jsonb)) candidate(value)
    left join public.profiles profile
      on profile.id = nullif(candidate.value #>> '{candidate,id}', '')::uuid
    left join auth.users account
      on account.id = nullif(candidate.value #>> '{candidate,id}', '')::uuid
    cross join lateral (
        select coalesce(
            nullif(profile.pseudo, ''),
            nullif(to_jsonb(profile) ->> 'Pseudo', ''),
            nullif(account.raw_user_meta_data ->> 'pseudo', ''),
            'Pseudo non renseigné'
        ) as candidate_pseudo
    ) pseudo;

    return jsonb_set(full_payload, '{candidates}', safe_candidates, true);
end;
$$;

revoke all on function public.get_guide_candidate_dashboard(uuid) from public, anon;
grant execute on function public.get_guide_candidate_dashboard(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
