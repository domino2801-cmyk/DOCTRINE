-- Autorise les dix corrigés types ODS de questions ouvertes dans la visionneuse sécurisée.
-- Les droits restent soumis à l'authentification et aux contrôles de drive-proxy.
INSERT INTO public.doctrine_drive_resources (drive_folder_id, title, is_active)
VALUES
  ('1TnzNiPePyJl1IMO7EKjx9ycvy0u9BkZq', 'Correction questions ouvertes — Dossier 01', true),
  ('1jMMe-JZ1pSnC37bSmZKitz0OhJ48jsMO', 'Correction questions ouvertes — Dossier 02', true),
  ('1pzCfi7ZlnTmtSL74HSQ2Y1u5MbNW2iX3', 'Correction questions ouvertes — Dossier 03', true),
  ('1rL2FXzlv1As5YIq1W8QN0AutF7QZaKdf', 'Correction questions ouvertes — Dossier 04', true),
  ('1KjdOQvYukmoPALpUvg_f10SjKpEK6ysE', 'Correction questions ouvertes — Dossier 05', true),
  ('17ysMasDRWyoEvYroPnt6wVKUT-VvuMS7', 'Correction questions ouvertes — Dossier 06', true),
  ('1Ut6ATF9Mxr_JwZhPhK_aWF0ComcJpWZh', 'Correction questions ouvertes — Dossier 07', true),
  ('19t67PoJsL225pYU1VgH-d_cOHYQr90zJ', 'Correction questions ouvertes — Dossier 08', true),
  ('1vpacks6eheOCTEH2R5QyyKQTX8XQxj-d', 'Correction questions ouvertes — Dossier 09', true),
  ('1BXyNUJIaCUDgraQ5c22ehV20Q95Q3xgl', 'Correction questions ouvertes — Dossier 10', true)
ON CONFLICT (drive_folder_id) DO UPDATE
SET title = EXCLUDED.title,
    is_active = true,
    updated_at = now();
