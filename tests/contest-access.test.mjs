import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [contest, app, page, worker] = await Promise.all([
  readFile(new URL('../app/multi-contest.js', import.meta.url), 'utf8'),
  readFile(new URL('../app/app.js', import.meta.url), 'utf8'),
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../sw.js', import.meta.url), 'utf8')
]);

test('EMIA affiche son état en attente et conserve le choix sans ouvrir les modules', () => {
  assert.match(page, /Le module EMIA est en attente de réalisation/);
  assert.match(contest, /emiaPending\.hidden = !isEmia/);
  assert.match(contest, /toggleAttribute\('hidden', isEmia\)/);
  assert.match(app, /if \(window\.ANC_CONCOURS === 'EMIA'\) return false/);
  assert.match(app, /if \(window\.ANC_CONCOURS === 'EMIA'\) return;/);
  assert.match(contest, /concoursStatus = isOds \? 'in-progress' : \(isEmia \? 'pending' : 'active'\)/);
});

test('ODS affiche son état en cours de réalisation et garde les modules accessibles', () => {
  assert.match(page, /Parcours ODS en cours de réalisation/);
  assert.match(page, /Votre espace de préparation est accessible dès maintenant/);
  assert.match(contest, /odsPreface\.hidden = !isOds/);
  assert.match(app, /if \(window\.ANC_CONCOURS === 'ODS'\) return Object\.prototype\.hasOwnProperty\.call\(moduleButtonMap, id\)/);
  assert.match(app, /if \(window\.ANC_CONCOURS === 'ODS'\) return true/);
  assert.match(contest, /concoursStatus = isOds \? 'in-progress'/);
});

test('le cache applicatif charge la version actualisée du contrôle multi-concours', () => {
  const version = page.match(/multi-contest\.js\?v=([\w-]+)/)?.[1];
  assert.ok(version, 'la page doit versionner multi-contest.js');
  assert.match(worker, /bm4-shell-v\d+/);
  assert.ok(worker.includes('multi-contest.js?v=' + version), 'le service worker doit précharger la même version que la page');
});

