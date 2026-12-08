import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../supabase/migrations/20261208093000_targeted_security_definer_grants.sql', import.meta.url), 'utf8');
const app = await readFile(new URL('../app/app.js', import.meta.url), 'utf8');

test('les helpers RLS conservent EXECUTE pour authenticated et perdent l’exposition anon', () => {
  for (const fn of ['is_admin()', 'is_og_for_code(text)']) {
    assert.match(migration, new RegExp('alter function public\\.' + fn.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&') + ' set search_path ='));
  }
  assert.match(migration, /revoke all on function public\.is_admin\(\) from public, anon/);
  assert.match(migration, /grant execute on function public\.is_admin\(\) to authenticated/);
  assert.match(migration, /revoke all on function public\.is_og_for_code\(text\) from public, anon/);
  assert.match(migration, /grant execute on function public\.is_og_for_code\(text\) to authenticated/);
});

test('la RPC de spécialité devient SECURITY INVOKER et reste réservée aux sessions authentifiées', () => {
  assert.match(migration, /alter function public\.get_current_user_specialty\(\) security invoker/);
  assert.match(migration, /revoke all on function public\.get_current_user_specialty\(\) from public, anon/);
  assert.match(migration, /grant execute on function public\.get_current_user_specialty\(\) to authenticated/);
  assert.doesNotMatch(app, /\/rest\/v1\/rpc\/get_current_user_specialty/);
});

test('les trois fonctions de trigger ne sont plus exposées comme RPC', () => {
  for (const fn of [
    'doctrine_candidate_cv_complete_module6()',
    'doctrine_candidate_cv_set_identity()',
    'doctrine_retex_complete_module7()'
  ]) {
    const escaped = fn.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&');
    assert.match(migration, new RegExp('revoke all on function public\\.' + escaped + ' from public, anon, authenticated'));
  }
});

test('les cinq search_path signalés sont fixés sans modifier ni supprimer de politique RLS', () => {
  for (const fn of [
    'is_admin()', 'is_og_for_code(text)', 'reject_professional_email()',
    'generate_candidate_code_guide()', 'doctrine_content_touch()'
  ]) {
    assert.ok(migration.includes('alter function public.' + fn + ' set search_path ='), fn);
  }
  assert.doesNotMatch(migration, /drop policy|create policy|alter table .*row level security/i);
  assert.doesNotMatch(migration, /get_public_global_campaign_top3.*revoke/i);
});
