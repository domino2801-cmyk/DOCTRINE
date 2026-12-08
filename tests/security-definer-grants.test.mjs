import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../supabase/migrations/20261208093000_targeted_security_definer_grants.sql', import.meta.url), 'utf8');
const app = await readFile(new URL('../app/app.js', import.meta.url), 'utf8');

test('les helpers RLS conservent EXECUTE pour authenticated et perdent l’exposition anon', () => {
  for (const fn of ['is_admin()', 'is_og_for_code(text)']) {
    assert.ok(migration.includes('alter function public.' + fn + ' set search_path ='), fn);
    assert.ok(migration.includes('revoke all on function public.' + fn + ' from public, anon'), fn);
    assert.ok(migration.includes('grant execute on function public.' + fn + ' to authenticated'), fn);
  }
});

test('la RPC de spécialité devient SECURITY INVOKER et reste réservée aux sessions authentifiées', () => {
  assert.ok(migration.includes('alter function public.get_current_user_specialty() security invoker'));
  assert.ok(migration.includes('revoke all on function public.get_current_user_specialty() from public, anon'));
  assert.ok(migration.includes('grant execute on function public.get_current_user_specialty() to authenticated'));
  assert.equal(app.includes('/rest/v1/rpc/get_current_user_specialty'), false);
});

test('la RPC has_role ne permet pas de lire les rôles d’un autre compte sans être administrateur', () => {
  assert.ok(migration.includes('create or replace function public.has_role(_user_id uuid, _role public.app_role)'));
  assert.ok(migration.includes('(_user_id = auth.uid() or public.doctrine_is_admin())'));
  assert.ok(migration.includes('revoke all on function public.has_role(uuid, public.app_role) from public, anon'));
  assert.ok(migration.includes('grant execute on function public.has_role(uuid, public.app_role) to authenticated'));
});

test('les trois fonctions de trigger ne sont plus exposées comme RPC', () => {
  for (const fn of [
    'doctrine_candidate_cv_complete_module6()',
    'doctrine_candidate_cv_set_identity()',
    'doctrine_retex_complete_module7()'
  ]) {
    assert.ok(migration.includes('revoke all on function public.' + fn + ' from public, anon, authenticated'), fn);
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
  assert.ok(migration.includes('get_public_global_campaign_top3()'));
  assert.doesNotMatch(migration, /revoke[^;]*get_public_global_campaign_top3/i);
});
