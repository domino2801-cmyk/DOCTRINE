import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../supabase/functions/correct-fiche-ai/index.ts", import.meta.url), "utf8");

test("la correction IA exige le rôle guide et la spécialité de profil OG", () => {
    assert.match(source, /const role = String\(metadata\.role \|\| ""\)\.trim\(\)\.toLowerCase\(\)/);
    assert.match(source, /role === "guide" \|\| role === "officier_guide"/);
    assert.match(source, /\.from\("profiles"\)[\s\S]*?\.select\("speciality"\)[\s\S]*?\.eq\("id", userData\.user\.id\)/);
    assert.match(source, /isGuide = profile\?\.speciality === "OG"/);
    assert.doesNotMatch(source, /metadata\.specialty/);
    assert.match(source, /if \(!isAdmin && !isGuide\)[\s\S]*?403/);
});

test("l'autorisation conserve le contrôle du rattachement du candidat", () => {
    assert.match(source, /\.from\("guide_candidates"\)[\s\S]*?\.eq\("guide_id", userData\.user\.id\)[\s\S]*?\.eq\("candidate_id", submission\.user_id\)/);
    assert.match(source, /if \(!assignment\) return jsonResponse\(\{ error: "Fiche introuvable\." \}, 404\)/);
});
