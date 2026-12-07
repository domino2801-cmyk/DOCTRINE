import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../app/app.js', import.meta.url), 'utf8');
const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');

test('la RPC de spécialité Officier Guide transmet la clé API Supabase et le JWT', () => {
    const start = app.indexOf("'/rest/v1/rpc/get_current_user_specialty'");
    assert.notEqual(start, -1, 'la RPC de spécialité doit être présente');
    const request = app.slice(Math.max(0, start - 300), start + 500);
    assert.match(request, /apikey:\s*auth\.key/);
    assert.match(request, /Authorization:\s*'Bearer '\s*\+\s*token/);
    assert.match(request, /body:\s*'\{\}'/);
});

test('le cache PWA est renouvelé pour distribuer la correction', () => {
    assert.match(sw, /const CACHE_NAME = 'bm4-shell-v214'/);
});
