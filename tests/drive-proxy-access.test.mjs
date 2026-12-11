import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const proxy = await readFile(new URL('../supabase/functions/drive-proxy/index.ts', import.meta.url), 'utf8');
const viewer = await readFile(new URL('../viewer/viewer.js', import.meta.url), 'utf8');
test('identité Officier Guide sécurisée', () => {
  for (const fragment of ['type Candidat = { id: string; admin: boolean; officierGuide: boolean }',"const role = String(meta.role || '').trim().toLowerCase()","role === 'guide' || role === 'officier_guide'",'profiles?id=eq.','&select=speciality',"p.speciality === 'OG'",'return { id: u.id, admin, officierGuide }']) assert.ok(proxy.includes(fragment), fragment);
});
test('Officier Guide conserve l’accès aux corrigés sans soumission', () => {
  assert.ok(proxy.includes('!candidat.admin && !candidat.officierGuide && requis !== null'));
  assert.ok(proxy.includes('Les corrigés conservent leur contrôle dédié'));
});
test('les chemins parents et publications sont contrôlés pour tous les profils', () => {
  for (const fragment of ['const chemin = await chaineParentsDrive','const accesBibliotheque = await accesBibliothequePubliee(chemin, candidat.admin, candidat.officierGuide)','if (accesBibliotheque === false && !supportHistorique && !accesCorrectionOds)','const supportHistorique = await supportsHistoriquesAutorises(chemin)']) assert.ok(proxy.includes(fragment), fragment);
});
test('un dossier historique en liste blanche reste accessible aux candidats même s’il est aussi référencé dans la bibliothèque OG', () => {
  assert.ok(proxy.includes('if (accesBibliotheque === false && !supportHistorique && !accesCorrectionOds)'));
  assert.ok(proxy.includes('Les dossiers historiques explicitement publiés dans la liste blanche restent accessibles'));
});
test('les candidats conservent le contrôle de transmission préalable', () => {
  for (const fragment of ['const requis = await dossierRequis(id, fichier.parents || [], jeton)','fichesTransmises(candidat.id)','Transmettez votre fiche du dossier']) assert.ok(proxy.includes(fragment), fragment);
});
test('le proxy refuse les ressources Drive non enregistrées', () => {
  assert.ok(proxy.includes('if (!supportHistorique && accesBibliotheque !== true && !accesCorrectionOds && requis === null)'));
  assert.ok(proxy.includes("return erreur(403, 'Ressource Drive non autorisée')"));
});

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
test('les 16 intitulés de corrigés sont associés à leur case à cocher', () => {
  const blocks = [...html.matchAll(/<li class="dossier-item">[\s\S]*?<\/li>/g)]
    .map(match => match[0])
    .filter(block => /data-corrige=/.test(block));
  assert.equal(blocks.length, 16, '16 corrigés doivent être présents');
  for (const block of blocks) {
    const input = block.match(/<input id="([^"]+)" type="checkbox" data-corrige="(\d+)"/);
    const label = block.match(/<label for="([^"]+)">/);
    assert.ok(input, 'case à cocher identifiée pour chaque corrigé');
    assert.ok(label, 'label explicite pour chaque corrigé');
    assert.equal(label[1], input[1], 'le label doit cibler l’identifiant exact de la case');
  }
});


test('la bibliothèque pédagogique publiée est réservée aux Officiers Guides et aux administrateurs', () => {
  assert.ok(proxy.includes('async function accesBibliothequePubliee(ids: string[], admin: boolean, officierGuide: boolean)'));
  assert.ok(proxy.includes('return admin || (officierGuide && exercices.some((e) => e.is_published))'));
  assert.ok(proxy.includes('if (!admin && !officierGuide) return false'));
  assert.ok(proxy.includes('accesBibliothequePubliee(chemin, candidat.admin, candidat.officierGuide)'));
  assert.ok(proxy.includes("p.speciality === 'OG'"));
});

test('les candidats conservent leur accès conditionnel aux corrigés BM4 historiques après transmission', () => {
  assert.ok(proxy.includes('!candidat.admin && !candidat.officierGuide && requis !== null'));
  assert.ok(proxy.includes('fichesTransmises(candidat.id)'));
  assert.ok(proxy.includes('supportHistorique'));
  assert.ok(proxy.includes('const requis = await dossierRequis(id, fichier.parents || [], jeton)'));
});

test('un candidat ODS accède au corrigé publié après dépôt de la synthèse du même sujet', () => {
  assert.ok(proxy.includes('async function accesCorrectionOdsCandidat(id: string, candidatId: string): Promise<boolean>'));
  assert.ok(proxy.includes("exercise.category !== 'ODS' || !exercise.is_published"));
  assert.ok(proxy.includes('concours=eq.ODS&type_document=eq.synthese'));
  assert.ok(proxy.includes('dossier_ref=eq.'));
  assert.ok(proxy.includes('await accesCorrectionOdsCandidat(id, candidat.id)'));
  assert.ok(proxy.includes('!supportHistorique && !accesCorrectionOds'));
});

test('la visionneuse explique le dépôt requis avant ouverture d’un corrigé', () => {
  assert.ok(viewer.includes("r.status === 403"));
  assert.ok(viewer.includes("transmettez d’abord la note de synthèse associée à ce sujet"));
});
