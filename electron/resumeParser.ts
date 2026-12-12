import zlib from "node:zlib";

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h) => String.fromCharCode(parseInt(h, 16)));
}

export function extractDocxText(buf: Buffer): string {
  // Locate End of Central Directory (PK\x05\x06)
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Invalid DOCX file (ZIP central directory not found).");
  }

  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  let pos = cdOffset;
  let xmlBuffer: Buffer | null = null;

  for (let idx = 0; idx < totalEntries && pos + 46 <= buf.length; idx++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break;
    const compression = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const fileName = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");

    if (fileName === "word/document.xml") {
      const lfhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
      const lfhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
      const compressed = buf.subarray(dataStart, dataStart + compSize);
      xmlBuffer = compression === 8 ? zlib.inflateRawSync(compressed) : compressed;
      break;
    }

    pos += 46 + nameLen + extraLen + commentLen;
  }

  if (!xmlBuffer) {
    throw new Error("Could not find word/document.xml inside DOCX.");
  }

  const xml = xmlBuffer.toString("utf8");
  const withBreaks = xml
    .replace(/<\/w:p>/g, "\n")
    .replace(/<w:br[^>]*\/>/g, "\n")
    .replace(/<w:tab[^>]*\/>/g, "\t")
    .replace(/<[^>]+>/g, "");

  return decodeXmlEntities(withBreaks)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function decodePdfLiteral(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "\\" && i + 1 < raw.length) {
      const next = raw[++i];
      if (next === "n") out += "\n";
      else if (next === "r") out += "\r";
      else if (next === "t") out += "\t";
      else if (next === "b") out += "\b";
      else if (next === "f") out += "\f";
      else if (next >= "0" && next <= "7") {
        let oct = next;
        if (i + 1 < raw.length && raw[i + 1] >= "0" && raw[i + 1] <= "7") oct += raw[++i];
        if (i + 1 < raw.length && raw[i + 1] >= "0" && raw[i + 1] <= "7") oct += raw[++i];
        out += String.fromCharCode(parseInt(oct, 8));
      } else {
        out += next;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

export function extractPdfText(buf: Buffer): string {
  const chunks: string[] = [];
  let searchFrom = 0;

  while (searchFrom < buf.length) {
    const streamIdx = buf.indexOf("stream", searchFrom, "latin1");
    if (streamIdx === -1) break;

    let dataStart = streamIdx + 6;
    if (buf[dataStart] === 0x0d && buf[dataStart + 1] === 0x0a) dataStart += 2;
    else if (buf[dataStart] === 0x0a || buf[dataStart] === 0x0d) dataStart += 1;

    const endIdx = buf.indexOf("endstream", dataStart, "latin1");
    if (endIdx === -1) break;

    const rawStream = buf.subarray(dataStart, endIdx);
    searchFrom = endIdx + 9;

    let decoded: Buffer = rawStream;
    try {
      decoded = zlib.inflateSync(rawStream);
    } catch {
      // Stream may be uncompressed or use another filter; inspect as-is
    }

    const content = decoded.toString("latin1");
    if (!content.includes("BT") && !content.includes("Tj") && !content.includes("TJ")) {
      continue;
    }

    // Extract text from (...) Tj and [(...) ...] TJ operators
    const tjRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|\[([\s\S]*?)\]\s*TJ/g;
    let m: RegExpExecArray | null;
    while ((m = tjRegex.exec(content)) !== null) {
      if (m[1] !== undefined) {
        chunks.push(decodePdfLiteral(m[1]));
      } else if (m[2] !== undefined) {
        const inner = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
        let im: RegExpExecArray | null;
        let line = "";
        while ((im = inner.exec(m[2])) !== null) {
          line += decodePdfLiteral(im[1]);
        }
        if (line) chunks.push(line);
      }
    }
    chunks.push("\n");
  }

  const text = chunks
    .join(" ")
    .replace(/[^\x09\x0a\x0d\x20-\x7e]/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!text) {
    throw new Error(
      "Could not extract text from PDF (it may be a scanned image or use unsupported font encoding)."
    );
  }
  return text;
}

export function extractResumeText(fileName: string, bytes: Uint8Array): string {
  const buf = Buffer.from(bytes);
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".docx")) return extractDocxText(buf);
  if (lower.endsWith(".pdf")) return extractPdfText(buf);
  return buf.toString("utf8").trim();
}
