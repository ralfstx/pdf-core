/**
 * Graphics example: Demonstrates vector drawing, paths, colors, and
 * transformations.
 *
 * This example covers:
 * - Lines with varying widths, cap styles, and join styles
 * - Dash patterns
 * - Rectangles with fill and stroke
 * - Bézier curves and closed paths
 * - Color gradients (simulated with adjacent rectangles)
 * - Transformations (translate, rotate, scale)
 * - Semi-transparent overlays
 * - Text measurement and underlines
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { LineCapStyle, LineJoinStyle } from '../src/document/content-stream.ts';
import type { ContentStream, PDFFont } from '../src/index.ts';
import { ExtGState, getTextWidth, PDFDocument, PDFEmbeddedFont, PDFPage } from '../src/index.ts';

const exampleDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = join(exampleDir, 'out');

export async function main(): Promise<void> {
  const font = new PDFEmbeddedFont(await readFile(join('fonts', 'opensans', 'OpenSans-Light.ttf')));
  const doc = new PDFDocument({ info: { title: 'Graphics Examples' } });

  const page = new PDFPage(595.28, 841.89); // A4 portrait
  const c = page.contentStream;

  // Title
  c.beginText()
    .setFontAndSize(font, 20)
    .moveTextPosition(50, page.height - 60)
    .showPositionedText(font.shapeText('Graphics Examples'))
    .endText();

  drawLineStyles(c, font, 50, page.height - 100);
  drawDashPatterns(c, font, 310, page.height - 100);
  drawColorGradients(c, font, 50, page.height - 300);
  drawWave(c, font, 50, page.height - 460);
  drawFillRules(c, font, 310, page.height - 300);
  drawSpiral(c, font, 310, page.height - 460);
  drawTransformations(c, font, 50, page.height - 620);
  drawMeasuredText(c, font, 310, page.height - 620);

  doc.addPage(page);

  const pdfData = doc.write();
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, 'graphics.pdf'), pdfData);
  console.log('PDF created at', join(outDir, 'graphics.pdf'));
}

// === Line cap and join styles ===

function drawLineStyles(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Line cap and join styles');

  const caps: { style: LineCapStyle; label: string }[] = [
    { style: LineCapStyle.Butt, label: 'Butt' },
    { style: LineCapStyle.Round, label: 'Round' },
    { style: LineCapStyle.ProjectingSquare, label: 'Square' },
  ];
  const joins: { style: LineJoinStyle; label: string }[] = [
    { style: LineJoinStyle.Miter, label: 'Miter' },
    { style: LineJoinStyle.Round, label: 'Round' },
    { style: LineJoinStyle.Bevel, label: 'Bevel' },
  ];

  // Line caps — thick lines with visible cap differences
  for (let i = 0; i < caps.length; i++) {
    const ly = y - 30 - i * 25;
    drawSmallLabel(c, font, x, ly - 3, caps[i].label);
    c.saveGraphicsState()
      .setLineWidth(8)
      .setLineCap(caps[i].style)
      .setStrokeRGB(0.2, 0.4, 0.7)
      .moveTo(x + 55, ly)
      .lineTo(x + 185, ly)
      .stroke()
      .restoreGraphicsState();
    // Thin reference line to show actual endpoints
    c.saveGraphicsState()
      .setLineWidth(0.5)
      .setStrokeGray(0.7)
      .moveTo(x + 55, ly)
      .lineTo(x + 185, ly)
      .stroke()
      .restoreGraphicsState();
  }

  // Line joins — three chevrons side by side with labels below
  const chevronW = 30;
  const chevronH = 28;
  const chevronGap = 22;
  const jy = y - 135;
  for (let i = 0; i < joins.length; i++) {
    const jx = x + 35 + i * (chevronW + chevronGap);
    c.saveGraphicsState()
      .setLineWidth(8)
      .setLineJoin(joins[i].style)
      .setStrokeRGB(0.7, 0.3, 0.2)
      .moveTo(jx, jy + chevronH)
      .lineTo(jx + chevronW / 2, jy)
      .lineTo(jx + chevronW, jy + chevronH)
      .stroke()
      .restoreGraphicsState();
    drawSmallLabel(c, font, jx + 5, jy - 20, joins[i].label);
  }
}

// === Dash patterns ===

function drawDashPatterns(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Dash patterns');

  const patterns: { dash: number[]; label: string }[] = [
    { dash: [12, 4], label: 'Long dash' },
    { dash: [4, 4], label: 'Even dash' },
    { dash: [1, 4], label: 'Dotted' },
    { dash: [12, 4, 2, 4], label: 'Dash-dot' },
    { dash: [12, 4, 2, 4, 2, 4], label: 'Dash-dot-dot' },
  ];

  for (let i = 0; i < patterns.length; i++) {
    const ly = y - 30 - i * 22;
    drawSmallLabel(c, font, x, ly - 3, patterns[i].label);
    c.saveGraphicsState()
      .setLineWidth(2)
      .setLineCap(LineCapStyle.Round)
      .setDashPattern(patterns[i].dash, 0)
      .setStrokeRGB(0.3, 0.5, 0.4)
      .moveTo(x + 80, ly)
      .lineTo(x + 225, ly)
      .stroke()
      .restoreGraphicsState();
  }
}

// === Colors ===

function drawColorGradients(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Color gradients');

  // Gradient bars — simulated by drawing many narrow vertical slices
  const gradients: { from: [number, number, number]; to: [number, number, number]; label: string }[] = [
    { from: [0.1, 0.2, 0.5], to: [0.3, 0.85, 0.95], label: 'Ocean' },
    { from: [0.9, 0.3, 0.1], to: [0.95, 0.9, 0.2], label: 'Sunset' },
    { from: [0.2, 0.2, 0.2], to: [0.95, 0.95, 0.95], label: 'Grayscale' },
  ];
  const barWidth = 200;
  const barHeight = 16;
  const slices = 80;
  const sliceWidth = barWidth / slices;

  for (let g = 0; g < gradients.length; g++) {
    const by = y - 40 - g * (barHeight + 16);
    const grad = gradients[g];
    drawSmallLabel(c, font, x, by + barHeight + 4, grad.label);
    for (let s = 0; s < slices; s++) {
      const t = s / (slices - 1);
      const r = grad.from[0] + (grad.to[0] - grad.from[0]) * t;
      const gb = grad.from[1] + (grad.to[1] - grad.from[1]) * t;
      const b = grad.from[2] + (grad.to[2] - grad.from[2]) * t;
      c.saveGraphicsState()
        .setFillRGB(r, gb, b)
        .rect(x + s * sliceWidth, by, sliceWidth + 0.5, barHeight)
        .fill()
        .restoreGraphicsState();
    }
  }
}

// === Bézier wave ===

function drawWave(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Bézier curves — layered waves');

  const w = 210;
  const layers = 5;

  for (let i = 0; i < layers; i++) {
    const progress = i / (layers - 1);
    const amplitude = 25 + i * 8;
    const yOffset = y - 30 - i * 6;

    c.saveGraphicsState()
      .setGraphicsState(new ExtGState({ fillOpacity: 0.25 }))
      .setFillRGB(0.1 + progress * 0.5, 0.3, 0.7 - progress * 0.4);

    // Draw a closed wave shape
    c.moveTo(x, yOffset);
    // Top wave (3 Bézier segments across the width)
    const seg = w / 3;
    for (let s = 0; s < 3; s++) {
      const sx = x + s * seg;
      c.curveTo(sx + seg * 0.33, yOffset + amplitude, sx + seg * 0.66, yOffset - amplitude, sx + seg, yOffset);
    }
    // Close along the bottom with a flat return
    c.lineTo(x + w, yOffset - 50)
      .lineTo(x, yOffset - 50)
      .closePath()
      .fill()
      .restoreGraphicsState();
  }
}

// === Fill rules ===

function drawFillRules(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Fill rules — nonzero vs even-odd');

  const r = 50; // outer radius of the star
  const points = 5;

  // Draw the same 5-pointed star twice with different fill rules
  const stars: { cx: number; label: string; evenOdd: boolean }[] = [
    { cx: x + 60, label: 'Nonzero', evenOdd: false },
    { cx: x + 180, label: 'Even-odd', evenOdd: true },
  ];

  for (const star of stars) {
    const cy = y - 60;
    c.saveGraphicsState().setFillRGB(0.2, 0.45, 0.75).setStrokeRGB(0.1, 0.2, 0.4).setLineWidth(1.5);

    // Build star path by connecting every 2nd vertex of a regular pentagon
    for (let i = 0; i <= points; i++) {
      const angle = ((i * 2) % points) * ((2 * Math.PI) / points) - Math.PI / 2;
      const px = star.cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();

    if (star.evenOdd) c.fillAndStrokeEvenOdd();
    else c.fillAndStroke();

    c.restoreGraphicsState();
    drawSmallLabel(c, font, star.cx - 18, cy - r - 12, star.label);
  }
}

// === Spiral ===

function drawSpiral(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Spiral with varying line width');

  const cx = x + 90;
  const cy = y - 60;
  const turns = 4;
  const maxR = 50;
  const segments = turns * 12; // 12 Bézier segments per turn

  c.saveGraphicsState().setLineCap(LineCapStyle.Round).setStrokeRGB(0.4, 0.25, 0.6);

  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const a0 = t0 * turns * 2 * Math.PI;
    const a1 = t1 * turns * 2 * Math.PI;
    const r0 = t0 * maxR;
    const r1 = t1 * maxR;

    // Start and end points on the spiral
    const x0 = cx + Math.cos(a0) * r0;
    const y0 = cy + Math.sin(a0) * r0;
    const x3 = cx + Math.cos(a1) * r1;
    const y3 = cy + Math.sin(a1) * r1;

    // Tangent-based control points: derivative of r*e^(i*a) gives
    // direction along the spiral; scale by 1/3 of the arc step
    const da = a1 - a0;
    const dr = r1 - r0;
    const scale = da / 3;
    const cp1x = x0 + (-Math.sin(a0) * r0 + Math.cos(a0) * (dr / da)) * scale;
    const cp1y = y0 + (Math.cos(a0) * r0 + Math.sin(a0) * (dr / da)) * scale;
    const cp2x = x3 - (-Math.sin(a1) * r1 + Math.cos(a1) * (dr / da)) * scale;
    const cp2y = y3 - (Math.cos(a1) * r1 + Math.sin(a1) * (dr / da)) * scale;

    // Increase line width as the spiral expands
    c.setLineWidth(0.5 + t0 * 3)
      .moveTo(x0, y0)
      .curveTo(cp1x, cp1y, cp2x, cp2y, x3, y3)
      .stroke();
  }

  c.restoreGraphicsState();
}

// === Transformations ===

function drawTransformations(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Transformations');

  const size = 70;

  // Draw a row of rotated, semi-transparent squares
  for (let i = 0; i < 12; i++) {
    const angle = i * 15;
    const t = i / 11;
    c.saveGraphicsState()
      .setGraphicsState(new ExtGState({ fillOpacity: 0.35 }))
      .translate(x + 110, y - 80)
      .rotate(angle)
      .setFillRGB(t, 0.3, 1 - t)
      .rect(-size / 2, -size / 2, size, size)
      .fill()
      .restoreGraphicsState();
  }
}

// === Text measurement and underlines ===

function drawMeasuredText(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Text measurement');

  const lines = [
    { text: 'Measured underline', size: 16 },
    { text: 'Width-accurate', size: 14 },
    { text: 'Shaped glyphs', size: 12 },
  ];

  let ty = y - 30;
  for (const line of lines) {
    const glyphs = font.shapeText(line.text);
    const width = getTextWidth(glyphs, line.size);

    c.beginText().setFontAndSize(font, line.size).moveTextPosition(x, ty).showPositionedText(glyphs).endText();

    // Underline using measured width
    c.saveGraphicsState()
      .setLineWidth(1)
      .setStrokeRGB(0.8, 0.25, 0.2)
      .moveTo(x, ty - 3)
      .lineTo(x + width, ty - 3)
      .stroke()
      .restoreGraphicsState();

    ty -= line.size + 14;
  }
}

// === Helpers ===

function drawLabel(c: ContentStream, font: PDFFont, x: number, y: number, text: string): void {
  c.beginText()
    .setFontAndSize(font, 11)
    .setFillGray(0.3)
    .moveTextPosition(x, y)
    .showPositionedText(font.shapeText(text))
    .endText();
  c.setFillGray(0);
}

function drawSmallLabel(c: ContentStream, font: PDFFont, x: number, y: number, text: string): void {
  c.beginText()
    .setFontAndSize(font, 7)
    .setFillGray(0.4)
    .moveTextPosition(x, y)
    .showPositionedText(font.shapeText(text))
    .endText();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
