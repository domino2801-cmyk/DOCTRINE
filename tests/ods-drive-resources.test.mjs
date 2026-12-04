import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [migration, titlePatch, script, module1Script, html, css, multiContestScript] = await Promise.all([
    readFile(new URL('../supabase/ods-drive-resources.sql', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/patches/2026-12-04-ods-jury-report-titles.sql', import.meta.url), 'utf8'),
    readFile(new URL('../app/ods-resources.js', import.meta.url), 'utf8'),
    readFile(new URL('../app/ods-module1.js', import.meta.url), 'utf8'),
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
    readFile(new URL('../app/styles.css', import.meta.url), 'utf8'),
    readFile(new URL('../app/multi-contest.js', import.meta.url), 'utf8')
]);

test('les 17 ressources ODS reçues sont structurées par module et inscrites dans la liste blanche Drive', () => {
    const resourceRows = migration.match(/\(\s*(?:1|2|5|6), '/g) || [];
    assert.equal(resourceRows.length, 17);
    assert.match(migration, /insert into public\.doctrine_drive_resources \(drive_folder_id, title\)/i);
    assert.match(migration, /on conflict \(drive_id\) do nothing/i);
});

test('la table ODS applique les rôles et réserve les écritures à l’administration', () => {
    assert.match(migration, /alter table public\.ressources_drive enable row level security/i);
    assert.match(migration, /role_requis = 'candidat'[\s\S]*doctrine_is_guide\(\)/i);
    assert.match(migration, /for all to authenticated[\s\S]*doctrine_is_admin\(\)/i);
    assert.match(migration, /preview_url = 'https:\/\/drive\.google\.com\/file\/d\/' \|\| drive_id/i);
});

test('les rapports de jury ODS gardent leurs IDs et reçoivent les années demandées', () => {
    assert.match(migration, /'Rapport du jury ODS 2023', 'PDF', '13WNI9JfxZTtZ0AE1k6uaqQQIsbEDRHXW', 6/);
    assert.match(migration, /'Rapport du jury ODS 2025', 'PDF', '1ZaVtyi6G042KdD_7_vD0gmEbBZNi_IVF', 7/);
    assert.match(migration, /'Rapport du jury ODS 2024', 'PDF', '1_9yI8qvCOT6xFofyrCWRUKvf1sgTsLrh', 8/);
    assert.match(migration, /'Rapport du jury ODS 2026', 'PDF', '1ndU9gDQFI8JcTBsHR9gpZ1xY6dKx3Rgn', 9/);
    assert.doesNotMatch(migration, /Année [BCD]/);
    assert.match(titlePatch, /update public\.ressources_drive/);
    assert.match(titlePatch, /update public\.doctrine_drive_resources/);
    assert.match(titlePatch, /1ZaVtyi6G042KdD_7_vD0gmEbBZNi_IVF' then 'Rapport du jury ODS 2025/);
    assert.match(titlePatch, /1_9yI8qvCOT6xFofyrCWRUKvf1sgTsLrh' then 'Rapport du jury ODS 2024/);
    assert.doesNotMatch(titlePatch, /Année [BCD]/);
    assert.match(script, /function displayTitle\(resource, moduleNum\)/);
    assert.match(script, /resource\.dossier_drive === '06 - Rapport jury'/);
    assert.match(script, /return isJuryReport \? resource\.titre : resource\.titre \+ ' \(' \+ resource\.format_fichier \+ '\)'/);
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

test('le module 2 ODS reprend BM4 et remplace uniquement les deux ressources du 2.2 par les ressources ODS', () => {
    const odsModule2Start = html.indexOf('<section class="ods-content" data-ods-module="2"');
    const odsModule2End = html.indexOf('</section>', odsModule2Start);
    const odsModule2 = html.slice(odsModule2Start, odsModule2End);
    assert.ok(odsModule2Start >= 0 && odsModule2End > odsModule2Start);
    assert.doesNotMatch(odsModule2, /Référentiels Méthodologiques|Valider la fin du module 2/);
    assert.match(odsModule2, /id="ods-module2-methodologies-card"[\s\S]*2\.2\. Méthodologies des épreuves écrites/);
    assert.match(odsModule2, /Méthodologie de la note de synthèse\.pdf/);
    assert.match(odsModule2, /Méthodologie de la Question Associée\.pdf/);
    assert.match(odsModule2, /open\?id=1sJRc6Y-OV8L0bgQDpl2X8vG2-3oZ94IU&amp;usp=drive_copy/);
    assert.match(odsModule2, /open\?id=1DQvoItwmjmTJLDJOwBPG5rlK_50_pFsB&amp;usp=drive_copy/);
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
