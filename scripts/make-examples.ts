/* eslint-disable import/no-relative-parent-imports */
/* eslint-disable no-console */
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';

import { PDFString } from '../src/core/PDFString.ts';
import { PDFInstruction } from '../src/document/PDFInstruction.ts';
import { PDFEmbeddedFont } from '../src/font/PDFEmbeddedFont.ts';
import type { PDFFont } from '../src/font/PDFFont.ts';
import { PDFStandardFont } from '../src/font/PDFStandardFont.ts';
import { PDFDocument, PDFPage } from '../src/index.ts';

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

async function main() {
  await makeExample();
}

async function makeExample() {
  const start = Date.now();
  const doc = new PDFDocument();

  const fonts = {
    Helvetica: new PDFStandardFont('Helvetica'),
    DejaVuSans: new PDFEmbeddedFont(readFileSync('./fonts/dejavu/DejaVuSansCondensed.ttf')),
  };

  // A4 in pt: 595.28 x 841.89
  const page1 = new PDFPage(595.28, 841.89);
  createContents(page1, 'Page 1', fonts);
  doc.addPage(page1);
  // A4 landscape
  const page2 = new PDFPage(841.89, 595.28);
  createContents(page2, 'Page 2', fonts);
  doc.addPage(page2);
  const result = doc.write();

  const duration = Date.now() - start;
  const outfile = join('out', 'sample.pdf');
  await mkdir('out', { recursive: true });
  await writeFile(outfile, result);

  console.log(`created ${outfile} with ${result.byteLength} bytes (${duration} ms)`);
}

function createContents(page: PDFPage, name: string, fonts: Record<string, PDFFont>) {
  const font1Name = page.addFont(fonts.Helvetica);
  const font2Name = page.addFont(fonts.DejaVuSans);

  // line 1
  page.append(new PDFInstruction('BT'));
  page.append(new PDFInstruction('Tf', font1Name, 12));
  page.append(new PDFInstruction('Td', 50, page.height - 50));
  page.append(new PDFInstruction('Tj', PDFString.of(name)));
  page.append(new PDFInstruction('ET'));

  // line 2
  page.append(new PDFInstruction('BT'));
  page.append(new PDFInstruction('Tf', font2Name, 18));
  page.append(new PDFInstruction('Td', 50, page.height - 100));
  page.append(
    new PDFInstruction('Tj', PDFString.of('The quick brown fox jumps over the lazy dog.')),
  );
  page.append(new PDFInstruction('ET'));
}
