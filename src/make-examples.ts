/* eslint-disable no-console */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';

import type { ContentStream, PDFFont, ShapedGlyph } from './index.ts';
import { PDFDocument, PDFEmbeddedFont, PDFImage, PDFPage, PDFStandardFont } from './index.ts';

type Resources = {
  fonts: Record<string, PDFFont>;
  images: Record<string, PDFImage>;
};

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

  const resources: Resources = {
    fonts: {
      Helvetica: new PDFStandardFont('Helvetica'),
      DejaVuSans: new PDFEmbeddedFont(await readFile('./fonts/dejavu/DejaVuSans-Oblique.ttf')),
    },
    images: {
      liberty: PDFImage.fromJpeg(await readFile('./images/liberty.jpg')),
      torus: PDFImage.fromPng(await readFile('./images/torus.png')),
    },
  };

  // A4 in pt: 595.28 x 841.89
  const page1 = new PDFPage(595.28, 841.89);
  createContents(page1, 'Page 1', resources);
  doc.addPage(page1);
  // A4 landscape
  const page2 = new PDFPage(841.89, 595.28);
  createContents(page2, 'Page 2', resources);
  doc.addPage(page2);
  const result = doc.write();

  const duration = Date.now() - start;
  const outfile = join('out', 'sample.pdf');
  await mkdir('out', { recursive: true });
  await writeFile(outfile, result);

  console.log(`created ${outfile} with ${result.byteLength} bytes (${duration} ms)`);
}

function createContents(page: PDFPage, name: string, resources: Resources) {
  const { fonts, images } = resources;
  const c = page.contentStream;

  // line 1
  c.beginText();
  c.moveTextPosition(50, page.height - 50);
  c.setFontAndSize(fonts.Helvetica, 12);
  const glyphRun1 = fonts.Helvetica.shapeText(name);
  c.showPositionedText(glyphRun1);

  // line 2
  c.moveTextPosition(0, -50);
  c.setFontAndSize(fonts.DejaVuSans, 18);
  const glyphRun2 = fonts.DejaVuSans.shapeText('AVATAR, Difficult Waffle Toffee.', { defaultFeatures: false });
  c.showPositionedText(glyphRun2);

  // line 3
  c.moveTextPosition(0, -30);
  const glyphRun3 = fonts.DejaVuSans.shapeText('AVATAR, Difficult Waffle Toffee.', { scriptTag: 'latn' });
  c.showPositionedText(glyphRun3);
  c.endText();

  // Underline texts to demonstrate width measurement
  drawLine(c, 50, page.height - 50 - 2, 50 + getTextWidth(glyphRun1, 12), page.height - 50 - 2);
  drawLine(c, 50, page.height - 100 - 2, 50 + getTextWidth(glyphRun2, 18), page.height - 100 - 2);
  drawLine(c, 50, page.height - 130 - 2, 50 + getTextWidth(glyphRun3, 18), page.height - 130 - 2);

  // Draw JPEG image in the upper-right corner
  const libertyImageWidth = 100;
  const libertyImageHeight = (images.liberty.height / images.liberty.width) * libertyImageWidth;
  const libertyImageX = page.width - libertyImageWidth - 50;
  const libertyImageY = page.height - libertyImageHeight - 50;
  c.drawImageAt(images.liberty, libertyImageX, libertyImageY, libertyImageWidth, libertyImageHeight);

  // Draw PNG image below the JPEG image
  const torusImageWidth = 100;
  const torusImageHeight = (images.torus.height / images.torus.width) * torusImageWidth;
  const torusImageX = page.width - torusImageWidth - 50;
  const torusImageY = page.height - libertyImageHeight - torusImageHeight - 70;
  c.drawImageAt(images.torus, torusImageX, torusImageY, torusImageWidth, torusImageHeight);
}

function drawLine(c: ContentStream, x1: number, y1: number, x2: number, y2: number): void {
  c.saveGraphicsState().setLineWidth(1.0).moveTo(x1, y1).lineTo(x2, y2).stroke().restoreGraphicsState();
}

function getTextWidth(glyphRun: ShapedGlyph[], fontSize: number): number {
  return glyphRun.reduce((sum, glyph) => sum + (glyph.advance + (glyph.advanceAdjust ?? 0)) * (fontSize / 1000), 0);
}
