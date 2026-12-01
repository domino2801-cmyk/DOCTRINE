-- Autorise explicitement les fichiers Google Drive individuels déjà publiés dans l'espace candidat.
-- Les liens Drive de index.html sont conservés à l'identique.
-- Cette liste complète les 16 dossiers historiques déjà autorisés.
BEGIN;

INSERT INTO public.doctrine_drive_resources (drive_folder_id, title, is_active)
VALUES
  ('17hnQWzMtkR7j6oVbCwbr7rcQRcMgaWIE', 'Présentation du BM4'),
  ('1NTokt0W6_EfUxgC6jHrC0kjZe2pr1mNu', 'Rapport du Jury d''Examen 2023'),
  ('1avqwK8RYtifPxRm5IJst6vp2bThdusMu', 'Rapport du Jury d''Examen 2024'),
  ('1EYf-cJLYYcpaQtyXI39UClwfXZe6nSxy', 'Rapport du Jury d''Examen 2025'),
  ('1ZbETQWMXl2Up8NaJiJHD66QrkUhB0ut7', 'Planning de préparation'),
  ('1KGibhhHIvUKC9GK7k2w9dP951v6U0pBo', 'Livre Bleu'),
  ('1zwor2qxaXEnAEclXZWPkGAnhmTrLOuGC', 'Livre Kaki'),
  ('1ZXpGDg_TKCyR7mShZF4TShTZiExOFOZb', 'Livre Orange'),
  ('1lIGo_OGepIK-9jlVz7gMi_howRUCCDXK', 'Livre Vert'),
  ('1hiyxT_gZDZDnGGv1JQHE4_MSjERCNNyu', 'Livre Marron'),
  ('1FUo1UjxBko605PznglG4p8WlSMt7lynM', 'Armée de Terre de Combat'),
  ('1O5Zcv7lkHjNbc7YirAgO0pURtCZFH1SC', 'Le Corps d''Armée'),
  ('1ZuTDXLbGwkU0qdbE03gANzJy-sDRopdK', 'Les Brigades de Combat'),
  ('1TFGMvOQXhgVuKkkkE5sts2Rl8sRY-n83', 'Organigramme des chefs'),
  ('1uHk8PrgEgrPjldexqtTKCeC-ii-6rIcO', 'Implantation unités'),
  ('1wCcUC5QRDKTahk7tggYYPQDUBwVZRjmp', 'Les Missions de l''Armée de Terre'),
  ('1KagOnctoMickVYwVQ63pEE80m1w2IBxx', 'Commandement par Intention'),
  ('1AUG8c5Z0dpCzWBZ7_uGkMG3j3FwbckBt', 'L''Exercice du Commandement'),
  ('1D-CS157u5_gtPDMasHjOngTAtipy3x8U', 'Grands Enjeux de Défense 2025'),
  ('1So1qT1PGX5d1AjhqO1ROA64kNlKpqjgk', 'Revue Nationale Stratégique 2025'),
  ('1yshmQmCLPlmhCJD_QUNsOg0rP6cDDaPu', 'LPM 2024-2030'),
  ('142Ul9ZIuOI5QFpje-w-CpyPg6a0rhI2r', 'Chiffres Clés 2025'),
  ('1-Qjkk56GTv-mefuuImKbN2omtNmFQ-UY', 'Chiffres Clés 2026'),
  ('1b4ZKrScjGahpi9iv2jBFK2sQuK-GYo7C', 'Matériels Majeurs'),
  ('1PPHvvnScW_bIX2crVxZyOfzB18SW2EOs', 'La Réserve'),
  ('1mUtFJHrJAqaSHYbKs3amgJLje7r2apMP', 'Points de Repère SOFF'),
  ('1CAPnK0qWonYFdpq0lVMLidmIyc_T_72V', 'Informations SMA, SMV et SNU'),
  ('1utq1-TQPjo7u06JCXSUwkCOx0BUKJGwF', 'Fiche type État-Major'),
  ('1bBU1tVmsDlqOytDa5cntRUmcvP1mQ2mv', 'Fiche Support'),
  ('1Q_a-bTHTv9LIISx8XlpZ2Qh8Fg0KKfCi', 'Présentation de la MRG'),
  ('1nLkM3s2DJ6bDEptaklyTLBgGwbltdOL5', 'Canevas de la MRG'),
  ('1hxgHEmSTQCGcOgGP7oCejvyIMpLY8cpb', 'Conseils pour la MRG'),
  ('1gmn1Vw19N4nxZF15tLk_C1qjLDqAUTTF', 'QCM papier – Enjeux stratégiques, budgets et LPM'),
  ('1_V4cJmHdutFqpdBSasQSmZmUj7o4TNFp', 'Méthode de rédaction du CV réglementaire'),
  ('1xTv_OOmgbpZHZmyi3tXEiYVIboVuT2-m', 'Technique d''expression orale'),
  ('11eB0PqWljkxeIod653hkHzEBapFasJ8O', 'Construction des motivations à devenir Major'),
  ('19ZRjr5EYGNpG9NULdGBkX02wsFFMNRbm', 'Questions généralistes'),
  ('1cvCC5yXPpIGc8sWiCNp_638OK2s-JaFe', 'Spécialité INF – Infanterie'),
  ('1XIlapmRfute_aX0fAAQh72dUgIMUzYHj', 'Spécialité ART – Artillerie'),
  ('1Ar5Z9p9yV0lVvujVnJbTilcFmPXg18NL', 'Spécialité GEN – Génie'),
  ('1pA7nAydZdDFQtRf2GKrG64XmSukKBX9i', 'Spécialité EMP – Emploi des forces'),
  ('1fWGGclAAxsNooog6dc2tEH47tqt3rc0s', 'Spécialité SIC – Systèmes d''information et de communication'),
  ('1u7ilLnG_fs7x-zHRaJQGr73uDeF-y4vp', 'Spécialité RENS – Renseignement'),
  ('1ugegrrbqo8H96UAvvIKskdHetbwvkZ51', 'Spécialité GRH – Gestion des ressources humaines'),
  ('17BUBgxrrsKa7cHXF61tocSDxagLd48H5', 'Spécialité MVT – Logistique et transport'),
  ('1HaqD5KmzAVLjYIx3RIaEL0QcKw2qN2Km', 'Spécialité MAI – Maintenance'),
  ('1ubYsuEqhi6gPwQ_lkq-PMMi8xGQTV8sG', 'Spécialité RHL – Restauration, hôtellerie et loisirs'),
  ('1CACZovguouHogirsoACqEetJc81Kf6fP', 'Spécialité EPMS'),
  ('1CN-3IKyUvEo0nt1JKcce91uum9rMc3Nzgf6FOomamOc', 'EMIA – École militaire interarmes')
ON CONFLICT (drive_folder_id) DO UPDATE
  SET title = EXCLUDED.title,
      is_active = true,
      updated_at = now();

COMMIT;
