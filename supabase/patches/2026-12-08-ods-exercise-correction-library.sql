-- Intégration des dix exercices ODS et de leurs corrections dans la bibliothèque pédagogique.
-- Les contenus ODS sont isolés des quatre niveaux BM4 par category = 'ODS'.
-- Les URLs individuelles Drive sont servies par drive-proxy et restent soumises à ses contrôles de publication.

WITH ods(number, title, exercise_file_id, correction_file_id) AS (
    VALUES (1, 'Climat', '1x7lTzTprROxBdRRpOVpWHlDFirKCuR9Q', '1P4ookDHzOThf0jEI-f2St01OHzPA52XC'),
      (2, 'Défense européenne', '16rKjOssco9EB3Z3f56eoI3Weg0vKWF0z', '1lVOD70U1Mc0C4AYDk2AQPDo9aZb_ys15'),
      (3, 'Drones', '1TjpVZoEecb0hMON_EjysNNIYdTpGckKO', '1Hy5_pjtHxxS1tY2BcTJQ75aG6Q9rRmn9'),
      (4, 'Économie de guerre', '1zTWMcwcrrQUxq9yrIf7hk7QwXjKoeqSH', '1yu_dd_PErFEp6zOLJ2c9tqw_FTOe2Hf-'),
      (5, 'Espace', '1X9HprxhvyXnBtn-EIw1AshJ9YyuPpVJh', '14r0WdcPTZQdeRCTFYJi9FgW9aJkFmyeD'),
      (6, 'Grands fonds', '1UEb-mJzzPxN9FTSQiujpW2-yjyxPdOfa', '1njUciFhVbjgfWlRujaND8i6HSipN0Jlp'),
      (7, 'IA', '1BCpHCBUGmqRlcrzoYYsTbApiJ3jDqIVB', '1w34T7hTNbfKySE-lp4COrteYmb-rQ-Eb'),
      (8, 'Indo-Pacifique', '1rYB1834cMCsznd6ytvsv3Fg7abW4zjHv', '12H8tndAHPik5VM_dNIjChHVcDJ78fRww'),
      (9, 'Information', '1QfiA5SNYJt4IL63OrCsv59zbMY7Zoq-5', '15upP58CUqSNpWYQtcbgEf7iLJqNr_V_v'),
      (10, 'Réserve humaine', '15YdYtL3CU_IkdTv9TBPQAIjZdNCYPxp7', '1LktPQ8W7uBQjdXFFWdp0rhf67hFcra0k')

)
INSERT INTO public.guide_exercise_library
    (title, category, description, drive_url, difficulty_level, is_published, sort_order)
SELECT 'ODS ' || lpad(number::text, 2, '0') || ' — ' || title,
       'ODS',
       'Exercice thématique ODS ' || lpad(number::text, 2, '0') || '.',
       'https://drive.google.com/file/d/' || exercise_file_id || '/view',
       1, true, 100 + number
FROM ods
WHERE NOT EXISTS (
    SELECT 1 FROM public.guide_exercise_library e
    WHERE e.drive_url LIKE '%' || exercise_file_id || '%'
);

WITH ods(number, title, exercise_file_id, correction_file_id) AS (
    VALUES (1, 'Climat', '1x7lTzTprROxBdRRpOVpWHlDFirKCuR9Q', '1P4ookDHzOThf0jEI-f2St01OHzPA52XC'),
      (2, 'Défense européenne', '16rKjOssco9EB3Z3f56eoI3Weg0vKWF0z', '1lVOD70U1Mc0C4AYDk2AQPDo9aZb_ys15'),
      (3, 'Drones', '1TjpVZoEecb0hMON_EjysNNIYdTpGckKO', '1Hy5_pjtHxxS1tY2BcTJQ75aG6Q9rRmn9'),
      (4, 'Économie de guerre', '1zTWMcwcrrQUxq9yrIf7hk7QwXjKoeqSH', '1yu_dd_PErFEp6zOLJ2c9tqw_FTOe2Hf-'),
      (5, 'Espace', '1X9HprxhvyXnBtn-EIw1AshJ9YyuPpVJh', '14r0WdcPTZQdeRCTFYJi9FgW9aJkFmyeD'),
      (6, 'Grands fonds', '1UEb-mJzzPxN9FTSQiujpW2-yjyxPdOfa', '1njUciFhVbjgfWlRujaND8i6HSipN0Jlp'),
      (7, 'IA', '1BCpHCBUGmqRlcrzoYYsTbApiJ3jDqIVB', '1w34T7hTNbfKySE-lp4COrteYmb-rQ-Eb'),
      (8, 'Indo-Pacifique', '1rYB1834cMCsznd6ytvsv3Fg7abW4zjHv', '12H8tndAHPik5VM_dNIjChHVcDJ78fRww'),
      (9, 'Information', '1QfiA5SNYJt4IL63OrCsv59zbMY7Zoq-5', '15upP58CUqSNpWYQtcbgEf7iLJqNr_V_v'),
      (10, 'Réserve humaine', '15YdYtL3CU_IkdTv9TBPQAIjZdNCYPxp7', '1LktPQ8W7uBQjdXFFWdp0rhf67hFcra0k')

)
INSERT INTO public.guide_correction_library
    (exercise_id, title, description, drive_url, difficulty_level, is_published, sort_order)
SELECT e.id,
       'Correction ' || lpad(o.number::text, 2, '0') || ' — ' || o.title,
       'Correction associée à l’exercice ODS ' || lpad(o.number::text, 2, '0') || '.',
       'https://drive.google.com/file/d/' || o.correction_file_id || '/view',
       1, true, 100 + o.number
FROM ods o
JOIN public.guide_exercise_library e
  ON e.drive_url LIKE '%' || o.exercise_file_id || '%'
WHERE NOT EXISTS (
    SELECT 1 FROM public.guide_correction_library c
    WHERE c.drive_url LIKE '%' || o.correction_file_id || '%'
);

-- Vérification non destructive : les dix sujets doivent avoir une correction liée.
DO $$
DECLARE
    total_exercices integer;
    total_corrections integer;
BEGIN
    SELECT count(*) INTO total_exercices
    FROM public.guide_exercise_library
    WHERE category = 'ODS' AND drive_url LIKE '%drive.google.com/file/d/%';
    SELECT count(*) INTO total_corrections
    FROM public.guide_correction_library c
    JOIN public.guide_exercise_library e ON e.id = c.exercise_id
    WHERE e.category = 'ODS' AND c.drive_url LIKE '%drive.google.com/file/d/%';
    IF total_exercices < 10 OR total_corrections < 10 THEN
        RAISE EXCEPTION 'Intégration ODS incomplète : % exercices, % corrections', total_exercices, total_corrections;
    END IF;
END $$;
