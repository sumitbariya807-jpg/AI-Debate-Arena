// Reads a résumé file in the browser and returns its plain text.
// Supports PDF (via pdf.js), Word .docx (unzipped with the browser's own
// DecompressionStream) and plain text. Nothing is uploaded; only the
// extracted text is used, exactly as if the user had pasted it.

export const RESUME_ACCEPT = '.pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain';
export const RESUME_MAX_BYTES = 5 * 1024 * 1024;
export const RESUME_MAX_CHARS = 6000;

function kindOf(file) {
  const name = (file.name || '').toLowerCase();
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (name.endsWith('.docx') || file.type.includes('wordprocessingml')) return 'docx';
  if (name.endsWith('.doc')) return 'doc';
  if (file.type.startsWith('text/') || name.endsWith('.txt') || name.endsWith('.md')) return 'text';
  return 'unknown';
}

/** Collapse whitespace but keep line breaks, so sections stay readable. */
export function tidy(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .replace(/[ \t ]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function pdfText(file) {
  const pdfjs = await import('pdfjs-dist');
  // Vite bundles this as a normal .js asset, served with a JavaScript MIME type.
  if (!pdfjs.GlobalWorkerOptions.workerPort) {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url), { type: 'module' });
  }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 10); i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    pages.push(content.items.map((it) => (it.str || '') + (it.hasEOL ? '\n' : ' ')).join(''));
  }
  await doc.destroy();
  return pages.join('\n');
}

// Minimal ZIP reader: finds one entry through the central directory.
async function zipEntry(buffer, wanted) {
  const v = new DataView(buffer);
  let eocd = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip');
  let p = v.getUint32(eocd + 16, true);
  const count = v.getUint16(eocd + 10, true);
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buffer, p + 46, nameLen));
    if (name === wanted) {
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const data = new Uint8Array(buffer, start, size);
      if (method === 0) return dec.decode(data);
      if (method !== 8) throw new Error('unsupported compression');
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(stream).text();
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error('no document text');
}

async function docxText(file) {
  const xml = await zipEntry(await file.arrayBuffer(), 'word/document.xml');
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return xml
    .replace(/<w:tab\/>/g, ' ')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => entities[e])
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
}

/** Returns { text, truncated } or throws an Error with a user-facing message. */
export async function readResumeFile(file) {
  if (!file) throw new Error('No file selected.');
  if (file.size > RESUME_MAX_BYTES) throw new Error('That file is larger than 5 MB. Please use a smaller PDF or Word file.');
  const kind = kindOf(file);
  if (kind === 'doc') throw new Error('Old .doc files are not supported. Save it as .docx or PDF and try again.');
  if (kind === 'unknown') throw new Error('Please use a PDF, Word (.docx) or .txt file.');
  let raw;
  try {
    raw = kind === 'pdf' ? await pdfText(file) : kind === 'docx' ? await docxText(file) : await file.text();
  } catch {
    throw new Error(`Couldn’t read that ${kind === 'text' ? 'file' : kind.toUpperCase()}. Try another file, or paste the text below.`);
  }
  const text = tidy(raw);
  if (text.length < 40) {
    throw new Error(kind === 'pdf'
      ? 'No readable text found. This PDF may be a scanned image. Paste the text below instead.'
      : 'That file has almost no text. Paste your résumé below instead.');
  }
  return { text: text.slice(0, RESUME_MAX_CHARS), truncated: text.length > RESUME_MAX_CHARS };
}
