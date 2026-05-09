/**
 * Images examples: Demonstrates how to embed and manipulate images in a PDF document.
 *
 * This example covers:
 * - Embedding JPEG and PNG images
 * - Drawing frames and drop shadows around images
 * - PNG transparency over a colored background
 * - Image transformations (rotation)
 * - Circular clipping
 * - Semi-transparent image as text background
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ContentStream, PDFFont } from '../src/index.ts';
import { ExtGState, PDFDocument, PDFEmbeddedFont, PDFImage, PDFPage, PDFStandardFont } from '../src/index.ts';

const exampleDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = join(exampleDir, 'out');

export async function main(): Promise<void> {
  // Load images
  const images = {
    liberty: PDFImage.fromJpeg(await readFile(join('images', 'liberty.jpg'))),
    torus: PDFImage.fromPng(await readFile(join('images', 'torus.png'))),
  };

  const labelFont = new PDFEmbeddedFont(await readFile(join('fonts', 'opensans', 'OpenSans-Light.ttf')));
  const doc = new PDFDocument({ info: { title: 'Image Embedding Examples' } });
  const page = new PDFPage(595.28, 841.89); // A4 portrait
  const c = page.contentStream;

  // Title
  c.beginText()
    .setFontAndSize(labelFont, 20)
    .moveTextPosition(50, page.height - 60)
    .showPositionedText(labelFont.shapeText('Image Embedding Examples'))
    .endText();

  // --- Framed JPEG with drop shadow ---
  drawLabel(c, labelFont, 50, page.height - 100, 'JPEG with frame and shadow');
  const imgW = 180;
  const imgH = (images.liberty.height / images.liberty.width) * imgW;
  const imgX = 50;
  const imgY = page.height - 115 - imgH;
  // Shadow (offset gray rectangle)
  c.saveGraphicsState()
    .setFillGray(0.75)
    .rect(imgX + 4, imgY - 4, imgW, imgH)
    .fill()
    .restoreGraphicsState();
  // Image
  c.drawImageAt(images.liberty, imgX, imgY, imgW, imgH);
  // Frame
  c.saveGraphicsState().setLineWidth(1).setStrokeGray(0.3).rect(imgX, imgY, imgW, imgH).stroke().restoreGraphicsState();

  // --- Semi-transparent image with text on top ---
  const bgX = 300;
  const bgY = imgY;
  drawLabel(c, labelFont, bgX, bgY + imgH + 15, 'Text over faded image');
  // Draw image at reduced opacity
  c.saveGraphicsState()
    .setGraphicsState(new ExtGState({ fillOpacity: 0.2 }))
    .drawImageAt(images.liberty, bgX, bgY, imgW, imgH)
    .restoreGraphicsState();
  // Draw text on top at full opacity
  const boldFont = new PDFStandardFont('Helvetica-Bold');
  c.beginText()
    .setFontAndSize(boldFont, 45)
    .setFillGray(0.3)
    .moveTextPosition(bgX + 15, bgY + 20)
    .showPositionedText(boldFont.shapeText('Liberty'))
    .endText();

  // --- Rotated image ---
  const rotY = 200;
  drawLabel(c, labelFont, 50, 410, 'Rotated image');
  const rotW = 150;
  const rotH = (images.liberty.height / images.liberty.width) * rotW;
  const rotCx = 135;
  const rotCy = rotY + 75;
  c.saveGraphicsState()
    .translate(rotCx, rotCy)
    .rotate(-12) // 12° clockwise
    .translate(-rotW / 2, -rotH / 2);
  // Shadow behind rotated image
  c.drawImageAt(images.liberty, 0, 0, rotW, rotH);
  c.restoreGraphicsState();

  // --- PNG transparency ---
  const torusW = 160;
  const torusH = (images.torus.height / images.torus.width) * torusW;
  const torusX = 310;
  const torusY = 265;
  drawLabel(c, labelFont, torusX - 10, 410, 'PNG with transparency');
  // Colored background to reveal transparency
  c.saveGraphicsState()
    .setFillGray(0.85)
    .rect(torusX - 10, torusY - 10, 20, torusH + 20)
    .rect(torusX + 30, torusY - 10, 20, torusH + 20)
    .rect(torusX + 70, torusY - 10, 20, torusH + 20)
    .rect(torusX + 110, torusY - 10, 20, torusH + 20)
    .rect(torusX + 150, torusY - 10, 20, torusH + 20)
    .fill()
    .restoreGraphicsState();
  c.drawImageAt(images.torus, torusX, torusY, torusW, torusH);

  // --- Circular clipping ---
  const clipR = 50; // radius
  const clipCx = 390;
  const clipCy = 135;
  drawLabel(c, labelFont, 300, 205, 'Circular clipping');
  c.saveGraphicsState();
  drawCirclePath(c, clipCx, clipCy, clipR);
  c.clip().endPath();
  // Draw image covering the circle, preserving aspect ratio
  const clipW = clipR * 2;
  const clipH = (images.liberty.height / images.liberty.width) * clipW;
  c.drawImageAt(images.liberty, clipCx - clipR, clipCy - clipH / 2, clipW, clipH);
  c.restoreGraphicsState();
  // Thin circle outline on top
  c.saveGraphicsState().setLineWidth(1).setStrokeGray(0.3);
  drawCirclePath(c, clipCx, clipCy, clipR);
  c.stroke().restoreGraphicsState();

  doc.addPage(page);

  // Write the PDF to a file
  const pdfData = doc.write();
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, 'images.pdf'), pdfData);
  console.log('PDF created at', join(outDir, 'images.pdf'));
}

/** Approximates a circle using four cubic Bézier curves (kappa method). */
function drawCirclePath(c: ContentStream, cx: number, cy: number, r: number) {
  const k = 0.5522847498; // 4 * (sqrt(2) - 1) / 3
  const kr = k * r;
  c.moveTo(cx + r, cy)
    .curveTo(cx + r, cy + kr, cx + kr, cy + r, cx, cy + r)
    .curveTo(cx - kr, cy + r, cx - r, cy + kr, cx - r, cy)
    .curveTo(cx - r, cy - kr, cx - kr, cy - r, cx, cy - r)
    .curveTo(cx + kr, cy - r, cx + r, cy - kr, cx + r, cy)
    .closePath();
}

function drawLabel(c: ContentStream, font: PDFFont, x: number, y: number, text: string) {
  c.beginText()
    .setFontAndSize(font, 11)
    .setFillGray(0.3)
    .moveTextPosition(x, y)
    .showPositionedText(font.shapeText(text))
    .endText();
  // Reset fill to black
  c.setFillGray(0);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
