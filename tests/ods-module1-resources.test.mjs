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
    const containers = [presentation];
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
            drive_id: '1sJRc6Y-OV8L0bgQDpl2X8vG2-3oZ94IU',
            preview_url: 'https://drive.google.com/file/d/method1/view'
        },
        {
            module_num: 2,
            dossier_drive: '02 - Prépa épreuve écrites',
            titre: 'Méthodologie de la Question Associée',
            format_fichier: 'PDF',
            drive_id: '1DQvoItwmjmTJLDJOwBPG5rlK_50_pFsB',
            preview_url: 'https://drive.google.com/file/d/method2/view'
        },
        {
            module_num: 2,
            dossier_drive: 'Autre dossier ODS',
            titre: 'Autre document',
            format_fichier: 'PDF',
            drive_id: 'other-document-id-123',
            preview_url: 'https://drive.google.com/file/d/other/view'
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
    assert.match(presentation.textContent, /Document ODS/);
    assert.doesNotMatch(presentation.textContent, /Note d’inscription Concours ODS|Circulaire ODS|NDS Épreuves d’admissibilité ODS|Présentation Focus ODS|Conseils de préparation au concours ODS/);
    assert.doesNotMatch(presentation.textContent, /La Fiche type État-Major/);
    assert.doesNotMatch(presentation.textContent, /La Fiche Support/);
    assert.deepEqual(
        presentation.findAll('button').map(button => button.textContent),
        ['Document de campagne ODS (PDF)', 'Document ODS']
    );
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
        'Document ODS',
        '1'
    ]);

    documentListeners['doctrine:concours']({ detail: { concours: 'BM4' } });
    assert.equal(presentation.textContent, '');
});
