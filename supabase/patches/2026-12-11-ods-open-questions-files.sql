-- Autorise les dix PDF d'entraînement aux questions ouvertes ODS dans la visionneuse sécurisée.
-- L'accès reste soumis à l'authentification et aux contrôles de la fonction drive-proxy.
INSERT INTO public.doctrine_drive_resources (drive_folder_id, title, is_active)
VALUES
  ('1pSltMHPx2X8dtVqiEhEq-Hc0ESp7Gtks', 'Questions ouvertes — Dossier 01', true),
  ('1LFDdpKE9ei3TYrto-iBavRy67NdLMoCx', 'Questions ouvertes — Dossier 02', true),
  ('17S1RBFZRGPcDHIhq4HNjqYHNb4rzHxIC', 'Questions ouvertes — Dossier 03', true),
  ('1CIrp2NbTfnlaFOeCsBPBayMwjI7G6Rsl', 'Questions ouvertes — Dossier 04', true),
  ('1V42ZCQu3fkR2ta4T6mF1f1vGpJbazEHR', 'Questions ouvertes — Dossier 05', true),
  ('1hEvIKFoCUKd_zMEuc4_5cHimon8MhNL8', 'Questions ouvertes — Dossier 06', true),
  ('1rTpja6AESgFBt65HgB0OGvLeK5ShtWUp', 'Questions ouvertes — Dossier 07', true),
  ('1kTAigAzUtp95uUlVlPsxJwx27f7DkkxC', 'Questions ouvertes — Dossier 08', true),
  ('1DlpgQcoaYpmjVLpeUlx1wjLkh9jJwMl_', 'Questions ouvertes — Dossier 09', true),
  ('1cmclIWyLEDmVfByGClqjZO4wiXLetFQs', 'Questions ouvertes — Dossier 10', true)
ON CONFLICT (drive_folder_id) DO UPDATE
SET title = EXCLUDED.title,
    is_active = true,
    updated_at = now();
