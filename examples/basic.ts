/**
 * Basic example: Creates a PDF document with a single page of text.
 *
 * This demonstrates the minimal code needed to generate a valid PDF
 * with a single page of text using a standard font (no external files
 * required).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PDFDocument, PDFPage, PDFStandardFont } from '../src/index.ts';

const exampleDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = join(exampleDir, 'out');

// Create a font
const font = new PDFStandardFont('Helvetica'); // Standard font

// Create a page and add some text content
const page = new PDFPage(595.28, 841.89); // A4 size in points
page.contentStream
  .beginText()
  .setFontAndSize(font, 24)
  .moveTextPosition(50, page.height - 70)
  .showText('Hello, PDF!')
  .endText();

// Create a new PDF document and add the page
const doc = new PDFDocument();
doc.addPage(page);

// Write the PDF to a file
const pdfData = doc.write();
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'basic.pdf'), pdfData);
console.log('PDF created at', join(outDir, 'basic.pdf'));
