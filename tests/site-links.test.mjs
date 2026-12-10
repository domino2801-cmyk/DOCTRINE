import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [index, checker] = await Promise.all([
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/check-site.mjs', import.meta.url), 'utf8')
]);

test('the BM4 jury 2026 entry is not rendered as a dead empty link', () => {
    assert.match(index, /Rapport BM4 2026 non publié/);
    assert.doesNotMatch(index, /<a\b[^>]*\bhref\s*=\s*(["'])\s*\1[^>]*>\s*2026\s*</i);
});

test('the local asset checker reports empty src and href references', () => {
    assert.match(checker, /typeof reference !== 'string' \|\| reference\.trim\(\) === ''/);
    assert.match(checker, /empty resource reference/);
});
