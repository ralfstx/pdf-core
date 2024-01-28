/* eslint-disable no-console */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import wawoff2 from 'wawoff2';

import { PDFDocument } from '../src/index.ts';

const fontsOutputFile = 'examples/generated/fonts.js';
const pkgRoot = dirname(fileURLToPath(import.meta.url));
const fontSourceRoot = join(pkgRoot, '../node_modules/@fontsource');

const fonts = {
  DejaVu_Sans_Normal: 'dejavu-sans/files/dejavu-sans-latin-400-normal.woff2',
  DejaVu_Sans_Italic: 'dejavu-sans/files/dejavu-sans-latin-400-italic.woff2',
  DejaVu_Sans_Bold: 'dejavu-sans/files/dejavu-sans-latin-700-normal.woff2',
  DejaVu_Sans_BoldItalic: 'dejavu-sans/files/dejavu-sans-latin-700-italic.woff2',
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

async function main() {
  const stats = await stat(fontsOutputFile).catch(() => null);
  if (!stats?.isFile()) {
    await makeFonts();
  }
  await makeExample();
}

async function makeFonts() {
  await mkdir(dirname(fontsOutputFile), { recursive: true });
  const entries: string[] = [];
  for (const [name, location] of Object.entries(fonts)) {
    const input = await readFile(join(fontSourceRoot, location));
    const data = await wawoff2.decompress(input);
    const base64 = Buffer.from(data).toString('base64');
    entries.push(`  ${name}:\n    '${base64}',`);
  }
  const lines = ['// generated file', 'export default {', ...entries, '};'];
  await writeFile(fontsOutputFile, lines.join('\n') + '\n');
}

async function makeExample() {
  const start = Date.now();
  const doc = new PDFDocument();
  // A4 in pt: 595.28 x 841.89
  const page = doc.addPage(595.28, 841.89);
  page.createContents();
  const result = await doc.save();
  const duration = Date.now() - start;
  const outfile = join('out', 'sample.pdf');
  await mkdir('out', { recursive: true });
  await writeFile(outfile, result);

  console.log(`created ${outfile} with ${result.byteLength} bytes (${duration} ms)`);
}
