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
