/* eslint-disable no-console */
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';

import type { ShapedGlyph } from './font/pdf-font.ts';
import type { PDFFont } from './index.ts';
import {
  PDFArray,
  PDFDocument,
  PDFEmbeddedFont,
  PDFInstruction,
  PDFPage,
  PDFStandardFont,
  PDFString,
} from './index.ts';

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
    DejaVuSans: new PDFEmbeddedFont(readFileSync('./fonts/dejavu/DejaVuSans-Oblique.ttf')),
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
  // line 1
  page.addInstructions(new PDFInstruction('BT'));
  page.addInstructions(new PDFInstruction('Td', 50, page.height - 50));
  page.addInstructions(new PDFInstruction('Tf', fonts.Helvetica, 12));
  const glyphRun1 = fonts.Helvetica.shapeText(name);
  page.addInstructions(showText(glyphRun1));

  // line 2
  page.addInstructions(new PDFInstruction('Td', 0, -50));
  page.addInstructions(new PDFInstruction('Tf', fonts.DejaVuSans, 18));
  const glyphRun2 = fonts.DejaVuSans.shapeText('AVATAR, Difficult Waffle Toffee.', { defaultFeatures: false });
  page.addInstructions(showText(glyphRun2));

  // line 3
  page.addInstructions(new PDFInstruction('Td', 0, -30));
  const glyphRun3 = fonts.DejaVuSans.shapeText('AVATAR, Difficult Waffle Toffee.', { scriptTag: 'latn' });
  page.addInstructions(showText(glyphRun3));
  page.addInstructions(new PDFInstruction('ET'));

  // Underline texts to demonstrate width measurement
  page.addInstructions(...drawLine(50, page.height - 50 - 2, 50 + getTextWidth(glyphRun1, 12), page.height - 50 - 2));
  page.addInstructions(...drawLine(50, page.height - 100 - 2, 50 + getTextWidth(glyphRun2, 18), page.height - 100 - 2));
  page.addInstructions(...drawLine(50, page.height - 130 - 2, 50 + getTextWidth(glyphRun3, 18), page.height - 130 - 2));
}

function drawLine(x1: number, y1: number, x2: number, y2: number): PDFInstruction[] {
  return [
    new PDFInstruction('q'),
    new PDFInstruction('w', 1.0), // line width
    new PDFInstruction('m', x1, y1), // move to start
    new PDFInstruction('l', x2, y2), // line to end
    new PDFInstruction('S'),
  ];
}

function getTextWidth(glyphRun: ShapedGlyph[], fontSize: number): number {
  return glyphRun.reduce((sum, glyph) => sum + (glyph.advance + (glyph.advanceAdjust ?? 0)) * (fontSize / 1000), 0);
}

function showText(glyphRun: ShapedGlyph[]): PDFInstruction {
  const array = new PDFArray();
  let bytes: number[] = [];

  for (const run of glyphRun) {
    // Encode as 2-byte big-endian
    bytes.push((run.glyphId >> 8) & 0xff);
    bytes.push(run.glyphId & 0xff);

    if (run.advanceAdjust) {
      array.push(PDFString.ofBytes(bytes));
      bytes = [];
      // In the default coordinate system, positive values move left, negative right
      array.push(-run.advanceAdjust);
    }
  }

  if (bytes.length > 0) {
    array.push(PDFString.ofBytes(bytes));
  }

  return new PDFInstruction('TJ', array);
}
