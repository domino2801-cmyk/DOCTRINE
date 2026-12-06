import { assertEquals, assertStringIncludes, assertThrows } from "jsr:@std/assert@1";
import { strToU8, zipSync } from "npm:fflate@0.8.2";
import { extractDocxText } from "./docx-text.ts";

Deno.test("extrait le texte des paragraphes DOCX et décode les entités XML", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:r><w:t>Bonjour &amp; bienvenue</w:t></w:r></w:p>
        <w:p><w:r><w:t>Deuxième paragraphe &#233;preuve</w:t></w:r></w:p>
      </w:body>
    </w:document>`;
  const docx = zipSync({ "word/document.xml": strToU8(xml) });
  const result = extractDocxText(docx);
  assertEquals(result, "Bonjour & bienvenue\nDeuxième paragraphe épreuve");
});

Deno.test("refuse un DOCX invalide ou sans texte suffisant", () => {
  const invalid = zipSync({ "word/document.xml": strToU8("<root>sans structure Word</root>") });
  assertThrows(() => extractDocxText(invalid), Error, "structure interne");
});
