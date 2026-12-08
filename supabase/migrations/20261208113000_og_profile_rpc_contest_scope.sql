begin;

-- Les profils sont créés par le trigger privé handle_new_user().
-- Les changements sensibles passent exclusivement par les RPC admin SECURITY DEFINER.
revoke insert, update on table public.profiles from public, anon, authenticated;
revoke insert (
    email, name, speciality, role, id, "Pseudo", pseudo, created_at, updated_at,
    annee, concours, voie, code_guide, codes_suivis, progression_modules, specialite
) on table public.profiles from public, anon, authenticated;
revoke update (
    email, name, speciality, role, id, "Pseudo", pseudo, created_at, updated_at,
    annee, concours, voie, code_guide, codes_suivis, progression_modules, specialite
) on table public.profiles from public, anon, authenticated;

-- RPC de recherche : le concours est obligatoire dans la nouvelle signature.
-- Les champs d'identité inutiles (nom, grade, unité, matricule) ne sont plus renvoyés.
create or replace function public.search_guide_candidates(p_query text, p_concours text)
returns table (
    candidate_id uuid,
    email text,
    display_name text,
    grade text,
    unit text,
    specialty text,
    matricule text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    search_text text;
    contest text;
begin
    if auth.uid() is null or not (public.doctrine_is_admin() or public.doctrine_is_guide()) then
        raise exception 'Guide access required' using errcode = '42501';
    end if;
    contest := upper(trim(coalesce(p_concours, '')));
    if contest not in ('BM4', 'ODS', 'EMIA') then
        raise exception 'Concours invalide' using errcode = '22023';
    end if;
    search_text := left(regexp_replace(trim(coalesce(p_query, '')), '[%_]', '', 'g'), 120);
    if length(search_text) < 3 then
        raise exception 'Saisissez au moins 3 caractères' using errcode = '22023';
    end if;

    return query
    select
        account.id,
        account.email::text,
        coalesce(nullif(profile.pseudo, ''), nullif(to_jsonb(profile) ->> 'Pseudo', ''),
                 nullif(account.raw_user_meta_data ->> 'pseudo', ''), 'Pseudo non renseigné')::text,
        null::text,
        null::text,
        coalesce(to_jsonb(profile) ->> 'speciality', to_jsonb(profile) ->> 'specialite',
                 account.raw_user_meta_data ->> 'specialty', account.raw_user_meta_data ->> 'specialite')::text,
        null::text
    from auth.users account
    left join public.profiles profile on profile.id = account.id
    where account.email_confirmed_at is not null
      and coalesce(account.raw_app_meta_data ->> 'role', 'candidat')
            not in ('admin', 'guide', 'officier_guide')
      and upper(trim(coalesce(nullif(profile.concours, ''),
                              account.raw_user_meta_data ->> 'concours', 'BM4'))) = contest
      and not coalesce(lower(account.raw_app_meta_data ->> 'bm4_admin') in ('true', '1'), false)
      and (
          account.email ilike '%' || search_text || '%'
          or coalesce(nullif(profile.pseudo, ''), to_jsonb(profile) ->> 'Pseudo',
                      account.raw_user_meta_data ->> 'pseudo', '') ilike '%' || search_text || '%'
      )
      and not exists (
          select 1 from public.guide_candidates assignment
          where assignment.guide_id = auth.uid() and assignment.candidate_id = account.id
      )
    order by 3
    limit 20;
end;
$$;

-- Compatibilité de l'ancien endpoint : recherche BM4 uniquement.
create or replace function public.search_guide_candidates(p_query text)
returns table (
    candidate_id uuid,
    email text,
    display_name text,
    grade text,
    unit text,
    specialty text,
    matricule text
)
language sql
stable
security definer
set search_path = ''
as $$
    select * from public.search_guide_candidates(p_query, 'BM4');
$$;

revoke all on function public.search_guide_candidates(text, text) from public, anon;
revoke all on function public.search_guide_candidates(text) from public, anon;
grant execute on function public.search_guide_candidates(text, text) to authenticated;
grant execute on function public.search_guide_candidates(text) to authenticated;

-- Affectation directe : le concours annoncé doit correspondre au profil candidat.
create or replace function public.assign_guide_candidate(p_candidate_id uuid, p_concours text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    assignment_id uuid;
    contest text;
    candidate_contest text;
begin
    if auth.uid() is null or not (public.doctrine_is_admin() or public.doctrine_is_guide()) then
        raise exception 'Guide access required' using errcode = '42501';
    end if;
    contest := upper(trim(coalesce(p_concours, '')));
    if contest not in ('BM4', 'ODS', 'EMIA') then
        raise exception 'Concours invalide' using errcode = '22023';
    end if;

    select upper(trim(coalesce(nullif(profile.concours, ''),
                               candidate.raw_user_meta_data ->> 'concours', 'BM4')))
      into candidate_contest
      from auth.users candidate
      left join public.profiles profile on profile.id = candidate.id
     where candidate.id = p_candidate_id
       and candidate.email_confirmed_at is not null
       and coalesce(candidate.raw_app_meta_data ->> 'role', 'candidat')
             not in ('admin', 'guide', 'officier_guide')
       and not coalesce(lower(candidate.raw_app_meta_data ->> 'bm4_admin') in ('true', '1'), false);

    if p_candidate_id is null or p_candidate_id = auth.uid() or candidate_contest is distinct from contest then
        raise exception 'Candidat introuvable, non éligible ou appartenant à un autre concours'
            using errcode = '22023';
    end if;

    insert into public.guide_candidates (guide_id, candidate_id)
    values (auth.uid(), p_candidate_id)
    on conflict (guide_id, candidate_id) do nothing
    returning id into assignment_id;
    if assignment_id is null then
        select assignment.id into assignment_id
          from public.guide_candidates assignment
         where assignment.guide_id = auth.uid() and assignment.candidate_id = p_candidate_id;
    end if;
    return assignment_id;
end;
$$;

-- Ancienne signature conservée, strictement limitée à BM4.
create or replace function public.assign_guide_candidate(p_candidate_id uuid)
returns uuid
language sql
security definer
set search_path = ''
as $$
    select public.assign_guide_candidate(p_candidate_id, 'BM4');
$$;

create or replace function public.assign_guide_candidate_by_code(p_code text, p_concours text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    candidate_code text;
    candidate_id uuid;
begin
    if auth.uid() is null or not (public.doctrine_is_admin() or public.doctrine_is_guide()) then
        raise exception 'Guide access required' using errcode = '42501';
    end if;
    candidate_code := upper(trim(coalesce(p_code, '')));
    if candidate_code !~ '^[A-HJ-NP-Z2-9]{8}$' then
        raise exception 'Code candidat invalide ou non éligible' using errcode = '22023';
    end if;

    select code_row.candidate_id into candidate_id
      from public.doctrine_candidate_guide_codes code_row
      join auth.users candidate on candidate.id = code_row.candidate_id
     where code_row.code = candidate_code
       and candidate.email_confirmed_at is not null
       and coalesce(candidate.raw_app_meta_data ->> 'role', 'candidat')
             not in ('admin', 'guide', 'officier_guide')
       and not coalesce(lower(candidate.raw_app_meta_data ->> 'bm4_admin') in ('true', '1'), false);

    if candidate_id is null or candidate_id = auth.uid() then
        raise exception 'Code candidat invalide ou non éligible' using errcode = '22023';
    end if;
    perform public.assign_guide_candidate(candidate_id, p_concours);
    return candidate_id;
end;
$$;

-- Ancienne signature conservée pour les intégrations historiques : BM4 seulement.
create or replace function public.assign_guide_candidate_by_code(p_code text)
returns uuid
language sql
security definer
set search_path = ''
as $$
    select public.assign_guide_candidate_by_code(p_code, 'BM4');
$$;

revoke all on function public.assign_guide_candidate(uuid, text) from public, anon;
revoke all on function public.assign_guide_candidate(uuid) from public, anon;
revoke all on function public.assign_guide_candidate_by_code(text, text) from public, anon;
revoke all on function public.assign_guide_candidate_by_code(text) from public, anon;
grant execute on function public.assign_guide_candidate(uuid, text) to authenticated;
grant execute on function public.assign_guide_candidate(uuid) to authenticated;
grant execute on function public.assign_guide_candidate_by_code(text, text) to authenticated;
grant execute on function public.assign_guide_candidate_by_code(text) to authenticated;

-- Le RPC existant est conservé en interne puis enveloppé pour limiter les données
-- retournées aux Officiers Guides. Les administrateurs conservent leur vue complète.
alter function public.get_guide_candidate_dashboard(uuid)
    rename to get_guide_candidate_dashboard_internal;
revoke all on function public.get_guide_candidate_dashboard_internal(uuid) from public, anon, authenticated;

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
                coalesce(candidate.value #> '{qcm,progress}', '{}'::jsonb) - 'user_id',
                true
            ),
            '{admission}',
            coalesce(candidate.value -> 'admission', '{}'::jsonb) - 'id' - 'candidate_id',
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

-- RLS reste activé ; seules les permissions SQL de modification du profil changent.
notify pgrst, 'reload schema';
commit;
