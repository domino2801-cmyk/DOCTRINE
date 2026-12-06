-- Conservation durable des rapports de correction IA des CV.
-- Prérequis : supabase/guide_module8.sql (fonctions d'accès OG et affectations).
-- Un rapport est rattaché à la date de dépôt du CV ; un CV remplacé invalide le rapport précédent.

begin;

do $$
begin
    if to_regprocedure('public.doctrine_can_access_candidate(uuid)') is null
       or to_regprocedure('public.doctrine_is_guide()') is null
       or to_regprocedure('public.doctrine_is_admin()') is null then
        raise exception 'Exécutez d’abord supabase/guide_module8.sql.';
    end if;
end;
$$;

create table if not exists public.doctrine_candidate_cv_reviews (
    candidate_id uuid primary key references auth.users(id) on delete cascade,
    cv_uploaded_at timestamptz not null,
    report jsonb not null check (jsonb_typeof(report) = 'object'),
    generated_at timestamptz not null default now(),
    generated_by uuid not null default auth.uid() references auth.users(id),
    constraint doctrine_candidate_cv_reviews_report_size
        check (pg_column_size(report) <= 1048576)
);

create index if not exists doctrine_candidate_cv_reviews_generated_at_idx
    on public.doctrine_candidate_cv_reviews (generated_at desc);

alter table public.doctrine_candidate_cv_reviews enable row level security;
revoke all on public.doctrine_candidate_cv_reviews from public, anon, authenticated;
grant select, insert, update on public.doctrine_candidate_cv_reviews to authenticated;

drop policy if exists doctrine_candidate_cv_reviews_guide_read
    on public.doctrine_candidate_cv_reviews;
create policy doctrine_candidate_cv_reviews_guide_read
    on public.doctrine_candidate_cv_reviews
    for select to authenticated
    using (public.doctrine_can_access_candidate(candidate_id));

drop policy if exists doctrine_candidate_cv_reviews_guide_insert
    on public.doctrine_candidate_cv_reviews;
create policy doctrine_candidate_cv_reviews_guide_insert
    on public.doctrine_candidate_cv_reviews
    for insert to authenticated
    with check (
        public.doctrine_can_access_candidate(candidate_id)
        and (public.doctrine_is_admin() or public.doctrine_is_guide())
        and generated_by = auth.uid()
    );

drop policy if exists doctrine_candidate_cv_reviews_guide_update
    on public.doctrine_candidate_cv_reviews;
create policy doctrine_candidate_cv_reviews_guide_update
    on public.doctrine_candidate_cv_reviews
    for update to authenticated
    using (
        public.doctrine_can_access_candidate(candidate_id)
        and (public.doctrine_is_admin() or public.doctrine_is_guide())
    )
    with check (
        public.doctrine_can_access_candidate(candidate_id)
        and (public.doctrine_is_admin() or public.doctrine_is_guide())
        and generated_by = auth.uid()
    );

create or replace function public.doctrine_candidate_cv_review_set_audit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if auth.uid() is null
       or not (public.doctrine_is_admin() or public.doctrine_is_guide())
       or not public.doctrine_can_access_candidate(new.candidate_id) then
        raise exception 'Accès réservé à l’Officier Guide rattaché ou à l’administration.'
            using errcode = '42501';
    end if;
    new.generated_by := auth.uid();
    new.generated_at := now();
    return new;
end;
$$;

revoke all on function public.doctrine_candidate_cv_review_set_audit() from public, anon, authenticated;

drop trigger if exists doctrine_candidate_cv_review_set_audit
    on public.doctrine_candidate_cv_reviews;
create trigger doctrine_candidate_cv_review_set_audit
    before insert or update on public.doctrine_candidate_cv_reviews
    for each row execute function public.doctrine_candidate_cv_review_set_audit();

notify pgrst, 'reload schema';
commit;
