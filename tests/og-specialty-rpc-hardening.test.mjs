import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../supabase/migrations/20261208110000_og_specialty_rpc_hardening.sql', import.meta.url), 'utf8');

function ogCodeAccess(profile, targetCode) {
  return Boolean(
    profile &&
    ['guide', 'officier_guide'].includes(profile.role) &&
    profile.speciality === 'OG' &&
    Array.isArray(profile.codes_suivis) &&
    profile.codes_suivis.includes(targetCode)
  );
}

function existingPolicyAccess(profile, targetCode, isAdmin) {
  return Boolean(isAdmin || ogCodeAccess(profile, targetCode));
}

test('is_og_for_code exige le rôle autorisé, la spécialité strictement OG et le code suivi', () => {
  assert.match(migration, /role\s+in\s*\('guide',\s*'officier_guide'\)/i);
  assert.match(migration, /speciality\s*=\s*'OG'/);
  assert.match(migration, /target_code\s*=\s*any\s*\(codes_suivis\)/i);
  assert.match(migration, /where\s+id\s*=\s*auth\.uid\(\)/i);
});

test('officier_guide avec speciality OG et code affecté : autorisé', () => {
  assert.equal(ogCodeAccess({ role: 'officier_guide', speciality: 'OG', codes_suivis: ['C-001'] }, 'C-001'), true);
});

test('officier_guide avec une autre spécialité : refusé', () => {
  assert.equal(ogCodeAccess({ role: 'officier_guide', speciality: 'BM4', codes_suivis: ['C-001'] }, 'C-001'), false);
});

test('rôle guide sans spécialité OG : refusé', () => {
  assert.equal(ogCodeAccess({ role: 'guide', speciality: 'BM4', codes_suivis: ['C-001'] }, 'C-001'), false);
});

test('rôle guide avec spécialité OG et code affecté : autorisé conformément à la règle commune', () => {
  assert.equal(ogCodeAccess({ role: 'guide', speciality: 'OG', codes_suivis: ['C-001'] }, 'C-001'), true);
});

test('candidat : refusé même si un code est présent', () => {
  assert.equal(ogCodeAccess({ role: 'candidat', speciality: 'OG', codes_suivis: ['C-001'] }, 'C-001'), false);
});

test('la branche administrateur des politiques RLS reste prioritaire et inchangée', () => {
  assert.equal(existingPolicyAccess({ role: 'candidat', speciality: 'INF', codes_suivis: [] }, 'C-001', true), true);
  assert.doesNotMatch(migration, /drop\s+policy|create\s+policy|alter\s+table\s+[^;]*row\s+level\s+security/i);
});

test('update_candidate_specialty refuse explicitement toute absence de session avant le contrôle admin', () => {
  const sessionGuard = migration.indexOf('if auth.uid() is null then');
  const adminGuard = migration.indexOf("auth.jwt() -> 'app_metadata' ->> 'role'");
  assert.ok(sessionGuard >= 0, 'session guard absent');
  assert.ok(adminGuard > sessionGuard, 'le contrôle de session doit précéder le contrôle admin');
  assert.match(migration, /raise exception 'Authentication required'[\s\S]*?using errcode = '42501'/);
});
