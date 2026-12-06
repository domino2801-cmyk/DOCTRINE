-- Suivi de progression et des six piliers réservé au parcours ODS.
-- Les valeurs par défaut sont des objets JSON vides ; aucune donnée BM4 existante n'est modifiée.
alter table public.candidate_admission_tracking
  add column if not exists ods_progress jsonb not null default '{}'::jsonb,
  add column if not exists ods_pillars jsonb not null default '{}'::jsonb;

-- Les politiques RLS existantes de candidate_admission_tracking sont conservées.
-- Aucune désactivation ni ouverture supplémentaire des droits n'est effectuée.
