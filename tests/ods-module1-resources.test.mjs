import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const script = await readFile(new URL('../app/ods-resources.js', import.meta.url), 'utf8');

class Element {
    constructor(tagName, dataset = {}) {
        this.tagName = tagName;
        this.dataset = dataset;
        this.children = [];
        this.attributes = {};
        this._textContent = '';
        this.listeners = {};
    }

    get textContent() {
        return this._textContent + this.children.map(child => child.textContent).join('');
    }

    set textContent(value) {
        this._textContent = String(value);
        this.children = [];
    }

    appendChild(child) {
        this.children.push(child);
        return child;
    }

    replaceChildren() {
        this.children = [];
        this._textContent = '';
    }

    setAttribute(name, value) {
        this.attributes[name] = value;
    }

    addEventListener(name, callback) {
        this.listeners[name] = callback;
    }

    findAll(tagName) {
        return [
            ...(this.tagName === tagName ? [this] : []),
            ...this.children.flatMap(child => child.findAll(tagName))
        ];
    }
}

test('le Module 1 ODS masque les anciennes fiches sans afficher les méthodologies du Module 2', async () => {
    const presentation = new Element('div', {
        odsResources: '1',
        odsFolder: '01 - Présentation ODS',
        odsFolderTitle: 'Documents de présentation'
    });
    const juryReports = new Element('div', {
        odsResources: '1',
        odsFolder: '06 - Rapport jury',
        odsFolderTitle: 'Rapports des jurys ODS'
    });
    const raepResources = new Element('div', {
        odsResources: '5',
        odsFolder: '04 - Le RAEP',
        odsHideFolderTitle: 'true'
    });
    const cvResources = new Element('div', {
        odsResources: '5',
        odsFolder: '05 - cv ods',
        odsHideFolderTitle: 'true'
    });
    const oralResources = new Element('div', { odsResources: '6' });
    const containers = [presentation, juryReports, raepResources, cvResources, oralResources];
    const profileText = new Element('p');
    const documentListeners = {};
    const viewerCalls = [];
    const resources = [
        {
            module_num: 1,
            dossier_drive: '01 - Présentation ODS',
            titre: 'Note d’inscription Concours ODS 2027',
            format_fichier: 'PDF',
            drive_id: '1KF34njOOsDFRuc0KBaFRVQzLGOTQMDdL',
            preview_url: 'https://drive.google.com/file/d/obsolete-1/view'
        },
        {
            module_num: 1,
            dossier_drive: '01 - Présentation ODS',
            titre: 'Circulaire ODS (COA - CTA) 2026',
            format_fichier: 'PDF',
            drive_id: '1-cT8tjGjdFZa6EWRsKCu7zjc5obMdQqZ',
            preview_url: 'https://drive.google.com/file/d/obsolete-2/view'
        },
        {
            module_num: 1,
            dossier_drive: '01 - Présentation ODS',
            titre: 'NDS Épreuves d’admissibilité ODS 2026',
            format_fichier: 'PDF',
            drive_id: '1y7sNBP-E6tmiXxUMcQgfM7IAPrDMfTK2',
            preview_url: 'https://drive.google.com/file/d/obsolete-3/view'
        },
        {
            module_num: 1,
            dossier_drive: '01 - Présentation ODS',
            titre: 'Présentation Focus ODS (Diaporama)',
            format_fichier: 'PPTX',
            drive_id: '1wZVzCIhbZwHpjEoaibBkd_VenEKslA1X',
            preview_url: 'https://drive.google.com/file/d/obsolete-4/view'
        },
        {
            module_num: 1,
            dossier_drive: '01 - Présentation ODS',
            titre: 'Conseils de préparation au concours ODS',
            format_fichier: 'DOCX',
            drive_id: '1784I6_EHxONpKuYseoR5eHOiV1IIonNz',
            preview_url: 'https://drive.google.com/file/d/obsolete-5/view'
        },
        {
            module_num: 1,
            dossier_drive: '01 - Présentation ODS',
            titre: 'La Fiche type État-Major',
            format_fichier: 'PDF',
            drive_id: '1utq1-TQPjo7u06JCXSUwkCOx0BUKJGwF',
            preview_url: 'https://drive.google.com/file/d/old1/view'
        },
        {
            module_num: 1,
            dossier_drive: '01 - Présentation ODS',
            titre: 'La Fiche Support',
            format_fichier: 'PDF',
            drive_id: '1bBU1tVmsDlqOytDa5cntRUmcvP1mQ2mv',
            preview_url: 'https://drive.google.com/file/d/old2/view'
        },
        {
            module_num: 1,
            dossier_drive: '01 - Présentation ODS',
            titre: 'Document de campagne ODS',
            format_fichier: 'PDF',
            drive_id: 'new-document-id-123',
            preview_url: 'https://drive.google.com/file/d/new1/view'
        },
        {
            module_num: 2,
            dossier_drive: '02 - Prépa épreuve écrites',
            titre: 'Méthodologie de la note de synthèse',
            format_fichier: 'PDF',
            drive_id: '1mXgZPuk0C5jwviQ_IZMzGcQJ-NYQ4hsa',
            preview_url: 'https://drive.google.com/file/d/method1/view'
        },
        {
            module_num: 2,
            dossier_drive: '02 - Prépa épreuve écrites',
            titre: 'Méthodologie de la Question Associée',
            format_fichier: 'PDF',
            drive_id: '1yiG18UO_TwzqfRj1omcQq1YQrvqDAk3i',
            preview_url: 'https://drive.google.com/file/d/method2/view'
        },
        {
            module_num: 2,
            dossier_drive: 'Autre dossier ODS',
            titre: 'Autre document',
            format_fichier: 'PDF',
            drive_id: 'other-document-id-123',
            preview_url: 'https://drive.google.com/file/d/other/view'
        },
        {
            module_num: 1,
            dossier_drive: '06 - Rapport jury',
            titre: 'Rapport du jury ODS 2023',
            format_fichier: 'PDF',
            drive_id: 'report-2023',
            preview_url: 'https://drive.google.com/file/d/report-2023/view'
        },
        {
            module_num: 1,
            dossier_drive: '06 - Rapport jury',
            titre: 'Rapport du jury ODS 2025',
            format_fichier: 'PDF',
            drive_id: 'report-2025',
            preview_url: 'https://drive.google.com/file/d/report-2025/view'
        },
        {
            module_num: 1,
            dossier_drive: '06 - Rapport jury',
            titre: 'Rapport du jury ODS 2024',
            format_fichier: 'PDF',
            drive_id: 'report-2024',
            preview_url: 'https://drive.google.com/file/d/report-2024/view'
        },
        {
            module_num: 1,
            dossier_drive: '06 - Rapport jury',
            titre: 'Rapport du jury ODS 2026',
            format_fichier: 'PDF',
            drive_id: 'report-2026',
            preview_url: 'https://drive.google.com/file/d/report-2026/view'
        },
        {
            module_num: 5,
            dossier_drive: '04 - Le RAEP',
            titre: 'Guide utilisateur du dossier RAEP',
            format_fichier: 'PDF',
            drive_id: '1qdOx-e35shy4ioq_9fv55x03lstM0BG8',
            preview_url: 'https://drive.google.com/file/d/raep-guide/view'
        },
        {
            module_num: 5,
            dossier_drive: '04 - Le RAEP',
            titre: 'Trame officielle Dossier RAEP (Modèle A)',
            format_fichier: 'DOCX',
            drive_id: '18itzZiNOP8-fPvk_ThFAwk6b1Dj5lwLc',
            preview_url: 'https://drive.google.com/file/d/raep-a/view'
        },
        {
            module_num: 5,
            dossier_drive: '04 - Le RAEP',
            titre: 'Trame officielle Dossier RAEP (Modèle B)',
            format_fichier: 'DOCX',
            drive_id: '1MVTOHVF2wUHUMttuqnL1xd2P17bRXo_R',
            preview_url: 'https://drive.google.com/file/d/raep-b/view'
        },
        {
            module_num: 5,
            dossier_drive: '05 - cv ods',
            titre: 'Lettre de motivation',
            format_fichier: 'PDF',
            drive_id: '1dg0yX8EWmQgD--5nPi4UOf4dg8a9Vktc',
            preview_url: 'https://drive.google.com/file/d/cover-letter/view'
        },
        {
            module_num: 5,
            dossier_drive: '05 - cv ods',
            titre: 'Le CV',
            format_fichier: 'PDF',
            drive_id: '1oNgfqsCihLn7qWvm0S1ZGbkB-5TuQrBw',
            preview_url: 'https://drive.google.com/file/d/cv/view'
        },
        {
            module_num: 5,
            dossier_drive: '05 - cv ods',
            titre: 'ODS 2026 — Guide CV & Lettre de motivation (Support 1)',
            format_fichier: 'PPTX',
            drive_id: '1Ed4yxZXyGLIGIKrp_SmECdfNYOCByx0Z',
            preview_url: 'https://drive.google.com/file/d/cv-1/view'
        },
        {
            module_num: 5,
            dossier_drive: '05 - cv ods',
            titre: 'ODS 2026 — Guide CV & Lettre de motivation (Support 2)',
            format_fichier: 'PPTX',
            drive_id: '1yOdtEbyWUpTiL6Yl8n4Oet-QIBlVTNpg',
            preview_url: 'https://drive.google.com/file/d/cv-2/view'
        },
        {
            module_num: 6,
            dossier_drive: '03 - Prépa épreuve orale',
            titre: 'Comment réussir son oral',
            format_fichier: 'PDF',
            drive_id: '1CPG2guiERrXuW6fIDSE4JhSQQ9HJLrvD',
            preview_url: 'https://drive.google.com/file/d/oral-pdf/view'
        },
        {
            module_num: 6,
            dossier_drive: '03 - Prépa épreuve orale',
            titre: 'ODS 2026 — Comment réussir son oral',
            format_fichier: 'PPTX',
            drive_id: '1w_kogvkRaaZ2diQuM3Yoghpi8HZDxjKi',
            preview_url: 'https://drive.google.com/file/d/oral-pptx/view'
        }
    ];
    const document = {
        querySelectorAll: () => containers,
        getElementById: () => profileText,
        createElement: tagName => new Element(tagName),
        addEventListener: (name, callback) => { documentListeners[name] = callback; }
    };
    const window = {
        DoctrineAuth: {
            jeton: () => Promise.resolve('test-token'),
            url: 'https://supabase.example',
            key: 'test-key'
        },
        DoctrineViewer: {
            openDrive: (...args) => {
                viewerCalls.push(args);
                return true;
            }
        }
    };
    const fetch = async url => {
        assert.match(url, /drive_id/);
        return { ok: true, json: async () => resources };
    };

    vm.runInNewContext(script, { document, window, fetch });
    documentListeners['doctrine:concours']({
        detail: { concours: 'ODS', voie: 'COA', specialite: 'INF' }
    });
    await new Promise(resolve => setTimeout(resolve, 0));

    assert.match(presentation.textContent, /Document de campagne ODS/);
    assert.match(presentation.textContent, /Présentation du concours ODS/);
    assert.doesNotMatch(presentation.textContent, /Note d’inscription Concours ODS|Circulaire ODS|NDS Épreuves d’admissibilité ODS|Présentation Focus ODS|Conseils de préparation au concours ODS/);
    assert.doesNotMatch(presentation.textContent, /La Fiche type État-Major/);
    assert.doesNotMatch(presentation.textContent, /La Fiche Support/);
    assert.deepEqual(
        presentation.findAll('button').map(button => button.textContent),
        ['Document de campagne ODS (PDF)', 'Présentation du concours ODS']
    );
    assert.deepEqual(
        juryReports.findAll('button').map(button => button.textContent),
        [
            'Rapport du jury ODS 2023',
            'Rapport du jury ODS 2024',
            'Rapport du jury ODS 2025',
            'Rapport du jury ODS 2026'
        ]
    );
    assert.match(juryReports.findAll('section')[0].className, /ods-jury-reports/);
    assert.deepEqual(
        raepResources.findAll('button').map(button => button.textContent),
        ['Guide utilisateur du dossier RAEP (PDF)']
    );
    assert.doesNotMatch(raepResources.textContent, /04 - LE RAEP|04 - Le RAEP/);
    assert.doesNotMatch(raepResources.textContent, /Trame officielle Dossier RAEP|Guide CV & Lettre de motivation/);
    assert.doesNotMatch(raepResources.textContent, /Les documents s’ouvrent dans la visionneuse sécurisée/);
    assert.deepEqual(
        cvResources.findAll('button').map(button => button.textContent),
        ['Lettre de motivation (PDF)', 'Le CV (PDF)']
    );
    assert.doesNotMatch(cvResources.textContent, /05 - cv ods|05 - CV ODS/);
    assert.doesNotMatch(cvResources.textContent, /Trame officielle Dossier RAEP|Guide CV & Lettre de motivation|Les documents s’ouvrent dans la visionneuse sécurisée/);
    assert.deepEqual(
        oralResources.findAll('button').map(button => button.textContent),
        ['Comment réussir son oral (PDF)']
    );
    assert.doesNotMatch(oralResources.textContent, /ODS 2026 — Comment réussir son oral/);
    assert.doesNotMatch(presentation.textContent, /Méthodologie de la note de synthèse|Méthodologie de la Question Associée/);
    assert.doesNotMatch(presentation.textContent, /Les documents s’ouvrent dans la visionneuse sécurisée/);

    presentation.findAll('button')[0].listeners.click();
    assert.deepEqual(viewerCalls[0], [
        'https://drive.google.com/file/d/new1/view',
        'Document de campagne ODS',
        '1'
    ]);
    presentation.findAll('button')[1].listeners.click();
    assert.deepEqual(viewerCalls[1], [
        'https://drive.google.com/file/d/1-Tk4g_heE2m8Cm_AEIa8ju3CaDnj_zLB/view',
        'Présentation du concours ODS',
        '1'
    ]);

    documentListeners['doctrine:concours']({ detail: { concours: 'BM4' } });
    assert.equal(presentation.textContent, '');
    assert.equal(juryReports.textContent, '');
    assert.equal(raepResources.textContent, '');
    assert.equal(cvResources.textContent, '');
    assert.equal(oralResources.textContent, '');
});
