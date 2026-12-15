import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, script, css, seed, viewerScript, viewerCss, appScript, cohortDashboardScript, authScript, adminRoleSql, guideModuleSql, cvDownloadMigration, odsCoursePatch, serviceWorker, correctionFunction, cvReportPdf] = await Promise.all([
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
    readFile(new URL('../app/guide-dashboard.js', import.meta.url), 'utf8'),
    readFile(new URL('../app/guide-dashboard.css', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/patches/2026-11-22-guide-course-catalog-seed.sql', import.meta.url), 'utf8'),
    readFile(new URL('../viewer/viewer.js', import.meta.url), 'utf8'),
    readFile(new URL('../viewer/viewer.css', import.meta.url), 'utf8'),
    readFile(new URL('../app/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../admin/cohort-dashboard.js', import.meta.url), 'utf8'),
    readFile(new URL('../auth/auth.js', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/admin-role-qcm-major-compatibility.sql', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/guide_module8.sql', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/patches/2026-11-28-track-og-cv-downloads.sql', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/patches/2026-12-05-guide-course-catalog-add-ods.sql', import.meta.url), 'utf8'),
    readFile(new URL('../sw.js', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/functions/correct-fiche-ai/index.ts', import.meta.url), 'utf8'),
    readFile(new URL('../app/cv-ai-report-pdf.mjs', import.meta.url), 'utf8')
]);

test('l’espace Officier Guide est chargé séparément des modules existants', () => {
    assert.match(html, /app\/guide-dashboard\.css/);
    assert.match(html, /app\/guide-dashboard\.js/);
    assert.match(script, /guideDashboardNav/);
    assert.match(script, /applyGuideModuleVisibility\(\)/);
    assert.match(script, /currentGuideStatus\(\)\.then\(function \(isGuide\)/);
    assert.match(script, /if \(!claims \|\| !claims\.sub\) return null/);
    assert.match(script, /if \(isGuide === null\) return/);
    assert.match(script, /Une session absente ou encore en cours de restauration ne doit jamais/);
    assert.ok(script.includes('&select=speciality'));
    assert.match(script, /style\.setProperty\('display', 'none', 'important'\)/);
    assert.match(script, /getElementById\('btn-mod' \+ id\)/);
    assert.match(script, /module-nav-button\[onclick\]/);
    assert.match(script, /var ids = \['1', '2', '3', '4', '5', '6', '7'\]/);
    assert.match(script, /module8Item\.hidden = true/);
    assert.match(script, /module8Button\.tabIndex = -1/);
    assert.match(script, /item\.hidden = true/);
    assert.match(script, /var isOG = allowed === true/);
    assert.match(script, /item\.hidden = !isOG/);
    assert.match(script, /if \(isOG && \(!root \|\| root\.hidden\)\)/);
    assert.match(script, /launchButton\.click\(\)/);
    assert.match(html, /guide-dashboard\.js\?v=20261213-ODS-CV-PREVIEW-EDIT-1/);
    assert.ok(script.includes('item.hidden = true;'));
    assert.ok(script.includes('if (root && !root.hidden) close()'));
    assert.match(script, /var hidden = !!isGuide \|\| \(!isGuide && match\[1\] === '8'\)/);
    assert.match(script, /navigateModule.*module\(\[1-8\]\)/);
    assert.match(script, /og-guide-entry-only/);
    assert.match(script, /moduleNav\.hidden = !!isGuide/);
    assert.match(script, /insertBefore\(item, section\)/);
    assert.match(css, /\.og-guide-entry-card \{[\s\S]*?width:100%/);
    assert.match(css, /\.og-guide-entry-button \{[\s\S]*?text-align:center/);
    assert.match(script, /var button = node\('button', 'og-guide-entry-button'\);[\s\S]*buttonBanner\.src = 'espace-officier-guide\.jpg\?v=20261128-5';[\s\S]*button\.append\(buttonBanner\)/);
    assert.match(css, /\.og-guide-entry-banner \{[\s\S]*object-fit:fill/);
    assert.match(css, /\.og-guide-entry-button \{[^}]*height:96px; min-height:96px/);
    assert.match(css, /\.og-guide-entry-button \{ height:56px; min-height:56px/);
    assert.match(css, /\.main-wrapper > nav\[hidden\] \{ display:none !important; \}/);
    assert.match(script, /setGuideModulesHidden\(false\)/);
    assert.match(html, /id="corpusPreface"/);
    assert.match(script, /function renderGuideCorpus\(\)/);
    assert.match(script, /Encadrer un candidat à un concours/);
    assert.match(script, /Structurer la durée/);
    assert.match(script, /Affûter la méthode/);
    assert.match(script, /Forger la posture/);
    assert.match(script, /Officier guide BM2 et BM4/);
    assert.match(script, /if \(isGuide\) renderGuideCorpus\(\)/);
    assert.match(script, /RATTACHER UN CANDIDAT/);
    assert.match(script, /openAssignCandidateDialog/);
    assert.match(script, /RETOUR D’EXPÉRIENCE OFFICIER GUIDE/);
    assert.match(script, /SIGNALEMENT OFFICIER GUIDE/);
    assert.match(script, /openGuideFeedback\(definition\.kind\)/);
    assert.doesNotMatch(script, /openModule7Form|window\.openModal\('module7'\)/);
    assert.match(script, /rpc\/assign_guide_candidate_by_code/);
    assert.match(script, /p_code: code/);
    assert.match(script, /Code candidat de 8 caractères/);
    assert.match(css, /\.og-dashboard-metric-action/);
    assert.match(css, /\.og-dashboard-assign-dialog/);
    assert.match(script, /id = 'guideDashboard'/);
    assert.match(script, /SUIVI QCM-MAJOR/);
    assert.match(script, /Suivi individuel par candidat de ma cohorte/);
    assert.match(script, /dataset\.guideAction = 'qcm-major-tracking'/);
    assert.match(script, /function openGuideQcmTracking\(\)/);
    assert.ok(script.includes('function qcmThemeSummary(results)'));
    assert.ok(script.includes('function renderQcmCandidateDetail(target, candidate)'));
    assert.ok(script.includes('function openGuideQcmTracking()'));
    assert.ok(script.includes('result.theme'));
    assert.ok(script.includes('og-qcm-bar-track'));
    assert.ok(script.includes('Historique complet des résultats enregistrés'));
    assert.ok(script.includes("for (var number = 1; number <= 6; number += 1)"));
    assert.ok(script.includes("groups.all = { number: 7, theme: 'ALL', scores: [], count: 0 }"));
    assert.match(script, /if \(\/\^all\$\/i\.test\(label\)\)/);
    assert.ok(script.includes("groups.all.scores.push(score)"));
    assert.match(script, /label\.match\(\/\^\\s\*\(\?:\(\?:th\[eè\]me\|theme\|module\)\\s\*\)\?\(\[1-6\]\)\\b\/i\)/);
    assert.match(script, /return left\.number - right\.number/);
    assert.match(script, /result\.theme_number \|\| result\.module_number/);
    assert.ok(script.includes("Aucune note"));
    assert.ok(script.includes("historyContent.hidden = true"));
    assert.ok(script.includes("historyToggle.setAttribute('aria-expanded', 'false')"));
    assert.ok(script.includes("historyContent.hidden = expanded"));
    assert.ok(css.includes('.og-qcm-history-toggle.is-expanded'));
    assert.ok(css.includes('.og-qcm-theme-chart'));
    assert.ok(css.includes('.og-qcm-candidate-button'));
    assert.doesNotMatch(script, /guide_action|og-dashboard-ai-frame/);
});

test('le suivi QCM-MAJOR administrateur sépare les candidats par année de session', () => {
    assert.ok(script.includes("adminArchiveQcmYears"));
    assert.ok(script.includes("adminArchiveQcmGroups"));
    assert.ok(script.includes("year >= 2000 && year < 2027"));
    assert.ok(script.includes("appendAdminQcmYearGroup('CANDIDATS ' + group.year"));
    assert.ok(script.includes("adminUnassignedYearQcmCandidates"));
    assert.ok(script.includes("ANNÉE DE SESSION À RENSEIGNER"));
    assert.ok(script.includes("activateAdminQcmGroup(items, index)"));
});
test('la navigation CANDIDATS ouvre la fiche du premier compte et permet de parcourir la liste avec les flèches', () => {
    assert.ok(script.includes('function openGuideCandidates()'));
    assert.ok(script.includes("'CANDIDATS DE LA COHORTE — ' + regularCandidates.length + ' candidat(s)'"));
    assert.ok(script.includes("title: 'CANDIDATS BM4'"));
    assert.ok(script.includes("title: 'CANDIDATS ODS'"));
    assert.ok(script.includes("title: 'CANDIDATS EMIA'"));
    assert.ok(script.includes('function appendAdminContestGroups(container, candidateList, onSelect)'));
    assert.ok(script.includes("'og-candidate-stepper og-admin-year-stepper'"));
    assert.ok(script.includes("'Candidat précédent — ' + year"));
    assert.ok(script.includes("'Candidat suivant — ' + year"));
    assert.ok(script.includes('archiveYears'));
    assert.ok(script.includes('archiveGroups.forEach'));
    assert.ok(script.includes("'Candidat', 'Promotion ' + archiveGroup.year, archiveGroup.candidates, detail"));
    assert.ok(script.includes('ANNÉE DE SESSION À RENSEIGNER — '));
    assert.ok(script.includes('activeCandidates = unassignedYearCandidates'));
    assert.ok(script.includes('OFFICIERS GUIDES — '));
    assert.ok(script.includes('function renderCandidateProfileDetail(target, candidate)'));
    assert.ok(script.includes('function candidateContestCode(identity)'));
    assert.ok(script.includes('function candidateContestLabel(identity)'));
    assert.ok(script.includes('function groupCandidatesByContest(candidateList)'));
    assert.ok(script.includes("'Concours : ' + candidateContestLabel(identity)"));
    assert.ok(script.includes('candidateSessionYearLabel(identity)'));
    assert.ok(script.includes('var guideContestGroups = dashboardMode === \'admin\' ? [] : groupCandidatesByContest(regularCandidates)'));
    assert.ok(script.includes('groupCandidatesByContest(cohort.candidates)'));
    assert.ok(script.includes("'CONCOURS ' + contestGroup.contest"));
    assert.ok(script.includes('activeCandidates = contestGroup.candidates'));
    assert.ok(script.includes('og-candidate-stepper'));
    assert.ok(script.includes('Candidat précédent'));
    assert.ok(script.includes('Candidat suivant'));
    assert.ok(script.includes('showCandidate(selectedIndex - 1)'));
    assert.ok(script.includes('showCandidate(selectedIndex + 1)'));
    assert.ok(script.includes('renderCandidateProfileDetail(detail, candidate)'));
    assert.ok(script.includes("'Candidat ' + (selectedIndex + 1) + ' / '"));
    assert.ok(script.includes("var ogGroup = node('details', 'og-dashboard-candidate-group og-dashboard-admin-og-group')"));
    assert.ok(script.includes('identity.specialty'));
    assert.ok(script.includes('identity.email'));
    assert.ok(script.includes('FICHE CANDIDAT'));
    assert.ok(script.includes('og-candidate-profile-hero'));
    assert.ok(script.includes('og-candidate-profile-progress-card'));
    assert.ok(script.includes('og-candidate-profile-module-track'));
    assert.ok(script.includes('Suivi d’admission'));
    assert.ok(script.includes('Suivi CV'));
    assert.ok(script.includes('renderAiCorrection(candidate)'));
    assert.ok(script.includes('SUIVI QCM-MAJOR'));
    assert.ok(script.includes('Historique complet des résultats enregistrés'));
    assert.ok(script.includes('historyContent.hidden = true'));
    assert.ok(script.includes('og-dashboard-qcm-tracking'));
    assert.ok(script.includes('Progression des modules 1 à 7'));
    assert.ok(script.includes('Correction assistée par IA'));
    assert.match(css, /\.og-dashboard-cohort-contest-summary/);
    assert.match(css, /\.og-dashboard-cohort-contest \.og-qcm-candidate-list/);
});
test('la fiche de chaque candidat administrateur permet de modifier sa spécialité', () => {
    assert.match(script, /var specialtyButton = node\('button', 'admin-edit-btn', 'Spécialité'\)/);
    assert.match(script, /specialtyButton\.title = 'Modifier la spécialité du candidat'/);
    assert.match(script, /specialties = \['INF', 'BLD', 'ART', 'GEN', 'AER', 'EMP', 'SIC', 'CYB', 'RENS', 'ADM', 'GRH', 'PBF', 'MVT', 'MAI', 'COM', 'RHL', 'EPS', 'SAN', 'FSP', 'EMIA', 'OG'\]/);
    assert.match(script, /api\('rpc\/update_candidate_specialty'/);
    assert.match(script, /body: \{ p_user_id: identity\.id, p_new_specialty: newSpecialty \}/);
    assert.match(script, /identity\.specialty = newSpecialty/);
});

test('les actions administrateur sont regroupées en deux rangées cohérentes et responsive', () => {
    assert.match(script, /og-candidate-admin-actions-heading/);
    assert.match(script, /og-candidate-admin-actions-primary/);
    assert.match(script, /og-candidate-admin-actions-secondary/);
    assert.match(css, /\.og-candidate-profile-identity > \.og-candidate-admin-actions[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
    assert.match(css, /\.og-candidate-admin-actions > button[\s\S]*?min-height:44px/);
    assert.match(css, /@media \(max-width:380px\)[\s\S]*?grid-template-columns:minmax\(0,1fr\)/);
});

test('la fiche permet de modifier l’année de session du concours du candidat', () => {
    assert.match(script, /var yearButton = node\('button', 'admin-edit-btn admin-year-btn', 'Année'\)/);
    assert.match(script, /Modifier l’année de session du candidat/);
    assert.match(script, /api\('rpc\/update_candidate_year'/);
    assert.match(script, /body: \{ p_user_id: identity\.id, p_new_year: newYear \}/);
    assert.match(script, /identity\.annee = newYear/);
    assert.match(script, /profiles\?select=id,annee/);
    assert.ok(script.includes('archiveGroups.forEach'));
    assert.ok(script.includes("title: 'CANDIDATS BM4'"));
    assert.ok(script.includes("title: 'CANDIDATS ODS'"));
    assert.ok(script.includes("title: 'CANDIDATS EMIA'"));
});

test('le suivi global administrateur propose une suppression définitive avec avertissement', async () => {
    assert.match(script, /var removeCacheButton = node\('button', 'admin-delete-btn admin-cache-remove-btn', 'Supprimer le compte'\)/);
    assert.match(css, /\.og-candidate-profile-identity > \.admin-edit-btn,[\s\S]*?\.og-candidate-profile-identity > \.admin-delete-btn \{[\s\S]*?width:170px[\s\S]*?min-height:40px/);
    assert.match(css, /@media\(max-width:520px\)[\s\S]*?\.og-candidate-profile-identity > \.admin-delete-btn \{[\s\S]*?width:100%/);
    assert.match(script, /ATTENTION — SUPPRESSION DÉFINITIVE/);
    assert.match(script, /Cette opération est irréversible/);
    assert.match(script, /functionsApi\('\/functions\/v1\/admin-delete-account'/);
    assert.match(script, /detail: \{ id: identity\.id \}/);
    assert.match(script, /adminOgCandidates\.findIndex\(function \(item\)/);
    assert.match(script, /renderAdminOgNavigator\(\)/);
    assert.match(script, /Aucun candidat QCM-MAJOR disponible\./);
    assert.match(script, /result\.recreation_ready === true/);
    assert.match(script, /Compte supprimé\. Actualisation de l’espace administrateur…'[\s\S]*?load\(\);/);
    const deletionFunction = await readFile(new URL('../supabase/functions/admin-delete-account/index.ts', import.meta.url), 'utf8');
    assert.match(deletionFunction, /qcm_major_signup_rate_limits/);
    assert.match(deletionFunction, /SHA-256/);
    assert.match(deletionFunction, /recreation_ready: recreationReady/);
});

test('la fiche de chaque candidat de la vue administrateur permet de bloquer ou débloquer son compte', () => {
    assert.match(script, /if \(dashboardMode === 'admin'\) \{[\s\S]*?var blockButton = node\('button', 'admin-account-block-btn admin-delete-btn'/);
    assert.match(script, /api\('rpc\/get_admin_blocked_accounts', \{ method: 'POST', body: \{\} \}\)/);
    assert.match(script, /identity\.blockedStatusKnown = blockedStatusKnown/);
    assert.match(script, /identity\.blocked = blockedStatusKnown && blockedIds\.has/);
    assert.match(script, /api\('rpc\/set_account_blocked'/);
    assert.match(script, /body: \{ p_user_id: identity\.id, p_blocked: blocked \}/);
    assert.match(script, /blockButton\.classList\.toggle\('is-blocked', blocked\)/);
    assert.match(script, /blockButton\.disabled = !identity\.id \|\| identity\.blockedStatusKnown !== true/);
});

test('les fiches RETEX et Signalement Officier Guide sont autonomes et indépendantes du Module 7', () => {
    assert.match(script, /RETOUR D’EXPÉRIENCE OFFICIER GUIDE/);
    assert.match(script, /SIGNALEMENT OFFICIER GUIDE/);
    assert.match(script, /function openGuideFeedback\(kind\)/);
    assert.match(script, /guide_retex_reports/);
    assert.match(script, /guide_signalements/);
    assert.match(script, /Mon historique/);
    assert.match(script, /Enregistrer et transmettre/);
    assert.doesNotMatch(script, /openModule7Form/);
    assert.doesNotMatch(script, /selectedGuideModule7Card/);
    assert.match(script, /Q1\. Comment évaluez-vous la facilité d’utilisation/);
    assert.match(script, /Q14\. Quelle recommandation/);
    assert.match(script, /Q6\. Quelles difficultés rencontrez-vous/);
    assert.match(script, /Intervention ou décision attendue/);
});

test('le catalogue des 30 supports est administrable depuis le tableau de bord admin', () => {
    assert.match(script, /function openCourseAdminForm\(course\)/);
    assert.match(script, /\+ Ajouter un cours/);
    assert.match(script, /deleteCourseAdmin\(course\)/);
    assert.match(script, /Propositions de cours des Officiers Guides/);
    assert.match(script, /Valider et ajouter au catalogue/);
    assert.match(script, /category: categoryInput\.value\.trim\(\)/);
    assert.match(script, /guide_course_catalog/);
});
test('la carte de proposition de cours est retirée de l’interface Officier Guide', () => {
    assert.doesNotMatch(script, /Proposer un cours pour le Module 2\.1/);
    assert.doesNotMatch(script, /module2-og-course-proposals/);
    assert.doesNotMatch(script, /function loadOwnCourseProposals\(\)/);
    assert.doesNotMatch(script, /Suivi de mes propositions de cours/);
    // Le circuit de proposition documentaire général reste disponible.
    assert.match(script, /PROPOSITION DE DOCUMENTS À AJOUTER POUR LES CANDIDATS/);
    assert.match(script, /function loadModule2OwnProposals\(\)/);
});

test('le RPC administrateur inclut les profils OG même avec un rôle guide, sans changer leurs droits', () => {
    const start = guideModuleSql.indexOf('create or replace function public.get_guide_candidate_dashboard');
    const end = guideModuleSql.indexOf('revoke all on function public.get_guide_candidate_dashboard', start);
    const rpc = guideModuleSql.slice(start, end);
    assert.ok(rpc.includes("not in ('admin', 'guide', 'officier_guide')"));
    assert.ok(rpc.includes("or upper(trim(coalesce("));
    assert.ok(rpc.includes("))) = 'OG'"));
    assert.ok(rpc.includes('user_account.email_confirmed_at is not null'));
    assert.ok(rpc.includes('bm4_admin'));
    assert.ok(rpc.includes('public.doctrine_is_admin() or assignment.assigned_at is not null'));
    assert.ok(rpc.includes('public.doctrine_is_admin() or public.doctrine_is_guide()'));
    assert.ok(rpc.includes('not public.doctrine_can_access_candidate(p_candidate_id)'));
});



test('les signalements de questions QCM-MAJOR sont intégrés à la fenêtre administrative unifiée', () => {
    assert.match(script, /question_reports\?select=id,question_id,question_text,answers,correct_answer_index,quiz_theme,details,reporter_id,status,admin_response,created_at/);
    assert.match(script, /Questions QCM-MAJOR/);
    assert.match(script, /question_text:'Question signalée'/);
    assert.match(script, /answers:'Réponses proposées'/);
    assert.match(script, /record\.origin === 'questions' \? \[\['pending','À traiter'\],\['resolved','Résolu'\]\]/);
    assert.match(script, /record\.origin === 'candidate' \? 'doctrine_signalements' : 'question_reports'/);
});

test('le tableau de bord utilise les données filtrées par le RPC guide', () => {
    assert.match(script, /rpc\/get_guide_candidate_dashboard/);
    assert.match(script, /body:\s*\{\s*p_candidate_id:\s*null\s*\}/);
    assert.match(script, /guide_course_catalog\?select=/);
    assert.match(script, /function extractModuleProgressEvents\(payload\)/);
    assert.match(script, /candidateRequest\.then\(function \(payload\)/);
    assert.match(script, /rpc\/get_guide_candidate_dashboard/);
    assert.doesNotMatch(script, /doctrine_progress_events\?select=user_id,module_id,event_type/);
    assert.match(guideModuleSql, /event\.module_id in \('1', '2', '3', '4', '5', '6', '7'\)/);
    assert.match(script, /candidate_admission_tracking\?on_conflict=candidate_id/);
    assert.match(script, /Oraux blancs réalisés/);
    assert.match(script, /Objectif d’oraux blancs/);
    assert.match(script, /Date du prochain oral/);
    assert.match(script, /Suivi du CCPM/);
    assert.match(script, /Suivi d’admission/);
    assert.match(script, /Le bouton ÉVALUATION IA analyse la fiche/);
    assert.match(script, /Grille interactive d’évaluation BM4/);
    assert.match(script, /fiche de proposition \(70 %\)/);
    assert.match(script, /fiche support oral \(30 %\)/);
    assert.match(script, /moyenne pondérée est calculée sur 20/);
    assert.match(script, /points forts et les axes d’amélioration propres à chaque fiche/);
    assert.match(script, /Aucune fiche de rapport annexe n’est produite/);
    assert.match(script, /grille-evaluation-synthese-bm4-interactive\.pdf/);
    assert.match(css, /\.og-dashboard-ai-grid-card/);
    assert.match(css, /\.og-dashboard-ai-grid-link/);
    assert.match(script, /renderAiCorrection\(candidate\)/);
    assert.match(script, /Ouvrir la fiche de proposition/);
    assert.match(script, /Ouvrir la fiche support oral/);
    assert.doesNotMatch(script, /Évaluer avec la grille BM4/);
    assert.match(script, /'ÉVALUATION IA'/);
    assert.match(script, /max: 6, group: 'form'/);
    assert.match(script, /max: 7, group: 'content'/);
    assert.doesNotMatch(script.slice(script.indexOf('async function runAi'), script.indexOf('form.addEventListener', script.indexOf('async function runAi'))), /createOfficialBm4Pdf|officialLink\.click\(\)/);
    assert.doesNotMatch(script, /Télécharger le rapport détaillé \(PDF\)/);

    assert.match(script, /Évaluation indicative générée par IA/);
    assert.match(script, /openCandidatePdf\(candidate, submission/);
    assert.doesNotMatch(script, /openDashboardReview\(candidate, submission, false\)/);
    assert.match(script, /openDashboardReview\(candidate, submission, true, correctionButton\)/);
    assert.match(script, /functionsApi\('\/functions\/v1\/correct-fiche-ai'/);
    assert.match(script, /fiche_reviews\?on_conflict=submission_id/);
    const aiRunStart = script.indexOf('async function runAi');
    const aiRunEnd = script.indexOf('form.addEventListener', aiRunStart);
    const aiRun = script.slice(aiRunStart, aiRunEnd);
    assert.match(aiRun, /ÉVALUATION IA EN COURS…/);
    assert.match(aiRun, /status: 'en_attente'/);
    assert.match(aiRun, /Une évaluation IA ne peut jamais conserver ni attribuer le statut de validation humaine/);
    assert.match(aiRun, /ÉVALUATION IA — EFFECTUÉE/);
    assert.match(aiRun, /submission\.reviews = \[savedReview\]/);
    assert.match(script, /function hasSavedAiEvaluation\(review\)/);
    assert.match(script, /aiAlreadySaved \? 'ÉVALUATION IA — EFFECTUÉE' : 'ÉVALUATION IA'/);
    assert.match(script, /correctionButton\.disabled = !submission\.storage_path \|\| aiAlreadySaved/);
    assert.match(script, /À vérifier par l’Officier Guide/);
    assert.match(script, /ogDashboardReviewDialog/);
    assert.match(script, /relativeStorageUrl\(signedUrl\)/);
    assert.match(script, /window\.top\.DoctrineViewer/);
    const openPdfStart = script.indexOf('async function openCandidatePdf');
    const openPdfEnd = script.indexOf('function openDashboardReview', openPdfStart);
    const openPdf = script.slice(openPdfStart, openPdfEnd);
    assert.ok(openPdf.indexOf('window.top && window.top.DoctrineViewer') < openPdf.indexOf('window.parent && window.parent.DoctrineViewer'));
    assert.match(openPdf, /await viewer\.openSignedPdf\(relativeStorageUrl\(signedUrl\), title, '8'\)/);
    assert.match(viewerScript, /panneau = element\('dialog'\)/);
    assert.match(viewerScript, /panneau\.showModal\(\)/);
    assert.match(viewerScript, /panneau\.close\(\)/);
    assert.doesNotMatch(viewerScript, /panneau\.hidden\s*=\s*(?:true|false)/);
    assert.match(viewerScript, /panneau\.focus\(\{ preventScroll: true \}\)/);
    assert.match(viewerCss, /#doc-viewer::backdrop/);
    assert.match(viewerCss, /#doc-viewer:not\(\[open\]\)/);
    assert.match(script, /og-dashboard-review-criteria/);
    assert.match(script, /accordion\('Suivi d’admission'[\s\S]*?content\.append\(renderOralTracking\(candidate\)\);[\s\S]*?content\.append\(renderCcpmTracking\(candidate\)\)/);

    assert.match(script, /Note CCPM \/ 20/);
    assert.match(script, /Notes de l’Officier Guide/);
    assert.match(script, /CCPM validé/);
    assert.match(script, /ccpm_score: numericScore/);
    assert.match(script, /guide_notes: notes\.value\.trim\(\) \|\| null/);
    assert.match(script, /ccpm_validated: validated\.checked/);
    assert.match(script, /doctrine_candidate_cvs\?select=candidate_id,storage_path,original_filename,uploaded_at/);
    assert.match(script, /Documents transmis/);
    assert.match(script, /candidateCvs\[candidate\.candidate && candidate\.candidate\.id\]/);
    assert.match(script, /Contrôler le CV avec l’IA/);
    assert.ok(script.includes('function loadCandidateCvAiReview(candidateId, cvUploadedAt)'));
    assert.ok(script.includes('function saveCandidateCvAiReview(candidateId, cvUploadedAt, review)'));
    assert.ok(script.includes('doctrine_candidate_cv_reviews?on_conflict=candidate_id'));
    assert.ok(script.includes('resolution=merge-duplicates,return=representation'));
    assert.ok(script.includes('Rapport de correction enregistré le'));
    assert.ok(script.includes('CV a été remplacé depuis'));
    assert.ok(script.includes('review.generatedAt || new Date().toISOString()'));
    assert.match(script, /body: \{ document_type: 'candidate_cv', candidate_id: candidateId, contest_type: cvContestType \}/);
    assert.match(script, /function renderCandidateCvAiResult\(target, review, candidate\)/);
    assert.match(script, /review\.proposed_cv_text/);
    assert.match(script, /og-dashboard-cv-ai-proposal/);
    assert.match(script, /Télécharger le rapport complet pour le candidat \(PDF\)/);
    assert.match(script, /downloadCandidateCvAiReport\(candidate, review, downloadReport, reportStatus\)/);
    assert.match(script, /import\('\.\/cv-ai-report-pdf\.mjs'\)/);
    assert.match(css, /\.og-dashboard-cv-ai-result/);
    assert.match(css, /\.og-dashboard-cv-ai-proposal/);
    assert.match(script, /Télécharger le document/);
    assert.ok(script.includes("storageApi('object/sign/doctrine-candidate-cv/' + path"));
    assert.match(script, /downloadUrl\.searchParams\.set\('download', filename\)/);
    assert.match(script, /window\.location\.assign\(downloadUrl\.href\)/);
    assert.doesNotMatch(script, /URL\.createObjectURL\(fileBlob\)/);
    assert.doesNotMatch(script, /doctrine-og-downloaded-cvs-v1|localStorage\.getItem\(downloadedCvStorageKey/);
    assert.match(script, /doctrine_candidate_cvs\?select=candidate_id,storage_path,original_filename,uploaded_at,downloaded_at,downloaded_by/);
    assert.doesNotMatch(script, /doctrine_candidate_cv_downloads/);
    assert.match(script, /function hasDownloadedCv\(candidateId, cv\)/);
    assert.match(script, /hasDownloadedCv\(candidateId, candidateCvs\[candidateId\]\)/);
    assert.match(script, /remainingCvCount === 0/);
    assert.doesNotMatch(script, /ccpm_date\s*:/);
    assert.match(script, /Progression des modules 1 à 7/);
    assert.match(script, /candidateFollowUpStatus/);
    assert.match(script, /EN DIFFICULTÉ/);
    assert.match(script, /À SURVEILLER/);
    assert.match(script, /PRÊT/);
    assert.match(script, /og-candidate-follow-up-status/);
    assert.match(script, /candidateFollowUpStatus\(candidate\)/);
    assert.match(css, /\.og-candidate-follow-up-status\.is-ok/);
    assert.match(css, /\.og-candidate-follow-up-status\.is-danger/);
    assert.match(css, /\.og-candidate-follow-up-status\.is-warning/);
    assert.doesNotMatch(script, /Suivi de mes candidats|og-dashboard-status-filters|og-dashboard-status-filter|function renderCandidates\(/);
    assert.doesNotMatch(script, /og-dashboard-candidate-group-title/);
    assert.doesNotMatch(script, /SUIVI NORMAL/);
    assert.match(script, /var guideRole = role === 'guide' \|\| role === 'officier_guide'/);
    assert.ok(script.includes('rôle guide/officier_guide ET champ profiles.speciality exactement égal à OG'));
    assert.match(script, /select=speciality/);
    assert.ok(script.includes('profile.speciality'));
    assert.ok(script.includes("=== 'OG'"));
    assert.doesNotMatch(script, /get_current_user_specialty|isGuideSpecialty/);
    assert.ok(script.includes('setGuideModulesHidden(false)'));
    assert.match(script, /querySelector\('\.study-dashboard'\)/);
    assert.match(script, /progressionCard\.hidden = isGuide/);
    assert.match(script, /progressionCard\.hidden = false/);
});

test('les supports OG sont fournis par le catalogue commun, sans créer de module', () => {
    const entries = seed.match(/\('(?:[^']|'')*',\s*'(?:[^']|'')*',\s*'(?:[^']|'')*',\s*'[A-Za-z0-9_-]+'\)/g) || [];
    assert.equal(entries.length, 30);
    assert.match(seed, /aucune progression candidat n'est modifiée/i);
});

test('l’interface possède des cartes, accordéons et styles responsive isolés', () => {
    assert.match(css, /\.og-dashboard-metric/);
    assert.match(css, /\.og-dashboard-candidate/);
    assert.match(css, /\.og-dashboard-course-group/);
    assert.match(css, /@media\s*\(max-width:\s*600px\)/);
    assert.match(css, /\.og-dashboard-overlay\[hidden\]/);
    assert.match(css, /\.og-dashboard-module-grid/);
    assert.match(css, /\.og-dashboard-oral-fields/);
    assert.match(css, /\.og-dashboard-review-dialog/);
    assert.match(css, /\.og-dashboard-review-criteria/);
    assert.match(css, /background:#26392f; color:#f2f5ee; caret-color:#e6c96f; color-scheme:dark/);
    assert.match(css, /\.og-dashboard-review-dialog select option \{ background:#26392f; color:#f2f5ee; \}/);
    assert.match(css, /Contraste renforcé des évaluations proposition et support oral/);
    assert.match(css, /\.og-dashboard-review-dialog input,\s*\.og-dashboard-review-dialog select,\s*\.og-dashboard-review-dialog textarea/);
    assert.match(css, /background-color:\s*#26392f !important/);
});

test('les exercices et corrections publiés s’ouvrent dans la visionneuse DOCTRINE', () => {
    assert.match(script, /openDriveInViewer\(exercise\.drive_url, exercise\.title\)/);
    assert.match(script, /openDriveInViewer\(correction\.drive_url, correction\.title\)/);
    assert.match(script, /EXERCISE_LEVELS/);
    assert.match(script, /'★'.repeat\(correctionLevel\)/);
    assert.doesNotMatch(script, /Fondamentaux|Application|Maîtrise/);
    assert.doesNotMatch(script, /open\.target = '_blank'/);
    assert.match(viewerScript, /openDrive: ouvrirDrive/);
});


test('les exercices Officier Guide sont regroupés en quatre accordéons par difficulté', () => {
    assert.match(script, /og-dashboard-library-levels/);
    assert.match(script, /og-dashboard-library-level-group/);
    assert.match(script, /EXERCISE_LEVELS\.forEach/);
    assert.match(script, /Aucun exercice publié à ce niveau/);
    assert.match(script, /node\('button', 'og-dashboard-download', 'Télécharger'\)/);
    assert.match(script, /openDriveInViewer\(exercise\.drive_url, exercise\.title\)/);
    assert.match(script, /Corrections disponibles/);
    assert.match(css, /\.og-dashboard-library-level-group/);
    assert.match(css, /\.og-dashboard-library-level-group\[open\]/);
    assert.doesNotMatch(script, /Toutes les difficultés/);
});


test('les niveaux de la bibliothèque OG utilisent le summary natif sans contrôle interactif imbriqué', () => {
    const start = script.indexOf("var group = node('details', 'og-dashboard-library-level-group')");
    const end = script.indexOf("if (!levelRows.length)", start);
    const levelGroup = script.slice(start, end);
    assert.match(levelGroup, /var summary = node\('summary', 'og-dashboard-library-level-heading'\)/);
    assert.match(levelGroup, /var levelCount = node\('span', 'og-dashboard-library-level-count'/);
    assert.match(levelGroup, /summary\.append\(levelTitle, levelCount\)/);
    assert.doesNotMatch(levelGroup, /node\('button'[^\n]*og-dashboard-library-level-count/);
    assert.doesNotMatch(levelGroup, /summary\.addEventListener\('click'/);
    assert.match(levelGroup, /group\.append\(summary\)/);
    assert.match(css, /\.og-dashboard-library-level-group\[open\]/);
    assert.match(css, /\.og-dashboard-library-level-count \{[^}]*margin-left:auto/s);
});


test('les étoiles des cartes sont petites et alignées sur les quatre niveaux', () => {
    assert.match(script, /og-dashboard-library-stars-icons/);
    assert.match(script, /og-dashboard-library-stars-label/);
    assert.match(script, /'★'\.repeat\(difficulty\)/);
    assert.match(css, /\.og-dashboard-library-stars-icons \{[^}]*flex:0 0 3\.6em[^}]*font-size:15px/s);
    assert.match(css, /\.og-dashboard-library-stars-label \{[^}]*font-size:13px/s);
});


test('les deux bibliothèques utilisent des cartes de largeur identique, titres blancs et compteurs jaunes', () => {
    assert.match(css, /\.og-dashboard-course-group, \.og-dashboard-library-level-group \{[^}]*width:100%[^}]*box-sizing:border-box/s);
    assert.match(css, /\.og-dashboard-accordion-title, \.og-dashboard-library-level-heading \{[^}]*width:100%[^}]*color:#f2f5ee/s);
    assert.match(css, /\.og-dashboard-count, \.og-dashboard-library-level-count \{[^}]*min-height:32px[^}]*border:1px solid rgba\(216,184,91/);
    assert.match(css, /\.og-dashboard-count, \.og-dashboard-library-level-count \{[^}]*border-radius:7px[^}]*color:#ffdc75[^}]*background:rgba\(216,184,91/);
    assert.match(css, /\.og-dashboard-accordion-title, \.og-dashboard-library-level-heading \{[^}]*width:100%[^}]*min-height:48px/);
    assert.match(css, /\.og-dashboard-library-level-group\[open\] \{ border-color:rgba\(183,207,185/);
    assert.match(css, /\.og-dashboard-library-level-count \{ cursor:pointer; \}/);
    assert.doesNotMatch(css, /\.og-dashboard-library-level-count \{[^}]*padding:0[^}]*border:0[^}]*background:transparent/s);
});


test('la page principale charge le tableau de bord et synchronise sa version avec le service worker', () => {
    const dashboardAssetMatch = html.match(/<script src="(app\/guide-dashboard\.js\?v=[^"]+)" defer><\/script>/);
    assert.ok(dashboardAssetMatch, 'le script du tableau de bord Officier Guide doit être chargé');
    assert.ok(serviceWorker.includes("new URL('./" + dashboardAssetMatch[1] + "', self.location.href)"),
        'le service worker doit précharger exactement la même version du tableau de bord');
    const dashboardCssAssetMatch = html.match(/<link rel="stylesheet" href="(app\/guide-dashboard\.css\?v=[^"]+)">/);
    assert.ok(dashboardCssAssetMatch, 'la feuille de style Officier Guide doit être chargée');
    assert.ok(serviceWorker.includes("new URL('./" + dashboardCssAssetMatch[1] + "', self.location.href)"),
        'le service worker doit précharger la même version CSS que index.html');
    assert.ok(html.includes('pdf-lib@1.17.1/dist/pdf-lib.min.js'));
    assert.ok(html.indexOf('pdf-lib@1.17.1/dist/pdf-lib.min.js') < html.indexOf('app/guide-dashboard.js'));
    assert.ok(script.includes("await import('./bm4-official-pdf.mjs')"));
    assert.match(script, /libraryGrid\.append\(courseSection, exerciseSection\)/);
    assert.match(script, /BIBLIOTHÈQUE DES DOSSIERS D’EXERCICES ET CORRECTIONS/);
});

test('le tableau administrateur expose des priorités et une recherche utilisables sur mobile sans raccourcis', () => {
    assert.match(script, /og-dashboard-admin-header/);
    assert.match(script, /function renderAdminQueue\(\)/);
    assert.match(script, /Candidats à surveiller/);
    assert.match(script, /Corrections IA en attente/);
    assert.match(script, /RETEX non lus/);
    assert.match(script, /Rechercher un candidat/);
    assert.match(script, /candidateSearchInput\.addEventListener\('input'/);
    assert.match(script, /Aucune proposition reçue pour le moment/);
    assert.doesNotMatch(script, /og-dashboard-admin-nav/);
    assert.doesNotMatch(css, /og-dashboard-admin-nav/);
    assert.match(css, /#guideDashboard \.og-dashboard-header\.og-dashboard-admin-header\s*\{[^}]*min-height:0/s);
    assert.match(css, /@media \(max-width:600px\)[\s\S]*?\.og-dashboard-admin-queue/);
    assert.match(css, /@media \(max-width:360px\)[\s\S]*?\.og-dashboard-admin-queue-items/);
});

test('le dossier candidat Officier Guide propose les deux exports PDF BM4 avec les mêmes règles de validation', () => {
    assert.match(script, /function buildDossierBm4Report\(candidate, dossierItems\)/);
    assert.match(script, /data-rubric-observation/);
    assert.match(script, /data-rubric-evidence/);
    assert.match(script, /rubric_observations: totals\.observations/);
    assert.match(script, /rubric_evidence: totals\.evidence/);
    assert.match(script, /var displayCriteria = Array\.isArray\(suggestion\.criteria\)/);
    assert.match(css, /\.og-dashboard-review-criterion-feedback/);
    assert.match(script, /form_observations: isOral \? null : totals\.observations\.form/);
    assert.match(script, /form_evidence: isOral \? null : totals\.evidence\.form/);
    assert.match(script, /rubricObservations: review\.rubric_observations/);
    assert.match(script, /rubricEvidence: review\.rubric_evidence/);
    assert.match(script, /var reviewRequest = candidateRequest\.then/);
    assert.match(script, /fiche_reviews\?select=submission_id,guide_id,grade,form_grade,content_grade,status,comment,rubric_scores,jury_checklist,reviewed_at,form_observations,form_evidence,rubric_observations,rubric_evidence/);
    assert.match(script, /structuredReviews\.get\(String\(submission\.id\)/);
    assert.match(script, /review\.rubric_observations = structured\.rubric_observations/);
    assert.match(script, /review\.rubric_evidence = structured\.rubric_evidence/);
    assert.match(script, /function reviewGradeForExport\(submission, review\)/);
    assert.match(script, /createOfficialBm4Pdf\(report\)/);
    assert.match(script, /Télécharger le compte rendu BM4/);
    assert.match(script, /Exporter l’évaluation finale pour le candidat/);
    assert.match(script, /VÉRIFIER ET VALIDER/);
    assert.match(script, /openDashboardReview\(candidate, submission, false, validationButton\)/);
    assert.match(script, /proposition\.grade \* 0\.7 \+ oral\.grade \* 0\.3/);
    assert.match(script, /if \(hasProposition && hasOral && dossierReport\.weightedGrade !== null\)/);
    assert.match(script, /Evaluation_finale_BM4_/);
    assert.match(script, /Compte_rendu_BM4_Dossier_/);
    assert.match(css, /\.og-dashboard-dossier-exports \{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
    assert.match(css, /@media\(max-width:600px\) \{ \.og-dashboard-dossier-exports \{ grid-template-columns:minmax\(0,1fr\); \} \}/);
});


test('le tableau de bord affiche un message explicite si le service IA est temporairement indisponible', () => {
    const unavailable = 'Service IA temporairement indisponible. Votre fiche n\'a pas été corrigée. Vous pouvez réessayer ultérieurement.';
    assert.match(script, /error\.status = response\.status/);
    assert.match(script, /error\.status === 502 \|\| error\.status === 503/);
    assert.ok(script.includes(unavailable));
});


test('le tableau Officier Guide bloque la modification si les observations structurées ne sont pas relues', () => {
    assert.match(script, /submission\.rubricFeedbackLoaded = rows\.length > 0 \|\| reviews\.length === 0/);
    assert.match(script, /submission\.rubricFeedbackLoaded = false/);
    assert.match(script, /submission\.rubricFeedbackLoaded !== true/);
    assert.match(script, /modification est bloquée pour protéger les observations existantes/);
    assert.match(script, /Enregistrement bloqué : les observations structurées BM4/);
});


test('les cartes proposition et support oral affichent les commentaires complets de l’Officier Guide', () => {
    assert.match(script, /var title = isOral \? 'FICHE SUPPORT ORAL' : 'FICHE DE PROPOSITION'/);
    assert.match(script, /var details = node\('details', 'og-dashboard-ai-details'\)/);
    assert.match(script, /details\.open = !aiAlreadySaved/);
    assert.match(script, /'Validée par l’Officier Guide'/);
    assert.match(script, /'À vérifier par l’Officier Guide'/);
    assert.match(script, /completedCard\.open = false/);
    assert.match(script, /details\.append\(actions\)/);
    assert.match(css, /\.og-dashboard-ai-details/);
    assert.match(css, /\.og-dashboard-ai-summary/);
    assert.match(script, /'Commentaires de l’Officier Guide'/);
    assert.match(script, /paragraph\.textContent = entry\[1\]/);
    assert.match(script, /ÉVALUATION IA — SYNTHÈSE/);
    assert.match(script, /Points forts/);
    assert.match(script, /Axes de progrès/);
    assert.match(script, /Synthèse/);
    assert.match(script, /result\.textContent = commentText/);
    assert.doesNotMatch(script, /commentText\.length > 360/);
    assert.doesNotMatch(script, /commentText\.slice\(0,\s*357\)/);
    assert.match(css, /\.og-dashboard-ai-result \{[^}]*white-space:pre-wrap/s);
    assert.match(css, /\.og-dashboard-ai-result \{[^}]*overflow-wrap:anywhere/s);
});


test('la carte COMPTES UTILISATEURS affiche la pastille des fiches en attente', () => {
    assert.match(script, /var pendingAiBadge = node\('span', 'og-dashboard-ai-pending-badge og-dashboard-ai-metric-badge'\)/);
    assert.match(script, /candidates\.reduce\(function \(total, candidate\)[\s\S]*?pendingAiCorrectionCount\(candidate\)/);
    assert.match(script, /pendingAiBadge\.hidden = pendingFicheCount === 0/);
});

test('la correction IA affiche une pastille rouge pour les fiches proposition et oral en attente', () => {
    assert.match(script, /function pendingAiCorrectionCount\(candidate\)/);
    assert.match(script, /submission\.submission_type !== 'proposition' && submission\.submission_type !== 'support_oral'/);
    assert.match(script, /review\.status === 'en_attente'/);
    assert.match(script, /og-dashboard-ai-pending-badge/);
    assert.match(script, /pendingBadge\.hidden = pendingCount === 0/);
    assert.match(css, /\.og-dashboard-ai-pending-badge \{[^}]*background:#c93636/s);
    assert.match(css, /\.og-dashboard-ai-pending-badge\[hidden\] \{ display:none; \}/);
});

test('la correction IA est placée sous Suivi CV dans la fiche candidat', () => {
    const start = script.indexOf('function renderCandidateProfileDetail(target, candidate)');
    const end = script.indexOf('function openGuideCandidates()', start);
    const profile = script.slice(start, end);
    assert.match(profile, /og-candidate-profile-accordion/);
    assert.ok(profile.includes("accordion('Suivi CV'"));
    assert.ok(profile.includes('var cv = candidateCvs'));
    assert.ok(!profile.includes('dossierItems.forEach'));
    assert.ok(!profile.includes('Fiche support oral'));
    assert.ok(!profile.includes('Fiche de proposition'));
    assert.ok(profile.includes("target.append(renderAiCorrection(candidate))"));
    assert.ok(profile.indexOf("accordion('Suivi CV'") < profile.indexOf('target.append(renderAiCorrection(candidate))'));
    assert.ok(!profile.includes('og-candidate-profile-ai-column'));
    const aiStart = script.indexOf('function renderAiCorrection(candidate)');
    const aiEnd = script.indexOf('\n    function ', aiStart + 20);
    const ai = script.slice(aiStart, aiEnd);
    assert.ok(ai.includes('og-candidate-profile-accordion og-candidate-profile-ai'));
    assert.ok(ai.includes('og-candidate-profile-accordion-content'));
    assert.ok(css.includes(".og-candidate-profile-accordion > summary::after { content:'＋'"));
    assert.ok(css.includes(".og-candidate-profile-accordion[open] > summary::after { content:'−'"));
    assert.ok(!ai.includes('og-dashboard-subaccordion'));
});

test('l’Officier Guide télécharge automatiquement le CV depuis Supabase Storage privé', () => {
    const start = script.indexOf('function renderCandidateProfileDetail(target, candidate)');
    const end = script.indexOf('function openGuideCandidates()', start);
    const profile = script.slice(start, end);
    assert.match(profile, /Télécharger le document/);
    assert.ok(profile.includes('downloadCandidateCv(candidate, cv, downloadCvButton)'));
    const downloadStart = script.indexOf('async function downloadCandidateCv(candidate, cv, button)');
    const downloadEnd = script.indexOf('async function openCandidatePdf', downloadStart);
    const download = script.slice(downloadStart, downloadEnd);
    assert.ok(download.includes("storageApi('object/sign/doctrine-candidate-cv/' + path"));
    assert.ok(download.includes('body: { expiresIn: 300 }'));
    assert.ok(download.includes("downloadUrl.searchParams.set('download', filename)"));
    assert.ok(download.includes('window.location.assign(downloadUrl.href)'));
    assert.ok(download.includes('relativeStorageUrl(signedUrl)'));
    assert.ok(!download.includes('URL.createObjectURL'));
    assert.ok(!download.includes('automaticLink.click()'));
    assert.ok(!download.includes('og-candidate-cv-download-link'));
    assert.ok(!download.includes('Fichier prêt'));
    assert.ok(download.includes("api('rpc/doctrine_mark_candidate_cv_downloaded'"));
    assert.ok(download.includes('p_candidate_id: candidateId'));
    assert.ok(download.includes("body: { p_candidate_id: candidateId, p_storage_path: cv.storage_path }"));
    assert.ok(download.includes("cv.downloaded_at = cv.downloaded_at || new Date().toISOString()"));
    assert.ok(script.includes('hasDownloadedCv(id, candidateCvs[id])'));
    assert.ok(script.includes('downloaded_at,downloaded_by&candidate_id=in.('));
    assert.ok(!script.includes('doctrine_candidate_cv_downloads'));
    assert.doesNotMatch(script, /doctrine-og-downloaded-cvs-v1|localStorage\.getItem\(downloadedCvStorageKey/);
    assert.match(script, /function hasDownloadedCv\(candidateId, cv\)/);
    assert.match(script, /cv\.downloaded_at && cv\.downloaded_by/);
    assert.match(cvDownloadMigration, /function public\.doctrine_mark_candidate_cv_downloaded\(\s*p_candidate_id uuid,\s*p_storage_path text/i);
    assert.match(cvDownloadMigration, /downloaded_at = coalesce\(downloaded_at, now\(\)\)/i);
    assert.match(cvDownloadMigration, /downloaded_by = coalesce\(downloaded_by, auth\.uid\(\)\)/i);
    assert.match(cvDownloadMigration, /grant execute on function public\.doctrine_mark_candidate_cv_downloaded\(uuid, text\)/i);
    assert.ok(download.includes('var trackingErrorMessage ='));
    assert.ok(download.includes("setStatus('Le fichier va être téléchargé, mais Supabase n’a pas confirmé le suivi."));
    assert.ok(download.includes("console.error('Suivi du téléchargement du CV refusé par Supabase.'"));
    assert.ok(download.includes("if (!trackingErrorMessage)"));
    assert.ok(!download.includes("console.warn('Suivi du téléchargement du CV impossible.'"));
    assert.ok(download.includes("trackingError.code ? 'Code : ' + trackingError.code"));
    assert.ok(download.includes("trackingError.details ? 'Détails : ' + trackingError.details"));
    assert.ok(download.includes("trackingError.hint ? 'Indication : ' + trackingError.hint"));
    assert.ok(download.includes("downloadUrl.searchParams.set('download', filename)"));
});

test('la cohorte Officier Guide sépare les candidats BM4, ODS et EMIA et précise le parcours dans la fiche', () => {
    assert.match(script, /function candidateContestInfo\(identity\)/);
    assert.match(script, /identity\.concours \|\| 'BM4'/);
    assert.match(script, /ODS: \['COA', 'CTA'\]/);
    assert.match(script, /EMIA: \['EPREUVES', 'TITRES'\]/);
    assert.match(script, /function appendCandidateContestGroups\(container, candidateList, onSelect(?:, onRemove)?\)/);
    assert.match(script, /appendCandidateContestGroups\(guideContestGroups, regularCandidates/);
    assert.match(script, /appendCandidateContestGroups\(cohortList, cohort\.candidates/);
    const profileStart = script.indexOf('function renderCandidateProfileDetail(target, candidate)');
    const profileEnd = script.indexOf('function openGuideCandidates()', profileStart);
    const profile = script.slice(profileStart, profileEnd);
    assert.match(profile, /Concours \/ parcours : ' \+ contestInfo\.label/);
    assert.match(guideModuleSql, /'concours', coalesce\(to_jsonb\(profile\) ->> 'concours'/);
    assert.match(guideModuleSql, /'voie', coalesce\(to_jsonb\(profile\) ->> 'voie'/);
    assert.match(css, /\.og-dashboard-admin-cohort-contest/);
    assert.match(css, /\.og-candidate-profile-contest/);
});

test('la fiche candidat utilise des accordéons repliés et ne duplique pas les statistiques QCM', () => {
    const start = script.indexOf('function renderCandidateProfileDetail(target, candidate)');
    const end = script.indexOf('function openGuideCandidates()', start);
    const profile = script.slice(start, end);
    assert.match(profile, /og-candidate-profile-accordion/);
    assert.match(profile, /accordion\('Progression des modules 1 à 7'/);
    assert.match(profile, /progressSection/);
    assert.match(profile, /Suivi d’admission/);
    assert.match(profile, /Suivi CV/);
    assert.doesNotMatch(profile, /Activité documentaire|og-candidate-profile-activity|doctrine\.documents/);
    assert.doesNotMatch(profile, /accordion\('Correction assistée par IA'/);
    assert.match(profile, /target\.append\(renderAiCorrection\(candidate\)\)/);
    assert.match(profile, /renderOralTracking\(candidate\)/);
    assert.match(profile, /renderCcpmTracking\(candidate\)/);
    assert.match(profile, /renderAiCorrection\(candidate\)/);
    assert.doesNotMatch(profile, /renderQcmCandidateDetail|Moyenne générale|QCM enregistrés|Tentatives QCM/);
    assert.match(profile, /moduleNumber <= 7/);
});


test('la fiche candidat est alimentée par les sources réelles et expose les états de disponibilité', () => {
    const start = script.indexOf('function renderCandidateProfileDetail(target, candidate)');
    const end = script.indexOf('function openGuideCandidates()', start);
    const profile = script.slice(start, end);
    assert.match(profile, /candidate\.doctrine/);
    assert.match(profile, /doctrine\.progress_events/);
    assert.match(profile, /moduleState\(candidate, String\(moduleNumber\)\)/);
    assert.match(profile, /Fiches soumises/);
    assert.match(profile, /Fiches validées/);
    assert.match(profile, /candidateLastActivity\(candidate\)/);
    assert.match(script, /var dates = \[doctrine\.last_activity, doctrine\.last_sign_in_at\]/);
    assert.match(script, /var dates = \[doctrine\.last_activity, doctrine\.last_sign_in_at\]/);
    assert.match(profile, /renderOralTracking\(candidate\)/);
    assert.match(profile, /renderCcpmTracking\(candidate\)/);
    assert.match(profile, /candidateCvs\[candidate\.candidate && candidate\.candidate\.id\]/);
    assert.match(profile, /Documents transmis/);
    assert.doesNotMatch(profile, /doctrine\.documents|activité documentaire/i);
    assert.match(profile, /renderAiCorrection\(candidate\)/);
    assert.match(script, /function extractModuleProgressEvents\(payload\)/);
    assert.match(script, /rpc\/get_guide_candidate_dashboard/);
    assert.doesNotMatch(script, /api\('doctrine_progress_events\?select=user_id,module_id,event_type,created_at/);
    assert.match(script, /api\('doctrine_candidate_cvs\?select=candidate_id,storage_path,original_filename,uploaded_at/);
    assert.match(script, /api\('candidate_admission_tracking\?on_conflict=candidate_id/);
    assert.doesNotMatch(profile, /Moyenne QCM|Tentatives QCM|qcmAverage\(/);
});


test('les indicateurs administratifs sont regroupés dans une carte responsive de la fiche candidat', () => {
    const start = script.indexOf('function renderCandidateProfileDetail(target, candidate)');
    const end = script.indexOf('function openGuideCandidates()', start);
    const profile = script.slice(start, end);
    assert.match(profile, /og-candidate-profile-summary-card/);
    assert.match(profile, /Fiches soumises/);
    assert.match(profile, /Fiches validées/);
    assert.match(profile, /Dernière activité/);
    assert.doesNotMatch(profile, /Moyenne QCM|Tentatives QCM/);
    assert.match(css, /\.og-candidate-profile-summary-card\s*\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/s);
    assert.match(css, /@media\(max-width:520px\)[\s\S]*?\.og-candidate-profile-summary-card\s*\{\s*grid-template-columns:minmax\(0,1fr\)/);
    assert.ok(profile.indexOf("['Fiches validées'") < profile.indexOf("['Dernière activité'"));
});


test('le mode administrateur reprend le tableau de bord et isole les candidats OG dans un accordéon replié', () => {
    assert.match(script, /function adminAccess\(\)/);
    assert.match(script, /function openAdminDashboard\(\)/);
    assert.match(script, /function adminLaunchRequested\(\)/);
    assert.match(script, /new URLSearchParams\(window\.location\.search\)\.get\('admin'\) === '1'/);
    assert.match(script, /if \(adminLaunchRequested\(\) \|\| \(auth\(\) && auth\(\)\.estAdmin\(\)\)\) openAdminDashboard\(\)/);
    assert.match(script, /if \(adminLaunchRequested\(\) \|\| \(auth\(\) && auth\(\)\.estAdmin\(\)\)\) openAdminDashboard\(\)/);
    assert.match(script, /À chaque connexion, un compte portant le rôle administrateur/);
    assert.doesNotMatch(cohortDashboardScript, /adm-admin-dashboard-toolbar|doctrine:admin-dashboard/);
    assert.match(script, /doctrine:admin-dashboard/);
    assert.match(script, /dashboardTitleNode\.textContent = 'Espace Administrateur'/);
    assert.match(script, /function isOgCandidate\(candidate\)/);
    assert.match(script, /var regularCandidates = dashboardMode === 'admin'/);
    assert.match(script, /var ogCandidates = dashboardMode === 'admin'/);
    assert.match(script, /var ogGroup = node\('details', 'og-dashboard-candidate-group og-dashboard-admin-og-group'\)/);
    assert.match(script, /OFFICIERS GUIDES — '/);
    assert.match(script, /ogGroup\.append\(ogGroupItems\)/);
    assert.match(script, /sidebar\.append\(ogGroup\)/);
});


test('le contrôle Officier Guide ne ferme pas le tableau de bord administrateur', () => {
    const start = script.indexOf('function updateTrigger()');
    const end = script.indexOf('function adminLaunchRequested()', start);
    const updateTrigger = script.slice(start, end);
    assert.match(updateTrigger, /dashboardMode !== 'admin' && root && !root\.hidden\) close\(\)/);
    assert.match(updateTrigger, /dashboardMode !== 'admin' && root && !root\.hidden\) close\(\)/);
});

test('le rôle admin transmis par QCM-MAJOR est reconnu côté navigateur et côté Supabase', () => {
    assert.match(authScript, /claims\.role === 'admin'/);
    assert.match(authScript, /meta\.role === 'admin'/);
    assert.match(adminRoleSql, /auth\.jwt\(\) ->> 'role'\) = 'admin'/);
    assert.match(adminRoleSql, /auth\.jwt\(\) -> 'app_metadata' ->> 'role'\) = 'admin'/);
    assert.match(script, /api\('rpc\/doctrine_is_admin'/);
});

test('la vérification des droits admin expire et annule la requête Supabase bloquée', () => {
    const start = script.indexOf('function adminAccess()');
    const end = script.indexOf('function isOgCandidate()', start);
    const adminAccess = script.slice(start, end);
    const apiStart = script.indexOf('function api(path, options)');
    const apiEnd = script.indexOf('function functionsApi', apiStart);
    assert.match(adminAccess, /Promise\.race\(/);
    assert.match(adminAccess, /setTimeout\(function \(\)/);
    assert.match(adminAccess, /controller\.abort\(\)/);
    assert.match(adminAccess, /options\.signal = controller\.signal/);
    assert.match(adminAccess, /ADMIN_ACCESS_TIMEOUT/);
    assert.match(adminAccess, /if \(error && error\.code === 'ADMIN_ACCESS_TIMEOUT'\) throw error/);
    assert.match(script.slice(apiStart, apiEnd), /if \(options\.signal\) request\.signal = options\.signal/);
});

test('les propositions de cours OG sont affichées dans une carte indépendante sous les bibliothèques', () => {
    const start = script.indexOf('function renderCourses()');
    const end = script.indexOf('function load()', start);
    const render = script.slice(start, end);
    assert.match(script, /var courseProposalArea = null/);
    assert.match(script, /courseProposalArea = dashboardMode === 'admin' \? node\('div', 'og-dashboard-course-proposal-area'\) : null/);
    assert.match(script, /panel\.append\(libraryGrid\);[\s\S]*?panel\.append\(courseProposalArea\)/);
    assert.match(render, /courseProposalArea\.replaceChildren\(courseProposalList\)/);
    assert.doesNotMatch(render, /coursesNode\.append\(courseProposalList\)/);
    assert.match(css, /\.og-dashboard-course-proposal-area/);
    assert.match(css, /\.og-dashboard-course-proposals \{[^}]*padding:14px/s);
});

test('le suivi QCM-MAJOR global exclut les 8 profils Officier Guide du total des candidats', () => {
    const start = script.indexOf('function openGuideQcmTracking()');
    const end = script.indexOf('// Fiche individuelle', start);
    const tracking = script.slice(start, end);
    assert.match(tracking, /var qcmCandidates = dashboardMode === 'admin' \? candidates\.filter\(function \(candidate\) \{ return !isOgCandidate\(candidate\); \}\) : candidates/);
    assert.match(tracking, /qcmCandidates\.length \+ ' candidat\(s\) dans '/);
    assert.match(tracking, /adminOgCandidates = dashboardMode === 'admin'[\s\S]*?annee\) === 2027/);
    assert.match(tracking, /adminArchiveQcmYears = dashboardMode === 'admin'[\s\S]*?year >= 2000 && year < 2027/);
    assert.match(tracking, /adminUnassignedYearQcmCandidates = dashboardMode === 'admin'[\s\S]*?!Number\.isInteger\(year\)/);
    assert.match(tracking, /CANDIDATS 2027 — '[\s\S]*?annee\) === 2027/);
    assert.match(tracking, /adminArchiveQcmGroups\.forEach[\s\S]*?appendAdminQcmYearGroup\('CANDIDATS ' \+ group\.year/);
    assert.match(tracking, /appendAdminQcmYearGroup\('ANNÉE DE SESSION À RENSEIGNER'/);
    assert.match(tracking, /activateAdminQcmGroup\(items, index\)/);
});

test('la navigation globale des candidats utilise les flèches précédent et suivant comme QCM-MAJOR', () => {
    const start = script.indexOf('function openGuideCandidates()');
    const end = script.indexOf('function renderMetrics()', start);
    const navigation = script.slice(start, end);
    assert.match(navigation, /og-candidate-stepper/);
    assert.match(navigation, /Candidat précédent/);
    assert.match(navigation, /Candidat suivant/);
    assert.match(navigation, /showCandidate\(selectedIndex - 1\)/);
    assert.match(navigation, /showCandidate\(selectedIndex \+ 1\)/);
    assert.match(navigation, /Candidat ' \+ \(selectedIndex \+ 1\) \+ ' \/ '/);
});


test('la bibliothèque exercices et corrections est commune, avec gestion admin de publication', () => {
    const start = script.indexOf("libraryGrid = node('div', 'og-dashboard-pedagogical-libraries')");
    const end = script.indexOf('// Carte de proposition documentaire', start);
    const libraries = script.slice(start, end);
    assert.match(libraries, /libraryGrid\.append\(courseSection, exerciseSection\)/);
    assert.match(libraries, /7 catégories · Supports consultables et téléchargeables\./);
    assert.match(script, /if \(dashboardMode === 'admin'\) \{[\s\S]*?\+ Ajouter un cours/);
    assert.match(script, /if \(dashboardMode === 'admin'\) \{[\s\S]*?'Modifier'/);
    assert.match(script, /if \(dashboardMode === 'admin'\) \{[\s\S]*?'Supprimer'/);
    assert.match(script, /if \(root && root\.dataset\.dashboardMode === dashboardMode\) return/);
    assert.match(script, /root\.dataset\.dashboardMode = dashboardMode/);
    assert.match(script, /exerciseSection\.id = 'ogExerciseLibraryEntry'/);
    assert.match(css, /\.og-dashboard-exercise-library-entry\s*\{[\s\S]*?display:block !important/);
    assert.match(script, /BIBLIOTHÈQUE DES SUPPORTS OFFICIER GUIDE/);
    assert.match(script, /BIBLIOTHÈQUE DES DOSSIERS D’EXERCICES ET CORRECTIONS/);
    assert.match(script, /4 niveaux BM4 · Parcours ODS distinct · Exercices et corrections publiés, consultables et téléchargeables\./);
    assert.match(script, /function updateOdsExerciseLibraryVisibility\(\)[\s\S]*?candidateContestInfo\(identity\)\.key !== 'ODS'[\s\S]*?exerciseLibraryEntryNode\.hidden = !hasOdsCandidates/);
    assert.match(script, /exerciseLibraryEntryNode = exerciseSection;[\s\S]*?exerciseSection\.hidden = true;/);
    assert.match(script, /function setExerciseLibraryPublished\(type, item, published\)/);
    assert.match(script, /body: \{ is_published: !!published, updated_at: new Date\(\)\.toISOString\(\) \}/);
    assert.match(script, /exercise\.is_published \? 'Désactiver' : 'Réactiver'/);
    assert.match(script, /correction\.is_published \? 'Désactiver' : 'Réactiver'/);
    assert.match(script, /Publier pour les Officiers Guides/);
    assert.match(script, /dashboardMode === 'admin'/);
    assert.match(script, /is_published=eq\.true/);
});

test('la bibliothèque ajoute les huit supports ODS absents avec leurs titres et supprime ODS 9', () => {
    const newSupports = [
        ['Plan de bataille ODS', '1jZWiIBCGWBr6aPqeQJA5JtbSP1Ft2HGc'],
        ['Lettre de motivation ODS', '1Td7rw77CsqrZKBfTn0F-7VYh2z0azL_2'],
        ['Réussir son oral', '1w_kogvkRaaZ2diQuM3Yoghpi8HZDxjKi'],
        ['La recette de la note de synthèse', '1eRy37ljoEni6EXjKxhTMRRpVOu6BOEDi'],
        ['Guide dossier RAEP', '1a_RIcjzUidgfT6p7xjLcxb29AoH8MVr6'],
        ['Présentation du concours ODS', '1ituYNgHV0Q5bRJaoWEbUE2NGwK7ZOF7q'],
        ['La note de synthèse', '19UwQbbviM068HEBdIu29F06kmy1PKpVx'],
        ['Le CV', '1iHQ6__S6i23OIujctCNyBxfdQQQnWxNh']
    ];
    const seedSupports = Array.from(
        odsCoursePatch.matchAll(/\(\s*'([^']+)',\s*'Supports ODS',\s*'Document de préparation ODS\.',\s*'([^']+)'\s*\)/g),
        match => [match[1], match[2]]
    );
    assert.deepEqual(seedSupports, newSupports);
    for (const [, id] of newSupports) {
        assert.ok(!seed.includes(id), 'le support est déjà présent dans le catalogue seed : ' + id);
    }
    assert.match(odsCoursePatch, /where not exists[\s\S]*position\(seed\.drive_id in existing\.drive_url\) > 0/);
    assert.match(odsCoursePatch, /delete from public\.guide_course_catalog[\s\S]*drive\/folders\/1nRcJPLUcx1hUHnAcZFuvK3itVUS6tahz/);
    assert.match(odsCoursePatch, /delete from public\.guide_course_catalog\s+where category = 'Supports ODS'\s+and position\('1JBJ-PRvb5eD3nOGnndBORJwwa8bSLcIV' in drive_url\) > 0/);
    assert.match(odsCoursePatch, /update public\.guide_course_catalog existing[\s\S]*set title = seed\.title/);
    assert.match(script, /function isDriveFolderUrl\(value\)/);
    assert.match(script, /isFolder \? 'Ouvrir le dossier' : 'Télécharger'/);
    assert.match(script, /isFolder \? safeDriveUrl\(course\.drive_url\) : driveDownload\(course\.drive_url\)/);
    const dashboardAssetMatch = html.match(/<script src="(app\/guide-dashboard\.js\?v=[^"]+)" defer><\/script>/);
    assert.ok(dashboardAssetMatch, 'le tableau de bord doit être chargé depuis index.html');
    assert.ok(serviceWorker.includes("new URL('./" + dashboardAssetMatch[1] + "', self.location.href)"),
        'le cache hors ligne doit référencer la même version que index.html');
    assert.match(serviceWorker, /cv-ai-report-pdf\.mjs/);
});


test('le clic sur le signalement ouvre la saisie OG ou la vue admin unifiée selon le rôle', () => {
    assert.match(script, /if \(definition\.kind === 'signalement' && dashboardMode === 'admin'\) openAdminSignalements\(\)/);
    assert.match(script, /function openAdminSignalements\(\)/);
    assert.match(script, /guide_signalements\?select=id,guide_email,payload,priority,status,admin_response,created_at/);
    assert.match(script, /doctrine_signalements\?select=id,candidate_email,incident_type,module_id,resource,details,priority,status,admin_response,created_at/);
    assert.match(script, /Toutes les origines/);
    assert.match(script, /Officiers Guides/);
    assert.match(script, /Candidats/);
    assert.match(script, /Enregistrer le traitement/);
    assert.match(script, /processed_by:claims && claims\.sub/);
    assert.match(css, /\.og-dashboard-admin-signalement-controls/);
    assert.match(css, /@media\(max-width:680px\)/);
});

test('la migration harmonise les statuts candidats sans désactiver RLS', async () => {
    const migration = await readFile(new URL('../supabase/guide-admin-signalements-harmonization.sql', import.meta.url), 'utf8');
    assert.match(migration, /add column if not exists admin_response/);
    assert.match(migration, /pending.*submitted/);
    assert.match(migration, /in_review.*action_required.*resolved.*closed/s);
    assert.doesNotMatch(migration, /disable row level security/i);
});

test('la carte Signalement admin affiche une pastille globale pour les trois origines et actualise le compteur', () => {
    assert.match(script, /function refreshAdminSignalementBadge\(badge\)/);
    assert.match(script, /guide_signalements\?select=id,status&limit=500/);
    assert.match(script, /doctrine_signalements\?select=id,status&limit=500/);
    assert.match(script, /question_reports\?select=id,status&limit=500/);
    assert.match(script, /og-dashboard-signalement-badge/);
    assert.match(script, /setInterval\(function \(\) \{[\s\S]*?refreshAdminSignalementBadge\(signalementBadge\)/);
    assert.match(script, /pending === 0/);
});

test('la pastille RETEX ne compte que les fiches non lues et conserve la lecture par administrateur', () => {
    assert.match(script, /function refreshAdminRetexBadge\(badge\)/);
    assert.match(script, /retex_responses\?select=id&limit=2000/);
    assert.match(script, /guide_retex_reports\?select=id&limit=2000/);
    assert.match(script, /doctrine_retex_reads\?select=source,retex_id&limit=10000/);
    assert.match(script, /badge\.hidden = total === 0/);
    assert.match(script, /function markRetexRead\(row, sourceKey, button, state\)/);
    assert.match(script, /on_conflict=admin_id%2Csource%2Cretex_id/);
    assert.match(script, /Marquer comme lu/);
    assert.match(script, /IntersectionObserver/);
    assert.match(script, /intersectionRatio < 0\.1/);
    assert.match(script, /observedSource/);
    assert.match(script, /readObserver\.disconnect\(\)/);
    assert.match(script, /RETEX non lu/);
    assert.match(script, /adminRetexRefreshTimer = setInterval/);
});
test('la migration RETEX lus protège les lectures par RLS et ne désactive jamais RLS', async () => {
    const migration = await readFile(new URL('../supabase/retex-read-status.sql', import.meta.url), 'utf8');
    assert.match(migration, /admin_id uuid not null default auth\.uid\(\)/);
    assert.match(migration, /primary key \(admin_id, source, retex_id\)/);
    assert.match(migration, /enable row level security/);
    assert.match(migration, /doctrine_is_admin\(\)/);
    assert.doesNotMatch(migration, /disable row level security/i);
});

test('la consultation RETEX QCM-MAJOR est réservée aux administrateurs', () => {
    assert.match(script, /function openAdminRetex\(\)/);
    const start = script.indexOf('function openAdminRetex()');
    const end = script.indexOf('function guideFeedbackDialog(kind)', start);
    const adminRetex = script.slice(start, end);
    assert.match(adminRetex, /adminAccess\(\)\.then\(function \(allowed\)/);
    assert.ok(adminRetex.indexOf('if (!allowed || dashboardMode !== \'admin\')') < adminRetex.indexOf('Promise.all([api(sources[sourceKey].query), refreshReadEntries()])'));
    assert.match(adminRetex, /refusée ou indisponible/);
    assert.match(adminRetex, /Exporter la synthèse en PDF/);
    assert.match(adminRetex, /Tous les retours enregistrés/);
    assert.match(script, /else if \(definition\.kind === 'retex' && dashboardMode === 'admin'\) openAdminRetex\(\)/);
    assert.match(script, /else openGuideFeedback\(definition\.kind\)/);
    assert.match(adminRetex, /guide_retex_reports/);
});

test('la consultation administrateur distingue les RETEX QCM-MAJOR et les RETEX des Officiers Guides OG', () => {
    const start = script.indexOf('function openAdminRetex()');
    const end = script.indexOf('function guideFeedbackDialog(kind)', start);
    const adminRetex = script.slice(start, end);
    assert.match(adminRetex, /RETEX QCM-MAJOR/);
    assert.match(adminRetex, /conic-gradient/);
    assert.match(adminRetex, /Commentaires libres/);
    assert.match(adminRetex, /function exportPdf\(\)/);
    assert.match(adminRetex, /RETEX Officier Guide OG/);
    assert.match(adminRetex, /guide_retex_reports\?select=id,user_id,guide_email,payload,priority,status,admin_response,created_at,updated_at/);
    assert.match(adminRetex, /retex_responses\?select=/);
    assert.match(adminRetex, /row\.payload \|\| \{\}/);
    assert.match(adminRetex, /Q11 — Principal point fort de l’application/);
    assert.match(adminRetex, /Q14 — Recommandations pour l’accompagnement BM4/);
    assert.match(adminRetex, /Réponse de l’administration/);
    assert.match(adminRetex, /!\['themes', 'navigation', 'design', 'best_mode', 'scoring_opinion'/);
    assert.match(adminRetex, /'used_report_form', 'recommendation'/);
    assert.match(adminRetex, /Exporter la synthèse en PDF/);
    assert.match(adminRetex, /function makeChart\(question\)/);
    assert.match(adminRetex, /pie-svg/);
    assert.match(adminRetex, /<svg class="pie-svg"/);
    assert.match(adminRetex, /<path d=/);
    assert.match(adminRetex, /print-color-adjust:exact/);
    assert.match(adminRetex, /Facilité d’utilisation/);
    assert.match(adminRetex, /Suivi des candidats/);
    assert.match(adminRetex, /Retours détaillés des Officiers Guides/);
    assert.match(adminRetex, /sources\.guide\.chartQuestions\.some/);
    assert.match(adminRetex, /chartQuestion\[0\] === question\[0\]/);
    assert.match(adminRetex, /pdfChartQuestions\.map\(makeChart\)/);
    assert.match(adminRetex, /Statut de traitement/);
    assert.match(adminRetex, /Réponse de l’administration/);
    assert.match(adminRetex, /adminAccess\(\)\.then\(function \(allowed\)/);
    assert.match(adminRetex, /if \(!allowed \|\| dashboardMode !== 'admin'\)/);
    assert.match(adminRetex, /responses\.hidden = false/);
});


test('les trois indicateurs Fiches soumises, Fiches validées et Dernière activité sont sur une ligne sur ordinateur', () => {
    assert.match(css, /\.og-candidate-workspace \.og-candidate-profile-summary-card \{ order:0; grid-template-columns:repeat\(3,minmax\(0,1fr\)\); \}/);
    assert.match(css, /@media\(max-width:520px\)[\s\S]*?\.og-candidate-workspace \.og-candidate-profile-summary-card \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\); \}/);
    assert.match(css, /@media\(max-width:360px\)[\s\S]*?\.og-candidate-workspace \.og-candidate-profile-summary-card \{ grid-template-columns:minmax\(0,1fr\); \}/);
});


test('le pseudo candidat passe en rouge vif uniquement après rappel QCM envoyé et 17 jours sans reprise', () => {
    assert.match(cohortDashboardScript, /rpc\/get_admin_current_inactivity_reminder_dates/);
    assert.match(cohortDashboardScript, /Object\.assign\(\{ status: 'sent' \}, reminder\)/);
    assert.doesNotMatch(cohortDashboardScript, /qcm_inactivity_emails\?/);
    assert.match(cohortDashboardScript, /reminder\.status === 'sent'/);
    assert.match(cohortDashboardScript, /reminder\.sent_at/);
    assert.match(cohortDashboardScript, /last <= activity/);
    assert.match(cohortDashboardScript, /Date\.now\(\) - activity >= 17 \* 86400000/);
    assert.match(cohortDashboardScript, /anc-cohort-name-inactive-17d/);
    const start = script.indexOf('function renderCandidateProfileDetail(target, candidate)');
    const end = script.indexOf('function openGuideCandidates()', start);
    const profile = script.slice(start, end);
    assert.match(profile, /inactivityEmail\.status === 'sent'/);
    assert.match(profile, /inactivityEmail\.sent_at/);
    assert.match(profile, /lastActivityTimestamp <= notificationActivityTimestamp/);
    assert.match(profile, /Date\.now\(\) - notificationActivityTimestamp >= 17 \* 24 \* 60 \* 60 \* 1000/);
    assert.match(profile, /dashboardMode === 'admin' && inactiveFor17Days/);
    assert.match(profile, /pseudoNode\.classList\.add\('is-inactive-17-days'\)/);
    assert.match(script, /rpc\/get_admin_current_inactivity_reminder_dates/);
    assert.match(script, /Object\.assign\(\{ status: 'sent' \}, reminder\)/);
    assert.doesNotMatch(script, /qcm_inactivity_emails\?/);
    assert.doesNotMatch(script, /status=eq\.sent&sent_at=not\.is\.null/);
    assert.match(css, /\.og-candidate-profile-pseudo\.is-inactive-17-days/);
    assert.match(css, /color:#ff2020/);
});


test('COMPTES UTILISATEURS affiche les pastilles IA et CV dans les interfaces admin et Officier Guide', () => {
    assert.match(script, /function renderMetrics\(\)[\s\S]*?var pendingAiBadge = node\('span', 'og-dashboard-ai-pending-badge og-dashboard-ai-metric-badge'\)/);
    assert.match(script, /function renderMetrics\(\)[\s\S]*?var pendingCvBadge = node\('span', 'og-dashboard-ai-pending-badge og-dashboard-cv-pending-badge'\)/);
    assert.match(script, /card\.append\(pendingAiBadge\)/);
    assert.match(script, /card\.append\(pendingCvBadge\)/);
    assert.match(script, /doctrine_candidate_cvs\?select=candidate_id,storage_path,original_filename,uploaded_at,downloaded_at,downloaded_by&candidate_id=in\.\(/);
    assert.doesNotMatch(script, /doctrine_candidate_cv_downloads/);
    assert.match(script, /pendingAiBadge\.hidden = pendingFicheCount === 0/);
    assert.match(script, /pendingCvBadge\.hidden = pendingCvCount === 0/);
});


test('le suivi global administrateur affiche les cohortes par pseudo Officier Guide', async () => {
    assert.match(script, /rpc\/get_admin_candidate_cohorts/);
    assert.match(script, /COHORTES PAR OFFICIER GUIDE/);
    assert.match(script, /COHORTE — '\s*\+ cohort\.pseudo/);
    assert.match(script, /var candidateById = new Map\(regularCandidates\.map/);
    assert.match(script, /var cohortMap = new Map\(\)/);
    assert.match(script, /candidateById\.get\(String\(assignment\.candidate_id \|\| ''\)\)/);
    assert.match(script, /if \(!candidate \|\| !assignment\.guide_id\) return/);
    assert.match(script, /cohortMap\.get\(key\)\.candidates\.push\(candidate\)/);
    assert.match(script, /appendCandidateContestGroups\(cohortList, cohort\.candidates/);
    assert.match(script, /activeCandidates = contestCandidates/);
    assert.doesNotMatch(script, /CANDIDATS SANS COHORTE/);
    assert.match(script, /showCandidate\(index\)/);
    assert.match(css, /\.og-dashboard-admin-cohort/);
    const migration = await readFile(new URL('../supabase/20261128100000_admin_candidate_cohorts.sql', import.meta.url), 'utf8');
    assert.match(migration, /create or replace function public\.get_admin_candidate_cohorts\(\)/);
    assert.match(migration, /not public\.doctrine_is_admin\(\)/);
    assert.match(migration, /assignment\.guide_id/);
    assert.match(migration, /enable row level security|security definer/i);
    assert.doesNotMatch(migration, /disable row level security/i);
});


test('l’administrateur peut retirer un candidat de sa cohorte sans supprimer ses données', async () => {
    assert.match(script, /function appendCandidateContestGroups\(container, candidateList, onSelect, onRemove\)/);
    assert.match(script, /og-admin-cohort-remove-button/);
    assert.match(script, /rpc\/remove_admin_candidate_from_cohort/);
    assert.match(script, /p_candidate_id: candidateId, p_guide_id: cohort\.guideId/);
    assert.match(script, /Le compte, les données et la progression du candidat seront conservés/);
    assert.match(script, /adminCohortAssignments = \(Array\.isArray\(adminCohortAssignments\)/);
    const migration = await readFile(new URL('../supabase/migrations/20261210170000_admin_remove_candidate_from_cohort.sql', import.meta.url), 'utf8');
    assert.match(migration, /create or replace function public\.remove_admin_candidate_from_cohort/);
    assert.match(migration, /not public\.doctrine_is_admin\(\)/);
    assert.match(migration, /delete from public\.guide_candidates/);
    assert.match(migration, /assignment\.candidate_id = p_candidate_id[\s\S]*assignment\.guide_id = p_guide_id/);
    assert.match(migration, /revoke all on function public\.remove_admin_candidate_from_cohort/);
    assert.match(migration, /grant execute on function public\.remove_admin_candidate_from_cohort\(uuid, uuid\) to authenticated/);
    assert.doesNotMatch(migration, /delete from auth\.users|delete from public\.profiles|disable row level security/i);
    assert.match(css, /\.og-admin-cohort-candidate-row/);
    assert.match(css, /@media \(max-width:520px\)[\s\S]*?\.og-admin-cohort-remove-button/);
});


test('le compte rendu de correction IA affiche les documents réellement transmis comme références', () => {
    assert.match(script, /Références documentaires effectivement transmises à l’IA/);
    assert.match(script, /Contrôles préalables et alertes à vérifier/);
    assert.match(script, /suggestion\.preliminary_checks/);
    assert.doesNotMatch(script, /Télécharger le rapport détaillé \(PDF\)/);
    assert.match(script, /createOfficialBm4Pdf\(report\)/);
    assert.match(script, /var currentWeight = isOral \? 0\.3 : 0\.7/);
    assert.match(script, /fiche de proposition 70 %, fiche support oral 30 %/);
    assert.match(script, /moyenne pondérée/);
    assert.match(script, /suggestion\.reference_sources/);
    assert.match(script, /reference\.category/);
    assert.match(script, /reference\.name/);
});


test('le lancement de la correction IA annonce le croisement avec le dossier et les trois rapports de jury', () => {
    assert.match(script, /Analyse détaillée de la fiche avec le dossier d’exercice, les référentiels EEM\/oral et les rapports du jury/);
    assert.match(script, /Analyse critère par critère et vérification des références documentaires/);
});


test('l’accueil Officier Guide remplace le titre par la bannière responsive fournie', () => {
    assert.match(script, /guideBanner\.src = 'espace-officier-guide\.jpg'/);
    assert.match(script, /guideBanner\.alt = 'Espace Officier Guide'/);
    assert.match(css, /\.og-dashboard-banner \{[^}]*width:100%[^}]*height:clamp\(88px, 11vw, 132px\)[^}]*object-fit:cover/s);
    assert.match(css, /@media \(max-width: 600px\) \{\s*\.og-dashboard-banner \{[^}]*height:clamp\(76px, 21vw, 98px\)/s);
});


test('l’accueil Officier Guide utilise une seule colonne sur ordinateur sans défilement et conserve les notices repliables', async () => {
    const appStyles = await readFile(new URL('../app/styles.css', import.meta.url), 'utf8');
    assert.match(appStyles, /@media \(min-width: 1000px\) and \(min-height: 680px\)/);
    assert.match(appStyles, /body\.og-guide-entry-only \{[\s\S]*?height: 100vh[\s\S]*?overflow: hidden/);
    assert.match(appStyles, /grid-template-columns: minmax\(0, 1fr\)/);
    assert.match(appStyles, /#guideDashboardNav \.og-guide-entry-banner \{[\s\S]*?object-fit: cover/);
    assert.match(appStyles, /\.anc-legal-disclosure:not\(\[open\]\) > \.anc-legal-content \{[\s\S]*?display: none !important/);
    assert.match(appStyles, /\.anc-legal-disclosure\[open\] > \.anc-legal-content \{[\s\S]*?display: block/);
    assert.match(appStyles, /grid-template-rows: 48px minmax\(0, 1fr\)/);
});


test('les CV déposés sont signalés par candidat et les pastilles disparaissent après téléchargement', () => {
    assert.match(script, /function appendCandidateCvBadge\(parent, candidate\)/);
    assert.match(script, /CV déposé/);
    assert.match(script, /function refreshCandidateCvBadges\(candidateId\)/);
    assert.match(script, /refreshCandidateCvBadges\(candidateId\)/);
    assert.match(script, /data-cv-badge-candidate-id/);
    assert.match(script, /Suivi CV/);
    assert.match(script, /appendCandidateCvBadge\(button, candidate\)/);
    assert.match(cohortDashboardScript, /function hasPendingCv\(candidate\)/);
    assert.match(cohortDashboardScript, /anc-cohort-cv-badge/);
    assert.match(cohortDashboardScript, /downloaded_at,downloaded_by&candidate_id=in\.\(/);
});

test('le tableau administrateur retire la pastille CV après téléchargement par l’Officier Guide', () => {
    assert.match(cohortDashboardScript, /return !!cv && !\(cv\.downloaded_at && cv\.downloaded_by\)/);
    assert.match(cohortDashboardScript, /downloaded_at,downloaded_by&candidate_id=in\.\(/);
    assert.doesNotMatch(cohortDashboardScript, /doctrine_candidate_cv_downloads/);
});

test('la pastille rouge COMPTES UTILISATEURS signale uniquement les CV non téléchargés', () => {
    const start = script.indexOf('function renderMetrics()');
    const end = script.indexOf('function openAdminSignalements()', start);
    const metrics = script.slice(start, end);
    assert.match(metrics, /var pendingCvCount = Object\.keys\(candidateCvs\)/);
    assert.match(metrics, /!hasDownloadedCv\(candidateId, candidateCvs\[candidateId\]\)/);
    assert.match(metrics, /og-dashboard-cv-pending-badge/);
    assert.match(metrics, /pendingAiBadge|pendingFicheCount|og-dashboard-ai-metric-badge/);
    assert.match(metrics, /pendingAiCorrectionCount\(candidate\)/);
    assert.match(script, /refreshCandidateCvBadges\(candidateId\)/);
    assert.match(script, /await api\('rpc\/doctrine_mark_candidate_cv_downloaded'/);
});


test('l’ordre final des actions administrateur place Année avant Spécialité et Retirer du cache avant Débloquer', () => {
    const finalRules = css.slice(css.lastIndexOf('/* CORRECTIF FINAL — ordre explicite'));
    assert.match(finalRules, /button\.admin-year-btn/);
    assert.match(finalRules, /grid-template-columns:minmax\(0,1fr\) 170px 170px/);
    assert.match(finalRules, /admin-delete-btn:not\(\.admin-account-block-btn\)/);
    assert.match(finalRules, /admin-account-block-btn/);
    assert.match(finalRules, /@media \(max-width: 520px\)/);
});


test('le contrôle CV distingue strictement les référentiels BM4 et ODS', () => {
    assert.match(script, /var cvContestType = candidateContestInfo\(candidate\.candidate \|\| \{\}\)\.key === 'ODS' \? 'ODS' : 'BM4'/);
    assert.match(script, /contest_type: cvContestType/);
    assert.match(script, /Résultat du contrôle IA — CV ' \+ \(review\.contest_type === 'ODS' \? 'ODS' : 'BM4'\)/);
    assert.match(correctionFunction, /const ODS_CV_REVIEW_PROMPT = \[/);
    assert.match(correctionFunction, /absence absolue de photo de profil/);
    assert.match(correctionFunction, /absence de données personnelles/);
    assert.match(correctionFunction, /six piliers/);
    assert.match(correctionFunction, /TEST DES 40 SECONDES/);
    assert.match(correctionFunction, /isOdsCv \? ODS_CV_REVIEW_PROMPT : CV_REVIEW_PROMPT/);
    assert.match(correctionFunction, /if \(isOdsCv\) odsJuryReferences = await getOdsJuryReferenceDocuments\(database\)/);
    assert.match(correctionFunction, /\.from\("ressources_drive"\)/);
    assert.match(correctionFunction, /\.eq\("concours", "ODS"\)/);
    assert.match(correctionFunction, /\.eq\("module_num", 1\)/);
    assert.match(correctionFunction, /\.eq\("dossier_drive", "06 - Rapport jury"\)/);
    assert.match(correctionFunction, /Tous les rapports officiels des jurys ODS présents dans le dossier/);
    assert.match(correctionFunction, /CROISEMENT OBLIGATOIRE AVEC LES RAPPORTS ODS/);
    assert.match(correctionFunction, /contest_type: contestType/);
    assert.match(cvReportPdf, /RAPPORT DE CONTROLE DU CV - ' \+ contestType/);
    assert.match(cvReportPdf, /Evaluation des six piliers ODS/);
    assert.match(html, /guide-dashboard\.js\?v=20261213-ODS-CV-PREVIEW-EDIT-1/);
    assert.match(serviceWorker, /bm4-shell-v245/);
});


test('le suivi ODS possède sa progression et ses six piliers sans modifier le suivi BM4', async () => {
    const dashboard = await readFile(new URL('../app/guide-dashboard.js', import.meta.url), 'utf8');
    assert.match(dashboard, /select\.id = 'og-ods-tracking-stage-' \+ trackingCandidateId \+ '-' \+ \(index \+ 1\)/);
    assert.match(dashboard, /select\.name = 'ods_tracking_stage_' \+ trackingCandidateId \+ '_' \+ \(index \+ 1\)/);
    assert.match(dashboard, /level\.id = 'og-ods-tracking-pillar-' \+ trackingCandidateId \+ '-' \+ \(index \+ 1\)/);
    assert.match(dashboard, /level\.name = 'ods_tracking_pillar_' \+ trackingCandidateId \+ '_' \+ \(index \+ 1\)/);
    assert.match(dashboard, /levelLabel\.htmlFor = level\.id/);
    assert.match(dashboard, /notes\.id = 'og-ods-pillar-notes-' \+ trackingCandidateId/);
    assert.match(dashboard, /notes\.name = 'ods_pillar_notes_' \+ trackingCandidateId/);
    assert.match(dashboard, /notesLabel\.htmlFor = notes\.id/);
    const migration = await readFile(new URL('../supabase/patches/2026-12-07-ods-guide-tracking.sql', import.meta.url), 'utf8');
    const profileStart = script.indexOf('function renderCandidateProfileDetail(target, candidate)');
    const profileEnd = script.indexOf('function openGuideCandidates()', profileStart);
    const profile = script.slice(profileStart, profileEnd);
    assert.match(profile, /var isOdsCandidate = contestInfo\.key === 'ODS'/);
    assert.match(profile, /if \(isOdsCandidate\)[\s\S]*?Progression du parcours ODS/);
    assert.match(profile, /else \{[\s\S]*?Progression des modules 1 à 7[\s\S]*?Suivi d’admission/);
    assert.match(script, /ODS_TRACKING_STAGES/);
    assert.match(script, /ODS_PILLARS/);
    assert.match(script, /Réalisations et résultats obtenus/);
    assert.match(script, /Résolution de problèmes/);
    assert.match(script, /Analyse et capacité de synthèse/);
    assert.match(script, /Commandement et leadership/);
    assert.match(script, /Travail en équipe et coopération/);
    assert.match(script, /Expertise professionnelle/);
    assert.match(script, /candidate_admission_tracking\?select=candidate_id,ods_progress,ods_pillars/);
    assert.match(script, /Chargement du suivi impossible[\s\S]*?éviter d’écraser des données existantes/);
    assert.match(script, /candidate\.odsTrackingAvailable = odsTrackingAvailable/);
    assert.match(script, /ods_progress: nextProgress, ods_pillars: nextPillars/);
    assert.match(migration, /add column if not exists ods_progress jsonb/);
    assert.match(migration, /add column if not exists ods_pillars jsonb/);
    assert.match(migration, /politiques RLS existantes[\s\S]*?conservées/);
    assert.doesNotMatch(migration, /disable row level security/i);
    assert.match(css, /\.og-ods-tracking/);
    assert.match(html, /guide-dashboard\.js\?v=20261213-ODS-CV-PREVIEW-EDIT-1/);
    assert.match(serviceWorker, /bm4-shell-v245/);
});

test('les niveaux de la bibliothèque OG utilisent un summary natif sans contrôle interactif imbriqué', () => {
    const start = script.indexOf("var group = node('details', 'og-dashboard-library-level-group')");
    const end = script.indexOf("if (!levelRows.length)", start);
    const levelGroup = script.slice(start, end);
    assert.match(levelGroup, /var summary = node\('summary', 'og-dashboard-library-level-heading'\)/);
    assert.match(levelGroup, /var levelCount = node\('span', 'og-dashboard-library-level-count'/);
    assert.match(levelGroup, /summary\.append\(levelTitle, levelCount\)/);
    assert.doesNotMatch(levelGroup, /node\('button'[^\n]*og-dashboard-library-level-count/);
    assert.doesNotMatch(levelGroup, /summary\.addEventListener\('click'/);
    assert.match(levelGroup, /group\.append\(summary\)/);
});


test('les indicateurs et la file d’actions ODS sont calculés à partir des dernières versions sans toucher au BM4', async () => {
    assert.match(script, /function latestOdsSubmissionRows\(odsCandidateIds\)/);
    assert.match(script, /function renderOdsIndicators\(\)/);
    assert.match(script, /dashboardMode !== 'admin' \|\| adminCohortAssignments\.some/);
    assert.match(script, /return isOds && isInCohort/);
    assert.match(script, /CANDIDATS ODS/);
    assert.match(script, /ACTIVITÉ ENGAGÉE/);
    assert.match(script, /TRAVAUX DÉPOSÉS/);
    assert.match(script, /ACTIONS À EXAMINER/);
    assert.match(script, /type_document=in\.\(cv,synthese,question_associee\)/);
    assert.match(script, /odsSubmissionsRequest/);
    assert.match(script, /latestOdsSubmissionRows\(odsCandidateIds\)/);
    assert.match(script, /odsCandidateToOpen = String\(row\.user_id\)/);
    assert.match(script, /odsCandidateToOpen = null/);
    assert.match(script, /diagnostic_ia_termine/);
    assert.match(script, /a_revoir_og/);
    assert.match(css, /\.og-ods-dashboard-indicators/);
    assert.match(css, /\.og-ods-indicator-grid/);
    assert.match(html, /guide-dashboard\.js\?v=20261213-ODS-CV-PREVIEW-EDIT-1/);
    assert.match(serviceWorker, /bm4-shell-v245/);
    assert.doesNotMatch(script, /disable row level security/i);
});

test('le compteur administrateur par concours ne compte que les candidats 2027', () => {
    assert.match(script, /var latestYearCandidateCount = regularCandidates\.filter\(function \(candidate\) \{[\s\S]*?Number\(candidate\.candidate && candidate\.candidate\.annee\) === 2027/);
    assert.match(script, /TOTAL CANDIDATS 2027 — ' \+ latestYearCandidateCount \+ ' candidat\(s\)/);
    assert.match(script, /var currentYearCandidates = dashboardMode === 'admin'[\s\S]*?annee\) === 2027/);
});

test('les candidats BM4 sont répartis par année dans des accordéons repliés par défaut', () => {
    assert.match(script, /definition\.key === 'BM4'[\s\S]*?var years = Array\.from\(new Set\(matches\.map/);
    assert.match(script, /var yearSection = node\('details', 'og-dashboard-candidate-group og-dashboard-admin-year-group'\)/);
    assert.match(script, /yearSection\.open = false/);
    assert.match(script, /section\.open = false/);
    assert.match(script, /candidate\.candidate && candidate\.candidate\.annee/);
});

test('les actions de pilotage Officier Guide restent visibles immédiatement avec une cohorte vide', () => {
    const buildStart = script.indexOf('function build() {');
    const statusAppend = script.indexOf('panel.append(statusNode);', buildStart);
    const metricsRender = script.indexOf('renderMetrics();', statusAppend);
    const rootAppend = script.indexOf('root.append(panel);', statusAppend);
    assert.ok(metricsRender > statusAppend && metricsRender < rootAppend,
        'les indicateurs doivent être rendus dès la construction du tableau de bord');
    for (const label of [
        'COMPTES UTILISATEURS', 'À ACCOMPAGNER', 'SUIVI QCM-MAJOR',
        'RATTACHER UN CANDIDAT', 'RETOUR D’EXPÉRIENCE OFFICIER GUIDE',
        'SIGNALEMENT OFFICIER GUIDE'
    ]) assert.ok(script.includes(label), 'action absente : ' + label);
    assert.match(script, /String\(candidates\.length\)/);
    assert.match(script, /function openAssignCandidateDialog\(\)/);
    assert.match(script, /function openGuideFeedback\(kind\)/);
});


test('la dernière activité d’un candidat tient compte des résultats QCM datés', () => {
    assert.match(script, /function candidateLastActivity\(candidate\)/);
    assert.match(script, /qcmResults\(candidate \|\| \{\}\)\.forEach\(function \(result\) \{ dates\.push\(result\.created_at\); \}\)/);
    assert.match(script, /var activity = Date\.parse\(candidateLastActivity\(candidate\) \|\| ''\)/);
    assert.match(script, /var lastActivity = candidateLastActivity\(candidate\)/);
    assert.match(script, /Math\.max\.apply\(null, timestamps\)/);
});


test('le suivi global distingue visuellement les cohortes, leurs parcours et la fiche candidat', () => {
    assert.match(css, /Mise en forme du suivi global : cohortes, sous-parcours et fiche candidat/);
    assert.match(css, /\.og-dashboard-admin-cohort-contest > summary/);
    assert.match(css, /\.og-admin-cohort-candidate-row/);
    assert.match(css, /\.og-candidate-list-dialog \.og-candidate-profile-summary-card/);
    assert.match(css, /\.og-candidate-list-dialog \.og-candidate-admin-code/);
    assert.match(css, /@media\(max-width:520px\)[\s\S]*?\.og-dashboard-admin-cohort \.og-admin-cohort-candidate-row/);
});


test('la suppression administrateur du compte exige confirmation et contrôle serveur', async () => {
    const deletion = await readFile(new URL('../supabase/functions/admin-delete-account/index.ts', import.meta.url), 'utf8');
    const config = await readFile(new URL('../supabase/config.toml', import.meta.url), 'utf8');
    assert.match(script, /ATTENTION — SUPPRESSION DÉFINITIVE/);
    assert.match(script, /functionsApi\('\/functions\/v1\/admin-delete-account'/);
    assert.match(script, /result\.deleted !== true/);
    assert.match(script, /Aucun retrait du candidat de la liste n’a été effectué/);
    assert.match(deletion, /callerClient\.rpc\("doctrine_is_admin"\)/);
    assert.match(deletion, /auth\.admin\.deleteUser\(targetId, false\)/);
    assert.match(deletion, /caller\.id === targetId/);
    assert.match(deletion, /SUPABASE_SERVICE_ROLE_KEY/);
    assert.match(config, /\[functions\.admin-delete-account\]\s+verify_jwt = true/);
    assert.doesNotMatch(deletion, /Access-Control-Allow-Origin["']?,\s*["']\*["']/);
});


test('le parcours CV ODS compare l’original, permet la modification et impose une prévisualisation avant téléchargement', () => {
    assert.match(script, /ods-document-proxy\?submission_id=/);
    assert.match(script, /CV original — lecture seule/);
    assert.match(script, /Proposition corrigée — aperçu PDF/);
    assert.match(script, /Texte modifiable de la proposition de CV ODS/);
    assert.match(script, /Actualiser la prévisualisation/);
    assert.match(script, /Modifications non encore prévisualisées : actualisez l’aperçu avant de télécharger/);
    assert.match(script, /Télécharger le CV ODS corrigé \(PDF\)/);
    assert.match(css, /\.og-ods-cv-editor-dialog/);
    assert.match(css, /\.og-ods-cv-editor-frame/);
});
