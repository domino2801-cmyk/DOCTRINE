import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import { strToU8, zipSync } from "npm:fflate@0.8.2";
import { extractDocxText } from "./docx-text.ts";

const validXml = `<?xml version="1.0" encoding="UTF-8"?>
  <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:body>
      <w:p><w:r><w:t>Bonjour &amp; bienvenue dans ce document de test</w:t></w:r></w:p>
      <w:p><w:r><w:t>Deuxième paragraphe &#233;preuve de validation</w:t></w:r></w:p>
    </w:body>
  </w:document>`;

Deno.test("extrait le texte des paragraphes DOCX et décode les entités XML", () => {
  const docx = zipSync({ "word/document.xml": strToU8(validXml), "word/styles.xml": strToU8("<styles/>") });
  assertEquals(
    extractDocxText(docx),
    "Bonjour & bienvenue dans ce document de test\nDeuxième paragraphe épreuve de validation",
  );
});

Deno.test("refuse un DOCX invalide ou sans texte suffisant", () => {
  const invalid = zipSync({ "word/document.xml": strToU8("<root>sans structure Word</root>") });
  assertThrows(() => extractDocxText(invalid), Error, "structure interne");
});

Deno.test("refuse une archive DOCX contenant trop d'entrées avant décompression", () => {
  const files: Record<string, Uint8Array> = { "word/document.xml": strToU8(validXml) };
  for (let i = 0; i < 256; i++) files[`word/extra-${i}.xml`] = strToU8("<x/>");
  const oversizedDirectory = zipSync(files);
  assertThrows(() => extractDocxText(oversizedDirectory), Error, "limites de sécurité");
});

Deno.test("refuse un DOCX dont le répertoire annonce une décompression excessive", () => {
  const archive = zipSync({ "word/document.xml": strToU8(validXml) });
  const bytes = archive.slice();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let central = -1;
  for (let i = 0; i <= bytes.length - 4; i++) {
    if (view.getUint32(i, true) === 0x02014b50) { central = i; break; }
  }
  if (central < 0) throw new Error("Central directory fixture not found");
  view.setUint32(central + 24, 30 * 1024 * 1024, true);
  assertThrows(() => extractDocxText(bytes), Error, "limite de sécurité");
});

Deno.test("refuse les archives DOCX dépassant la taille d'entrée autorisée", () => {
  assertThrows(() => extractDocxText(new Uint8Array(10 * 1024 * 1024 + 1)), Error, "taille maximale");
});
