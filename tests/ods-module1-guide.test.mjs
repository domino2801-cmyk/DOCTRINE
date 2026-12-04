import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const script = await readFile(new URL('../app/ods-module1.js', import.meta.url), 'utf8');

class Element {
    constructor(tagName) {
        this.tagName = tagName;
        this.children = [];
        this.attributes = {};
        this.className = '';
        this.hidden = false;
        this._textContent = '';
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

    countTag(tagName) {
        return (this.tagName === tagName ? 1 : 0) +
            this.children.reduce((total, child) => total + child.countTag(tagName), 0);
    }
}

function createGuide() {
    const profileText = new Element('p');
    const guide = new Element('div');
    const listeners = {};
    const document = {
        getElementById(id) {
            return id === 'ods-module1-profile' ? profileText : guide;
        },
        createElement(tagName) {
            return new Element(tagName);
        },
        addEventListener(name, callback) {
            listeners[name] = callback;
        }
    };
    const window = { ANC_PROFILE: null };
    vm.runInNewContext(script, { document, window });
    return { guide, profileText, listeners };
}

test('le guide ODS affiche la méthode et les attendus transversaux pour le profil ODS', () => {
    const { guide, profileText, listeners } = createGuide();
    listeners['doctrine:concours']({
        detail: { concours: 'ODS', voie: 'COA', specialite: 'INF' }
    });

    assert.match(profileText.textContent, /COA — INF/);
    assert.match(guide.textContent, /600 mots ± 15 %/);
    assert.match(guide.textContent, /observations particulières du RAEP/);
    assert.match(guide.textContent, /solutions réalisables/);
    assert.match(guide.textContent, /Fiche spécialité : Infanterie \(INF\)/);
    assert.equal(guide.countTag('details'), 3);
});

test('les douze codes de spécialité du guide sélectionnent chacun leur fiche', () => {
    const { guide, listeners } = createGuide();
    const codes = ['AER', 'ART', 'BLD', 'CGE', 'SEC', 'TOI', 'GRH', 'PBF', 'RHL', 'COM', 'INF', 'EPS'];

    codes.forEach(code => {
        listeners['doctrine:concours']({
            detail: { concours: 'ODS', voie: 'CTA', specialite: code }
        });
        assert.match(guide.textContent, new RegExp('Fiche spécialité : .*\\(' + code + '\\)'));
    });
});

test('les alias EPMS et CGE-LE sont reconnus et une spécialité inconnue est signalée', () => {
    const { guide, listeners } = createGuide();
    listeners['doctrine:concours']({
        detail: { concours: 'ODS', voie: 'COA', specialite: 'EPMS' }
    });
    assert.match(guide.textContent, /Éducation physique et sportive \(EPS \/ EPMS\)/);

    listeners['doctrine:concours']({
        detail: { concours: 'ODS', voie: 'COA', specialite: 'CGE-LE' }
    });
    assert.match(guide.textContent, /Combat et techniques du génie \(CGE \/ CGE-LE\)/);

    listeners['doctrine:concours']({
        detail: { concours: 'ODS', voie: 'COA', specialite: 'XYZ' }
    });
    assert.match(guide.textContent, /Aucune fiche de ce guide ne correspond/);
});

test('le contenu est effacé pour un autre concours et à la déconnexion', () => {
    const { guide, profileText, listeners } = createGuide();
    listeners['doctrine:concours']({
        detail: { concours: 'ODS', voie: 'COA', specialite: 'AER' }
    });
    listeners['doctrine:concours']({ detail: { concours: 'BM4' } });
    assert.equal(guide.textContent, '');
    assert.equal(profileText.textContent, '');

    listeners['doctrine:concours']({
        detail: { concours: 'ODS', voie: 'COA', specialite: 'AER' }
    });
    listeners['doctrine:logout']();
    assert.equal(guide.textContent, '');
    assert.equal(profileText.textContent, '');
});
