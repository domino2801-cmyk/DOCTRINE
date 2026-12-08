-- Autorise les dix exercices écrits ODS du répertoire Drive fourni.
-- L'accès des candidats reste soumis à l'authentification et aux contrôles de drive-proxy.
INSERT INTO public.doctrine_drive_resources (drive_folder_id, title, is_active)
VALUES ('15Jo_ckG53-dHA7OU-BEWUegHZ_Kc5YG0', 'Dix exercices écrits ODS', true)
ON CONFLICT (drive_folder_id) DO UPDATE
SET title = EXCLUDED.title,
    is_active = true,
    updated_at = now();
