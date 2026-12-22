import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../app/app.js', import.meta.url), 'utf8');
const dashboard = await readFile(new URL('../app/guide-dashboard.js', import.meta.url), 'utf8');

test('l’accès aux corrigés Officier Guide exige le rôle guide et la spécialité OG', () => {
    assert.match(app, /ogCorrectionAccess = guideRoleAllowed && specialty === 'OG'/);
    assert.equal(app.includes('/rest/v1/rpc/get_current_user_specialty'), false);
});

test('la lecture de la spécialité Officier Guide transmet la clé API Supabase et le JWT', () => {
    const start = dashboard.indexOf("&select=speciality'");
    assert.notEqual(start, -1, 'la lecture de la spécialité doit être présente');
    const request = dashboard.slice(start, start + 300);
    assert.match(request, /apikey:\s*auth\(\)\.key/);
    assert.match(request, /Authorization:\s*'Bearer '\s*\+\s*token/);
});
