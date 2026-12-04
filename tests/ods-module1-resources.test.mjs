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

test('le Module 1 ODS remplace les anciennes fiches par les deux méthodologies du Module 2', async () => {
    const presentation = new Element('div', {
        odsResources: '1',
        odsFolder: '01 - Présentation ODS',
        odsFolderTitle: 'Documents de présentation'
    });
    const methodology = new Element('div', {
        odsResources: '1',
        odsSourceModule: '2',
        odsFolder: '02 - Prépa épreuve écrites',
        odsFolderTitle: 'Méthodologie des épreuves écrites',
        odsDisplayFormat: 'extension'
    });
    const containers = [presentation, methodology];
    const profileText = new Element('p');
    const documentListeners = {};
    const viewerCalls = [];
    const resources = [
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
    assert.doesNotMatch(presentation.textContent, /La Fiche type État-Major/);
    assert.doesNotMatch(presentation.textContent, /La Fiche Support/);
    assert.deepEqual(
        methodology.findAll('button').map(button => button.textContent),
        [
            'Méthodologie de la note de synthèse.pdf',
            'Méthodologie de la Question Associée.pdf'
        ]
    );

    methodology.findAll('button')[0].listeners.click();
    assert.deepEqual(viewerCalls[0], [
        'https://drive.google.com/file/d/method1/view',
        'Méthodologie de la note de synthèse',
        '1'
    ]);

    documentListeners['doctrine:concours']({ detail: { concours: 'BM4' } });
    assert.equal(methodology.textContent, '');
});
