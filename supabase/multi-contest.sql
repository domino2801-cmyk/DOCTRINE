-- Socle multi-concours ANC : profils, dépôts privés et accès Officier Guide.
-- À exécuter après guide_module8.sql, sur le projet Supabase partagé.

begin;

alter table public.profiles
    add column if not exists concours text not null default 'BM4',
    add column if not exists voie text,
    add column if not exists specialite text,
    add column if not exists progression_modules jsonb not null default '{}'::jsonb;

alter table public.profiles
    drop constraint if exists profiles_concours_check,
    drop constraint if exists profiles_voie_check,
    drop constraint if exists profiles_concours_voie_check,
    drop constraint if exists profiles_specialite_check;

alter table public.profiles
    add constraint profiles_concours_check
        check (concours in ('BM4', 'ODS', 'EMIA')),
    add constraint profiles_voie_check
        check (voie is null or voie in ('COA', 'CTA', 'EPREUVES', 'TITRES')),
    add constraint profiles_concours_voie_check
        check (
            (concours = 'BM4' and voie is null)
            or (concours = 'ODS' and voie in ('COA', 'CTA'))
            or (concours = 'EMIA' and voie in ('EPREUVES', 'TITRES'))
        ),
    add constraint profiles_specialite_check
        check (specialite is null or char_length(specialite) <= 120);

update public.profiles profile
set specialite = coalesce(
    nullif(to_jsonb(profile) ->> 'speciality', ''),
    nullif(to_jsonb(profile) ->> 'specialty', '')
)
where profile.specialite is null;

alter table public.doctrine_progress_events
    add column if not exists concours text not null default 'BM4',
    add column if not exists voie text;

alter table public.doctrine_progress_events
    drop constraint if exists doctrine_progress_events_concours_check,
    drop constraint if exists doctrine_progress_events_voie_check,
    drop constraint if exists doctrine_progress_events_concours_voie_check;

alter table public.doctrine_progress_events
    add constraint doctrine_progress_events_concours_check
        check (concours in ('BM4', 'ODS', 'EMIA')),
    add constraint doctrine_progress_events_voie_check
        check (voie is null or voie in ('COA', 'CTA', 'EPREUVES', 'TITRES')),
    add constraint doctrine_progress_events_concours_voie_check
        check (
            (concours = 'BM4' and voie is null)
            or (concours = 'ODS' and voie in ('COA', 'CTA'))
            or (concours = 'EMIA' and voie in ('EPREUVES', 'TITRES'))
        );

alter table public.doctrine_retex
    add column if not exists concours text,
    add column if not exists voie text,
    add column if not exists ecole text;

alter table public.doctrine_signalements
    add column if not exists concours text,
    add column if not exists voie text,
    add column if not exists ecole text;

alter table public.doctrine_retex
    drop constraint if exists doctrine_retex_concours_check,
    drop constraint if exists doctrine_retex_voie_check,
    drop constraint if exists doctrine_retex_ecole_check;

alter table public.doctrine_retex
    add constraint doctrine_retex_concours_check
        check (concours is null or concours in ('BM4', 'ODS', 'EMIA')),
    add constraint doctrine_retex_voie_check
        check (voie is null or voie in ('COA', 'CTA', 'EPREUVES', 'TITRES')),
    add constraint doctrine_retex_ecole_check
        check (ecole is null or char_length(ecole) <= 120),
    add constraint doctrine_retex_concours_voie_check
        check (
            concours is null
            or (concours = 'BM4' and voie is null)
            or (concours = 'ODS' and voie in ('COA', 'CTA'))
            or (concours = 'EMIA' and voie in ('EPREUVES', 'TITRES'))
        );

alter table public.doctrine_signalements
    drop constraint if exists doctrine_signalements_concours_check,
    drop constraint if exists doctrine_signalements_voie_check,
    drop constraint if exists doctrine_signalements_ecole_check;

alter table public.doctrine_signalements
    add constraint doctrine_signalements_concours_check
        check (concours is null or concours in ('BM4', 'ODS', 'EMIA')),
    add constraint doctrine_signalements_voie_check
        check (voie is null or voie in ('COA', 'CTA', 'EPREUVES', 'TITRES')),
    add constraint doctrine_signalements_ecole_check
        check (ecole is null or char_length(ecole) <= 120),
    add constraint doctrine_signalements_concours_voie_check
        check (
            concours is null
            or (concours = 'BM4' and voie is null)
            or (concours = 'ODS' and voie in ('COA', 'CTA'))
            or (concours = 'EMIA' and voie in ('EPREUVES', 'TITRES'))
        );

create or replace function public.doctrine_fiche_set_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
    candidate_profile jsonb;
begin
    new.user_id := auth.uid();
    new.candidate_email := coalesce(auth.jwt() ->> 'email', '');
    new.created_at := now();
    select to_jsonb(profile) into candidate_profile
    from public.profiles profile
    where profile.id = auth.uid();
    new.concours := coalesce(candidate_profile ->> 'concours', 'BM4');
    new.voie := nullif(candidate_profile ->> 'voie', '');
    return new;
end;
$$;

create table if not exists public.doctrine_submissions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    concours text not null check (concours in ('BM4', 'ODS', 'EMIA')),
    voie text check (voie is null or voie in ('COA', 'CTA', 'EPREUVES', 'TITRES')),
    specialite text,
    type_document text not null check (type_document in (
        'synthese', 'question_associee', 'raep', 'cv',
        'lettre_motivation', 'dissertation', 'oral_support'
    )),
    dossier_ref text,
    file_path text not null unique,
    statut text not null default 'en_attente'
        check (statut in ('en_attente', 'corrige')),
    note_simulee numeric(5, 2) check (note_simulee is null or note_simulee between 0 and 20),
    commentaire_og text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint doctrine_submissions_file_path_check
        check (file_path ~ ('^' || user_id::text || '/[0-9a-f-]{36}\.(pdf|docx?)$')),
    constraint doctrine_submissions_concours_voie_check
        check (
            (concours = 'BM4' and voie is null)
            or (concours = 'ODS' and voie in ('COA', 'CTA'))
            or (concours = 'EMIA' and voie in ('EPREUVES', 'TITRES'))
        )
);

create index if not exists doctrine_submissions_user_created_idx
    on public.doctrine_submissions (user_id, created_at desc);
create index if not exists doctrine_submissions_concours_status_idx
    on public.doctrine_submissions (concours, statut, created_at desc);

alter table public.doctrine_submissions enable row level security;
revoke all on public.doctrine_submissions from public, anon;
grant select, insert on public.doctrine_submissions to authenticated;
grant update (statut, note_simulee, commentaire_og, updated_at)
    on public.doctrine_submissions to authenticated;

drop policy if exists doctrine_submissions_candidate_read_own on public.doctrine_submissions;
create policy doctrine_submissions_candidate_read_own
    on public.doctrine_submissions for select to authenticated
    using (user_id = auth.uid());

drop policy if exists doctrine_submissions_candidate_insert_own on public.doctrine_submissions;
create policy doctrine_submissions_candidate_insert_own
    on public.doctrine_submissions for insert to authenticated
    with check (
        user_id = auth.uid()
        and statut = 'en_attente'
        and note_simulee is null
        and commentaire_og is null
        and exists (
            select 1
            from public.profiles profile
            where profile.id = auth.uid()
              and profile.concours = doctrine_submissions.concours
              and profile.voie is not distinct from doctrine_submissions.voie
        )
    );

drop policy if exists doctrine_submissions_guide_read_assigned on public.doctrine_submissions;
create policy doctrine_submissions_guide_read_assigned
    on public.doctrine_submissions for select to authenticated
    using (public.doctrine_can_access_candidate(user_id));

drop policy if exists doctrine_submissions_guide_update_assigned on public.doctrine_submissions;
create policy doctrine_submissions_guide_update_assigned
    on public.doctrine_submissions for update to authenticated
    using (public.doctrine_can_access_candidate(user_id))
    with check (public.doctrine_can_access_candidate(user_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'anc-submissions',
    'anc-submissions',
    false,
    20971520,
    array[
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

grant select, insert on storage.objects to authenticated;
grant delete on storage.objects to authenticated;

drop policy if exists anc_submissions_candidate_upload_own on storage.objects;
create policy anc_submissions_candidate_upload_own
    on storage.objects for insert to authenticated
    with check (
        bucket_id = 'anc-submissions'
        and (storage.foldername(name))[1] = auth.uid()::text
        and name ~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.(pdf|docx?)$')
    );

drop policy if exists anc_submissions_read_owner_or_guide on storage.objects;
create policy anc_submissions_read_owner_or_guide
    on storage.objects for select to authenticated
    using (
        bucket_id = 'anc-submissions'
        and (
            (storage.foldername(name))[1] = auth.uid()::text
            or public.doctrine_can_access_candidate_path(name)
        )
    );

drop policy if exists anc_submissions_candidate_update_own on storage.objects;
create policy anc_submissions_candidate_update_own
    on storage.objects for update to authenticated
    using (
        bucket_id = 'anc-submissions'
        and (storage.foldername(name))[1] = auth.uid()::text
    )
    with check (
        bucket_id = 'anc-submissions'
        and (storage.foldername(name))[1] = auth.uid()::text
        and name ~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.(pdf|docx?)$')
    );

drop policy if exists anc_submissions_candidate_delete_own on storage.objects;
create policy anc_submissions_candidate_delete_own
    on storage.objects for delete to authenticated
    using (
        bucket_id = 'anc-submissions'
        and (storage.foldername(name))[1] = auth.uid()::text
        and name ~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.(pdf|docx?)$')
    );

commit;
