import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [migration, multiContest, guideDashboard, html, serviceWorker, correctionFunction, viewerScript, guideDashboardCss, odsProxy, appMain, styles] = await Promise.all([
    readFile(new URL('../supabase/patches/2026-12-08-ods-versioned-qualitative-evaluations.sql', import.meta.url), 'utf8'),
    readFile(new URL('../app/multi-contest.js', import.meta.url), 'utf8'),
    readFile(new URL('../app/guide-dashboard.js', import.meta.url), 'utf8'),
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
    readFile(new URL('../sw.js', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/functions/correct-fiche-ai/index.ts', import.meta.url), 'utf8'),
    readFile(new URL('../viewer/viewer.js', import.meta.url), 'utf8'),
    readFile(new URL('../app/guide-dashboard.css', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/functions/ods-document-proxy/index.ts', import.meta.url), 'utf8'),
    readFile(new URL('../app/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../app/styles.css', import.meta.url), 'utf8')
]);

test('le patch ODS est additif, réutilise doctrine_submissions et conserve RLS', () => {
    assert.match(migration, /alter table public\.doctrine_submissions[\s\S]*add column if not exists version_number/i);
    assert.match(migration, /add column if not exists ai_diagnostic jsonb/i);
    assert.match(migration, /add column if not exists og_review jsonb/i);
    assert.match(migration, /create unique index if not exists doctrine_submissions_ods_version_unique/i);
    assert.match(migration, /and c\.relrowsecurity/i);
    assert.doesNotMatch(migration, /disable row level security/i);
    assert.doesNotMatch(migration, /create table/i);
});

test('les numéros de version sont attribués côté serveur et les versions antérieures sont immuables', () => {
    assert.match(migration, /pg_advisory_xact_lock/i);
    assert.match(migration, /coalesce\(max\(s\.version_number\), 0\) \+ 1/i);
    assert.match(migration, /new\.version_number := next_version/i);
    assert.match(migration, /Un dépôt ODS versionné est immuable/i);
    assert.match(migration, /Cette version ODS est déjà validée et ne peut plus être modifiée/i);
    assert.match(migration, /type_document in \('cv', 'synthese', 'question_associee'\)/i);
});

test('le référentiel ODS ne reçoit aucune note IA et distingue les états qualitatifs', () => {
    assert.match(migration, /Le référentiel ODS ne comporte aucune note IA/i);
    assert.match(migration, /'a_evaluer', 'diagnostic_ia_termine', 'a_revoir_og', 'valide_og'/);
    assert.match(migration, /new\.ai_diagnostic := null/i);
    assert.match(migration, /new\.og_review := null/i);
});

test('le dépôt du CV ODS utilise le dépôt versionné commun sans changer le CV BM4', () => {
    assert.ok(html.includes('<option value="cv">CV</option>'));
    assert.match(multiContest, /type_document: type/);
    assert.match(multiContest, /concours: 'ODS'/);
    assert.match(multiContest, /version_number/);
});

test('le module 5 ODS ne présente pas l’historique des travaux au candidat', () => {
    assert.match(multiContest, /var module5OdsForm = form\.closest\('\[data-ods-module="5"\]'\)/);
    assert.match(multiContest, /if \(module5OdsForm\) \{[\s\S]*obsoleteHistory\.remove\(\)[\s\S]*return;/);
});

test('les notes de synthèse et questions associées affichent l’historique des versions ODS', () => {
    assert.match(multiContest, /function refreshOdsSubmissionHistory\(form\)/);
    assert.match(multiContest, /type_document=in\.\(cv,synthese,question_associee\)/);
    assert.match(multiContest, /version V' \+ saved\.version_number/);
    assert.match(multiContest, /Historique de mes travaux ODS/);
    assert.match(multiContest, /if \(isOds\) refreshOdsSubmissionHistory\(form\)/);
});

test('l’Officier Guide consulte les versions ODS et valide chaque version séparément', () => {
    assert.match(guideDashboard, /async function renderOdsWorkHistory\(target, candidateId\)/);
    assert.match(guideDashboard, /Travaux ODS et historique des versions/);
    assert.match(guideDashboard, /evaluation_status: validated \? 'valide_og' : 'a_revoir_og'/);
    assert.match(guideDashboard, /var alreadyValidated = record\.evaluation_status === 'valide_og'/);
    assert.match(guideDashboard, /validate\.disabled = alreadyValidated/);
    assert.match(guideDashboard, /og_review: \{ observation: reviewInput\.value\.trim\(\) \}/);
    assert.match(guideDashboard, /record\.ai_diagnostic/);
    assert.match(guideDashboard, /doctrine_submissions\?select=id,type_document,version_number/);
});

test('les dépôts ODS s’ouvrent dans la visionneuse intégrée et le bucket privé est autorisé', () => {
    assert.match(guideDashboard, /window\.DoctrineViewer\.openSignedDocument\(/);
    assert.match(guideDashboard, /application\/pdf/);
    const odsOpenHandler = guideDashboard.match(/var openDocument = [\s\S]*?documentActions\.append\(openDocument\);/)?.[0] || '';
    assert.ok(odsOpenHandler);
    assert.doesNotMatch(odsOpenHandler, /target = '_blank'/);
    assert.match(viewerScript, /guide-document-proposals\|anc-submissions/);
    assert.match(viewerScript, /urlDocument\.searchParams\.has\('token'\)/);
    assert.ok(viewerScript.includes("(?:storage\\/v1\\/)?object"));
    assert.match(viewerScript, /montrer\(resultat\.type, urlObjet, null\)/);
    assert.match(viewerScript, /Le téléchargement par fetch peut être bloqué par CORS sur Storage/);
    assert.match(viewerScript, /frame\.src = urlDocument\.href/);
    assert.match(viewerScript, /lien\.target = '_blank'/);
    assert.match(viewerScript, /return \{ fallback: true \}/);
});

test('la fiche Officier Guide affiche le diagnostic qualitatif ODS sans grille BM4', () => {
    assert.match(guideDashboard, /if \(isOdsCandidate\) \{[\s\S]*renderOdsEvaluationOverview\(String\(identity\.id \|\| ''\), odsWorkHistorySection, odsWorkHistoryContent\)[\s\S]*\} else \{[\s\S]*renderAiCorrection\(candidate\)/);
    assert.match(guideDashboard, /PARCOURS DE PRÉPARATION · ODS/);
    assert.match(guideDashboard, /Référentiel de diagnostic qualitatif ODS/);
    assert.match(guideDashboard, /CV ODS/);
    assert.match(guideDashboard, /Note de synthèse/);
    assert.match(guideDashboard, /Question associée/);
    assert.match(guideDashboard, /Lancer le diagnostic IA — /);
    assert.match(guideDashboard, /diagnose-ods-submission/);
    assert.match(guideDashboard, /type_document=eq\./);
    assert.match(guideDashboard, /aucune note, aucun classement et aucune décision automatique/i);
    assert.match(guideDashboard, /fiche de proposition 70 %, fiche support oral 30 %/);
});
test('le bouton de réécriture du CV ODS reste visible avant audit et s’active après un diagnostic lisible', () => {
    assert.ok(guideDashboard.includes('Corriger et télécharger la proposition de CV ODS (PDF)'));
    assert.ok(guideDashboard.includes('var canRewriteCv = !!(record.ai_diagnostic && record.ai_diagnostic.readable)'));
    assert.ok(guideDashboard.includes("downloadOdsProposal.disabled = !canRewriteCv || record.evaluation_status === 'valide_og'"));
    assert.ok(guideDashboard.includes('odsWorkHistorySection.open = true'));
    assert.ok(guideDashboard.includes("task: 'cv_rewrite', audit: record.ai_diagnostic"));
});

test('le diagnostic ODS reste intégralement lisible avec un fond gris et une écriture noire', () => {
    assert.match(guideDashboard, /renderOdsDiagnostic\(record\.ai_diagnostic\)/);
    assert.match(guideDashboard, /DIAGNOSTIC QUALITATIF · ODS/);
    assert.match(guideDashboard, /Appréciation générale/);
    assert.match(guideDashboardCss, /\.og-ods-diagnostic-report/);
    assert.match(guideDashboardCss, /\.og-ods-report-columns/);
    assert.match(guideDashboard, /Vérification du dossier source impossible/);
    assert.match(guideDashboard, /Articulation thèse \/ antithèse/);
    assert.match(guideDashboard, /Idées directrices/);
    assert.match(guideDashboard, /Idées secondaires/);
    assert.match(guideDashboard, /Esprit critique/);
    assert.match(guideDashboard, /Analyse des six piliers du parcours/);
    assert.match(guideDashboard, /Niveau de preuve/);
    assert.match(guideDashboard, /Cohérence et progression du parcours/);
    assert.match(guideDashboard, /Questions à poser au candidat/);
    assert.match(guideDashboard, /Proposition de CV restructuré/);
    assert.match(guideDashboard, /Copier la proposition de CV/);
    assert.match(guideDashboard, /Vérification du sujet et des sources à compléter/);
    assert.match(guideDashboard, /Hiérarchie et exploitation des pièces/);
    assert.match(guideDashboardCss, /\.og-ods-report-source-warning/);
    assert.match(guideDashboardCss, /\.og-ods-report-ideas/);
    assert.match(guideDashboardCss, /\.og-ods-work-version[\s\S]*background:#e5e7eb; color:#000/);
});

test('les changements d’interface sont cache-bustés et le cache PWA est renouvelé', () => { // ODS corrections QO
    assert.match(html, /multi-contest\.js\?v=20261211-ODS-ORDER-1/);
    assert.match(html, /guide-dashboard\.js\?v=20261213-ODS-CV-PREVIEW-EDIT-1/);
    assert.match(html, /guide-dashboard\.css\?v=20261208-ODS-DASHBOARD-INDICATORS-1/);
    assert.match(serviceWorker, /bm4-shell-v245/);
    assert.match(serviceWorker, /cv-ai-report-pdf\.mjs\?v=20261213-ODS-CV-PREVIEW-EDIT-1/);
    assert.match(html, /ods-exercise-folders\.js\?v=20261211-ODS-ACCORDIONS-STYLE-2/);
    assert.match(styles, /#modal-module3 \.ods-exercise-folders-accordion > summary/);
    assert.match(styles, /#modal-module3 \.ods-exercise-folders-accordion > summary::after/);
    assert.match(styles, /#modal-module3 \.ods-question-open-folders-accordion > summary/);
});

test('le menu OG Cours et Corrections reste masqué dans la navigation principale', () => {
    assert.match(appMain, /function initializeOGModule\(\)[\s\S]*?const ogButton = document\.getElementById\('btn-mod-og'\);[\s\S]*?if \(ogButton\) ogButton\.hidden = true;/);
    assert.equal(appMain.includes('/rest/v1/rpc/get_current_user_specialty'), false);
});

test('le contrôle ODS CV conserve son référentiel jury dédié ; aucune règle ODS ne remplace le barème BM4', () => {
    assert.match(correctionFunction, /const ODS_CV_REVIEW_PROMPT = \[/);
    assert.match(correctionFunction, /CROISEMENT OBLIGATOIRE AVEC LES RAPPORTS ODS/);
    assert.match(guideDashboard, /proposition\.grade \* 0\.7 \+ oral\.grade \* 0\.3/);
    assert.match(guideDashboard, /fiche de proposition 70 %, fiche support oral 30 %/);
});

test('la visionneuse ODS passe par un proxy serveur avec contrôle OG et affectation', () => {
    assert.ok(guideDashboard.includes('openOdsSubmission('));
    assert.ok(guideDashboard.includes('record.id'));
    assert.ok(!guideDashboard.includes('/storage/v1/object/sign/anc-submissions/'));
    assert.ok(viewerScript.includes('/functions/v1/ods-document-proxy?submission_id='));
    assert.ok(odsProxy.includes('auth.getUser(bearer)'));
    assert.ok(odsProxy.includes('profile.speciality!=="OG"'));
    assert.ok(odsProxy.includes('guide_candidates'));
    assert.ok(odsProxy.includes('anc-submissions'));
    assert.ok(odsProxy.includes('Content-Disposition'));
});


test('les cartes des travaux ODS reprennent le thème ANC et distinguent visuellement les états', () => {
    assert.match(guideDashboard, /item\.dataset\.status = record\.evaluation_status/);
    assert.match(guideDashboard, /og-ods-work-version-meta/);
    assert.match(guideDashboardCss, /\.og-candidate-profile-ods-works \.og-ods-work-version/);
    assert.match(guideDashboardCss, /linear-gradient\(145deg,#1c2922 0%,#111b16 72%\)/);
    assert.match(guideDashboardCss, /data-status="valide_og"/);
    assert.match(guideDashboardCss, /#d8b85b/);
    assert.match(guideDashboardCss, /#c76b65/);
});


test('les dix dossiers PDF ODS sont dans un accordéon replié par défaut et séparés des dossiers BM4', async () => {
    const folders = await readFile(new URL('../app/ods-exercise-folders.js', import.meta.url), 'utf8');
    assert.match(folders, /createElement\('details'\)/);
    assert.match(folders, /accordion\.className = 'ods-exercise-folders-accordion'/);
    assert.match(folders, /accordion\.open = false/);
    assert.match(folders, /createElement\('summary'\)/);
    assert.match(folders, /Dossier pour exercice de synthèse/);
    assert.match(folders, /source_kind=eq.file/);
    assert.match(folders, /drive_folder_id,source_kind,is_published/);
    assert.match(folders, /row.source_kind === 'file'/);
    assert.match(folders, /accordion\.appendChild\(list\)/);
    assert.match(folders, /ods-question-open-folders-accordion/);
    assert.match(folders, /Dossier pour exercice Questions ouvertes/);
    assert.match(folders, /questionAccordion\.open = false/);
    assert.match(folders, /openDrive\(url, folder\.label, '3'\)/);
    assert.ok(folders.includes('1pSltMHPx2X8dtVqiEhEq-Hc0ESp7Gtks'));
    assert.ok(folders.includes('1LFDdpKE9ei3TYrto-iBavRy67NdLMoCx'));
    assert.ok(folders.includes('17S1RBFZRGPcDHIhq4HNjqYHNb4rzHxIC'));
    assert.ok(folders.includes('1CIrp2NbTfnlaFOeCsBPBayMwjI7G6Rsl'));
    assert.ok(folders.includes('1V42ZCQu3fkR2ta4T6mF1f1vGpJbazEHR'));
    assert.ok(folders.includes('1hEvIKFoCUKd_zMEuc4_5cHimon8MhNL8'));
    assert.ok(folders.includes('1rTpja6AESgFBt65HgB0OGvLeK5ShtWUp'));
    assert.ok(folders.includes('1kTAigAzUtp95uUlVlPsxJwx27f7DkkxC'));
    assert.ok(folders.includes('1DlpgQcoaYpmjVLpeUlx1wjLkh9jJwMl_'));
    assert.ok(folders.includes('1cmclIWyLEDmVfByGClqjZO4wiXLetFQs'));
    assert.match(html, /ods-exercise-folders\.js\?v=20261211-ODS-ACCORDIONS-STYLE-2/);
    assert.match(html, /styles\.css\?v=20261212-CANDIDATE-M2-ACCORDION-1/);
    assert.match(serviceWorker, /bm4-shell-v245/);
    assert.match(serviceWorker, /ods-exercise-folders\.js\?v=20261211-ODS-ACCORDIONS-STYLE-2/);
    assert.match(serviceWorker, /styles\.css\?v=20261212-CANDIDATE-M2-ACCORDION-1/);
    assert.match(html, /ods-exercise-folders\.js\?v=20261211-ODS-ACCORDIONS-STYLE-2/);
    assert.match(serviceWorker, /bm4-shell-v245/);
});
