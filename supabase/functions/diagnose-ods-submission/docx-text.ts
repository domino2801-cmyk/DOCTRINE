import { strFromU8, unzipSync } from "npm:fflate@0.8.2";

function decodeXmlText(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_match, entity: string) => {
    const key = entity.toLowerCase();
    if (key === "amp") return "&";
    if (key === "lt") return "<";
    if (key === "gt") return ">";
    if (key === "quot") return '"';
    if (key === "apos") return "'";
    const code = key.startsWith("#x") ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
    try { return String.fromCodePoint(code); } catch { return ""; }
  });
}
export function extractDocxText(bytes: Uint8Array): string {
  let entries: Record<string, Uint8Array>;
  try { entries = unzipSync(bytes); } catch { throw new Error("Le fichier DOCX est endommagé ou illisible."); }
  const documentXml = entries["word/document.xml"];
  if (!documentXml || documentXml.length > 20 * 1024 * 1024) throw new Error("Le document DOCX ne contient pas de texte exploitable ou dépasse la limite d’extraction.");
  const xml = strFromU8(documentXml);
  if (!/<w:document\b/.test(xml)) throw new Error("La structure interne du DOCX est invalide.");
  const output: string[] = [];
  for (const paragraph of xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    const parts = paragraph[1].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g);
    const line = Array.from(parts, part => decodeXmlText(part[1])).join("");
    if (line.trim()) output.push(line.trim());
  }
  const text = output.join("\n").trim();
  if (text.length < 40) throw new Error("Le DOCX ne contient pas assez de texte pour établir un diagnostic fiable.");
  if (text.length > 1_500_000) throw new Error("Le texte extrait du DOCX dépasse la limite autorisée.");
  return text;
}
