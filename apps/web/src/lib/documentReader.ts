/**
 * Pembaca dokumen lokal 100% offline tanpa dependency tambahan (0 KB library pihak ketiga).
 * Mendukung:
 * - Teks biasa: .txt, .md, .csv
 * - Microsoft Word: .docx (ekstraksi ZIP + word/document.xml via DecompressionStream)
 * - PDF teks: .pdf (ekstraksi teks langsung & stream FlateDecode via DecompressionStream)
 */

export interface ExtractedDocument {
  supported: boolean;
  text: string;
  notice: string;
}

const MAX_READ_BYTES = 6 * 1024 * 1024; // Selaras dengan batas 6 MiB kontrak

async function blobToText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') return blob.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Gagal membaca file teks.'));
    reader.readAsText(blob, 'utf-8');
  });
}

async function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('Gagal membaca file biner.'));
    reader.readAsArrayBuffer(blob);
  });
}

async function inflateBytes(compressed: Uint8Array, format: 'deflate' | 'deflate-raw'): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = new DecompressionStream(format);
    const writer = stream.writable.getWriter();
    await writer.write(new Uint8Array(compressed));
    await writer.close();
    const out = await new Response(stream.readable).arrayBuffer();
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

function readU16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8);
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset]! |
      (bytes[offset + 1]! << 8) |
      (bytes[offset + 2]! << 16) |
      (bytes[offset + 3]! << 24)) >>>
    0
  );
}

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

/** Ekstrak teks dari file ZIP Word (.docx -> word/document.xml). */
export async function extractDocxText(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder('utf-8');

  // Cari End of Central Directory (PK\x05\x06) dari belakang agar mendukung data descriptor bit 3
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }

  let docXmlBytes: Uint8Array | null = null;

  if (eocdOffset >= 0) {
    const totalEntries = readU16LE(bytes, eocdOffset + 10);
    let cdPos = readU32LE(bytes, eocdOffset + 16);

    for (let i = 0; i < totalEntries && cdPos + 46 <= bytes.length; i++) {
      if (readU32LE(bytes, cdPos) !== 0x02014b50) break;
      const compressionMethod = readU16LE(bytes, cdPos + 10);
      const compSize = readU32LE(bytes, cdPos + 20);
      const nameLen = readU16LE(bytes, cdPos + 28);
      const extraLen = readU16LE(bytes, cdPos + 30);
      const commentLen = readU16LE(bytes, cdPos + 32);
      const localHeaderOffset = readU32LE(bytes, cdPos + 42);
      const name = decoder.decode(bytes.subarray(cdPos + 46, cdPos + 46 + nameLen));
      cdPos += 46 + nameLen + extraLen + commentLen;

      if (name === 'word/document.xml' && localHeaderOffset + 30 <= bytes.length) {
        const lNameLen = readU16LE(bytes, localHeaderOffset + 26);
        const lExtraLen = readU16LE(bytes, localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
        const payload = bytes.subarray(dataStart, dataStart + compSize);
        if (compressionMethod === 0) {
          docXmlBytes = payload;
        } else if (compressionMethod === 8) {
          docXmlBytes = await inflateBytes(payload, 'deflate-raw');
        }
        break;
      }
    }
  }

  if (!docXmlBytes) return '';

  const xml = decoder.decode(docXmlBytes);
  const withBreaks = xml
    .replace(/<w:tab\b[^>]*\/>/g, ' ')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:tc>/g, ' · ');

  const text = decodeXmlEntities(withBreaks.replace(/<[^>]+>/g, ''));
  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function unescapePdfLiteral(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
}

function extractTextOperatorsFromStream(content: string): string[] {
  const lines: string[] = [];
  const btBlocks = content.match(/BT[\s\S]*?ET/g) ?? [content];

  // Tokenize line-positioning & text-drawing operators in stream order so
  // fragmented word-level Tj/TJ calls on the same PDF baseline stay on one line.
  const tokenRe =
    /\[([\s\S]*?)\]\s*TJ|\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*(Tj|'|\")|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+T[dD]|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+Tm|\bT\*/g;

  for (const block of btBlocks) {
    let currentLine = '';
    let lastTmY: number | null = null;

    const flushLine = () => {
      const cleaned = currentLine.replace(/[ \t]+/g, ' ').trim();
      if (cleaned) lines.push(cleaned);
      currentLine = '';
    };

    const appendChunk = (chunk: string) => {
      if (!chunk) return;
      if (!currentLine) {
        currentLine = chunk;
      } else if (/\s$/.test(currentLine) || /^\s/.test(chunk)) {
        currentLine += chunk;
      } else {
        currentLine += chunk;
      }
    };

    let m: RegExpExecArray | null;
    tokenRe.lastIndex = 0;
    while ((m = tokenRe.exec(block)) !== null) {
      if (m[1] !== undefined) {
        // [...] TJ
        const inner = m[1];
        let seg = '';
        for (const str of inner.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)) {
          seg += unescapePdfLiteral(str[1] ?? '');
        }
        appendChunk(seg);
      } else if (m[2] !== undefined) {
        // (...) Tj / ' / "
        const op = m[3];
        if (op === "'" || op === '"') flushLine();
        appendChunk(unescapePdfLiteral(m[2]));
      } else if (m[4] !== undefined && m[5] !== undefined) {
        // tx ty Td / TD
        const ty = Number(m[5]);
        if (Math.abs(ty) > 1 && currentLine.trim()) {
          flushLine();
        }
      } else if (m[11] !== undefined) {
        // a b c d x y Tm
        const y = Number(m[11]);
        if (lastTmY !== null && Math.abs(y - lastTmY) > 2 && currentLine.trim()) {
          flushLine();
        }
        lastTmY = y;
      } else if (m[0] === 'T*') {
        flushLine();
      }
    }
    flushLine();
  }

  return lines;
}

/** Ekstrak teks dari file PDF teks (mendukung stream tidak terkompresi & FlateDecode). */
export async function extractPdfText(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const latin1 = new TextDecoder('latin1').decode(bytes);
  const collected: string[] = [];

  // 1. Cari semua blok stream ... endstream (mendukung LF, CRLF, dan CR)
  const streamRe = /stream(?:\r\n|\n|\r)/g;
  let match: RegExpExecArray | null;
  while ((match = streamRe.exec(latin1)) !== null) {
    const start = match.index + match[0].length;
    const end = latin1.indexOf('endstream', start);
    if (end < 0) break;

    let sliceEnd = end;
    while (sliceEnd > start && (bytes[sliceEnd - 1] === 0x0a || bytes[sliceEnd - 1] === 0x0d)) {
      sliceEnd--;
    }

    const headerProbe = latin1.slice(Math.max(0, match.index - 220), match.index);
    const rawSlice = bytes.subarray(start, sliceEnd);
    let streamText = '';

    if (/\/FlateDecode\b/.test(headerProbe)) {
      const inflated = await inflateBytes(rawSlice, 'deflate');
      if (inflated) {
        streamText = new TextDecoder('latin1').decode(inflated);
      }
    } else if (!/\/DCTDecode|\/JPXDecode|\/CCITTFaxDecode/.test(headerProbe)) {
      streamText = latin1.slice(start, sliceEnd);
    }

    if (streamText && (streamText.includes('Tj') || streamText.includes('TJ'))) {
      collected.push(...extractTextOperatorsFromStream(streamText));
    }

    streamRe.lastIndex = end + 9;
    if (collected.length > 400) break;
  }

  // 2. Fallback untuk PDF sederhana yang teksnya berada di luar stream terkompresi
  if (collected.length === 0 && (latin1.includes('Tj') || latin1.includes('TJ'))) {
    collected.push(...extractTextOperatorsFromStream(latin1));
  }

  return collected
    .join('\n')
    .replace(/[^\x09\x0A\x20-\x7E\u00A0-\u024F]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function readDocumentText(file: Blob & { name?: string; type?: string }): Promise<ExtractedDocument> {
  const name = (file.name ?? '').toLowerCase();
  const mime = (file.type ?? '').toLowerCase();

  if (file.size > MAX_READ_BYTES) {
    return { supported: false, text: '', notice: 'File melebihi batas 6 MiB.' };
  }

  if (
    name.endsWith('.txt') ||
    name.endsWith('.md') ||
    name.endsWith('.csv') ||
    mime.startsWith('text/')
  ) {
    const text = (await blobToText(file)).trim();
    return {
      supported: true,
      text,
      notice: text ? 'Teks dokumen berhasil dibaca dan siap diringkas.' : 'Dokumen teks kosong.'
    };
  }

  if (
    name.endsWith('.docx') ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const text = await extractDocxText(await blobToArrayBuffer(file));
    return {
      supported: true,
      text,
      notice: text
        ? 'Isi file Word (.docx) berhasil dibaca otomatis.'
        : 'File Word terlampir, tapi teksnya belum terbaca — kamu tetap bisa menempelkan isinya secara manual.'
    };
  }

  if (name.endsWith('.pdf') || mime === 'application/pdf') {
    const text = await extractPdfText(await blobToArrayBuffer(file));
    return {
      supported: true,
      text,
      notice: text
        ? 'Teks dari file PDF berhasil dibaca otomatis.'
        : 'PDF ini berupa hasil scan gambar (tanpa lapisan teks) — file tetap dilampirkan, tulis ringkasan singkatnya di atas.'
    };
  }

  if (mime.startsWith('image/') || mime.startsWith('audio/')) {
    return {
      supported: false,
      text: '',
      notice: 'Lampiran Foto/VN tersimpan. Gunakan Dikte atau tempel keterangan tugas lalu klik Rapikan Otomatis.'
    };
  }

  return {
    supported: false,
    text: '',
    notice: 'File terlampir. Format ini belum bisa diekstrak teksnya secara lokal.'
  };
}
