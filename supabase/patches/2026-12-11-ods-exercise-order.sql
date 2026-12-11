-- Réordonnancement du référentiel des dix exercices ODS et de leurs corrections.
-- Les fichiers BM4 (catégorie Général et dossiers source_kind=folder) ne sont pas modifiés.
begin;

with ods(number, title, exercise_id, correction_id) as (
  values
    (1, 'Drones', '1zTWMcwcrrQUxq9yrIf7hk7QwXjKoeqSH', '1Hy5_pjtHxxS1tY2BcTJQ75aG6Q9rRmn9'),
    (2, 'Économie de guerre', '1X9HprxhvyXnBtn-EIw1AshJ9YyuPpVJh', '1yu_dd_PErFEp6zOLJ2c9tqw_FTOe2Hf-'),
    (3, 'Information', '15YdYtL3CU_IkdTv9TBPQAIjZdNCYPxp7', '15upP58CUqSNpWYQtcbgEf7iLJqNr_V_v'),
    (4, 'Espace', '1UEb-mJzzPxN9FTSQiujpW2-yjyxPdOfa', '14r0WdcPTZQdeRCTFYJi9FgW9aJkFmyeD'),
    (5, 'Climat', '16rKjOssco9EB3Z3f56eoI3Weg0vKWF0z', '1P4ookDHzOThf0jEI-f2St01OHzPA52XC'),
    (6, 'Grands fonds', '1BCpHCBUGmqRlcrzoYYsTbApiJ3jDqIVB', '1njUciFhVbjgfWlRujaND8i6HSipN0Jlp'),
    (7, 'IA', '1rYB1834cMCsznd6ytvsv3Fg7abW4zjHv', '1w34T7hTNbfKySE-lp4COrteYmb-rQ-Eb'),
    (8, 'RH — Réserve', '1x7lTzTprROxBdRRpOVpWHlDFirKCuR9Q', '12H8tndAHPik5VM_dNIjChHVcDJ78fRww'),
    (9, 'Indo-Pacifique', '1QfiA5SNYJt4IL63OrCsv59zbMY7Zoq-5', '1LktPQ8W7uBQjdXFFWdp0rhf67hFcra0k'),
    (10, 'Défense européenne', '1TjpVZoEecb0hMON_EjysNNIYdTpGckKO', '1lVOD70U1Mc0C4AYDk2AQPDo9aZb_ys15')
)
update public.guide_exercise_library e
set title = 'ODS ' || lpad(o.number::text, 2, '0') || ' — ' || o.title,
    category = 'ODS',
    description = 'Dossier et exercice écrit ODS ' || lpad(o.number::text, 2, '0') || ' — ' || o.title || '.',
    drive_url = 'https://drive.google.com/file/d/' || o.exercise_id || '/view',
    difficulty_level = 1,
    sort_order = o.number,
    is_published = true
from ods o
where e.category = 'ODS' and e.drive_url like '%' || o.exercise_id || '%';

with ods(number, title, exercise_id, correction_id) as (
  values
    (1, 'Drones', '1zTWMcwcrrQUxq9yrIf7hk7QwXjKoeqSH', '1Hy5_pjtHxxS1tY2BcTJQ75aG6Q9rRmn9'),
    (2, 'Économie de guerre', '1X9HprxhvyXnBtn-EIw1AshJ9YyuPpVJh', '1yu_dd_PErFEp6zOLJ2c9tqw_FTOe2Hf-'),
    (3, 'Information', '15YdYtL3CU_IkdTv9TBPQAIjZdNCYPxp7', '15upP58CUqSNpWYQtcbgEf7iLJqNr_V_v'),
    (4, 'Espace', '1UEb-mJzzPxN9FTSQiujpW2-yjyxPdOfa', '14r0WdcPTZQdeRCTFYJi9FgW9aJkFmyeD'),
    (5, 'Climat', '16rKjOssco9EB3Z3f56eoI3Weg0vKWF0z', '1P4ookDHzOThf0jEI-f2St01OHzPA52XC'),
    (6, 'Grands fonds', '1BCpHCBUGmqRlcrzoYYsTbApiJ3jDqIVB', '1njUciFhVbjgfWlRujaND8i6HSipN0Jlp'),
    (7, 'IA', '1rYB1834cMCsznd6ytvsv3Fg7abW4zjHv', '1w34T7hTNbfKySE-lp4COrteYmb-rQ-Eb'),
    (8, 'RH — Réserve', '1x7lTzTprROxBdRRpOVpWHlDFirKCuR9Q', '12H8tndAHPik5VM_dNIjChHVcDJ78fRww'),
    (9, 'Indo-Pacifique', '1QfiA5SNYJt4IL63OrCsv59zbMY7Zoq-5', '1LktPQ8W7uBQjdXFFWdp0rhf67hFcra0k'),
    (10, 'Défense européenne', '1TjpVZoEecb0hMON_EjysNNIYdTpGckKO', '1lVOD70U1Mc0C4AYDk2AQPDo9aZb_ys15')
)
update public.guide_correction_library c
set title = 'Correction ODS ' || lpad(o.number::text, 2, '0') || ' — ' || o.title,
    description = 'Correction associée au dossier ODS ' || lpad(o.number::text, 2, '0') || ' — ' || o.title || '.',
    drive_url = 'https://drive.google.com/file/d/' || o.correction_id || '/view',
    difficulty_level = 1,
    sort_order = 100 + o.number,
    is_published = true
from ods o
join public.guide_exercise_library e
  on e.category = 'ODS' and e.drive_url like '%' || o.exercise_id || '%'
where c.exercise_id = e.id;

with ods(number, title, drive_id) as (
  values
    (1, '01_Drones.pdf', '1zTWMcwcrrQUxq9yrIf7hk7QwXjKoeqSH'),
    (2, '02_EconomieGuerre.pdf', '1X9HprxhvyXnBtn-EIw1AshJ9YyuPpVJh'),
    (3, '03_Information.pdf', '15YdYtL3CU_IkdTv9TBPQAIjZdNCYPxp7'),
    (4, '04_Espace.pdf', '1UEb-mJzzPxN9FTSQiujpW2-yjyxPdOfa'),
    (5, '05_Climat.pdf', '16rKjOssco9EB3Z3f56eoI3Weg0vKWF0z'),
    (6, '06_GrandsFonds.pdf', '1BCpHCBUGmqRlcrzoYYsTbApiJ3jDqIVB'),
    (7, '07_IA.pdf', '1rYB1834cMCsznd6ytvsv3Fg7abW4zjHv'),
    (8, '08_RH_Reserve.pdf', '1x7lTzTprROxBdRRpOVpWHlDFirKCuR9Q'),
    (9, '09_Indo_Pacifique.pdf', '1QfiA5SNYJt4IL63OrCsv59zbMY7Zoq-5'),
    (10, '10_Defense_Europeenne.pdf', '1TjpVZoEecb0hMON_EjysNNIYdTpGckKO')
)
update public.ods_exercise_folders f
set folder_number = o.number,
    title = o.title,
    description = 'Fichier PDF du dossier ODS ' || lpad(o.number::text, 2, '0') || '.',
    source_kind = 'file',
    is_published = true
from ods o
where f.drive_folder_id = o.drive_id;

with ods(title, drive_id) as (
  values
    ('01_Drones.pdf', '1zTWMcwcrrQUxq9yrIf7hk7QwXjKoeqSH'),
    ('02_EconomieGuerre.pdf', '1X9HprxhvyXnBtn-EIw1AshJ9YyuPpVJh'),
    ('03_Information.pdf', '15YdYtL3CU_IkdTv9TBPQAIjZdNCYPxp7'),
    ('04_Espace.pdf', '1UEb-mJzzPxN9FTSQiujpW2-yjyxPdOfa'),
    ('05_Climat.pdf', '16rKjOssco9EB3Z3f56eoI3Weg0vKWF0z'),
    ('06_GrandsFonds.pdf', '1BCpHCBUGmqRlcrzoYYsTbApiJ3jDqIVB'),
    ('07_IA.pdf', '1rYB1834cMCsznd6ytvsv3Fg7abW4zjHv'),
    ('08_RH_Reserve.pdf', '1x7lTzTprROxBdRRpOVpWHlDFirKCuR9Q'),
    ('09_Indo_Pacifique.pdf', '1QfiA5SNYJt4IL63OrCsv59zbMY7Zoq-5'),
    ('10_Defense_Europeenne.pdf', '1TjpVZoEecb0hMON_EjysNNIYdTpGckKO')
)
insert into public.doctrine_drive_resources (drive_folder_id, title, is_active)
select drive_id, title, true from ods
on conflict (drive_folder_id) do update
set title = excluded.title, is_active = true;

notify pgrst, 'reload schema';
commit;
