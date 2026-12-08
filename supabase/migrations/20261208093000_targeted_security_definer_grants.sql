-- Durcissement ciblé des fonctions SECURITY DEFINER et des fonctions de trigger.
-- Les politiques RLS existantes restent inchangées et RLS reste activé.

-- Helpers encore nécessaires aux politiques RLS historiques sur profiles/submissions.
-- Le schéma et les objets sont qualifiés explicitement pour éviter tout détournement
-- via un search_path contrôlé par l'appelant. EXECUTE reste accordé à authenticated.
alter function public.is_admin() set search_path = '';
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

alter function public.is_og_for_code(text) set search_path = '';
revoke all on function public.is_og_for_code(text) from public, anon;
grant execute on function public.is_og_for_code(text) to authenticated;

-- Cette RPC ne lit que le JWT courant : SECURITY DEFINER n'apporte aucun privilège utile.
-- Elle est conservée pour compatibilité, mais devient SECURITY INVOKER et non publique.
alter function public.get_current_user_specialty() security invoker;
revoke all on function public.get_current_user_specialty() from public, anon;
grant execute on function public.get_current_user_specialty() to authenticated;

-- Ces fonctions sont des fonctions de trigger, pas des RPC.
-- PostgreSQL vérifie EXECUTE à la création du trigger ; les triggers existants
-- continuent donc à fonctionner après retrait de l'exposition RPC.
revoke all on function public.doctrine_candidate_cv_complete_module6() from public, anon, authenticated;
revoke all on function public.doctrine_candidate_cv_set_identity() from public, anon, authenticated;
revoke all on function public.doctrine_retex_complete_module7() from public, anon, authenticated;

-- Fixe également le search_path des trois fonctions de trigger ordinaires signalées
-- par l'advisor. Les références aux schémas auth/public sont déjà qualifiées.
alter function public.reject_professional_email() set search_path = '';
alter function public.generate_candidate_code_guide() set search_path = '';
alter function public.doctrine_content_touch() set search_path = '';

-- Empêche l'énumération des rôles d'autres utilisateurs via la RPC has_role.
-- La politique RLS user_roles l'appelle avec auth.uid() : ce cas reste inchangé.
-- Un administrateur authentifié conserve la possibilité de vérifier les autres comptes.
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
    select auth.uid() is not null
       and (_user_id = auth.uid() or public.doctrine_is_admin())
       and exists (
           select 1
           from public.user_roles
           where user_id = _user_id
             and role = _role
       );
$function$;
revoke all on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated;

-- Exception volontaire : get_public_global_campaign_top3() est une fonction publique
-- qui ne renvoie que le classement anonymisé. Son accès anon est conservé.
