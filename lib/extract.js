/**
 * Turns an uploaded file (PDF, DOCX, Markdown, text, HTML/Notion export)
 * into { title, text } ready to be saved as a doc.
 */
const path = require("path");

const MAX_CHARS = 100000;

function htmlToText(html) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n\n${"#".repeat(Math.min(+n, 3))} ${t}\n\n`)
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<(br|\/p|\/div|\/tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

async function extractDoc(filename, buffer) {
  const ext = path.extname(filename).toLowerCase();
  const base = path.basename(filename, ext).replace(/[_-]+/g, " ").trim();
  let text, title = "";

  if (ext === ".pdf") {
    const { PDFParse } = require("pdf-parse");
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try { text = (await parser.getText()).text.replace(/^-- \d+ of \d+ --$/gm, ""); }
    finally { await parser.destroy(); }
  } else if (ext === ".docx") {
    text = (await require("mammoth").extractRawText({ buffer })).value;
  } else if (ext === ".html" || ext === ".htm") {
    const raw = buffer.toString("utf8");
    const t = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || raw.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    title = t ? htmlToText(t[1]).trim() : "";
    text = htmlToText(raw);
  } else if ([".md", ".markdown", ".txt"].includes(ext)) {
    text = buffer.toString("utf8");
    const h = text.match(/^#\s+(.+)$/m);
    if (h) title = h[1].trim();
  } else {
    throw new Error(`Unsupported file type "${ext || filename}". Use PDF, DOCX, Markdown, TXT or HTML.`);
  }

  text = String(text || "").replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!title && (ext === ".pdf" || ext === ".docx")) {
    const first = text.split("\n").map((l) => l.trim()).find(Boolean);
    if (first && first.length <= 80 && !/[.:;]$/.test(first)) title = first;
  }
  if (!text) throw new Error("No readable text found in that file (scanned PDFs need OCR first).");
  return { title: (title || base || "Untitled").slice(0, 120), text: text.slice(0, MAX_CHARS) };
}

module.exports = { extractDoc };