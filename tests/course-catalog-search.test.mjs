import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../admin/course-catalog.js', import.meta.url), 'utf8');

test('le champ de recherche du catalogue possède un id et un name', () => {
  assert.ok(source.includes("search.id = 'adm-course-search'"));
  assert.ok(source.includes("search.name = 'course_search'"));
});
