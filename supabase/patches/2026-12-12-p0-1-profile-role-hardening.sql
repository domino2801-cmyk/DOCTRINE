-- P0-1 — protection des rôles et attributs de sécurité des profils.
-- Cible : projet Supabase partagé QCM-MAJOR / DOCTRINE.
-- Les écritures de service (Edge Functions/service_role) restent possibles.
-- Les candidats conservent la mise à jour des champs de profil non privilégiés.

begin;

do $$
begin
    if to_regclass('public.profiles') is null then
        raise exception 'Table public.profiles absente.';
    end if;
    if to_regprocedure('public.doctrine_is_admin()') is null then
        raise exception 'Fonction public.doctrine_is_admin() absente : migration interrompue.';
    end if;
    if not exists (
        select 1 from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname = 'profiles'
          and c.relrowsecurity = true
    ) then
        raise exception 'RLS doit rester activée sur public.profiles.';
    end if;
end;
$$;

-- Neutralise tous les anciens appels à is_admin() fondés sur profiles.role.
-- La décision d'administration repose exclusivement sur les claims protégés
-- app_metadata, via doctrine_is_admin().
create or replace function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
    select coalesce(public.doctrine_is_admin(), false);
$$;

-- Bloque les changements de rôle, d'affectation, de concours et de progression
-- effectués directement par un compte candidat.
create or replace function public.profiles_guard_privileged_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    -- Les traitements de confiance (service_role) n'ont pas d'UID JWT.
    if auth.uid() is null or public.doctrine_is_admin() then
        return new;
    end if;

    if tg_op = 'INSERT' then
        -- Un compte candidat ne peut pas s'inscrire comme administrateur ou OG,
        -- ni s'attribuer un code guide ou une progression déjà acquise.
        new.role := 'candidat';
        new.speciality := null;
        new.specialite := null;
        new.code_guide := null;
        new.codes_suivis := '{}'::text[];
        new.progression_modules := jsonb_build_object(
            'mod1', false, 'mod2', false, 'mod3', false, 'mod4', false,
            'mod5', false, 'mod6', false, 'mod7', false, 'mod8', false
        );
        return new;
    end if;

    if new.role is distinct from old.role
       or new.speciality is distinct from old.speciality
       or new.specialite is distinct from old.specialite
       or new.code_guide is distinct from old.code_guide
       or new.codes_suivis is distinct from old.codes_suivis
       or new.progression_modules is distinct from old.progression_modules
       or new.concours is distinct from old.concours
       or new.voie is distinct from old.voie
       or new.annee is distinct from old.annee then
        raise exception 'Modification réservée à l’administration : attribut de sécurité du profil.'
            using errcode = '42501';
    end if;

    return new;
end;
$$;

revoke all on function public.profiles_guard_privileged_fields() from public, anon, authenticated;

drop trigger if exists profiles_guard_privileged_fields on public.profiles;
create trigger profiles_guard_privileged_fields
before insert or update on public.profiles
for each row
execute function public.profiles_guard_privileged_fields();

-- Contrôle final : ne jamais désactiver la RLS.
alter table public.profiles enable row level security;

notify pgrst, 'reload schema';

commit;
