import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [sql, assignHtml, moduleScript, dashboardScript] = await Promise.all([\n    readFile(new URL('../supabase/migrations/20261208113000_og_profile_rpc_contest_scope.sql', import.meta.url), 'utf8'),\n    readFile(new URL('../app/guide-module8.html', import.meta.url), 'utf8'),\n    readFile(new URL('../app/guide-module8.js', import.meta.url), 'utf8'),\n    readFile(new URL('../app/guide-dashboard.js', import.meta.url), 'utf8')\n]);

test('les utilisateurs ne peuvent plus insérer ou modifier directement un profil', () => {
    assert.ok(sql.includes('revoke insert, update on table public.profiles from public, anon, authenticated'));
    assert.ok(sql.includes('revoke insert ('));
    assert.ok(sql.includes('revoke update ('));
    assert.match(sql, /revoke insert \([\s\S]*?speciality[\s\S]*?role[\s\S]*?codes_suivis[\s\S]*?\) on table public\.profiles/i);
    assert.match(sql, /revoke update \([\s\S]*?speciality[\s\S]*?role[\s\S]*?codes_suivis[\s\S]*?\) on table public\.profiles/i);
});

test('la limitation des données OG conserve le pseudo et masque les identifiants directs', () => {
    assert.match(sql, /doctrine_is_admin\(\)\s+then\s+return full_payload/i);
    assert.ok(sql.includes("- 'name' - 'grade' - 'unit' - 'matricule'"));
    assert.ok(sql.includes("'pseudo', candidate_pseudo, 'name', candidate_pseudo"));
    assert.ok(sql.includes("- 'user_id'"));
    assert.ok(sql.includes("- 'id' - 'candidate_id'"));
});

test('les recherches et affectations sont filtrées explicitement par concours', () => {
    assert.ok(sql.includes('search_guide_candidates(p_query text, p_concours text)'));
    assert.ok(sql.includes('assign_guide_candidate(p_candidate_id uuid, p_concours text)'));
    assert.ok(sql.includes('assign_guide_candidate_by_code(p_code text, p_concours text)'));
    assert.ok(sql.includes("contest not in ('BM4', 'ODS', 'EMIA')"));
    assert.ok(sql.includes('candidate_contest is distinct from contest'));
    assert.ok(sql.includes("assign_guide_candidate(p_candidate_id, 'BM4')"));
    assert.ok(sql.includes("assign_guide_candidate_by_code(p_code, 'BM4')"));
});

test('les RPC conservent les contrôles d’authentification, de rattachement et les droits admin', () => {
    assert.match(sql, /auth\.uid\(\) is null or not \(public\.doctrine_is_admin\(\) or public\.doctrine_is_guide\(\)\)/);
    assert.ok(sql.includes('not public.doctrine_can_access_candidate(p_candidate_id)'));
    assert.match(sql, /if public\.doctrine_is_admin\(\) then\s+return full_payload/);
    assert.ok(sql.includes('grant execute on function public.get_guide_candidate_dashboard(uuid) to authenticated'));
});

test('la migration ne désactive pas RLS et ne supprime aucune politique existante', () => {
    assert.doesNotMatch(sql, /disable row level security/i);
    assert.doesNotMatch(sql, /drop policy/i);
    assert.ok(sql.includes("notify pgrst, 'reload schema'"));
});


test('les interfaces OG transmettent le concours sélectionné au RPC de rattachement', () => {
    for (const contest of ['BM4', 'ODS', 'EMIA']) assert.ok(assignHtml.includes('<option value="' + contest + '">' + contest + '</option>'));
    assert.ok(assignHtml.includes('id="guideAssignContest"'));
    assert.match(moduleScript, /body: \{ p_code: candidateCode, p_concours: contest \}/);
    assert.match(dashboardScript, /body: \{ p_code: code, p_concours: contestSelect\.value \}/);
});
