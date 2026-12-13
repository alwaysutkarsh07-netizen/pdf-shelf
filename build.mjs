// Scans ./pdfs (including sub folders), extracts the text of every page, and writes the site data to ./public.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pdfjs = require('pdfjs-dist/legacy/build/pdf.js');

const SRC = 'pdfs';
const OUT = 'public';
const GEN = 'library-files'; // generated copies; safe to delete on every build
const OUT_PDFS = path.join(OUT, GEN);
const MAX_PAGE_CHARS = 8000;

fs.mkdirSync(SRC, { recursive: true });
fs.rmSync(OUT_PDFS, { recursive: true, force: true });
fs.mkdirSync(OUT_PDFS, { recursive: true });

function walk(dir, rel) {
  const found = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) found.push(...walk(full, rel.concat(e.name)));
    else if (/\.pdf$/i.test(e.name)) found.push({ full, name: e.name, folders: rel });
  }
  return found;
}

// Sources: ./pdfs, plus every folder inside ./public (for example public/pdfs/PYQ or public/PYQ).
// A folder inside public named "pdfs" is treated as the top level, so its sub folders show up directly.
const sources = [{ dir: SRC, rel: [] }];
for (const e of fs.readdirSync(OUT, { withFileTypes: true })) {
  if (!e.isDirectory() || e.name === GEN || e.name.startsWith('.')) continue;
  sources.push({ dir: path.join(OUT, e.name), rel: e.name === 'pdfs' ? [] : [e.name] });
}

const files = sources.flatMap((s) => walk(s.dir, s.rel)).sort((a, b) =>
  (a.folders.join('/') + '/' + a.name).localeCompare(b.folders.join('/') + '/' + b.name, undefined, { numeric: true })
);

const used = new Set();
const docs = [];

for (const f of files) {
  const base = f.folders.concat(f.name.replace(/\.pdf$/i, '')).join(' ');
  let slug = base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'doc';
  let unique = slug, n = 2;
  while (used.has(unique)) unique = `${slug}-${n++}`;
  used.add(unique);

  try {
    const buf = fs.readFileSync(f.full);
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
    fs.copyFileSync(f.full, path.join(OUT_PDFS, `${unique}.pdf`));
    docs.push({
      id: unique,
      title: f.name.replace(/\.pdf$/i, '').replace(/_+/g, ' ').trim(),
      path: f.folders.map((x) => x.replace(/_+/g, ' ').trim()),
      file: `${GEN}/${unique}.pdf`,
      size: buf.length,
      pages,
      noText: total < 20,
      text,
    });
    console.log(`ok   ${f.folders.concat(f.name).join('/')} (${pages} pages)`);
  } catch (err) {
    console.warn(`skip ${f.name}: ${err && err.message ? err.message : err}`);
  }
}

fs.writeFileSync(path.join(OUT, 'library.json'), JSON.stringify({ generated: new Date().toISOString(), docs }));
console.log(`Done: ${docs.length} document(s).`);
