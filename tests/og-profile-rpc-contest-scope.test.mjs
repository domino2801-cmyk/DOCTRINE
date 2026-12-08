import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const sql = await readFile(new URL('../supabase/migrations/20261208113000_og_profile_rpc_contest_scope.sql', import.meta.url), 'utf8');

test('les utilisateurs ne peuvent plus insérer ou modifier directement un profil', () => {
    assert.match(sql, /revoke insert \\([\\s\\S]*?speciality[\\s\\S]*?role[\\s\\S]*?codes_suivis[\\s\\S]*?\\) on table public\\.profiles/i);
    assert.match(sql, /revoke insert \\([\\s\\S]*?speciality[\\s\\S]*?role[\\s\\S]*?codes_suivis[\\s\\S]*?\\) on table public\\.profiles/i);
    assert.match(sql, /revoke update \\([\\s\\S]*?speciality[\\s\\S]*?role[\\s\\S]*?codes_suivis[\\s\\S]*?\\) on table public\\.profiles/i);
    assert.doesNotMatch(sql, /grant\s+(?:insert|update)[\s\S]{0,100}public\.profiles/i);
});

test('la limitation des données OG conserve le pseudo et masque les identifiants directs', () => {
    assert.match(sql, /doctrine_is_admin\(\)\s+then\s+return full_payload/i);
    assert.match(sql, /- 'name' - 'grade' - 'unit' - 'matricule'/);
    assert.match(sql, /'pseudo', candidate_pseudo, 'name', candidate_pseudo/);
    assert.match(sql, /- 'user_id'/);
    assert.match(sql, /- 'id' - 'candidate_id'/);
    assert.match(sql, /'email'/);
});

test('les recherches et affectations sont filtrées explicitement par concours', () => {
    assert.match(sql, /search_guide_candidates\(p_query text, p_concours text\)/);
    assert.match(sql, /assign_guide_candidate\(p_candidate_id uuid, p_concours text\)/);
    assert.match(sql, /assign_guide_candidate_by_code\(p_code text, p_concours text\)/);
    assert.match(sql, /contest not in \('BM4', 'ODS', 'EMIA'\)/);
    assert.match(sql, /candidate_contest is distinct from contest/);
    assert.match(sql, /'BM4'\);/);
});

test('les RPC conservent les contrôles d’authentification, de rattachement et les droits admin', () => {
    assert.match(sql, /auth\.uid\(\) is null or not \(public\.doctrine_is_admin\(\) or public\.doctrine_is_guide\(\)\)/);
    assert.match(sql, /not public\.doctrine_can_access_candidate\(p_candidate_id\)/);
    assert.match(sql, /if public\.doctrine_is_admin\(\) then\s+return full_payload/);
    assert.match(sql, /grant execute on function public\.get_guide_candidate_dashboard\(uuid\) to authenticated/);
});

test('la migration ne désactive pas RLS et ne supprime aucune politique existante', () => {
    assert.doesNotMatch(sql, /disable row level security/i);
    assert.doesNotMatch(sql, /drop policy/i);
    assert.match(sql, /notify pgrst, 'reload schema'/);
});
