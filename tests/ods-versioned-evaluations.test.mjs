import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [migration, cvViewer, multiContest, guideDashboard, html, serviceWorker, correctionFunction] = await Promise.all([
    readFile(new URL('../supabase/patches/2026-12-08-ods-versioned-qualitative-evaluations.sql', import.meta.url), 'utf8'),
    readFile(new URL('../viewer/module6-cv.js', import.meta.url), 'utf8'),
    readFile(new URL('../app/multi-contest.js', import.meta.url), 'utf8'),
    readFile(new URL('../app/guide-dashboard.js', import.meta.url), 'utf8'),
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
    readFile(new URL('../sw.js', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/functions/correct-fiche-ai/index.ts', import.meta.url), 'utf8')
]);

test('le patch ODS est additif, réutilise doctrine_submissions et conserve RLS', () => {
    assert.match(migration, /alter table public\.doctrine_submissions[\s\S]*add column if not exists version_number/i);
    assert.match(migration, /add column if not exists ai_diagnostic jsonb/i);
    assert.match(migration, /add column if not exists og_review jsonb/i);
    assert.match(migration, /create unique index if not exists doctrine_submissions_ods_version_unique/i);
    assert.match(migration, /alter table public\.doctrine_submissions enable row level security/i);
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

test('le dépôt du CV ODS crée une version tout en conservant le miroir historique du module 6', () => {
    assert.match(cvViewer, /window\.ANC_CONCOURS === 'ODS'/);
    assert.match(cvViewer, /uploadOdsCvVersion\(token, candidateId, file\)/);
    assert.match(cvViewer, /storage\/v1\/object\/anc-submissions/);
    assert.match(cvViewer, /type_document: 'cv'/);
    assert.match(cvViewer, /version_number/);
    assert.match(cvViewer, /uploadLegacyCv\(token, candidateId, file\)/);
    assert.match(cvViewer, /doctrine_candidate_cvs\?on_conflict=candidate_id/);
    assert.match(cvViewer, /if \(window\.ANC_CONCOURS === 'ODS'[\s\S]*?return uploadOdsCvVersion[\s\S]*?var path = candidateId \+ '\/cv\.pdf'/);
});

test('les notes de synthèse et questions associées affichent l’historique des versions ODS', () => {
    assert.match(multiContest, /function refreshOdsSubmissionHistory\(form\)/);
    assert.match(multiContest, /type_document=in\.\(cv,synthese,question_associee\)/);
    assert.match(multiContest, /Version V' \+ saved\.version_number/);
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
    assert.match(guideDashboard, /cvContestType === 'ODS'[\s\S]*?ai_diagnostic: review/);
    assert.match(guideDashboard, /doctrine_submissions\?select=id,type_document,version_number/);
});

test('les changements d’interface sont cache-bustés et le cache PWA est renouvelé', () => {
    assert.match(html, /viewer\/module6-cv\.js\?v=20261208-ODS-VERSIONS-1/);
    assert.match(html, /multi-contest\.js\?v=20261208-ODS-VERSIONS-1/);
    assert.match(html, /guide-dashboard\.js\?v=20261208-ODS-VERSIONS-1/);
    assert.match(html, /guide-dashboard\.css\?v=20261208-ODS-VERSIONS-1/);
    assert.match(serviceWorker, /bm4-shell-v192/);
});

test('le contrôle ODS CV conserve son référentiel jury dédié ; aucune règle ODS ne remplace le barème BM4', () => {
    assert.match(correctionFunction, /const ODS_CV_REVIEW_PROMPT = \[/);
    assert.match(correctionFunction, /CROISEMENT OBLIGATOIRE AVEC LES RAPPORTS ODS/);
    assert.match(guideDashboard, /proposition\.grade \* 0\.7 \+ oral\.grade \* 0\.3/);
    assert.match(guideDashboard, /fiche de proposition 70 %, fiche support oral 30 %/);
});
