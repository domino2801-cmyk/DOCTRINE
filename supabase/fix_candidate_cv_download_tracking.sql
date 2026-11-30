-- Autoriser le suivi d'un téléchargement CV par l'Officier Guide habilité.
-- Le dépôt et le remplacement du CV restent réservés au candidat.
-- La fonction doctrine_mark_candidate_cv_downloaded vérifie déjà :
--   - l'authentification et le rôle Officier Guide ;
--   - l'appartenance du candidat à sa cohorte ;
--   - le chemin exact du CV à marquer comme téléchargé.

create or replace function public.doctrine_candidate_cv_set_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null then
        raise exception 'Une session authentifiée est requise.' using errcode = '42501';
    end if;

    -- Un Officier Guide peut uniquement enregistrer le téléchargement d'un CV
    -- appartenant à un candidat de sa cohorte. Les données du dépôt restent immuables.
    if tg_op = 'UPDATE' and public.doctrine_is_guide() then
        if not public.doctrine_can_access_candidate(old.candidate_id) then
            raise exception 'Ce candidat ne fait pas partie de votre cohorte.'
                using errcode = '42501';
        end if;

        if new.candidate_id is distinct from old.candidate_id
           or new.storage_path is distinct from old.storage_path
           or new.original_filename is distinct from old.original_filename
           or new.file_size is distinct from old.file_size
           or new.mime_type is distinct from old.mime_type
           or new.uploaded_at is distinct from old.uploaded_at then
            raise exception 'Un Officier Guide ne peut pas modifier le dépôt du CV.'
                using errcode = '42501';
        end if;

        new.downloaded_at := coalesce(new.downloaded_at, now());
        new.downloaded_by := auth.uid();
        return new;
    end if;

    -- INSERT et remplacement du CV : réservés au compte candidat.
    if public.doctrine_is_admin() or public.doctrine_is_guide() then
        raise exception 'Le dépôt de CV est réservé aux comptes candidats.'
            using errcode = '42501';
    end if;

    if tg_op = 'UPDATE' and old.candidate_id <> auth.uid() then
        raise exception 'Vous ne pouvez modifier que votre propre CV.'
            using errcode = '42501';
    end if;

    new.candidate_id := auth.uid();
    new.uploaded_at := now();

    if new.storage_path <> auth.uid()::text || '/cv.pdf' then
        raise exception 'Chemin de stockage CV invalide.' using errcode = '42501';
    end if;

    if not exists (
        select 1 from storage.objects object
        where object.bucket_id = 'doctrine-candidate-cv'
          and object.name = new.storage_path
          and object.owner_id = auth.uid()::text
    ) then
        raise exception 'Le fichier CV doit être téléversé dans votre espace privé avant son enregistrement.'
            using errcode = '22023';
    end if;

    return new;
end;
$$;

notify pgrst, 'reload schema';
