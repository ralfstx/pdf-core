/* eslint-disable import/no-relative-parent-imports */
/* eslint-disable no-console */
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';

import { PDFString } from '../src/core/PDFString.ts';
import { PDFEmbeddedFont } from '../src/document/PDFEmbeddedFont.ts';
import { PDFOperation } from '../src/document/PDFOperation.ts';
import { PDFStandardFont } from '../src/document/PDFStandardFont.ts';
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
  // A4 in pt: 595.28 x 841.89
  const page = doc.addPage(595.28, 841.89);
  createContents(page);
  const result = doc.save();
  const duration = Date.now() - start;
  const outfile = join('out', 'sample.pdf');
  await mkdir('out', { recursive: true });
  await writeFile(outfile, result);

  console.log(`created ${outfile} with ${result.byteLength} bytes (${duration} ms)`);
}

function createContents(page: PDFPage) {
  const contentStream = page.getContentStream();

  const font1Ref = page.document.addFont(new PDFStandardFont('Helvetica-Oblique'));
  const font1Name = page.addFont(font1Ref);

  contentStream.append(new PDFOperation('BT'));
  contentStream.append(new PDFOperation('Tf', font1Name, 18));
  contentStream.append(new PDFOperation('Td', 100, 700));
  contentStream.append(new PDFOperation('Tj', PDFString.of('Hello, World!')));
  contentStream.append(new PDFOperation('ET'));

  const font2Data = readFileSync('./fonts/dejavu/DejaVuSansCondensed-Oblique.ttf');
  const font2Ref = page.document.addFont(new PDFEmbeddedFont(font2Data));
  const font2Name = page.addFont(font2Ref);

  contentStream.append(new PDFOperation('BT'));
  contentStream.append(new PDFOperation('Tf', font2Name, 18));
  contentStream.append(new PDFOperation('Td', 100, 600));
  contentStream.append(
    new PDFOperation('Tj', PDFString.of('The quick brown fox jumps over the lazy dog.')),
  );
  contentStream.append(new PDFOperation('ET'));
}
