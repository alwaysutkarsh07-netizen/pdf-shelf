// Scans ./pdfs, extracts the text of every page, and writes the site data to ./public.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pdfjs = require('pdfjs-dist/legacy/build/pdf.js');

const SRC = 'pdfs';
const OUT = 'public';
const OUT_PDFS = path.join(OUT, 'pdfs');
const MAX_PAGE_CHARS = 8000;

fs.mkdirSync(SRC, { recursive: true });
fs.rmSync(OUT_PDFS, { recursive: true, force: true });
fs.mkdirSync(OUT_PDFS, { recursive: true });

const files = fs.readdirSync(SRC).filter((f) => /\.pdf$/i.test(f)).sort((a, b) => a.localeCompare(b));
const used = new Set();
const docs = [];

for (const f of files) {
  const full = path.join(SRC, f);
  let slug = f.replace(/\.pdf$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'doc';
  let unique = slug, n = 2;
  while (used.has(unique)) unique = `${slug}-${n++}`;
  used.add(unique);

  try {
    const buf = fs.readFileSync(full);
    const pdf = await pdfjs.getDocument({
      data: new Uint8Array(buf),
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    }).promise;
    const pages = pdf.numPages;
    const text = [];
    let total = 0;
    for (let p = 1; p <= pages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      let s = tc.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
      if (s.length > MAX_PAGE_CHARS) s = s.slice(0, MAX_PAGE_CHARS);
      total += s.length;
      text.push(s);
    }
    await pdf.destroy();
    fs.copyFileSync(full, path.join(OUT_PDFS, `${unique}.pdf`));
    docs.push({
      id: unique,
      title: f.replace(/\.pdf$/i, '').replace(/_+/g, ' ').trim(),
      file: `pdfs/${unique}.pdf`,
      size: buf.length,
      pages,
      noText: total < 20,
      text,
    });
    console.log(`ok   ${f} (${pages} pages)`);
  } catch (err) {
    console.warn(`skip ${f}: ${err && err.message ? err.message : err}`);
  }
}

fs.writeFileSync(path.join(OUT, 'library.json'), JSON.stringify({ generated: new Date().toISOString(), docs }));
console.log(`Done: ${docs.length} document(s).`);
