import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const sql = await readFile(new URL('../supabase/migrations/20261208103000_fix_og_dashboard_json_scalar_progress.sql', import.meta.url), 'utf8');

test('le RPC OG ne soustrait des clés JSON que sur des objets', () => {
    assert.match(sql, /when jsonb_typeof\(candidate\.value #> '\{qcm,progress\}'\) = 'object'[\s\S]*?then \(candidate\.value #> '\{qcm,progress\}'\) - 'user_id'/i);
    assert.match(sql, /when jsonb_typeof\(candidate\.value -> 'admission'\) = 'object'[\s\S]*?then \(candidate\.value -> 'admission'\) - 'id' - 'candidate_id'/i);
    assert.match(sql, /else coalesce\(candidate\.value #> '\{qcm,progress\}', '\{\}'::jsonb\)/i);
    assert.match(sql, /else coalesce\(candidate\.value -> 'admission', '\{\}'::jsonb\)/i);
});

test('la correction conserve les contrôles d’accès et les droits SQL', () => {
    assert.match(sql, /auth\.uid\(\) is null or not \(public\.doctrine_is_admin\(\) or public\.doctrine_is_guide\(\)\)/);
    assert.match(sql, /not public\.doctrine_can_access_candidate\(p_candidate_id\)/);
    assert.match(sql, /if public\.doctrine_is_admin\(\) then\s+return full_payload/);
    assert.ok(sql.includes('revoke all on function public.get_guide_candidate_dashboard(uuid) from public, anon'));
    assert.ok(sql.includes('grant execute on function public.get_guide_candidate_dashboard(uuid) to authenticated'));
    assert.doesNotMatch(sql, /disable row level security|drop policy/i);
});


test('le tableau de bord exclut les comptes Auth sans profil public valide pour admin et OG', async () => {
    const migration = await readFile(new URL('../supabase/migrations/20261210153000_filter_dashboard_candidates_without_profiles.sql', import.meta.url), 'utf8');
    assert.match(migration, /from jsonb_array_elements[\s\S]*?join public\.profiles profile[\s\S]*?on profile\.id = nullif\(candidate\.value #>> '\{candidate,id\}', ''\)::uuid/);
    assert.match(migration, /full_payload := jsonb_set\(full_payload, '\{candidates\}', safe_candidates, true\)/);
    assert.match(migration, /if public\.doctrine_is_admin\(\) then\s+return full_payload/);
    assert.match(migration, /grant execute on function public\.get_guide_candidate_dashboard\(uuid\) to authenticated/);
    assert.doesNotMatch(migration, /disable row level security|drop policy/i);
});
