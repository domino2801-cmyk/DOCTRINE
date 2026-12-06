-- ODS — versionnement des travaux et diagnostics qualitatifs.
-- Patch additif : réutilise doctrine_submissions et le bucket privé anc-submissions.
-- N'altère ni les tables ni les règles de notation BM4. RLS reste activé.

begin;

do $$
begin
    if to_regclass('public.doctrine_submissions') is null then
        raise exception 'La table public.doctrine_submissions est absente. Exécutez d’abord supabase/multi-contest.sql.';
    end if;
    if not exists (
        select 1 from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public'
          and c.relname = 'doctrine_submissions'
          and c.relrowsecurity
    ) then
        raise exception 'RLS doit rester activé sur public.doctrine_submissions.';
    end if;
end;
$$;

alter table public.doctrine_submissions
    add column if not exists version_number integer,
    add column if not exists original_filename text,
    add column if not exists source_file_path text,
    add column if not exists source_prompt text,
    add column if not exists ai_diagnostic jsonb,
    add column if not exists og_review jsonb,
    add column if not exists evaluation_status text,
    add column if not exists og_validated_at timestamptz,
    add column if not exists og_validated_by uuid references auth.users(id) on delete set null;

alter table public.doctrine_submissions
    drop constraint if exists doctrine_submissions_version_number_check,
    drop constraint if exists doctrine_submissions_evaluation_status_check,
    drop constraint if exists doctrine_submissions_ods_no_numeric_grade_check,
    drop constraint if exists doctrine_submissions_ods_source_path_check,
    drop constraint if exists doctrine_submissions_ods_source_prompt_length_check,
    drop constraint if exists doctrine_submissions_ods_file_path_check;

alter table public.doctrine_submissions
    add constraint doctrine_submissions_version_number_check
        check (version_number is null or version_number > 0),
    add constraint doctrine_submissions_evaluation_status_check
        check (evaluation_status is null or evaluation_status in (
            'a_evaluer', 'diagnostic_ia_termine', 'a_revoir_og', 'valide_og'
        )),
    add constraint doctrine_submissions_ods_no_numeric_grade_check
        check (concours <> 'ODS' or note_simulee is null),
    add constraint doctrine_submissions_ods_source_path_check
        check (source_file_path is null or source_file_path ~ ('^' || user_id::text || '/[0-9a-f-]{36}[.]pdf$')),
    add constraint doctrine_submissions_ods_source_prompt_length_check
        check (source_prompt is null or length(source_prompt) <= 6000),
    add constraint doctrine_submissions_ods_file_path_check
        check (concours <> 'ODS' or type_document not in ('cv', 'synthese', 'question_associee')
            or file_path ~ ('^' || user_id::text || '/[0-9a-f-]{36}[.](pdf|docx)

create unique index if not exists doctrine_submissions_ods_version_unique
    on public.doctrine_submissions (
        user_id,
        type_document,
        (coalesce(dossier_ref, '')),
        version_number
    )
    where concours = 'ODS'
      and type_document in ('cv', 'synthese', 'question_associee');

create index if not exists doctrine_submissions_ods_history_idx
    on public.doctrine_submissions (user_id, type_document, created_at desc)
    where concours = 'ODS'
      and type_document in ('cv', 'synthese', 'question_associee');

create or replace function public.doctrine_ods_submission_versioning()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
    next_version integer;
    lock_key bigint;
begin
    if tg_op = 'INSERT' then
        if new.concours = 'ODS'
           and new.type_document in ('cv', 'synthese', 'question_associee') then
            if new.user_id is distinct from auth.uid() then
                raise exception 'Un candidat ne peut déposer que ses propres travaux ODS.'
                    using errcode = '42501';
            end if;
            if new.note_simulee is not null then
                raise exception 'Le référentiel ODS ne comporte aucune note IA.'
                    using errcode = '23514';
            end if;

            lock_key := hashtextextended(
                new.user_id::text || ':' || new.type_document || ':' || coalesce(new.dossier_ref, ''),
                0
            );
            perform pg_advisory_xact_lock(lock_key);

            select coalesce(max(s.version_number), 0) + 1
              into next_version
              from public.doctrine_submissions s
             where s.user_id = new.user_id
               and s.concours = 'ODS'
               and s.type_document = new.type_document
               and coalesce(s.dossier_ref, '') = coalesce(new.dossier_ref, '');

            new.version_number := next_version;
            new.evaluation_status := 'a_evaluer';
            new.ai_diagnostic := null;
            new.og_review := null;
            new.og_validated_at := null;
            new.og_validated_by := null;
            new.statut := 'en_attente';
            new.note_simulee := null;
            new.commentaire_og := null;
        end if;
        return new;
    end if;

    if old.concours = 'ODS'
       and old.type_document in ('cv', 'synthese', 'question_associee') then
        if old.evaluation_status = 'valide_og'
           and (
               new.ai_diagnostic is distinct from old.ai_diagnostic
               or new.og_review is distinct from old.og_review
               or new.evaluation_status is distinct from old.evaluation_status
           ) then
            raise exception 'Cette version ODS est déjà validée et ne peut plus être modifiée.'
                using errcode = '55000';
        end if;
        if new.user_id is distinct from old.user_id
           or new.concours is distinct from old.concours
           or new.voie is distinct from old.voie
           or new.type_document is distinct from old.type_document
           or new.dossier_ref is distinct from old.dossier_ref
           or new.file_path is distinct from old.file_path
           or new.original_filename is distinct from old.original_filename
           or new.source_file_path is distinct from old.source_file_path
           or new.source_prompt is distinct from old.source_prompt
           or new.version_number is distinct from old.version_number
           or new.created_at is distinct from old.created_at then
            raise exception 'Un dépôt ODS versionné est immuable ; déposez une nouvelle version.'
                using errcode = '55000';
        end if;
        if new.note_simulee is not null then
            raise exception 'Le référentiel ODS ne comporte aucune note IA.'
                using errcode = '23514';
        end if;
        if new.evaluation_status = 'valide_og'
           and old.evaluation_status is distinct from 'valide_og' then
            new.og_validated_at := now();
            new.og_validated_by := auth.uid();
        elsif new.evaluation_status <> 'valide_og' then
            new.og_validated_at := null;
            new.og_validated_by := null;
        end if;
        new.updated_at := now();
    end if;
    return new;
end;
$$;

drop trigger if exists doctrine_ods_submission_versioning on public.doctrine_submissions;
create trigger doctrine_ods_submission_versioning
    before insert or update on public.doctrine_submissions
    for each row execute function public.doctrine_ods_submission_versioning();

grant update (ai_diagnostic, og_review, evaluation_status, og_validated_at, og_validated_by, updated_at)
    on public.doctrine_submissions to authenticated;

comment on column public.doctrine_submissions.version_number is
    'Numéro de version attribué côté serveur pour les travaux ODS CV, note de synthèse et question associée.';
comment on column public.doctrine_submissions.source_file_path is
    'Chemin privé du dossier source joint à une version de note de synthèse ou question associée ODS.';
comment on column public.doctrine_submissions.source_prompt is
    'Consigne exacte de l’épreuve écrite ODS, rattachée de façon immuable à la version déposée.';
comment on column public.doctrine_submissions.ai_diagnostic is
    'Diagnostic qualitatif IA propre à cette version ODS ; aucune note numérique.';
comment on column public.doctrine_submissions.og_review is
    'Observations et validation qualitative de l’Officier Guide propres à cette version.';
comment on column public.doctrine_submissions.evaluation_status is
    'État du circuit qualitatif ODS ; indépendant des statuts et notes BM4.';

notify pgrst, 'reload schema';
commit;
)),
    add constraint doctrine_submissions_ods_source_prompt_length_check
        check (source_prompt is null or length(source_prompt) <= 6000);

create unique index if not exists doctrine_submissions_ods_version_unique
    on public.doctrine_submissions (
        user_id,
        type_document,
        (coalesce(dossier_ref, '')),
        version_number
    )
    where concours = 'ODS'
      and type_document in ('cv', 'synthese', 'question_associee');

create index if not exists doctrine_submissions_ods_history_idx
    on public.doctrine_submissions (user_id, type_document, created_at desc)
    where concours = 'ODS'
      and type_document in ('cv', 'synthese', 'question_associee');

create or replace function public.doctrine_ods_submission_versioning()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
    next_version integer;
    lock_key bigint;
begin
    if tg_op = 'INSERT' then
        if new.concours = 'ODS'
           and new.type_document in ('cv', 'synthese', 'question_associee') then
            if new.user_id is distinct from auth.uid() then
                raise exception 'Un candidat ne peut déposer que ses propres travaux ODS.'
                    using errcode = '42501';
            end if;
            if new.note_simulee is not null then
                raise exception 'Le référentiel ODS ne comporte aucune note IA.'
                    using errcode = '23514';
            end if;

            lock_key := hashtextextended(
                new.user_id::text || ':' || new.type_document || ':' || coalesce(new.dossier_ref, ''),
                0
            );
            perform pg_advisory_xact_lock(lock_key);

            select coalesce(max(s.version_number), 0) + 1
              into next_version
              from public.doctrine_submissions s
             where s.user_id = new.user_id
               and s.concours = 'ODS'
               and s.type_document = new.type_document
               and coalesce(s.dossier_ref, '') = coalesce(new.dossier_ref, '');

            new.version_number := next_version;
            new.evaluation_status := 'a_evaluer';
            new.ai_diagnostic := null;
            new.og_review := null;
            new.og_validated_at := null;
            new.og_validated_by := null;
            new.statut := 'en_attente';
            new.note_simulee := null;
            new.commentaire_og := null;
        end if;
        return new;
    end if;

    if old.concours = 'ODS'
       and old.type_document in ('cv', 'synthese', 'question_associee') then
        if old.evaluation_status = 'valide_og'
           and (
               new.ai_diagnostic is distinct from old.ai_diagnostic
               or new.og_review is distinct from old.og_review
               or new.evaluation_status is distinct from old.evaluation_status
           ) then
            raise exception 'Cette version ODS est déjà validée et ne peut plus être modifiée.'
                using errcode = '55000';
        end if;
        if new.user_id is distinct from old.user_id
           or new.concours is distinct from old.concours
           or new.voie is distinct from old.voie
           or new.type_document is distinct from old.type_document
           or new.dossier_ref is distinct from old.dossier_ref
           or new.file_path is distinct from old.file_path
           or new.original_filename is distinct from old.original_filename
           or new.version_number is distinct from old.version_number
           or new.created_at is distinct from old.created_at then
            raise exception 'Un dépôt ODS versionné est immuable ; déposez une nouvelle version.'
                using errcode = '55000';
        end if;
        if new.note_simulee is not null then
            raise exception 'Le référentiel ODS ne comporte aucune note IA.'
                using errcode = '23514';
        end if;
        if new.evaluation_status = 'valide_og'
           and old.evaluation_status is distinct from 'valide_og' then
            new.og_validated_at := now();
            new.og_validated_by := auth.uid();
        elsif new.evaluation_status <> 'valide_og' then
            new.og_validated_at := null;
            new.og_validated_by := null;
        end if;
        new.updated_at := now();
    end if;
    return new;
end;
$$;

drop trigger if exists doctrine_ods_submission_versioning on public.doctrine_submissions;
create trigger doctrine_ods_submission_versioning
    before insert or update on public.doctrine_submissions
    for each row execute function public.doctrine_ods_submission_versioning();

grant update (ai_diagnostic, og_review, evaluation_status, og_validated_at, og_validated_by, updated_at)
    on public.doctrine_submissions to authenticated;

comment on column public.doctrine_submissions.version_number is
    'Numéro de version attribué côté serveur pour les travaux ODS CV, note de synthèse et question associée.';
comment on column public.doctrine_submissions.source_file_path is
    'Chemin privé du dossier source joint à une version de note de synthèse ou question associée ODS.';
comment on column public.doctrine_submissions.source_prompt is
    'Consigne exacte de l’épreuve écrite ODS, rattachée de façon immuable à la version déposée.';
comment on column public.doctrine_submissions.ai_diagnostic is
    'Diagnostic qualitatif IA propre à cette version ODS ; aucune note numérique.';
comment on column public.doctrine_submissions.og_review is
    'Observations et validation qualitative de l’Officier Guide propres à cette version.';
comment on column public.doctrine_submissions.evaluation_status is
    'État du circuit qualitatif ODS ; indépendant des statuts et notes BM4.';

notify pgrst, 'reload schema';
commit;
));

create unique index if not exists doctrine_submissions_ods_version_unique
    on public.doctrine_submissions (
        user_id,
        type_document,
        (coalesce(dossier_ref, '')),
        version_number
    )
    where concours = 'ODS'
      and type_document in ('cv', 'synthese', 'question_associee');

create index if not exists doctrine_submissions_ods_history_idx
    on public.doctrine_submissions (user_id, type_document, created_at desc)
    where concours = 'ODS'
      and type_document in ('cv', 'synthese', 'question_associee');

create or replace function public.doctrine_ods_submission_versioning()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
    next_version integer;
    lock_key bigint;
begin
    if tg_op = 'INSERT' then
        if new.concours = 'ODS'
           and new.type_document in ('cv', 'synthese', 'question_associee') then
            if new.user_id is distinct from auth.uid() then
                raise exception 'Un candidat ne peut déposer que ses propres travaux ODS.'
                    using errcode = '42501';
            end if;
            if new.note_simulee is not null then
                raise exception 'Le référentiel ODS ne comporte aucune note IA.'
                    using errcode = '23514';
            end if;

            lock_key := hashtextextended(
                new.user_id::text || ':' || new.type_document || ':' || coalesce(new.dossier_ref, ''),
                0
            );
            perform pg_advisory_xact_lock(lock_key);

            select coalesce(max(s.version_number), 0) + 1
              into next_version
              from public.doctrine_submissions s
             where s.user_id = new.user_id
               and s.concours = 'ODS'
               and s.type_document = new.type_document
               and coalesce(s.dossier_ref, '') = coalesce(new.dossier_ref, '');

            new.version_number := next_version;
            new.evaluation_status := 'a_evaluer';
            new.ai_diagnostic := null;
            new.og_review := null;
            new.og_validated_at := null;
            new.og_validated_by := null;
            new.statut := 'en_attente';
            new.note_simulee := null;
            new.commentaire_og := null;
        end if;
        return new;
    end if;

    if old.concours = 'ODS'
       and old.type_document in ('cv', 'synthese', 'question_associee') then
        if old.evaluation_status = 'valide_og'
           and (
               new.ai_diagnostic is distinct from old.ai_diagnostic
               or new.og_review is distinct from old.og_review
               or new.evaluation_status is distinct from old.evaluation_status
           ) then
            raise exception 'Cette version ODS est déjà validée et ne peut plus être modifiée.'
                using errcode = '55000';
        end if;
        if new.user_id is distinct from old.user_id
           or new.concours is distinct from old.concours
           or new.voie is distinct from old.voie
           or new.type_document is distinct from old.type_document
           or new.dossier_ref is distinct from old.dossier_ref
           or new.file_path is distinct from old.file_path
           or new.original_filename is distinct from old.original_filename
           or new.source_file_path is distinct from old.source_file_path
           or new.source_prompt is distinct from old.source_prompt
           or new.version_number is distinct from old.version_number
           or new.created_at is distinct from old.created_at then
            raise exception 'Un dépôt ODS versionné est immuable ; déposez une nouvelle version.'
                using errcode = '55000';
        end if;
        if new.note_simulee is not null then
            raise exception 'Le référentiel ODS ne comporte aucune note IA.'
                using errcode = '23514';
        end if;
        if new.evaluation_status = 'valide_og'
           and old.evaluation_status is distinct from 'valide_og' then
            new.og_validated_at := now();
            new.og_validated_by := auth.uid();
        elsif new.evaluation_status <> 'valide_og' then
            new.og_validated_at := null;
            new.og_validated_by := null;
        end if;
        new.updated_at := now();
    end if;
    return new;
end;
$$;

drop trigger if exists doctrine_ods_submission_versioning on public.doctrine_submissions;
create trigger doctrine_ods_submission_versioning
    before insert or update on public.doctrine_submissions
    for each row execute function public.doctrine_ods_submission_versioning();

grant update (ai_diagnostic, og_review, evaluation_status, og_validated_at, og_validated_by, updated_at)
    on public.doctrine_submissions to authenticated;

comment on column public.doctrine_submissions.version_number is
    'Numéro de version attribué côté serveur pour les travaux ODS CV, note de synthèse et question associée.';
comment on column public.doctrine_submissions.source_file_path is
    'Chemin privé du dossier source joint à une version de note de synthèse ou question associée ODS.';
comment on column public.doctrine_submissions.source_prompt is
    'Consigne exacte de l’épreuve écrite ODS, rattachée de façon immuable à la version déposée.';
comment on column public.doctrine_submissions.ai_diagnostic is
    'Diagnostic qualitatif IA propre à cette version ODS ; aucune note numérique.';
comment on column public.doctrine_submissions.og_review is
    'Observations et validation qualitative de l’Officier Guide propres à cette version.';
comment on column public.doctrine_submissions.evaluation_status is
    'État du circuit qualitatif ODS ; indépendant des statuts et notes BM4.';

notify pgrst, 'reload schema';
commit;
)),
    add constraint doctrine_submissions_ods_source_prompt_length_check
        check (source_prompt is null or length(source_prompt) <= 6000);

create unique index if not exists doctrine_submissions_ods_version_unique
    on public.doctrine_submissions (
        user_id,
        type_document,
        (coalesce(dossier_ref, '')),
        version_number
    )
    where concours = 'ODS'
      and type_document in ('cv', 'synthese', 'question_associee');

create index if not exists doctrine_submissions_ods_history_idx
    on public.doctrine_submissions (user_id, type_document, created_at desc)
    where concours = 'ODS'
      and type_document in ('cv', 'synthese', 'question_associee');

create or replace function public.doctrine_ods_submission_versioning()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
    next_version integer;
    lock_key bigint;
begin
    if tg_op = 'INSERT' then
        if new.concours = 'ODS'
           and new.type_document in ('cv', 'synthese', 'question_associee') then
            if new.user_id is distinct from auth.uid() then
                raise exception 'Un candidat ne peut déposer que ses propres travaux ODS.'
                    using errcode = '42501';
            end if;
            if new.note_simulee is not null then
                raise exception 'Le référentiel ODS ne comporte aucune note IA.'
                    using errcode = '23514';
            end if;

            lock_key := hashtextextended(
                new.user_id::text || ':' || new.type_document || ':' || coalesce(new.dossier_ref, ''),
                0
            );
            perform pg_advisory_xact_lock(lock_key);

            select coalesce(max(s.version_number), 0) + 1
              into next_version
              from public.doctrine_submissions s
             where s.user_id = new.user_id
               and s.concours = 'ODS'
               and s.type_document = new.type_document
               and coalesce(s.dossier_ref, '') = coalesce(new.dossier_ref, '');

            new.version_number := next_version;
            new.evaluation_status := 'a_evaluer';
            new.ai_diagnostic := null;
            new.og_review := null;
            new.og_validated_at := null;
            new.og_validated_by := null;
            new.statut := 'en_attente';
            new.note_simulee := null;
            new.commentaire_og := null;
        end if;
        return new;
    end if;

    if old.concours = 'ODS'
       and old.type_document in ('cv', 'synthese', 'question_associee') then
        if old.evaluation_status = 'valide_og'
           and (
               new.ai_diagnostic is distinct from old.ai_diagnostic
               or new.og_review is distinct from old.og_review
               or new.evaluation_status is distinct from old.evaluation_status
           ) then
            raise exception 'Cette version ODS est déjà validée et ne peut plus être modifiée.'
                using errcode = '55000';
        end if;
        if new.user_id is distinct from old.user_id
           or new.concours is distinct from old.concours
           or new.voie is distinct from old.voie
           or new.type_document is distinct from old.type_document
           or new.dossier_ref is distinct from old.dossier_ref
           or new.file_path is distinct from old.file_path
           or new.original_filename is distinct from old.original_filename
           or new.version_number is distinct from old.version_number
           or new.created_at is distinct from old.created_at then
            raise exception 'Un dépôt ODS versionné est immuable ; déposez une nouvelle version.'
                using errcode = '55000';
        end if;
        if new.note_simulee is not null then
            raise exception 'Le référentiel ODS ne comporte aucune note IA.'
                using errcode = '23514';
        end if;
        if new.evaluation_status = 'valide_og'
           and old.evaluation_status is distinct from 'valide_og' then
            new.og_validated_at := now();
            new.og_validated_by := auth.uid();
        elsif new.evaluation_status <> 'valide_og' then
            new.og_validated_at := null;
            new.og_validated_by := null;
        end if;
        new.updated_at := now();
    end if;
    return new;
end;
$$;

drop trigger if exists doctrine_ods_submission_versioning on public.doctrine_submissions;
create trigger doctrine_ods_submission_versioning
    before insert or update on public.doctrine_submissions
    for each row execute function public.doctrine_ods_submission_versioning();

grant update (ai_diagnostic, og_review, evaluation_status, og_validated_at, og_validated_by, updated_at)
    on public.doctrine_submissions to authenticated;

comment on column public.doctrine_submissions.version_number is
    'Numéro de version attribué côté serveur pour les travaux ODS CV, note de synthèse et question associée.';
comment on column public.doctrine_submissions.source_file_path is
    'Chemin privé du dossier source joint à une version de note de synthèse ou question associée ODS.';
comment on column public.doctrine_submissions.source_prompt is
    'Consigne exacte de l’épreuve écrite ODS, rattachée de façon immuable à la version déposée.';
comment on column public.doctrine_submissions.ai_diagnostic is
    'Diagnostic qualitatif IA propre à cette version ODS ; aucune note numérique.';
comment on column public.doctrine_submissions.og_review is
    'Observations et validation qualitative de l’Officier Guide propres à cette version.';
comment on column public.doctrine_submissions.evaluation_status is
    'État du circuit qualitatif ODS ; indépendant des statuts et notes BM4.';

notify pgrst, 'reload schema';
commit;
