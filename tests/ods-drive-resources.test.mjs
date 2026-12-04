import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [migration, script, html, multiContestScript] = await Promise.all([
    readFile(new URL('../supabase/ods-drive-resources.sql', import.meta.url), 'utf8'),
    readFile(new URL('../app/ods-resources.js', import.meta.url), 'utf8'),
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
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

test('les ressources s’ouvrent par la visionneuse sécurisée dans les modules ODS fournis', () => {
    for (const moduleNum of [1, 2, 5, 6]) {
        assert.ok(html.includes('data-ods-resources="' + moduleNum + '"'));
    }
    assert.match(script, /window\.DoctrineViewer[\s\S]*openDrive\(resource\.preview_url/);
    assert.match(script, /ressources_drive\?select=/);
});

test('le module 1 ODS reprend les cartes et accordéons BM4 avec ses ressources séparées', () => {
    assert.match(html, /class="dossier-item ods-module1-card"[\s\S]*1\.1\. Présentation et conditions d’accès/);
    assert.match(html, /data-ods-folder="01 - Présentation ODS"/);
    assert.match(html, /data-ods-folder="06 - Rapport jury"/);
    assert.match(html, /Points d’analyse communs aux voies COA et CTA/);
    assert.match(html, /Afficher les étapes de préparation/);
    assert.match(script, /resource\.dossier_drive === container\.dataset\.odsFolder/);
    assert.match(script, /container\.dataset\.odsFolderTitle \|\| folder/);
});

test('le module 2 ODS reprend BM4 et remplace uniquement les deux ressources du 2.2 par les ressources ODS', () => {
    const odsModule2Start = html.indexOf('<section class="ods-content" data-ods-module="2"');
    const odsModule2End = html.indexOf('</section>', odsModule2Start);
    const odsModule2 = html.slice(odsModule2Start, odsModule2End);
    assert.ok(odsModule2Start >= 0 && odsModule2End > odsModule2Start);
    assert.match(odsModule2, /2\.2\. Référentiels Méthodologiques/);
    assert.match(odsModule2, /data-ods-resources="2"/);
    assert.doesNotMatch(odsModule2, /Fiche type État-Major|Fiche Support/);
    assert.match(migration, /'Méthodologie de la note de synthèse'/);
    assert.match(migration, /'Méthodologie de la Question Associée'/);
    assert.match(html, /2\.1\. Les Piliers de l'Armée de Terre de Combat[\s\S]*2\.3\. Méthode de raisonnement général/);
    assert.match(html, /data-module2-bm4-section="2\.2"/);
    assert.match(script, /if \(moduleNum === 2\)[\s\S]*methodologyList[\s\S]*className = 'dossier-item'[\s\S]*className = 'doc-link'/);
    assert.match(multiContestScript, /bm4Methodology\.hidden = isOds/);
});
