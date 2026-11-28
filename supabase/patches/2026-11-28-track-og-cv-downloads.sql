-- Synchronisation du téléchargement des CV entre l'espace Officier Guide et l'administration.
-- À exécuter une seule fois après supabase/module6-cv-upload.sql.

begin;

alter table public.doctrine_candidate_cvs
    add column if not exists downloaded_at timestamptz,
    add column if not exists downloaded_by uuid references auth.users(id) on delete set null;

create or replace function public.doctrine_mark_candidate_cv_downloaded(
    p_candidate_id uuid,
    p_storage_path text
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

    update public.doctrine_candidate_cvs
       set downloaded_at = coalesce(downloaded_at, now()),
           downloaded_by = coalesce(downloaded_by, auth.uid())
     where candidate_id = p_candidate_id
       and storage_path = p_storage_path;

    if not found then
        raise exception 'CV introuvable ou remplacé depuis son affichage.'
            using errcode = 'P0002';
    end if;
end;
$$;

revoke all on function public.doctrine_mark_candidate_cv_downloaded(uuid, text) from public, anon;
grant execute on function public.doctrine_mark_candidate_cv_downloaded(uuid, text) to authenticated;

notify pgrst, 'reload schema';
commit;
