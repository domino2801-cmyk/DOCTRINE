begin;

-- Génère à la demande les codes manquants des candidats du suivi global.
-- L'opération est idempotente et reste strictement réservée aux administrateurs.
create or replace function public.get_admin_candidate_guide_codes(p_candidate_ids uuid[])
returns table (candidate_id uuid, code text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
    candidate_record record;
    generated_code text;
    existing_code text;
    random_value bytea;
    attempt integer;
    character_index integer;
    bit_index integer;
    symbol_index integer;
begin
    if auth.uid() is null or not public.doctrine_is_admin() then
        raise exception 'Administrator access required' using errcode = '42501';
    end if;

    if coalesce(cardinality(p_candidate_ids), 0) = 0 then
        return;
    end if;

    for candidate_record in
        select distinct candidate.id
        from auth.users candidate
        where candidate.id = any(p_candidate_ids)
          and candidate.email_confirmed_at is not null
          and coalesce(candidate.raw_app_meta_data ->> 'role', 'candidat')
                not in ('admin', 'guide', 'officier_guide')
          and not coalesce(
                lower(candidate.raw_app_meta_data ->> 'bm4_admin') in ('true', '1'),
                false
          )
    loop
        select code_row.code
          into existing_code
          from public.doctrine_candidate_guide_codes code_row
         where code_row.candidate_id = candidate_record.id;

        if existing_code is null then
            for attempt in 1..16 loop
                random_value := pg_catalog.uuid_send(pg_catalog.gen_random_uuid());
                generated_code := '';

                for character_index in 0..7 loop
                    symbol_index := 0;
                    for bit_index in 0..4 loop
                        symbol_index := symbol_index * 2
                            + pg_catalog.get_bit(random_value, character_index * 5 + bit_index);
                    end loop;
                    generated_code := generated_code
                        || pg_catalog.substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', symbol_index + 1, 1);
                end loop;

                insert into public.doctrine_candidate_guide_codes (candidate_id, code)
                values (candidate_record.id, generated_code)
                on conflict do nothing;

                select code_row.code
                  into existing_code
                  from public.doctrine_candidate_guide_codes code_row
                 where code_row.candidate_id = candidate_record.id;

                if existing_code is not null then
                    exit;
                end if;
            end loop;

            if existing_code is null then
                raise exception 'Unable to generate candidate attachment code'
                    using errcode = '40001';
            end if;
        end if;
    end loop;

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
