/* eslint-disable no-console */
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';

import type { PDFFont } from './index.ts';
import { PDFDocument, PDFEmbeddedFont, PDFInstruction, PDFPage, PDFStandardFont } from './index.ts';

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

async function main() {
  const start = Date.now();
  const doc = new PDFDocument();
  doc.setInfo({
    title: 'Sample PDF Document',
    author: 'Sample Author',
    subject: 'Sample Subject',
    keywords: 'sample, pdf, document',
    creator: 'PDF Creator',
    creationDate: new Date(),
  });
  doc.addEmbeddedFile({
    content: new TextEncoder().encode('Hello, World!'),
    fileName: 'test.txt',
    mimeType: 'text/plain',
    description: 'A test file',
  });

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
  page.addInstructions(new PDFInstruction('BT'));
  page.addInstructions(new PDFInstruction('Tf', font1Name, 12));
  page.addInstructions(new PDFInstruction('Td', 50, page.height - 50));
  page.addInstructions(new PDFInstruction('Tj', fonts.Helvetica.encodeText(name)));
  page.addInstructions(new PDFInstruction('ET'));

  // line 2
  page.addInstructions(new PDFInstruction('BT'));
  page.addInstructions(new PDFInstruction('Tf', font2Name, 18));
  page.addInstructions(new PDFInstruction('Td', 50, page.height - 100));
  page.addInstructions(
    new PDFInstruction('Tj', fonts.DejaVuSans.encodeText('The quick brown fox jumps over the lazy dog.')),
  );
  page.addInstructions(new PDFInstruction('ET'));
}
