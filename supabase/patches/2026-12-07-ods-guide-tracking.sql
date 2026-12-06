-- Suivi de progression et des six piliers réservé au parcours ODS.
-- Les colonnes restent nulles pour les candidats BM4 ; leurs écrans et données ne changent pas.
alter table public.candidate_admission_tracking
  add column if not exists ods_progress jsonb not null default '{}'::jsonb,
  add column if not exists ods_pillars jsonb not null default '{}'::jsonb;

-- Les politiques RLS existantes de candidate_admission_tracking sont conservées.
-- Aucune désactivation ni ouverture supplémentaire des droits n'est effectuée.
