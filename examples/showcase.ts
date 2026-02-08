/**
 * Feature showcase: Demonstrates various capabilities of the library.
 *
 * This example covers:
 * - Document metadata and embedded files
 * - Standard fonts (built-in) and embedded fonts (TrueType)
 * - Text shaping with OpenType features (ligatures, kerning)
 * - Text width measurement
 * - JPEG and PNG image embedding
 * - Basic graphics (lines)
 * - Multiple pages with different orientations
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ContentStream, PDFFont, ShapedGlyph } from '../src/index.ts';
import { PDFDocument, PDFEmbeddedFont, PDFImage, PDFPage, PDFStandardFont } from '../src/index.ts';

const exampleDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = join(exampleDir, 'out');

type Resources = {
  fonts: Record<string, PDFFont>;
  images: Record<string, PDFImage>;
};

export async function main(): Promise<void> {
  // Load external resources (fonts and images)
  const resources: Resources = {
    fonts: {
      Helvetica: new PDFStandardFont('Helvetica'),
      DejaVuSans: new PDFEmbeddedFont(await readFile(join('fonts', 'dejavu', 'DejaVuSans-Oblique.ttf'))),
    },
    images: {
      liberty: PDFImage.fromJpeg(await readFile(join('images', 'liberty.jpg'))),
      torus: PDFImage.fromPng(await readFile(join('images', 'torus.png'))),
    },
  };

  const doc = new PDFDocument();

  // Set document metadata (optional, shown in PDF viewer's document properties)
  doc.setInfo({
    title: 'Sample PDF Document',
    author: 'Sample Author',
    subject: 'Sample Subject',
    keywords: 'sample, pdf, document',
    creator: 'PDF Creator',
    creationDate: new Date(),
  });

  // Attach a file to the document (accessible in PDF viewer's attachments panel)
  doc.addEmbeddedFile({
    content: new TextEncoder().encode('Hello, World!'),
    fileName: 'test.txt',
    mimeType: 'text/plain',
    description: 'A test file',
  });

  // Create pages with different orientations
  const page1 = new PDFPage(595.28, 841.89); // A4 portrait (dimensions in points)
  createContents(page1, 'Page 1', resources);
  doc.addPage(page1);

  const page2 = new PDFPage(841.89, 595.28); // A4 landscape
  createContents(page2, 'Page 2', resources);
  doc.addPage(page2);

  // Write the PDF to a file
  const pdfData = doc.write();
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, 'showcase.pdf'), pdfData);
  console.log('PDF created at', join(outDir, 'showcase.pdf'));
}

function createContents(page: PDFPage, name: string, resources: Resources): void {
  const { fonts, images } = resources;
  const c = page.contentStream;

  // === Text rendering ===

  c.beginText();

  // Standard font (Helvetica) - no embedding required, uses built-in PDF fonts
  c.moveTextPosition(50, page.height - 50);
  c.setFontAndSize(fonts.Helvetica, 12);
  const glyphRun1 = fonts.Helvetica.shapeText(name);
  c.showPositionedText(glyphRun1);

  // Embedded font without OpenType features - no ligatures (notice "ffi" in "Difficult")
  c.moveTextPosition(0, -50);
  c.setFontAndSize(fonts.DejaVuSans, 18);
  const glyphRun2 = fonts.DejaVuSans.shapeText('AVATAR, Difficult Waffle Toffee.', { defaultFeatures: false });
  c.showPositionedText(glyphRun2);

  // Embedded font with OpenType features enabled - ligatures and kerning applied
  c.moveTextPosition(0, -30);
  const glyphRun3 = fonts.DejaVuSans.shapeText('AVATAR, Difficult Waffle Toffee.', { scriptTag: 'latn' });
  c.showPositionedText(glyphRun3);

  c.endText();

  // === Text measurement ===

  // Draw underlines to demonstrate accurate width calculation from shaped glyphs
  drawLine(c, 50, page.height - 50 - 2, 50 + getTextWidth(glyphRun1, 12), page.height - 50 - 2);
  drawLine(c, 50, page.height - 100 - 2, 50 + getTextWidth(glyphRun2, 18), page.height - 100 - 2);
  drawLine(c, 50, page.height - 130 - 2, 50 + getTextWidth(glyphRun3, 18), page.height - 130 - 2);

  // === Image embedding ===

  // JPEG image in the upper-right corner (preserving aspect ratio)
  const libertyImageWidth = 100;
  const libertyImageHeight = (images.liberty.height / images.liberty.width) * libertyImageWidth;
  const libertyImageX = page.width - libertyImageWidth - 50;
  const libertyImageY = page.height - libertyImageHeight - 50;
  c.drawImageAt(images.liberty, libertyImageX, libertyImageY, libertyImageWidth, libertyImageHeight);

  // PNG image (with transparency) below the JPEG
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

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
