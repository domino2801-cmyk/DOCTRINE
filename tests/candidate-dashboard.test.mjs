import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, css, sw] = await Promise.all([
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
    readFile(new URL('../app/styles.css', import.meta.url), 'utf8'),
    readFile(new URL('../sw.js', import.meta.url), 'utf8')
]);

test('le dashboard candidat propose un accueil et trois accès rapides fonctionnels', () => {
    assert.match(html, /candidate-dashboard-hero/);
    assert.match(html, /Votre préparation, en un seul endroit/);
    assert.match(html, /Mes ressources[\s\S]*?openModal\('module2'\)/);
    assert.match(html, /Mes entraînements[\s\S]*?openModal\('module3'\)/);
    assert.match(html, /Mes travaux[\s\S]*?openModal\('module4'\)/);
    assert.match(html, /study-dashboard[^>]*data-candidate-dashboard/);
    assert.match(css, /\.study-dashboard\s*\{\s*display:\s*none\s*!important;/);
});

test('le tableau de bord candidat est responsive et masqué dans l’espace Officier Guide', () => {
    assert.match(css, /\.candidate-dashboard-shortcuts\s*\{[\s\S]*?grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
    assert.match(css, /@media \(max-width:760px\)/);
    assert.match(css, /@media \(max-width:520px\)/);
    assert.match(css, /\.og-guide-entry-only \[data-candidate-dashboard\] \{ display:none !important; \}/);
    assert.match(css, /prefers-reduced-motion: reduce/);
});

test('le cache PWA est renouvelé pour charger le nouveau dashboard candidat', () => {
    assert.match(html, /app\/styles\.css\?v=20261206-CANDIDATE-DASHBOARD-2/);
    assert.match(sw, /bm4-shell-v206/);
    assert.match(sw, /app\/styles\.css\?v=20261206-CANDIDATE-DASHBOARD-1/);
});
