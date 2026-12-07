-- Autorise la visionneuse intégrée à parcourir le dossier Fiche Outil de Rédaction.
-- L'accès reste soumis à l'authentification et aux contrôles de drive-proxy.
INSERT INTO public.doctrine_drive_resources (drive_folder_id, title, is_active)
VALUES ('1tEkPvduUqHmaYklivfqSC4i72k5a9bwK', 'Fiche Outil de Rédaction', true)
ON CONFLICT (drive_folder_id) DO UPDATE
SET title = EXCLUDED.title, is_active = true, updated_at = now();
