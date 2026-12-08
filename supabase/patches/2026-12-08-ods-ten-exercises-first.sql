-- Publication des 10 exercices ODS individuels avant les 16 dossiers BM4.
-- Les fichiers Drive sont des sources directes ; les anciens dossiers restent des dossiers.
begin;
alter table public.ods_exercise_folders
  add column if not exists source_kind text not null default 'folder';
alter table public.ods_exercise_folders
  drop constraint if exists ods_exercise_folders_source_kind_check;
alter table public.ods_exercise_folders
  add constraint ods_exercise_folders_source_kind_check
  check (source_kind in ('file', 'folder'));

update public.ods_exercise_folders
set folder_number = folder_number + 10, source_kind = 'folder'
where drive_folder_id in (
  '1l6qZIdK6QVPHfVoGuCrkoJV5QGkVGcI_','1N2a49fE6JNu-59Hxa15Be99vr5BavI8E',
  '11dhk9Y611V1i3ChYOWRvx09-9SLilVnJ','1qGUmuf4JsK-9TNmD7tAXyO2QEKDiE2ZW',
  '12IBiJtiry-On0pON_0iuoJ59Pt_6AYS1','1tBRI8hjbNM-eVAgjVb9LjNK3hSuyQyAA',
  '1vGE8GLEFHoX3_DjozDBR3x8ujArRV2a5','1drUZgFsAX7tRadB-FaxuDJ1EKXC9AonL',
  '1Fn6pmTs981S3VrTwLtNCAj2j5_d7pDtH','1_w3RI1xmAN0FCZeCEeVRXcRqvFi7ek_6',
  '1-m1qvnV4JvY6gm-dIPYno5xA-Qfc04IG','1cSmdKJJnmXXekUfSfeZZQ_OqZ-L5stbB',
  '1iNMbYPCNSgiVVr2kS1y6tufkgogeucIw','1l0UcOA2jECtTlVzTKjsolP_CFRw_dkSA',
  '1GVRpJ3TnpXSxBD9PLoUtaZ1A5BRsN-d_','13VVCZiKzxgW8Rldm1i2addC868scJELl'
) and folder_number between 1 and 16;

insert into public.ods_exercise_folders (folder_number, title, description, drive_folder_id, source_kind, is_published)
values
  (1, 'Exercice 01', 'Fichier source individuel du sujet ODS 1.', '1x7lTzTprROxBdRRpOVpWHlDFirKCuR9Q', 'file', true),
  (2, 'Exercice 02', 'Fichier source individuel du sujet ODS 2.', '16rKjOssco9EB3Z3f56eoI3Weg0vKWF0z', 'file', true),
  (3, 'Exercice 03', 'Fichier source individuel du sujet ODS 3.', '1TjpVZoEecb0hMON_EjysNNIYdTpGckKO', 'file', true),
  (4, 'Exercice 04', 'Fichier source individuel du sujet ODS 4.', '1zTWMcwcrrQUxq9yrIf7hk7QwXjKoeqSH', 'file', true),
  (5, 'Exercice 05', 'Fichier source individuel du sujet ODS 5.', '1X9HprxhvyXnBtn-EIw1AshJ9YyuPpVJh', 'file', true),
  (6, 'Exercice 06', 'Fichier source individuel du sujet ODS 6.', '1UEb-mJzzPxN9FTSQiujpW2-yjyxPdOfa', 'file', true),
  (7, 'Exercice 07', 'Fichier source individuel du sujet ODS 7.', '1BCpHCBUGmqRlcrzoYYsTbApiJ3jDqIVB', 'file', true),
  (8, 'Exercice 08', 'Fichier source individuel du sujet ODS 8.', '1rYB1834cMCsznd6ytvsv3Fg7abW4zjHv', 'file', true),
  (9, 'Exercice 09', 'Fichier source individuel du sujet ODS 9.', '1QfiA5SNYJt4IL63OrCsv59zbMY7Zoq-5', 'file', true),
  (10, 'Exercice 10', 'Fichier source individuel du sujet ODS 10.', '15YdYtL3CU_IkdTv9TBPQAIjZdNCYPxp7', 'file', true)
on conflict (drive_folder_id) do update
set folder_number = excluded.folder_number, title = excluded.title,
    description = excluded.description, source_kind = 'file', is_published = true;

comment on column public.ods_exercise_folders.source_kind is
  'file = fichier Drive individuel à transmettre directement à Gemini ; folder = dossier Drive à parcourir récursivement.';
commit;
