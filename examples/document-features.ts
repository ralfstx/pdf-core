/**
 * Document features: Demonstrates document-level capabilities beyond
 * page content.
 *
 * This example covers:
 * - Document metadata (title, author, subject, keywords, dates)
 * - Document language
 * - Multiple pages with different sizes and orientations
 * - Page rotation
 * - Embedded file attachments
 * - URL and internal link annotations
 * - Named destinations for cross-page navigation
 * - Custom XMP metadata
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ContentStream, PDFFont } from '../src/index.ts';
import { getTextWidth, PDFDocument, PDFEmbeddedFont, PDFPage } from '../src/index.ts';

const exampleDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = join(exampleDir, 'out');

// Page sizes in points
const A4_W = 595.28;
const A4_H = 841.89;
const LETTER_W = 612;
const LETTER_H = 792;

export async function main(): Promise<void> {
  const font = new PDFEmbeddedFont(await readFile(join('fonts', 'opensans', 'OpenSans-Light.ttf')));

  const doc = new PDFDocument({
    version: '1.7',
    lang: 'en-US',
    info: {
      title: 'Document Features Example',
      author: 'pdf-core',
      subject: 'Demonstrating document-level PDF features',
      keywords: 'pdf, metadata, links, attachments',
      creator: 'pdf-core examples',
      creationDate: new Date(),
    },
  });

  // --- Custom XMP metadata ---
  doc.addXMPFragment({
    namespaceUri: 'http://example.com/ns/demo/1.0/',
    prefix: 'demo',
    unsafeInnerXML: '<demo:ExampleName>document-features</demo:ExampleName>',
  });

  // --- Embedded files ---
  doc.addEmbeddedFile({
    content: new TextEncoder().encode('This is an attached text file.\nIt demonstrates embedded files in PDF.'),
    fileName: 'readme.txt',
    mimeType: 'text/plain',
    description: 'A sample text attachment',
  });
  doc.addEmbeddedFile({
    content: new TextEncoder().encode(JSON.stringify({ example: 'document-features', pages: 4 }, null, 2)),
    fileName: 'metadata.json',
    mimeType: 'application/json',
    description: 'Structured metadata as JSON',
  });

  // --- Page 1: A4 portrait — title page with links ---
  const page1 = new PDFPage(A4_W, A4_H);

  // Add destination for the back-link
  page1.addDestination({ name: 'page1-top', x: 0, y: page1.height });

  drawPageHeader(page1, font, 'Page 1 — A4 Portrait');
  const c1 = page1.contentStream;

  // Document info summary
  const infoLines = [
    'This PDF demonstrates document-level features:',
    '',
    '• Document metadata (visible in PDF viewer properties)',
    '• Document language: en-US',
    '• Two embedded file attachments (check attachments panel)',
    '• Custom XMP metadata fragment',
    '• Four pages with different sizes',
    '• Page rotation (page 2 is landscape, rotated for portrait)',
    '• URL link and internal cross-page link',
    '• Named destinations for navigation',
  ];
  let ty = page1.height - 130;
  c1.beginText().setFontAndSize(font, 11).moveTextPosition(50, ty);
  for (const line of infoLines) {
    c1.showPositionedText(font.shapeText(line)).moveTextPosition(0, -18);
  }
  c1.endText();

  // URL link
  ty = page1.height - 330;
  drawTextLine(c1, font, 11, 50, ty, 'External link:');
  const urlText = 'github.com/ralfstx/pdf-core';
  const urlWidth = drawTextLine(c1, font, 11, 130, ty, urlText);
  page1.addLink({
    type: 'url',
    x: 130,
    y: ty - 4,
    width: urlWidth,
    height: 16,
    url: 'https://github.com/ralfstx/pdf-core',
  });
  // Underline to indicate it's a link
  c1.saveGraphicsState()
    .setLineWidth(0.5)
    .setStrokeRGB(0.2, 0.4, 0.8)
    .moveTo(130, ty - 3)
    .lineTo(130 + urlWidth, ty - 3)
    .stroke()
    .restoreGraphicsState();

  // Internal link to page 3
  ty -= 20;
  drawTextLine(c1, font, 11, 50, ty, 'Internal link:');
  const linkText = 'Jump to page 3 (Letter size)';
  const linkWidth = drawTextLine(c1, font, 11, 130, ty, linkText);
  page1.addLink({
    type: 'destination',
    x: 130,
    y: ty - 4,
    width: linkWidth,
    height: 16,
    destination: 'page3-top',
  });
  c1.saveGraphicsState()
    .setLineWidth(0.5)
    .setStrokeRGB(0.2, 0.4, 0.8)
    .moveTo(130, ty - 3)
    .lineTo(130 + linkWidth, ty - 3)
    .stroke()
    .restoreGraphicsState();

  doc.addPage(page1);

  // --- Page 2: A4 landscape, rotated for portrait printing ---
  const page2 = new PDFPage(A4_H, A4_W);
  page2.rotation = 90;
  drawPageHeader(page2, font, 'Page 2 — A4 Landscape, rotated');
  const c2 = page2.contentStream;
  drawTextLine(c2, font, 11, 50, page2.height - 120, 'This page has an A4 landscape media box.');
  drawTextLine(
    c2,
    font,
    11,
    50,
    page2.height - 138,
    "The rotation is set to 90°, so the viewer rotates it to fit into the document's portrait orientation.",
  );

  doc.addPage(page2);

  // --- Page 3: US Letter ---
  const page3 = new PDFPage(LETTER_W, LETTER_H);
  page3.addDestination({ name: 'page3-top', x: 0, y: page3.height });
  drawPageHeader(page3, font, 'Page 3 — US Letter');
  const c3 = page3.contentStream;
  drawTextLine(c3, font, 11, 50, page3.height - 120, 'This page uses US Letter size (612 × 792 pt).');
  drawTextLine(
    c3,
    font,
    11,
    50,
    page3.height - 145,
    'The internal link on page 1 targets a named destination on this page.',
  );

  // Link back to page 1
  const backText = 'Back to page 1';
  const backWidth = drawTextLine(c3, font, 11, 50, page3.height - 180, backText);
  page3.addLink({
    type: 'destination',
    x: 50,
    y: page3.height - 180,
    width: backWidth,
    height: 11,
    destination: 'page1-top',
  });
  c3.saveGraphicsState()
    .setLineWidth(0.5)
    .setStrokeRGB(0.2, 0.4, 0.8)
    .moveTo(50, page3.height - 183)
    .lineTo(50 + backWidth, page3.height - 183)
    .stroke()
    .restoreGraphicsState();

  doc.addPage(page3);

  // --- Page 4: Custom small size ---
  const page4 = new PDFPage(400, 250);
  drawPageHeader(page4, font, 'Page 4 — Custom Size');
  const c4 = page4.contentStream;
  drawTextLine(c4, font, 10, 50, page4.height - 100, 'A compact 400 × 250 pt page.');
  drawTextLine(c4, font, 10, 50, page4.height - 120, 'Pages can have any size.');
  doc.addPage(page4);

  // Write the PDF
  const pdfData = doc.write();
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, 'document-features.pdf'), pdfData);
  console.log('PDF created at', join(outDir, 'document-features.pdf'));
}

function drawPageHeader(page: PDFPage, font: PDFFont, title: string): void {
  const c = page.contentStream;
  const dims = `${page.width} × ${page.height} pt`;

  // Title
  c.beginText()
    .setFontAndSize(font, 18)
    .moveTextPosition(50, page.height - 55)
    .showPositionedText(font.shapeText(title))
    .endText();

  const glyphRun = font.shapeText(dims);
  // Dimensions in the top-right corner
  c.beginText()
    .setFontAndSize(font, 9)
    .setFillGray(0.5)
    .moveTextPosition(page.width - 50 - getTextWidth(glyphRun, 9), page.height - 55)
    .showPositionedText(glyphRun)
    .endText();
  c.setFillGray(0);

  // Separator line
  c.saveGraphicsState()
    .setLineWidth(0.5)
    .setStrokeGray(0.7)
    .moveTo(50, page.height - 70)
    .lineTo(page.width - 50, page.height - 70)
    .stroke()
    .restoreGraphicsState();
}

function drawTextLine(c: ContentStream, font: PDFFont, size: number, x: number, y: number, text: string): number {
  const glyphRun = font.shapeText(text);
  c.beginText().setFontAndSize(font, size).moveTextPosition(x, y).showPositionedText(glyphRun).endText();
  return getTextWidth(glyphRun, size);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
