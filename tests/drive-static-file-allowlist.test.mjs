import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, patch, proxy] = await Promise.all([
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/patches/2026-12-01-drive-static-files-allowlist.sql', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/functions/drive-proxy/index.ts', import.meta.url), 'utf8')
]);

test('tous les fichiers Drive individuels affichés aux candidats sont dans la liste blanche', () => {
  const ids = [...html.matchAll(/https:\/\/(?:drive|docs)\.google\.com\/(?:file\/d|document\/d|spreadsheets\/d|presentation\/d)\/([A-Za-z0-9_-]{10,80})/g)]
    .map(match => match[1]);
  assert.ok(ids.length > 0);
  for (const id of ids) {
    assert.ok(patch.includes("('" + id + "',"), 'Identifiant Drive non autorisé : ' + id);
  }
});

test('la liste blanche continue de contrôler les ressources par identifiant exact et ses parents', () => {
  assert.ok(proxy.includes('const chemin = await chaineParentsDrive'));
  assert.ok(proxy.includes('const supportHistorique = await supportsHistoriquesAutorises(chemin)'));
  assert.ok(proxy.includes('if (!supportHistorique && accesBibliotheque !== true && !accesCorrectionOds && requis === null)'));
  assert.ok(patch.includes('ON CONFLICT (drive_folder_id) DO UPDATE'));
});
