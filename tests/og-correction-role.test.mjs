import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [app, helper, migration] = await Promise.all([
    readFile(new URL('../app/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../app/og-correction-access.js', import.meta.url), 'utf8'),
    readFile(new URL('../supabase/migrations/20261210190000_enforce_exact_og_guide_access.sql', import.meta.url), 'utf8')
]);

test('frontend OG correction access requires both guide role and exact OG specialty', () => {
    assert.match(app, /typeof auth\.estGuide !== 'function'/);
    assert.match(app, /guideRoleAllowed && specialty === 'OG'/);
    assert.match(helper, /result\[1\] === true && result\[0\] === 'OG'/);
});

test('database OG predicate requires an authorized role and exact profiles.speciality', () => {
    assert.match(migration, /app_metadata' ->> 'role'\) in \('guide', 'officier_guide'\)/);
    assert.match(migration, /to_jsonb\(profile\) ->> 'speciality' = 'OG'/);
    assert.match(migration, /revoke all on function public\.doctrine_is_guide\(\) from public, anon/);
    assert.match(migration, /grant execute on function public\.doctrine_is_guide\(\) to authenticated/);
    assert.doesNotMatch(migration, /disable row level security/i);
});
