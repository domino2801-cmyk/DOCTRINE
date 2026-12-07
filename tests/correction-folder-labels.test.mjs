import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('les 16 corrigés du module 4 ont des libellés explicitement associés', async () => {
    const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
    const start = html.indexOf('<ul class="dossier-list" id="corrigeList"');
    assert.notEqual(start, -1, 'liste des corrigés introuvable');
    const end = html.indexOf('</ul>', start);
    assert.notEqual(end, -1, 'fin de la liste des corrigés introuvable');
    const list = html.slice(start, end);

    const items = [...list.matchAll(/<li class="dossier-item">([\s\S]*?)<\/li>/g)];
    assert.equal(items.length, 16, 'la liste doit contenir exactement 16 dossiers');

    const ids = new Set();
    for (let index = 1; index <= 16; index += 1) {
        const item = items[index - 1][1];
        const id = `corrige-checkbox-${index}`;
        assert.match(item, new RegExp(`<label for="${id}">\\s*<input id="${id}" type="checkbox" data-corrige="${index}"`));
        assert.match(item, new RegExp(`<span>Corrigé ${index} : [^<]+<\\/span>`));
        assert.equal(ids.has(id), false, `identifiant dupliqué : ${id}`);
        ids.add(id);
    }
});
