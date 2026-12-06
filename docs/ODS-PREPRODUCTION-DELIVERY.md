# Dossier de livraison — diagnostic qualitatif ODS

## Périmètre

Cette livraison concerne exclusivement les trois travaux ODS versionnés :
- CV ODS ;
- note de synthèse ;
- question associée.

Le diagnostic IA est qualitatif, sans note numérique, classement ni décision automatique. La décision finale reste réservée à l’Officier Guide habilité et affecté au candidat. Le moteur BM4, ses barèmes, sa pondération et ses fonctions ne sont pas modifiés.

## État de préparation

- Branche : `feature/ods-versioned-qualitative-evaluations`.
- Pull request : [#145](https://github.com/domino2801-cmyk/DOCTRINE/pull/145).
- Migration : `supabase/patches/2026-12-08-ods-versioned-qualitative-evaluations.sql`.
- Fonction : `supabase/functions/diagnose-ods-submission/index.ts`.
- Extraction DOCX : `supabase/functions/diagnose-ods-submission/docx-text.ts`.
- RLS : le patch vérifie le maintien du RLS sur `public.doctrine_submissions` et `storage.objects`; il ne désactive pas RLS.
- Compatibilité : les anciennes soumissions ODS PDF, DOC et DOCX restent consultables ; les nouveaux dépôts IA sont limités au PDF/DOCX.
- Versionnement historique : les versions nulles sont reprises ; un contrôle préalable signale les collisions de numéros avant la création de l’index unique.

## Sécurité DOCX

Avant décompression, le helper vérifie l’enveloppe ZIP, la présence du répertoire central, le nombre d’entrées, les tailles annoncées, les chemins internes et la présence de `word/document.xml`. Limites actuelles : archive 10 Mo, 256 entrées, 25 Mo décompressés au total, XML principal 20 Mo et texte extrait 1,5 million de caractères. L’extraction ne lit que `word/document.xml`. La mise en page visuelle d’un DOCX n’est pas évaluée.

## Références et prompts

- Les rapports de jury ODS du dossier « 06 - Rapport jury » sont utilisés exclusivement pour le CV ODS.
- La note de synthèse et la question associée utilisent leur méthodologie dédiée du dossier « 02 - Prépa épreuve écrites ».
- Les écrits sont rattachés à leur dossier source PDF et à l’énoncé exact. En leur absence, le diagnostic doit signaler les limites de vérification factuelle.
- La consigne fournie est traitée comme donnée, et non comme instruction système.

## CI automatisée

Le dernier cycle complet de validation doit être consulté sur la PR #145 avant toute autorisation de mise en service. Les suites attendues couvrent le typage Deno, le versionnement ODS, l’extraction DOCX, les diagnostics qualitatifs, les scripts de dépôt et les régressions Guide/Module 8/notifications/Module 2.

Une CI verte ne vaut pas test réel de bout en bout : aucun appel Gemini réel, dépôt de candidat réel ou enregistrement réel Supabase n’est revendiqué dans ce dossier.

## Prérequis avant mise en production

1. Validation de la PR et du présent dossier.
2. Vérification des secrets Edge Functions sans afficher leur valeur :
   - `GOOGLE_API_KEY` ou `GEMINI_API_KEY` ;
   - `GOOGLE_SERVICE_ACCOUNT_JSON`.
3. Vérification du partage Google Drive en lecture seule des références ODS attendues.
4. Sauvegarde vérifiée et fenêtre d’intervention validée.
5. Validation explicite de l’application du patch SQL.
6. Validation explicite du déploiement de la fonction et de la publication du frontend.

## Ordre de mise en service — après autorisation seulement

1. Dans le SQL Editor Supabase du projet cible, exécuter le contenu du patch SQL après vérification de la sauvegarde et des prérequis. Le fichier est dans `supabase/patches/` et n’est pas appliqué automatiquement par `supabase db push`.
2. Vérifier les colonnes, l’index unique, le trigger et les politiques de stockage ; confirmer que RLS est toujours activé.
3. Configurer les secrets Edge Functions requis dans le gestionnaire de secrets Supabase.
4. Déployer depuis la racine du dépôt :
   ```powershell
   supabase functions deploy diagnose-ods-submission --project-ref beodiemzrunqjkvylffn
   ```
5. Vérifier que `supabase/config.toml` conserve `verify_jwt = true` pour cette fonction.
6. Fusionner la PR uniquement après validation formelle ; la fusion déclenche le workflow de publication Pages.

Aucune de ces opérations n’est exécutée par la présente préparation.

## Retour arrière

- Avant migration : fermer la PR ou revenir au commit stable ; aucune donnée de production n’a été modifiée.
- Après publication frontend : restaurer le déploiement Pages précédent.
- Après déploiement Edge : redéployer la version précédente de la fonction ou la désactiver selon la procédure Supabase validée.
- Après migration SQL : ne pas supprimer automatiquement les colonnes, diagnostics, versions ou objets de stockage. Préserver les données ODS et établir un script de retour arrière distinct après analyse de leur utilisation.
- Ne jamais désactiver RLS et ne jamais modifier les tables, barèmes ou fonctions BM4 dans le cadre du retour arrière ODS.

## Limites et décision

La préparation automatisée et la revue de code ne remplacent pas une validation métier et une autorisation de changement. Aucun test réel n’est inclus. La migration SQL, les secrets, le déploiement Edge, la fusion et la publication restent en attente d’autorisation explicite.
