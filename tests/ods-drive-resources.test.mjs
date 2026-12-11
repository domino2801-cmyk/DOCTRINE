import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const [migration, titlePatch, script, module1Script, html, css, multiContestScript, orderPatch] = await Promise.all([
    readFile(new URL('../supabase/ods-drive-resources.sql', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/patches/2026-12-04-ods-jury-report-titles.sql', import.meta.url), 'utf8'),
    readFile(new URL('../app/ods-resources.js', import.meta.url), 'utf8'),
    readFile(new URL('../app/ods-module1.js', import.meta.url), 'utf8'),
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
    readFile(new URL('../app/styles.css', import.meta.url), 'utf8'),
    readFile(new URL('../app/multi-contest.js', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/patches/2026-12-11-ods-exercise-order.sql', import.meta.url), 'utf8')
]);

test('les ressources ODS restantes sont structurées par module et inscrites dans la liste blanche Drive', () => {
    const resourceRows = migration.match(/\(\s*(?:1|2|5|6), '/g) || [];
    assert.equal(resourceRows.length, 11);
    assert.doesNotMatch(migration, /Note d''inscription Concours ODS 2027|Circulaire ODS \(COA - CTA\) 2026|NDS Épreuves d''admissibilité ODS 2026|Présentation Focus ODS|Conseils de préparation au concours ODS/);
    assert.doesNotMatch(migration, /Trame officielle Dossier RAEP \(Modèle [AB]\)|ODS 2026 — Guide CV & Lettre de motivation \(Support [12]\)/);
    assert.match(migration, /insert into public\.doctrine_drive_resources \(drive_folder_id, title\)/i);
    assert.match(migration, /on conflict \(drive_id\) do nothing/i);
});

test('le patch remplace les anciennes cartes ODS et autorise le lien unique dans la visionneuse', async () => {
    const patch = await readFile(new URL('../supabase/patches/2026-12-04-ods-module1-document-swap.sql', import.meta.url), 'utf8');
    assert.match(patch, /delete from public\.ressources_drive[\s\S]*concours = 'ODS'[\s\S]*module_num = 1/);
    assert.match(patch, /1KF34njOOsDFRuc0KBaFRVQzLGOTQMDdL/);
    assert.match(patch, /1784I6_EHxONpKuYseoR5eHOiV1IIonNz/);
    assert.match(patch, /values \('1-Tk4g_heE2m8Cm_AEIa8ju3CaDnj_zLB', 'Document ODS', true\)/);
});

test('la table ODS applique les rôles et réserve les écritures à l’administration', () => {
    assert.match(migration, /alter table public\.ressources_drive enable row level security/i);
    assert.match(migration, /role_requis = 'candidat'[\s\S]*doctrine_is_guide\(\)/i);
    assert.match(migration, /for all to authenticated[\s\S]*doctrine_is_admin\(\)/i);
    assert.match(migration, /preview_url = 'https:\/\/drive\.google\.com\/file\/d\/' \|\| drive_id/i);
});

test('les rapports de jury ODS gardent leurs IDs et reçoivent les années demandées', () => {
    assert.match(migration, /'2023', 'PDF', '13WNI9JfxZTtZ0AE1k6uaqQQIsbEDRHXW', 6/);
    assert.match(migration, /'2025', 'PDF', '1ZaVtyi6G042KdD_7_vD0gmEbBZNi_IVF', 8/);
    assert.match(migration, /'2024', 'PDF', '1_9yI8qvCOT6xFofyrCWRUKvf1sgTsLrh', 7/);
    assert.match(migration, /'2026', 'PDF', '1ndU9gDQFI8JcTBsHR9gpZ1xY6dKx3Rgn', 9/);
    assert.doesNotMatch(migration, /Année [BCD]/);
    assert.match(titlePatch, /update public\.ressources_drive/);
    assert.match(titlePatch, /update public\.doctrine_drive_resources/);
    assert.match(titlePatch, /1ZaVtyi6G042KdD_7_vD0gmEbBZNi_IVF' then 'Rapport du jury ODS 2025/);
    assert.match(titlePatch, /1_9yI8qvCOT6xFofyrCWRUKvf1sgTsLrh' then 'Rapport du jury ODS 2024/);
    assert.doesNotMatch(titlePatch, /Année [BCD]/);
    assert.match(script, /function displayTitle\(resource, moduleNum\)/);
    assert.match(script, /resource\.dossier_drive === '06 - Rapport jury'/);
    assert.match(script, /if \(isJuryReport \|\| !resource\.format_fichier\) return resource\.titre/);
    assert.match(script, /moduleRows\.sort\(function \(a, b\) \{ return juryReportYear\(a\) - juryReportYear\(b\); \}\)/);
    assert.match(css, /\.modal-content \.ods-jury-reports ul\s*\{\s*grid-template-columns: repeat\(auto-fit,/);
});

test('le patch remet les rapports ODS dans l’ordre chronologique en base', async () => {
    const orderPatch = await readFile(new URL('../supabase/patches/2026-12-05-ods-jury-report-order.sql', import.meta.url), 'utf8');
    assert.match(orderPatch, /13WNI9JfxZTtZ0AE1k6uaqQQIsbEDRHXW' then 6/);
    assert.match(orderPatch, /1_9yI8qvCOT6xFofyrCWRUKvf1sgTsLrh' then 7/);
    assert.match(orderPatch, /1ZaVtyi6G042KdD_7_vD0gmEbBZNi_IVF' then 8/);
    assert.match(orderPatch, /1ndU9gDQFI8JcTBsHR9gpZ1xY6dKx3Rgn' then 9/);
    assert.match(orderPatch, /where concours = 'ODS'[\s\S]*and module_num = 1/);
});

test('le patch retire les quatre modèles RAEP et supports CV ODS', async () => {
    const removalPatch = await readFile(new URL('../supabase/patches/2026-12-05-ods-remove-raep-cv-templates.sql', import.meta.url), 'utf8');
    for (const driveId of [
        '18itzZiNOP8-fPvk_ThFAwk6b1Dj5lwLc',
        '1MVTOHVF2wUHUMttuqnL1xd2P17bRXo_R',
        '1Ed4yxZXyGLIGIKrp_SmECdfNYOCByx0Z',
        '1yOdtEbyWUpTiL6Yl8n4Oet-QIBlVTNpg'
    ]) {
        assert.ok(removalPatch.includes(driveId));
    }
    assert.match(removalPatch, /delete from public\.ressources_drive[\s\S]*module_num = 5/);
    assert.match(removalPatch, /delete from public\.doctrine_drive_resources/);
});

test('le patch retire uniquement le support PPTX ODS de préparation orale', async () => {
    const removalPatch = await readFile(new URL('../supabase/patches/2026-12-05-ods-remove-oral-pptx.sql', import.meta.url), 'utf8');
    assert.match(removalPatch, /1w_kogvkRaaZ2diQuM3Yoghpi8HZDxjKi/);
    assert.match(removalPatch, /delete from public\.ressources_drive[\s\S]*concours = 'ODS'[\s\S]*module_num = 6/);
    assert.match(removalPatch, /delete from public\.doctrine_drive_resources/);
});

test('les ressources s’ouvrent par la visionneuse sécurisée dans les modules ODS fournis', () => {
    for (const moduleNum of [1, 5, 6]) {
        assert.ok(html.includes('data-ods-resources="' + moduleNum + '"'));
    }
    assert.match(script, /window\.DoctrineViewer[\s\S]*openDrive\(resource\.preview_url/);
    assert.match(script, /ressources_drive\?select=/);
});

test('le module 1 ODS reprend les cartes et accordéons BM4 avec ses ressources séparées', () => {
    assert.match(html, /class="dossier-item ods-module1-card"[\s\S]*1\.1\. Présentation et conditions d’accès/);
    assert.match(html, /data-ods-folder="01 - Présentation ODS"/);
    assert.match(html, /data-ods-folder="06 - Rapport jury"/);
    const odsModule1Start = html.indexOf('<section class="ods-content" data-ods-module="1"');
    const odsModule2Start = html.indexOf('<section class="ods-content" data-ods-module="2"');
    const odsModule1 = html.slice(odsModule1Start, odsModule2Start);
    assert.doesNotMatch(odsModule1, /Méthodologie des épreuves écrites|Méthodologie de la note de synthèse|Méthodologie de la Question Associée|data-ods-source-module/);
    assert.match(html, /id="ods-module1-guide"/);
    assert.match(html, /app\/ods-module1\.js\?v=/);
    assert.match(module1Script, /Points d’analyse communs aux voies COA et CTA/);
    assert.match(module1Script, /600 mots ± 15 %/);
    assert.match(module1Script, /Fiche spécialité : /);
    assert.doesNotMatch(odsModule1, /Rétroplanning de campagne|Afficher les étapes de préparation|data-ods-complete="1"|data-ods-completion-status="1"/);
    assert.match(script, /resource\.dossier_drive === container\.dataset\.odsFolder/);
    assert.match(script, /container\.dataset\.odsFolderTitle \|\| folder/);
});

test('le module 5 ODS sépare le RAEP du CV en deux cartes assorties au portail', () => {
    const odsModule5Start = html.indexOf('<section class="ods-content" data-ods-module="5"');
    const odsModule5End = html.indexOf('</section>', odsModule5Start);
    const odsModule5 = html.slice(odsModule5Start, odsModule5End);
    assert.ok(odsModule5Start >= 0 && odsModule5End > odsModule5Start);
    assert.equal((odsModule5.match(/class="dossier-item ods-module5-card"/g) || []).length, 3);
    assert.match(odsModule5, /5\.1 - Le RAEP[\s\S]*CONCERTO[\s\S]*data-ods-folder="04 - Le RAEP" data-ods-hide-folder-title="true"/);
    assert.doesNotMatch(odsModule5, /5\.1\. Guide RAEP/);
    assert.match(odsModule5, /5\.2 - CV et lettre de motivation[\s\S]*VOUS \/ MOI \/ NOUS[\s\S]*data-ods-folder="05 - cv ods" data-ods-hide-folder-title="true"/);
    assert.doesNotMatch(odsModule5, /5\.2\. CV et lettre de motivation/);
    assert.match(odsModule5, /5\.3\. Dépôt pour validation hiérarchique[\s\S]*<form class="ods-submission-form" data-document-submission>[\s\S]*<select name="type_document" required>[\s\S]*Dossier RAEP[\s\S]*CV[\s\S]*Lettre de motivation[\s\S]*name="dossier_ref"[\s\S]*name="file"[\s\S]*Déposer mon document/);
    assert.match(css, /\.modal-content \.ods-module5-cards\s*\{\s*display: grid/);
    assert.match(css, /\.modal-content \.ods-content \.ods-module5-card,\s*\.modal-content \.ods-content \.ods-module6-card\s*\{/);
    assert.match(css, /\.modal-content \.ods-module5-card \.ods-submission-form\s*\{/);
    assert.match(script, /container\.dataset\.odsHideFolderTitle !== 'true'/);
    assert.match(script, /if \(moduleNum !== 1 && !container\.dataset\.odsFolder\)/);
});

test('les dix dossiers et exercices ODS sont présentés dans l’ordre demandé', () => {
    const odsModule3Start = html.indexOf('<section class="ods-content" data-ods-module="3"');
    const odsModule3End = html.indexOf('</section>', odsModule3Start);
    const odsModule3 = html.slice(odsModule3Start, odsModule3End);
    assert.ok(odsModule3Start >= 0 && odsModule3End > odsModule3Start);
    assert.match(odsModule3, /<article class="dossier-item ods-module3-card">[\s\S]*Dossiers et exercices écrits ODS[\s\S]*data-ods-exercise-folders[\s\S]*for="odsWritingDraft"[\s\S]*id="odsWritingDraft"[\s\S]*id="odsWordCount"/);
    assert.match(multiContestScript, /source_kind=eq\.file/);
    const names = ['01_Drones.pdf','02_EconomieGuerre.pdf','03_Information.pdf','04_Espace.pdf','05_Climat.pdf','06_GrandsFonds.pdf','07_IA.pdf','08_RH_Reserve.pdf','09_Indo_Pacifique.pdf','10_Defense_Europeenne.pdf'];
    let previous = -1;
    for (const name of names) {
        const position = orderPatch.indexOf(name);
        assert.ok(position > previous, 'Ordre ODS incorrect pour ' + name);
        previous = position;
    }
});

test('les dix dossiers Questions ouvertes ODS sont présentés dans un second accordéon après la synthèse', async () => {
    const exerciseScript = await readFile(new URL('../app/ods-exercise-folders.js', import.meta.url), 'utf8');
    assert.match(exerciseScript, /heading\.textContent = 'Dossier pour exercice de synthèse'/);
    assert.match(exerciseScript, /questionHeading\.textContent = 'Dossier pour exercice Questions ouvertes'/);
    assert.match(exerciseScript, /accordion\.open = false[\s\S]*questionAccordion\.open = false/);
    const ids = ['1pSltMHPx2X8dtVqiEhEq-Hc0ESp7Gtks','1LFDdpKE9ei3TYrto-iBavRy67NdLMoCx','17S1RBFZRGPcDHIhq4HNjqYHNb4rzHxIC','1CIrp2NbTfnlaFOeCsBPBayMwjI7G6Rsl','1V42ZCQu3fkR2ta4T6mF1f1vGpJbazEHR','1hEvIKFoCUKd_zMEuc4_5cHimon8MhNL8','1rTpja6AESgFBt65HgB0OGvLeK5ShtWUp','1kTAigAzUtp95uUlVlPsxJwx27f7DkkxC','1DlpgQcoaYpmjVLpeUlx1wjLkh9jJwMl_','1cmclIWyLEDmVfByGClqjZO4wiXLetFQs'];
    assert.equal((exerciseScript.match(/label":"Questions ouvertes — Dossier/g) || []).length, 10);
    for (const id of ids) assert.ok(exerciseScript.includes(id), 'PDF Questions ouvertes manquant : ' + id);
});

test('le contenu et le dépôt des copies ODS du module 4 sont regroupés dans une carte', () => {
    const odsModule4Start = html.indexOf('<section class="ods-content" data-ods-module="4"');
    const odsModule4End = html.indexOf('</section>', odsModule4Start);
    const odsModule4 = html.slice(odsModule4Start, odsModule4End);
    assert.ok(odsModule4Start >= 0 && odsModule4End > odsModule4Start);
    assert.match(odsModule4, /<details class="ods-corrections-accordion">[\\s\\S]*<summary>Correction fiche de synthèse<\\/summary>[\\s\\S]*class="og-course-links ods-writing-corrections"/);
    assert.match(odsModule4, /<details class="ods-question-open-corrections-accordion">[\\s\\S]*<summary>Correction questions ouvertes<\\/summary>[\\s\\S]*ods-question-open-corrections/);
    const questionCorrectionIds = ["1TnzNiPePyJl1IMO7EKjx9ycvy0u9BkZq","1jMMe-JZ1pSnC37bSmZKitz0OhJ48jsMO","1pzCfi7ZlnTmtSL74HSQ2Y1u5MbNW2iX3","1rL2FXzlv1As5YIq1W8QN0AutF7QZaKdf","1KjdOQvYukmoPALpUvg_f10SjKpEK6ysE","17ysMasDRWyoEvYroPnt6wVKUT-VvuMS7","1Ut6ATF9Mxr_JwZhPhK_aWF0ComcJpWZh","19t67PoJsL225pYU1VgH-d_cOHYQr90zJ","1vpacks6eheOCTEH2R5QyyKQTX8XQxj-d","1BXyNUJIaCUDgraQ5c22ehV20Q95Q3xgl"];
    for (const id of questionCorrectionIds) assert.ok(odsModule4.includes(id), 'Corrigé questions ouvertes manquant : ' + id);
    assert.match(css, /\.ods-corrections-accordion\[open\] > summary::after/);
    assert.match(html, /styles\.css\?v=20261211-ODS-QO-CORRECTIONS-1/);
    assert.match(odsModule4, /<article class="dossier-item ods-module4-card">[\s\S]*Grilles, corrigés et dépôt des copies ODS[\s\S]*70 % pour le fond et 30 % pour la forme[\s\S]*<form class="ods-submission-form" data-document-submission>/);
    assert.match(odsModule4, /name="type_document" required[\s\S]*Note de synthèse[\s\S]*Question associée[\s\S]*Dissertation \/ production écrite[\s\S]*Support oral/);
    assert.match(odsModule4, /Dossier d’exercice correspondant au sujet[\s\S]*select name="dossier_ref"[\s\S]*Copie \(PDF, DOC ou DOCX, 20 Mo maximum\)[\s\S]*name="file"[\s\S]*Transmettre à mon Officier Guide/);
    assert.match(css, /\.modal-content \.ods-content \.ods-module4-card,/);
    assert.match(css, /\.modal-content \.ods-module4-card \.ods-submission-form,\s*\.modal-content \.ods-module5-card \.ods-submission-form\s*\{/);
    assert.ok(odsModule4.indexOf('1Hy5_pjtHxxS1tY2BcTJQ75aG6Q9rRmn9') > -1, 'Ordre des corrections ODS incorrect : 1');
    assert.ok(odsModule4.indexOf('1yu_dd_PErFEp6zOLJ2c9tqw_FTOe2Hf-') > odsModule4.indexOf('1Hy5_pjtHxxS1tY2BcTJQ75aG6Q9rRmn9'), 'Ordre des corrections ODS incorrect : 2');
    assert.ok(odsModule4.indexOf('15upP58CUqSNpWYQtcbgEf7iLJqNr_V_v') > odsModule4.indexOf('1yu_dd_PErFEp6zOLJ2c9tqw_FTOe2Hf-'), 'Ordre des corrections ODS incorrect : 3');
    assert.ok(odsModule4.indexOf('14r0WdcPTZQdeRCTFYJi9FgW9aJkFmyeD') > odsModule4.indexOf('15upP58CUqSNpWYQtcbgEf7iLJqNr_V_v'), 'Ordre des corrections ODS incorrect : 4');
    assert.ok(odsModule4.indexOf('1P4ookDHzOThf0jEI-f2St01OHzPA52XC') > odsModule4.indexOf('14r0WdcPTZQdeRCTFYJi9FgW9aJkFmyeD'), 'Ordre des corrections ODS incorrect : 5');
    assert.ok(odsModule4.indexOf('1njUciFhVbjgfWlRujaND8i6HSipN0Jlp') > odsModule4.indexOf('1P4ookDHzOThf0jEI-f2St01OHzPA52XC'), 'Ordre des corrections ODS incorrect : 6');
    assert.ok(odsModule4.indexOf('1w34T7hTNbfKySE-lp4COrteYmb-rQ-Eb') > odsModule4.indexOf('1njUciFhVbjgfWlRujaND8i6HSipN0Jlp'), 'Ordre des corrections ODS incorrect : 7');
    assert.ok(odsModule4.indexOf('12H8tndAHPik5VM_dNIjChHVcDJ78fRww') > odsModule4.indexOf('1w34T7hTNbfKySE-lp4COrteYmb-rQ-Eb'), 'Ordre des corrections ODS incorrect : 8');
    assert.ok(odsModule4.indexOf('1LktPQ8W7uBQjdXFFWdp0rhf67hFcra0k') > odsModule4.indexOf('12H8tndAHPik5VM_dNIjChHVcDJ78fRww'), 'Ordre des corrections ODS incorrect : 9');
    assert.ok(odsModule4.indexOf('1lVOD70U1Mc0C4AYDk2AQPDo9aZb_ys15') > odsModule4.indexOf('1LktPQ8W7uBQjdXFFWdp0rhf67hFcra0k'), 'Ordre des corrections ODS incorrect : 10');
    assert.match(odsModule4, /data-ods-complete="4"/);
});

test('les sections d’admission ODS du module 6 sont présentées dans deux cartes', () => {
    const odsModule6Start = html.indexOf('<section class="ods-content" data-ods-module="6"');
    const odsModule6End = html.indexOf('</section>', odsModule6Start);
    const odsModule6 = html.slice(odsModule6Start, odsModule6End);
    assert.ok(odsModule6Start >= 0 && odsModule6End > odsModule6Start);
    assert.equal((odsModule6.match(/class="dossier-item ods-module6-card"/g) || []).length, 2);
    assert.doesNotMatch(odsModule6, /<h3>Admission ODS : oral de 50 minutes et préparation sportive<\/h3>/);
    assert.match(odsModule6, /6\.1\. Entretien d’aptitude — 50 minutes, coefficient 60[\s\S]*votre capacité à exercer les responsabilités d’officier/);
    assert.match(odsModule6, /6\.2\. Ressources et sport[\s\S]*questions liées à sa spécialité[\s\S]*anglais militaire[\s\S]*barème CCPG officiel[\s\S]*data-ods-resources="6"[\s\S]*Les dépôts de CV sont disponibles dans le module 5/);
    assert.match(odsModule6, /data-ods-complete="6"/);
    assert.match(css, /\.modal-content \.ods-module6-cards\s*\{\s*display: grid/);
    assert.match(css, /\.modal-content \.ods-content \.ods-module5-card,\s*\.modal-content \.ods-content \.ods-module6-card\s*\{/);
    assert.match(css, /\.modal-content \.ods-module6-card > ul\s*\{/);
});

test('le bouton de validation du module 7 ODS suit les sections 7.1 et 7.2', () => {
    const module7Start = html.indexOf('<div id="modal-module7"');
    const module8Start = html.indexOf('<!-- MODULE 8:', module7Start);
    const module7 = html.slice(module7Start, module8Start);
    assert.ok(module7Start >= 0 && module8Start > module7Start);
    const odsModule7Start = module7.indexOf('<section class="ods-content" data-ods-module="7"');
    const odsModule7End = module7.indexOf('</section>', odsModule7Start);
    const odsModule7 = module7.slice(odsModule7Start, odsModule7End);
    assert.ok(odsModule7Start >= 0 && odsModule7End > odsModule7Start);
    assert.doesNotMatch(odsModule7, /<h3>RETEX et signalements — tous concours<\/h3>/);
    assert.ok(module7.indexOf('id="retexCard"') < module7.indexOf('id="signalementCard"'));
    assert.ok(module7.indexOf('id="signalementCard"') < module7.indexOf('data-ods-complete="7"'));
    assert.match(module7, /class="ods-module7-completion"[\s\S]*data-ods-complete="7"[\s\S]*data-ods-completion-status="7"/);
    assert.match(css, /\.ods-module7-completion \{ display: none; \}/);
    assert.match(css, /body\[data-concours="ODS"\] \.ods-module7-completion \{ display: block; \}/);
});

test('le module 2 ODS reprend BM4 et remplace uniquement les deux ressources du 2.2 par les ressources ODS', () => {
    const odsModule2Start = html.indexOf('<section class="ods-content" data-ods-module="2"');
    const odsModule2End = html.indexOf('</section>', odsModule2Start);
    const odsModule2 = html.slice(odsModule2Start, odsModule2End);
    assert.ok(odsModule2Start >= 0 && odsModule2End > odsModule2Start);
    assert.doesNotMatch(odsModule2, /Référentiels Méthodologiques|Valider la fin du module 2/);
    assert.match(odsModule2, /id="ods-module2-methodologies-card"[\s\S]*2\.2\. Méthodologies des épreuves écrites/);
    assert.match(odsModule2, /Méthodologie de la note de synthèse\.pdf/);
    assert.match(odsModule2, /Méthodologie de la Question Associée\.pdf/);
    assert.match(odsModule2, /file\/d\/1mXgZPuk0C5jwviQ_IZMzGcQJ-NYQ4hsa&amp;usp=drive_copy/);
    assert.match(odsModule2, /file\/d\/1yiG18UO_TwzqfRj1omcQq1YQrvqDAk3i&amp;usp=drive_copy/);
    assert.match(migration, /'Méthodologie de la note de synthèse'/);
    assert.match(migration, /'Méthodologie de la Question Associée'/);
    assert.match(html, /2\.1\. Les Piliers de l'Armée de Terre de Combat[\s\S]*2\.3\. Méthode de raisonnement général/);
    assert.match(html, /data-module2-bm4-section="2\.2"[\s\S]*La Fiche type État-Major[\s\S]*La Fiche Support/);
    assert.match(multiContestScript, /setBm4MethodologyHidden\(markedSection, isOds\)/);
    assert.match(multiContestScript, /2\.2\. référentiels méthodologiques/);
    assert.match(multiContestScript, /1utq1-TQPjo7u06JCXSUwkCOx0BUKJGwF/);
    assert.match(multiContestScript, /1bBU1tVmsDlqOytDa5cntRUmcvP1mQ2mv/);
    assert.match(multiContestScript, /setBm4MethodologyHidden\(row, isOds\)/);
    assert.match(multiContestScript, /new window\.MutationObserver/);
    assert.match(multiContestScript, /window\.ANC_CONCOURS !== 'ODS'/);
    assert.match(css, /body\[data-concours="ODS"\] #modal-module2 \.ods-bm4-methodology-hidden\[hidden\]\s*\{\s*display:\s*none !important;/);
});

test('les 16 dossiers BM4 sont réutilisés pour les exercices ODS et ajoutables par un administrateur', async () => {
    const exerciseMigration = await readFile(new URL('../supabase/patches/2026-12-06-ods-exercise-folders.sql', import.meta.url), 'utf8');
    const exerciseScript = await readFile(new URL('../app/ods-exercise-folders.js', import.meta.url), 'utf8');
    const ids = ["1l6qZIdK6QVPHfVoGuCrkoJV5QGkVGcI_","1N2a49fE6JNu-59Hxa15Be99vr5BavI8E","11dhk9Y611V1i3ChYOWRvx09-9SLilVnJ","1qGUmuf4JsK-9TNmD7tAXyO2QEKDiE2ZW","12IBiJtiry-On0pON_0iuoJ59Pt_6AYS1","1tBRI8hjbNM-eVAgjVb9LjNK3hSuyQyAA","1vGE8GLEFHoX3_DjozDBR3x8ujArRV2a5","1drUZgFsAX7tRadB-FaxuDJ1EKXC9AonL","1Fn6pmTs981S3VrTwLtNCAj2j5_d7pDtH","1_w3RI1xmAN0FCZeCEeVRXcRqvFi7ek_6","1-m1qvnV4JvY6gm-dIPYno5xA-Qfc04IG","1cSmdKJJnmXXekUfSfeZZQ_OqZ-L5stbB","1iNMbYPCNSgiVVr2kS1y6tufkgogeucIw","1l0UcOA2jECtTlVzTKjsolP_CFRw_dkSA","1GVRpJ3TnpXSxBD9PLoUtaZ1A5BRsN-d_","13VVCZiKzxgW8Rldm1i2addC868scJELl"];
    for (const id of ids) assert.ok(exerciseMigration.includes(id), 'ID manquant : ' + id);
    assert.match(exerciseMigration, /public\.doctrine_is_guide\(\)/);
    assert.match(exerciseMigration, /private\.ods_register_exercise_drive_folder/);
    assert.match(exerciseMigration, /new\.created_by is distinct from auth\.uid\(\)/);
    assert.doesNotMatch(exerciseMigration, /create or replace function public\.ods_register_exercise_drive_folder/);
    new vm.Script(exerciseScript);
    assert.match(exerciseScript, /isAdministrator/);
    assert.match(exerciseScript, /ods_exercise_folders/);
    assert.match(exerciseScript, /drive\/folders/);
    assert.match(html, /data-ods-exercise-folders/);
});
