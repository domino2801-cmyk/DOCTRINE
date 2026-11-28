-- Synchronisation du téléchargement des CV entre l'espace Officier Guide et l'administration.
-- À exécuter une seule fois après supabase/module6-cv-upload.sql.

begin;

create table if not exists public.doctrine_candidate_cv_downloads (
    candidate_id uuid primary key references public.doctrine_candidate_cvs(candidate_id) on delete cascade,
    storage_path text not null,
    cv_uploaded_at timestamptz not null,
    downloaded_by uuid not null references auth.users(id) on delete restrict,
    downloaded_at timestamptz not null default now()
);

alter table public.doctrine_candidate_cv_downloads enable row level security;
revoke all on public.doctrine_candidate_cv_downloads from public, anon, authenticated;
grant select on public.doctrine_candidate_cv_downloads to authenticated;

drop policy if exists doctrine_candidate_cv_downloads_guide_admin_read
    on public.doctrine_candidate_cv_downloads;
create policy doctrine_candidate_cv_downloads_guide_admin_read
    on public.doctrine_candidate_cv_downloads for select to authenticated
    using (public.doctrine_can_access_candidate(candidate_id));

create or replace function public.doctrine_mark_candidate_cv_downloaded(
    p_candidate_id uuid,
    p_storage_path text,
    p_cv_uploaded_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null or not public.doctrine_is_guide() then
        raise exception 'Cette action est réservée à un Officier Guide authentifié.'
            using errcode = '42501';
    end if;

    if not public.doctrine_can_access_candidate(p_candidate_id) then
        raise exception 'Ce candidat ne fait pas partie de votre cohorte.'
            using errcode = '42501';
    end if;

    if not exists (
        select 1
          from public.doctrine_candidate_cvs cv
         where cv.candidate_id = p_candidate_id
           and cv.storage_path = p_storage_path
           and cv.uploaded_at = p_cv_uploaded_at
    ) then
        raise exception 'CV introuvable ou remplacé depuis son affichage.'
            using errcode = 'P0002';
    end if;

    insert into public.doctrine_candidate_cv_downloads (
        candidate_id, storage_path, cv_uploaded_at, downloaded_by, downloaded_at
    ) values (
        p_candidate_id, p_storage_path, p_cv_uploaded_at, auth.uid(), now()
    )
    on conflict (candidate_id) do update
       set storage_path = excluded.storage_path,
           cv_uploaded_at = excluded.cv_uploaded_at,
           downloaded_by = excluded.downloaded_by,
           downloaded_at = case
               when public.doctrine_candidate_cv_downloads.storage_path is distinct from excluded.storage_path
                 or public.doctrine_candidate_cv_downloads.cv_uploaded_at is distinct from excluded.cv_uploaded_at
               then excluded.downloaded_at
               else public.doctrine_candidate_cv_downloads.downloaded_at
           end;
end;
$$;

revoke all on function public.doctrine_mark_candidate_cv_downloaded(uuid, text, timestamptz) from public, anon;
grant execute on function public.doctrine_mark_candidate_cv_downloaded(uuid, text, timestamptz) to authenticated;

notify pgrst, 'reload schema';
commit;
