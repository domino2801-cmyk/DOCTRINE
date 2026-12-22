import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, patch, proxy, questionScript, questionPatch, correctionPatch] = await Promise.all([
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/patches/2026-12-01-drive-static-file-allowlist.sql', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/functions/drive-proxy/index.ts', import.meta.url), 'utf8'),
  readFile(new URL('../app/ods-exercise-folders.js', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/patches/2026-12-11-ods-open-questions-files.sql', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/patches/2026-12-11-ods-open-questions-corrections.sql', import.meta.url), 'utf8')
]);

test('tous les fichiers Drive individuels affichés aux candidats sont autorisés ou contrôlés par la bibliothèque', async () => {
  const ids = [...html.matchAll(/https:\/\/(?:drive|docs)\.google\.com\/(?:file\/d|document\/d|spreadsheets\/d|presentation\/d)\/([A-Za-z0-9_-]{10,80})/g)]
    .map(match => match[1]);
  assert.ok(ids.length > 0);
  // Liste blanche : patch statique, corrigés de questions ouvertes et ressources ODS.
  const odsResources = await readFile(new URL('../supabase/ods-drive-resources.sql', import.meta.url), 'utf8');
  // Les corrigés de synthèse ODS restent hors liste blanche : le proxy les ouvre
  // via la bibliothèque des corrections, selon le rôle ou après dépôt de la synthèse.
  const correctionLibrary = await readFile(new URL('../supabase/patches/2026-12-08-ods-exercise-correction-library.sql', import.meta.url), 'utf8');
  for (const id of ids) {
    const allowlisted = patch.includes("('" + id + "',") || correctionPatch.includes("('" + id + "',") || odsResources.includes(id);
    assert.ok(allowlisted || correctionLibrary.includes(id), 'Identifiant Drive non autorisé : ' + id);
  }
  assert.ok(proxy.includes('accesCorrectionOdsCandidat(id, candidat.id)'));
});

test('la liste blanche continue de contrôler les ressources par identifiant exact et ses parents', () => {
  assert.ok(proxy.includes('const chemin = await chaineParentsDrive'));
  assert.ok(proxy.includes('const supportHistorique = await supportsHistoriquesAutorises(chemin)'));
  assert.ok(proxy.includes('if (!supportHistorique && accesBibliotheque !== true && !accesCorrectionOds && requis === null)'));
  assert.ok(patch.includes('ON CONFLICT (drive_folder_id) DO UPDATE'));
});


test('les dix PDF Questions ouvertes ODS sont autorisés dans la liste blanche Drive', () => {
  const ids = ['1pSltMHPx2X8dtVqiEhEq-Hc0ESp7Gtks','1LFDdpKE9ei3TYrto-iBavRy67NdLMoCx','17S1RBFZRGPcDHIhq4HNjqYHNb4rzHxIC','1CIrp2NbTfnlaFOeCsBPBayMwjI7G6Rsl','1V42ZCQu3fkR2ta4T6mF1f1vGpJbazEHR','1hEvIKFoCUKd_zMEuc4_5cHimon8MhNL8','1rTpja6AESgFBt65HgB0OGvLeK5ShtWUp','1kTAigAzUtp95uUlVlPsxJwx27f7DkkxC','1DlpgQcoaYpmjVLpeUlx1wjLkh9jJwMl_','1cmclIWyLEDmVfByGClqjZO4wiXLetFQs'];
  for (const id of ids) {
    assert.ok(questionScript.includes(id), 'Lien candidat manquant : ' + id);
    assert.ok(questionPatch.includes("('" + id + "',"), 'PDF non inscrit dans la liste blanche : ' + id);
  }
});


test('les dix corrigés ODS de questions ouvertes sont autorisés dans la liste blanche Drive', () => {
  const ids = ["1TnzNiPePyJl1IMO7EKjx9ycvy0u9BkZq","1jMMe-JZ1pSnC37bSmZKitz0OhJ48jsMO","1pzCfi7ZlnTmtSL74HSQ2Y1u5MbNW2iX3","1rL2FXzlv1As5YIq1W8QN0AutF7QZaKdf","1KjdOQvYukmoPALpUvg_f10SjKpEK6ysE","17ysMasDRWyoEvYroPnt6wVKUT-VvuMS7","1Ut6ATF9Mxr_JwZhPhK_aWF0ComcJpWZh","19t67PoJsL225pYU1VgH-d_cOHYQr90zJ","1vpacks6eheOCTEH2R5QyyKQTX8XQxj-d","1BXyNUJIaCUDgraQ5c22ehV20Q95Q3xgl"];
  for (const id of ids) {
    assert.ok(html.includes(id), 'Lien de correction manquant : ' + id);
    assert.ok(correctionPatch.includes("('" + id + "',"), 'Corrigé non inscrit dans la liste blanche : ' + id);
  }
});
