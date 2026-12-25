/**
 * Text shaping: This example demonstrates the support for various OpenType font features.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ShapeOptions } from '../src/index.ts';
import { PDFDocument, PDFEmbeddedFont, PDFPage } from '../src/index.ts';

const exampleDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = join(exampleDir, 'out');

type Sample = {
  label: string;
  text: string;
  options?: ShapeOptions;
  italic?: boolean;
};

const samples: readonly Sample[] = [
  {
    label: 'Default shaping (ligatures + kerning)',
    text: 'Difficult Waffle Toffee',
    options: { scriptTag: 'latn' },
    italic: true,
  },
  {
    label: 'Small caps (smcp)',
    text: 'Small Caps Example',
    options: { scriptTag: 'latn', features: { smcp: true } },
  },
  {
    label: 'Old-style figures (onum)',
    text: 'Phone: 0123456789',
    options: { scriptTag: 'latn', features: { onum: true } },
  },
  {
    label: 'Automatic fractions (frac)',
    text: 'Mix 1/2 cup with 3/4 teaspoon',
    options: { scriptTag: 'latn', features: { frac: true } },
  },
  {
    label: 'Greek script with kerning',
    text: 'Ἀθῆναι καὶ Σπάρτη',
    options: { scriptTag: 'grek' },
  },
  {
    label: 'Cyrillic script with kerning',
    text: 'Жёсткий щавель и фьорд',
    options: { scriptTag: 'cyrl' },
  },
  {
    label: 'Serbian Cyrillic alternates (б, г, д, п, т)',
    text: 'б, г, д, п, т',
    options: { scriptTag: 'cyrl', langSysTag: 'SRB ' },
    italic: true,
  },
  {
    label: 'Stylistic alternates — single-story a and g (ss01)',
    text: 'a, g — single-story alternates',
    options: { scriptTag: 'latn', features: { ss01: true } },
  },
  {
    label: 'Dotless i/j before combining marks (ccmp)',
    text: 'ri\u0301o, i\u0302le, nai\u0308ve, j\u0302urnalo',
    options: { scriptTag: 'latn' },
  },
  {
    label: 'Precomposed accents',
    text: 'élève, forêt, où, déjà vu, façade',
    options: { scriptTag: 'latn' },
  },
  {
    label: 'Decomposed accents',
    text: 'e\u0301le\u0300ve, fore\u0302t, ou\u0300, de\u0301ja\u0300 vu, fac\u0327ade',
    options: { scriptTag: 'latn' },
  },
  {
    label: 'Kerning through combining marks (T + acute + a)',
    text: 'T\u0301a V\u0308o W\u0302e',
    options: { scriptTag: 'latn' },
  },
];

// The label font has CFF outlines, the sample fonts have TrueType outlines, to cover both kinds.
const labelFont = new PDFEmbeddedFont(await readFile(join('fonts', 'source-sans', 'SourceSans3-Regular.otf')));
const sampleFont = new PDFEmbeddedFont(await readFile(join('fonts', 'gentium', 'Gentium-Regular.ttf')));
const sampleFontItalic = new PDFEmbeddedFont(await readFile(join('fonts', 'gentium', 'Gentium-Italic.ttf')));
const titleFontSize = 20;
const labelFontSize = 8;
const sampleFontSize = 18;
const margin = 50;
const lineHeight = 50; // label + sample per entry
const pageHeight = 841.89;
const pageWidth = 595.28;
const startY = pageHeight - margin - titleFontSize;

const doc = new PDFDocument();
let page = new PDFPage(pageWidth, pageHeight);
let c = page.contentStream;
c.beginText();

// Title
c.moveTextPosition(margin, startY)
  .setFontAndSize(labelFont, titleFontSize)
  .showPositionedText(labelFont.shapeText('Text Shaping Examples'))
  .moveTextPosition(0, -40);
let y = startY - 40;

for (const sample of samples) {
  // Start a new page if we're running out of space
  if (y - lineHeight < margin) {
    c.endText();
    doc.addPage(page);
    page = new PDFPage(pageWidth, pageHeight);
    c = page.contentStream;
    c.beginText();
    c.moveTextPosition(margin, startY);
    y = startY;
  }

  // Label
  c.setFontAndSize(labelFont, labelFontSize);
  c.showPositionedText(labelFont.shapeText(sample.label));
  c.moveTextPosition(0, -20);

  // Shaped text
  const font = sample.italic ? sampleFontItalic : sampleFont;
  c.setFontAndSize(font, sampleFontSize);
  c.showPositionedText(font.shapeText(sample.text, sample.options));
  c.moveTextPosition(0, -30);
  y -= lineHeight;
}

c.endText();
doc.addPage(page);

const pdfData = doc.write();
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'text-shaping.pdf'), pdfData);
console.log('PDF created at', join(outDir, 'text-shaping.pdf'));
