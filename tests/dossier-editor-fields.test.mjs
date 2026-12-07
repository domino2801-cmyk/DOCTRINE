import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../viewer/dossier-fiches.js', import.meta.url), 'utf8');

test('les champs de titre et de contenu de l’éditeur de fiches ont id et name', () => {
  assert.ok(source.includes("select.id = 'fiche-dossier-admin-select'"));
  assert.ok(source.includes("select.name = 'fiche_dossier_id'"));
  assert.ok(source.includes("titleInput.id = 'fiche-dossier-title'"));
  assert.ok(source.includes("titleInput.name = 'fiche_title'"));
  assert.ok(source.includes("textInput.id = 'fiche-dossier-content'"));
  assert.ok(source.includes("textInput.name = 'fiche_content'"));
});
