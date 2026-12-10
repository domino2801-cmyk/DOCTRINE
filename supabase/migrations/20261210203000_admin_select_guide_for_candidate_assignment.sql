-- Affectation administrative explicite d'un candidat à un Officier Guide choisi.
-- Les RPC sont réservées aux administrateurs et ne modifient ni les profils ni les travaux.
create or replace function public.get_admin_assignable_guide_accounts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    guide_rows jsonb;
begin
    if auth.uid() is null or not public.doctrine_is_admin() then
        raise exception 'Administrator access required' using errcode = '42501';
    end if;

    select coalesce(jsonb_agg(
        jsonb_build_object(
            'id', guide_account.id,
            'display_name', coalesce(
                nullif(to_jsonb(guide_profile) ->> 'pseudo', ''),
                nullif(to_jsonb(guide_profile) ->> 'name', ''),
                nullif(guide_account.raw_user_meta_data ->> 'pseudo', ''),
                nullif(guide_account.raw_user_meta_data ->> 'name', ''),
                nullif(guide_account.raw_user_meta_data ->> 'full_name', ''),
                guide_account.email
            ),
            'email', guide_account.email
        )
        order by lower(coalesce(
            nullif(to_jsonb(guide_profile) ->> 'pseudo', ''),
            nullif(to_jsonb(guide_profile) ->> 'name', ''),
            nullif(guide_account.raw_user_meta_data ->> 'pseudo', ''),
            nullif(guide_account.raw_user_meta_data ->> 'name', ''),
            nullif(guide_account.email, '')
        ))
    ), '[]'::jsonb)
    into guide_rows
    from auth.users guide_account
    join public.profiles guide_profile on guide_profile.id = guide_account.id
    where guide_account.raw_app_meta_data ->> 'role' in ('guide', 'officier_guide')
      and to_jsonb(guide_profile) ->> 'speciality' = 'OG';

    return guide_rows;
end;
$$;

revoke all on function public.get_admin_assignable_guide_accounts() from public, anon, authenticated;
grant execute on function public.get_admin_assignable_guide_accounts() to authenticated;

create or replace function public.admin_assign_candidate_by_code(
    p_code text,
    p_guide_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    candidate_code text;
    candidate_id uuid;
    candidate_contest text;
begin
    if auth.uid() is null or not public.doctrine_is_admin() then
        raise exception 'Administrator access required' using errcode = '42501';
    end if;

    candidate_code := upper(trim(coalesce(p_code, '')));
    if candidate_code !~ '^[A-HJ-NP-Z2-9]{8}$' then
        raise exception 'Code candidat invalide ou non éligible' using errcode = '22023';
    end if;

    if p_guide_id is null or not exists (
        select 1
        from auth.users guide_account
        join public.profiles guide_profile on guide_profile.id = guide_account.id
        where guide_account.id = p_guide_id
          and guide_account.raw_app_meta_data ->> 'role' in ('guide', 'officier_guide')
          and to_jsonb(guide_profile) ->> 'speciality' = 'OG'
    ) then
        raise exception 'Officier Guide destinataire invalide ou non éligible' using errcode = '22023';
    end if;

    select upper(trim(coalesce(
        nullif(profile.concours, ''),
        candidate.raw_user_meta_data ->> 'concours',
        'BM4'
    )))
    into candidate_contest
    from public.doctrine_candidate_guide_codes code_row
    join auth.users candidate on candidate.id = code_row.candidate_id
    left join public.profiles profile on profile.id = candidate.id
    where code_row.code = candidate_code
      and candidate.email_confirmed_at is not null
      and coalesce(candidate.raw_app_meta_data ->> 'role', 'candidat')
            not in ('admin', 'guide', 'officier_guide')
      and not coalesce(
            lower(candidate.raw_app_meta_data ->> 'bm4_admin') in ('true', '1'),
            false
      );

    if candidate_contest is null or candidate_contest not in ('BM4', 'ODS', 'EMIA') then
        raise exception 'Code candidat invalide ou candidat non éligible pour un concours reconnu' using errcode = '22023';
    end if;

    candidate_id := (
        select code_row.candidate_id
        from public.doctrine_candidate_guide_codes code_row
        where code_row.code = candidate_code
    );

    insert into public.guide_candidates (guide_id, candidate_id)
    values (p_guide_id, candidate_id)
    on conflict (guide_id, candidate_id) do nothing;

    return candidate_id;
end;
$$;

revoke all on function public.admin_assign_candidate_by_code(text, uuid) from public, anon, authenticated;
grant execute on function public.admin_assign_candidate_by_code(text, uuid) to authenticated;
