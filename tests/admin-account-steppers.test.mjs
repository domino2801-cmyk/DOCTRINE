import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const script = await readFile(new URL('../app/guide-dashboard.js', import.meta.url), 'utf8');

test('les Officiers Guides et les candidats archivés disposent chacun de leur navigation individuelle', () => {
    assert.match(script, /function createAccountProfileNavigator\(itemLabel, groupLabel, items, targetDetail\)/);
    assert.match(script, /createAccountProfileNavigator\(\s*'Candidat', 'Promotion ' \+ archiveGroup\.year, archiveGroup\.candidates, detail\s*\)/);
    assert.match(script, /createAccountProfileNavigator\(\s*'Officier Guide', 'Comptes', ogCandidates, detail\s*\)/);
    assert.match(script, /position\.textContent = itemLabel \+ ' ' \+ \(index \+ 1\) \+ ' \/ ' \+ items\.length/);
    assert.match(script, /previous\.addEventListener\('click', function \(\) \{ display\(index - 1\); \}\)/);
    assert.match(script, /next\.addEventListener\('click', function \(\) \{ display\(index \+ 1\); \}\)/);
    assert.match(script, /renderCandidateProfileDetail\(targetDetail, selected\)/);
});
