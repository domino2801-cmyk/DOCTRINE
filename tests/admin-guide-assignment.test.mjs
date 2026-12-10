import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const dashboard = await readFile(new URL('../app/guide-dashboard.js', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/migrations/20261210203000_admin_select_guide_for_candidate_assignment.sql', import.meta.url), 'utf8');
const codeMigration = await readFile(new URL('../supabase/migrations/20261210214500_admin_candidate_guide_codes.sql', import.meta.url), 'utf8');

test('le formulaire administrateur impose le choix explicite de l’Officier Guide destinataire', () => {
    const start = dashboard.indexOf('function openAssignCandidateDialog()');
    const end = dashboard.indexOf('\n    function ', start + 10);
    assert.ok(start >= 0 && end > start);
    const dialog = dashboard.slice(start, end);
    assert.match(dialog, /var isAdmin = dashboardMode === 'admin'/);
    assert.match(dialog, /Officier Guide destinataire/);
    assert.match(dialog, /rpc\/get_admin_assignable_guide_accounts/);
    assert.match(dialog, /rpc\/admin_assign_candidate_by_code/);
    assert.match(dialog, /p_guide_id: selectedGuideId/);
    assert.match(dialog, /Sélectionnez un Officier Guide destinataire/);
    assert.match(dialog, /rpc\/assign_guide_candidate_by_code/);
    assert.match(dialog, /body: \{ p_code: code, p_guide_id: selectedGuideId \}/);
    assert.match(dialog, /body: \{ p_code: code, p_concours: contestSelect\.value \}/);
    assert.match(dialog, /var assignmentRequest = isAdmin/);
});

test('la liste des destinataires est strictement limitée aux rôles guide et à la spécialité OG exacte', () => {
    assert.match(migration, /create or replace function public\.get_admin_assignable_guide_accounts\(\)/);
    assert.match(migration, /not public\.doctrine_is_admin\(\)/);
    assert.match(migration, /guide_account\.raw_app_meta_data ->> 'role' in \('guide', 'officier_guide'\)/);
    assert.match(migration, /to_jsonb\(guide_profile\) ->> 'speciality' = 'OG'/);
    assert.match(migration, /revoke all on function public\.get_admin_assignable_guide_accounts\(\) from public, anon, authenticated/);
});

test('le RPC administratif rattache au guide choisi et valide le concours du candidat', () => {
    assert.match(migration, /create or replace function public\.admin_assign_candidate_by_code\([\s\S]*p_code text,[\s\S]*p_guide_id uuid/);
    assert.match(migration, /if auth\.uid\(\) is null or not public\.doctrine_is_admin\(\)/);
    assert.match(migration, /Officier Guide destinataire invalide ou non éligible/);
    assert.match(migration, /candidate_contest not in \('BM4', 'ODS', 'EMIA'\)/);
    assert.match(migration, /insert into public\.guide_candidates \(guide_id, candidate_id\)\s*values \(p_guide_id, candidate_id\)/);
    assert.match(migration, /on conflict \(guide_id, candidate_id\) do nothing/);
    assert.match(migration, /revoke all on function public\.admin_assign_candidate_by_code\(text, uuid\) from public, anon, authenticated/);
    assert.match(migration, /grant execute on function public\.admin_assign_candidate_by_code\(text, uuid\) to authenticated/);
    assert.doesNotMatch(migration, /disable row level security/i);
});


test('le code de rattachement est récupéré par RPC réservée aux administrateurs et affiché dans leur fiche', () => {
    assert.match(codeMigration, /create or replace function public\.get_admin_candidate_guide_codes\(p_candidate_ids uuid\[\]\)/);
    assert.match(codeMigration, /not public\.doctrine_is_admin\(\)/);
    assert.match(codeMigration, /from public\.doctrine_candidate_guide_codes code_row/);
    assert.match(codeMigration, /revoke all on function public\.get_admin_candidate_guide_codes\(uuid\[\]\) from public, anon, authenticated/);
    assert.match(codeMigration, /grant execute on function public\.get_admin_candidate_guide_codes\(uuid\[\]\) to authenticated/);
    assert.doesNotMatch(codeMigration, /disable row level security/i);
    assert.match(dashboard, /dashboardMode === 'admin' \? candidateRequest\.then/);
    assert.match(dashboard, /rpc\/get_admin_candidate_guide_codes/);
    assert.match(dashboard, /identity\.guideCode = candidateCodesById\.get/);
    assert.match(dashboard, /Code de rattachement :/);
    assert.match(dashboard, /if \(dashboardMode === 'admin'\) \{[\s\S]*?candidateCodeLine/);
    assert.match(dashboard, /Promise\.allSettled\(\[[\s\S]*candidateCodesRequest\]/);
    assert.match(dashboard, /identity\.guideCode \|\| 'Indisponible'/);
});


test('le suivi administrateur génère les codes manquants côté serveur sans exposer la génération aux autres rôles', async () => {
    const generationMigration = await readFile(new URL('../supabase/migrations/20261210223000_admin_generate_missing_candidate_codes.sql', import.meta.url), 'utf8');
    assert.ok(generationMigration.includes('create or replace function public.get_admin_candidate_guide_codes(p_candidate_ids uuid[])'));
    assert.ok(generationMigration.includes('volatile'));
    assert.ok(generationMigration.includes('security definer'));
    assert.ok(generationMigration.includes('auth.uid() is null or not public.doctrine_is_admin()'));
    assert.ok(generationMigration.includes('insert into public.doctrine_candidate_guide_codes (candidate_id, code)'));
    assert.ok(generationMigration.includes('on conflict do nothing'));
    assert.ok(generationMigration.includes('ABCDEFGHJKLMNPQRSTUVWXYZ23456789'));
    assert.ok(generationMigration.includes('where code_row.candidate_id = any(p_candidate_ids)'));
    assert.ok(generationMigration.includes('revoke all on function public.get_admin_candidate_guide_codes(uuid[]) from public, anon, authenticated'));
    assert.ok(generationMigration.includes('grant execute on function public.get_admin_candidate_guide_codes(uuid[]) to authenticated'));
    assert.doesNotMatch(generationMigration, /disable row level security/i);
});
