# Diagnostic qualitatif ODS — préparation des secrets

Cette fonction est isolée du moteur BM4. Elle n'est pas déployée par ce dossier de préparation.

## Secrets requis dans l'environnement Supabase Edge Functions

| Secret | Obligatoire | Usage |
|---|---|---|
| `GOOGLE_API_KEY` ou `GEMINI_API_KEY` | Oui, un des deux | Authentification à l'API Gemini |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Oui | Compte de service Google utilisé pour lire les PDF de référence dans Google Drive |
| `SUPABASE_URL` | Fourni par Supabase | URL du projet |
| `SUPABASE_SERVICE_ROLE_KEY` | Fourni par Supabase | Lecture/écriture serveur après contrôle du JWT utilisateur |

## Paramètres facultatifs

- `GEMINI_MODEL` : modèle principal ; valeur par défaut dans le code : `gemini-3.8-flash`.
- `GEMINI_FALLBACK_MODEL` : modèle de repli ; valeur par défaut : `gemini-3.1-flash-lite`.

## Préparation du compte Google

1. Activer l'API Google Drive pour le projet Google Cloud du compte de service.
2. Partager en lecture seule avec l'adresse e-mail du compte de service les dossiers/fichiers de références ODS nécessaires :
   - CV : `06 - Rapport jury`.
   - Note de synthèse et question associée : `02 - Prépa épreuve écrites`.
3. Stocker le JSON complet du compte de service dans `GOOGLE_SERVICE_ACCOUNT_JSON`. Ne jamais le placer dans le dépôt Git, dans le code client ou dans un fichier public.
4. Créer une clé Gemini dédiée à DOCTRINE et la stocker dans `GOOGLE_API_KEY` ou `GEMINI_API_KEY`. Ne jamais la placer dans le frontend.

## Contrôles avant tout déploiement

- Vérifier que les secrets sont présents sans afficher leurs valeurs dans les journaux.
- Vérifier que le compte de service ne possède que les droits Drive nécessaires à la lecture des références.
- Vérifier que les références PDF attendues existent dans les dossiers ODS et que leurs titres correspondent aux filtres du code.
- Vérifier que `supabase/config.toml` conserve `[functions.diagnose-ods-submission]` avec `verify_jwt = true`.
- Vérifier que le bucket `anc-submissions` reste privé et que les RLS sont activés.
- Ne pas réutiliser de documents candidats réels pour les contrôles de préparation.

## Commande de déploiement — à exécuter uniquement après autorisation

Depuis la racine du dépôt, après configuration des secrets et validation de la migration :

```powershell
supabase functions deploy diagnose-ods-submission --project-ref beodiemzrunqjkvylffn
```

La migration SQL associée est :
`supabase/patches/2026-12-08-ods-versioned-qualitative-evaluations.sql`

Attention : ce script est placé dans `supabase/patches/`, pas dans `supabase/migrations/`. Il ne sera donc pas appliqué automatiquement par `supabase db push`. Après autorisation, son contenu devra être appliqué explicitement via le SQL Editor Supabase ou par une procédure de migration validée.

## Ordre de mise en service

1. Configurer les deux secrets Google requis dans l'environnement Edge Functions.
2. Vérifier les droits Drive en lecture seule sur les ressources ODS.
3. Faire valider puis appliquer le patch SQL ; vérifier que RLS reste activé sur les deux tables concernées.
4. Déployer la fonction Edge avec `verify_jwt = true`.
5. Fusionner la PR uniquement après le test réel de bout en bout autorisé ; la fusion déclenchera la publication du frontend.

## Retour arrière prudent

- **Avant migration SQL :** fermer ou abandonner la PR suffit ; aucune donnée de production n'a été modifiée.
- **Après activation du frontend :** revenir au déploiement Pages précédent pour retirer l'interface ODS.
- **Si la fonction Edge a été déployée :** la désactiver ou revenir à sa version précédente depuis l'environnement Supabase.
- **Si le patch SQL a été appliqué :** conserver les colonnes, diagnostics et versions déjà enregistrés. Ne pas supprimer automatiquement les données ODS ni retirer les protections de stockage. Toute suppression des objets SQL devra faire l'objet d'un script de retour arrière séparé, après vérification qu'aucune donnée ODS n'est à préserver.
- Le retour arrière ODS ne doit pas modifier les tables, barèmes ou fonctions BM4.

**Aucune commande de migration, de configuration de secret ou de déploiement n'a été exécutée dans le cadre de cet audit.**
