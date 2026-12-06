import { strFromU8, unzipSync } from "npm:fflate@0.8.2";

const MAX_ARCHIVE_BYTES = 10 * 1024 * 1024;
const MAX_ENTRIES = 256;
const MAX_TOTAL_UNCOMPRESSED = 25 * 1024 * 1024;
const MAX_DOCUMENT_XML = 20 * 1024 * 1024;
const MAX_TEXT_CHARS = 1_500_000;

function decodeXmlText(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\\d+|amp|lt|gt|quot|apos);/gi, (_match, entity: string) => {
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

/** Inspecte le répertoire ZIP central avant toute décompression. */
function validateZipEnvelope(bytes: Uint8Array): void {
  if (bytes.length < 22 || bytes.length > MAX_ARCHIVE_BYTES) {
    throw new Error("Le DOCX dépasse la taille maximale autorisée ou n’est pas une archive ZIP valide.");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minEocd = Math.max(0, bytes.length - 22 - 0xffff);
  let eocd = -1;
  for (let offset = bytes.length - 22; offset >= minEocd; offset--) {
    if (view.getUint32(offset, true) === 0x06054b50) { eocd = offset; break; }
  }
  if (eocd < 0) throw new Error("Le répertoire ZIP du DOCX est absent ou invalide.");
  const diskNo = view.getUint16(eocd + 4, true);
  const centralDisk = view.getUint16(eocd + 6, true);
  const diskEntries = view.getUint16(eocd + 8, true);
  const totalEntries = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  const commentLength = view.getUint16(eocd + 20, true);
  if (diskNo !== 0 || centralDisk !== 0 || diskEntries !== totalEntries ||
      totalEntries === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff ||
      eocd + 22 + commentLength !== bytes.length || totalEntries > MAX_ENTRIES ||
      centralOffset + centralSize > eocd) {
    throw new Error("Le DOCX utilise une structure ZIP non prise en charge ou dépasse les limites de sécurité.");
  }

  let cursor = centralOffset;
  let totalUncompressed = 0;
  let documentXmlSize = -1;
  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > centralOffset + centralSize || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error("Le répertoire ZIP du DOCX est corrompu.");
    }
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const entryCommentLength = view.getUint16(cursor + 32, true);
    const diskStart = view.getUint16(cursor + 34, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const end = cursor + 46 + nameLength + extraLength + entryCommentLength;
    if (end > centralOffset + centralSize || diskStart !== 0 ||
        compressedSize === 0xffffffff || uncompressedSize === 0xffffffff ||
        localOffset >= centralOffset) {
      throw new Error("Une entrée du DOCX présente une taille ou un emplacement ZIP invalide.");
    }
    const name = strFromU8(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    if (name.startsWith("/") || name.includes("\\\\") ||
        name.split("/").some(part => part === "..")) {
      throw new Error("Le DOCX contient un chemin interne interdit.");
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED) {
      throw new Error("Le contenu décompressé du DOCX dépasse la limite de sécurité.");
    }
    if (name === "word/document.xml") documentXmlSize = uncompressedSize;
    cursor = end;
  }
  if (cursor !== centralOffset + centralSize || documentXmlSize < 0 || documentXmlSize > MAX_DOCUMENT_XML) {
    throw new Error("Le DOCX ne contient pas de document Word exploitable ou son XML dépasse la limite autorisée.");
  }
}

export function extractDocxText(bytes: Uint8Array): string {
  validateZipEnvelope(bytes);
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, { filter: (file) => file.name === "word/document.xml" });
  } catch {
    throw new Error("Le fichier DOCX est endommagé ou illisible.");
  }
  const documentXml = entries["word/document.xml"];
  if (!documentXml || documentXml.length > MAX_DOCUMENT_XML) {
    throw new Error("Le document DOCX ne contient pas de texte exploitable ou dépasse la limite d’extraction.");
  }
  const xml = strFromU8(documentXml);
  if (!/<w:document\\b/.test(xml)) throw new Error("La structure interne du DOCX est invalide.");
  const output: string[] = [];
  for (const paragraph of xml.matchAll(/<w:p(?:\\s[^>]*)?>([\\s\\S]*?)<\\/w:p>/g)) {
    const parts = paragraph[1].matchAll(/<w:t(?:\\s[^>]*)?>([\\s\\S]*?)<\\/w:t>/g);
    const line = Array.from(parts, part => decodeXmlText(part[1])).join("");
    if (line.trim()) output.push(line.trim());
  }
  const text = output.join("\\n").trim();
  if (text.length < 40) throw new Error("Le DOCX ne contient pas assez de texte pour établir un diagnostic fiable.");
  if (text.length > MAX_TEXT_CHARS) throw new Error("Le texte extrait du DOCX dépasse la limite autorisée.");
  return text;
}
