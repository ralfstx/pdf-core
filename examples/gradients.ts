/**
 * Gradients example: Demonstrates axial and radial shadings, used
 * directly and through shading patterns.
 *
 * This example covers:
 * - Axial (linear) gradient fills via shading patterns
 * - Multi-stop gradients and hard color transitions
 * - Radial gradients
 * - Painting a shading onto an arbitrary path via clipping
 * - Gradient strokes
 * - Transforming a gradient with a pattern matrix
 * - Gradient text via pattern fill
 * - Reusing content via a form XObject
 * - Repeated and reflected gradients (spread methods)
 * - Gradients with stop opacity
 *
 * Not all viewers render every detail correctly: some ignore the bbox
 * of a shading (hence the explicit clipping), some ignore soft masks
 * and thus the stop opacity, and some blur the hard edges of repeated
 * gradients or do not render pattern fills with stop opacity.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Color, ColorStop, PDFFont } from '../src/index.ts';
import {
  ContentStream,
  PDFDocument,
  PDFEmbeddedFont,
  PDFFormXObject,
  PDFPage,
  PDFShading,
  PDFShadingPattern,
} from '../src/index.ts';

const exampleDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = join(exampleDir, 'out');

export async function main(): Promise<void> {
  const font = new PDFEmbeddedFont(await readFile(join('fonts', 'opensans', 'OpenSans-Light.ttf')));
  const doc = new PDFDocument({ info: { title: 'Gradient Examples' } });

  const page = new PDFPage(595.28, 841.89); // A4 portrait
  const c = page.contentStream;

  // Title
  c.beginText()
    .setFontAndSize(font, 20)
    .moveTextPosition(50, page.height - 60)
    .showPositionedText(font.shapeText('Gradient Examples'))
    .endText();

  drawAxialGradient(c, font, 50, page.height - 100);
  drawMultiStopGradients(c, font, 310, page.height - 100);
  drawRadialGradients(c, font, 50, page.height - 250);
  drawClippedShading(c, font, 310, page.height - 250);
  drawGradientStroke(c, font, 50, page.height - 450);
  drawPatternMatrix(c, font, 310, page.height - 450);
  drawGradientText(c, font, 50, page.height - 600);
  drawFormXObjects(c, font, 310, page.height - 600);

  doc.addPage(page);

  const page2 = new PDFPage(595.28, 841.89);
  const c2 = page2.contentStream;
  drawSpreadMethods(c2, font, 50, page2.height - 60);
  drawRadialSpread(c2, font, 310, page2.height - 60);
  drawStopOpacity(c2, font, 50, page2.height - 260);
  drawOpacityPatternFill(c2, font, 310, page2.height - 260);
  doc.addPage(page2);

  const pdfData = doc.write();
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, 'gradients.pdf'), pdfData);
  console.log('PDF created at', join(outDir, 'gradients.pdf'));
}

function rgb(r: number, g: number, b: number): Color {
  return { colorSpace: 'DeviceRGB', components: [r, g, b] };
}

// === Axial gradient fill ===

function drawAxialGradient(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Axial gradient fill');

  const shading = PDFShading.axial({
    coords: [x, 0, x + 220, 0], // horizontal, left to right
    stops: [
      { offset: 0, color: rgb(0.1, 0.2, 0.5) },
      { offset: 1, color: rgb(0.3, 0.85, 0.95) },
    ],
  });

  c.saveGraphicsState()
    .setFillPattern(new PDFShadingPattern({ shading }))
    .rect(x, y - 80, 220, 60)
    .fill()
    .restoreGraphicsState();
}

// === Multi-stop gradients ===

function drawMultiStopGradients(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Multi-stop and hard transitions');

  // A rainbow gradient with five stops (uses a stitching function)
  const rainbow: ColorStop[] = [
    { offset: 0, color: rgb(0.9, 0.2, 0.2) },
    { offset: 0.25, color: rgb(0.95, 0.85, 0.2) },
    { offset: 0.5, color: rgb(0.25, 0.75, 0.35) },
    { offset: 0.75, color: rgb(0.2, 0.5, 0.9) },
    { offset: 1, color: rgb(0.6, 0.25, 0.8) },
  ];
  const rainbowShading = PDFShading.axial({ coords: [x, 0, x + 220, 0], stops: rainbow });
  c.saveGraphicsState()
    .setFillPattern(new PDFShadingPattern({ shading: rainbowShading }))
    .rect(x, y - 45, 220, 25)
    .fill()
    .restoreGraphicsState();

  // Hard color transitions using stops with equal offsets
  const stripes: ColorStop[] = [
    { offset: 0, color: rgb(0.2, 0.4, 0.7) },
    { offset: 1 / 3, color: rgb(0.2, 0.4, 0.7) },
    { offset: 1 / 3, color: rgb(0.95, 0.95, 0.95) },
    { offset: 2 / 3, color: rgb(0.95, 0.95, 0.95) },
    { offset: 2 / 3, color: rgb(0.75, 0.2, 0.2) },
    { offset: 1, color: rgb(0.75, 0.2, 0.2) },
  ];
  const stripesShading = PDFShading.axial({ coords: [x, 0, x + 220, 0], stops: stripes });
  c.saveGraphicsState()
    .setFillPattern(new PDFShadingPattern({ shading: stripesShading }))
    .rect(x, y - 80, 220, 25)
    .fill()
    .restoreGraphicsState();
}

// === Radial gradients ===

function drawRadialGradients(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Radial gradients');

  // A sphere-like ball with an off-center highlight
  const ballShading = PDFShading.radial({
    coords: [x + 37, y - 67, 4, x + 50, y - 80, 54],
    stops: [
      { offset: 0, color: rgb(0.95, 0.95, 1) },
      { offset: 0.4, color: rgb(0.4, 0.55, 0.9) },
      { offset: 1, color: rgb(0.1, 0.15, 0.4) },
    ],
  });
  c.saveGraphicsState()
    .setFillPattern(new PDFShadingPattern({ shading: ballShading }))
    .rect(x, y - 130, 100, 100)
    .fill()
    .restoreGraphicsState();

  // A ring: gradient between two circles with the same center. With
  // extend disabled, the areas inside the inner circle and outside the
  // outer circle remain unpainted.
  const ringShading = PDFShading.radial({
    coords: [x + 170, y - 80, 17, x + 170, y - 80, 46],
    stops: [
      { offset: 0, color: rgb(0.95, 0.85, 0.3) },
      { offset: 1, color: rgb(0.7, 0.25, 0.1) },
    ],
    extend: [false, false],
  });
  c.saveGraphicsState()
    .setFillPattern(new PDFShadingPattern({ shading: ringShading }))
    .rect(x + 120, y - 130, 100, 100)
    .fill()
    .restoreGraphicsState();
}

// === Shading painted onto a clipped path ===

function drawClippedShading(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Shading painted onto a clipped star');

  const cx = x + 110;
  const cy = y - 85;
  const r = 65;
  const points = 5;

  const shading = PDFShading.axial({
    coords: [cx - r, cy - r, cx + r, cy + r], // diagonal
    stops: [
      { offset: 0, color: rgb(0.95, 0.6, 0.1) },
      { offset: 0.5, color: rgb(0.9, 0.2, 0.4) },
      { offset: 1, color: rgb(0.4, 0.1, 0.6) },
    ],
  });

  c.saveGraphicsState();
  // Build star path by connecting every 2nd vertex of a regular pentagon
  for (let i = 0; i < points; i++) {
    const angle = ((i * 2) % points) * ((2 * Math.PI) / points) - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath().clipEvenOdd().endPath().paintShading(shading).restoreGraphicsState();
}

// === Gradient stroke ===

function drawGradientStroke(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Gradient stroke');

  const shading = PDFShading.axial({
    coords: [x, 0, x + 220, 0],
    stops: [
      { offset: 0, color: rgb(0.2, 0.6, 0.4) },
      { offset: 1, color: rgb(0.1, 0.3, 0.7) },
    ],
  });

  c.saveGraphicsState()
    .setStrokePattern(new PDFShadingPattern({ shading }))
    .setLineWidth(6)
    .moveTo(x, y - 60);
  // A wave of three Bézier segments
  const seg = 220 / 3;
  for (let s = 0; s < 3; s++) {
    const sx = x + s * seg;
    c.curveTo(sx + seg * 0.33, y - 25, sx + seg * 0.66, y - 95, sx + seg, y - 60);
  }
  c.stroke().restoreGraphicsState();
}

// === Pattern matrix ===

function drawPatternMatrix(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Same shading, transformed by pattern matrix');

  // One shading in pattern space, reused with different pattern
  // matrices. The matrix maps pattern space to the page's default
  // user space, independently of the shapes being filled.
  const shading = PDFShading.axial({
    coords: [0, 0, 100, 0],
    stops: [
      { offset: 0, color: rgb(0.85, 0.3, 0.15) },
      { offset: 1, color: rgb(0.95, 0.8, 0.3) },
    ],
  });

  const angles = [0, 45, 90];
  for (let i = 0; i < angles.length; i++) {
    const bx = x + i * 78;
    const by = y - 90;
    const angle = (angles[i] * Math.PI) / 180;
    const scale = 0.7; // gradient spans 70pt of the 64pt box
    const cos = Math.cos(angle) * scale;
    const sin = Math.sin(angle) * scale;
    const pattern = new PDFShadingPattern({
      shading,
      // Rotate the gradient around the box origin, scaled to fit
      matrix: [cos, sin, -sin, cos, bx, by],
    });
    c.saveGraphicsState().setFillPattern(pattern).rect(bx, by, 64, 64).fill().restoreGraphicsState();
    drawSmallLabel(c, font, bx + 10, by - 14, `${angles[i]}°`);
  }
}

// === Gradient text ===

function drawGradientText(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Gradient text via pattern fill');

  const size = 44;
  const baseline = y - 60;

  // Text filled with a shading pattern. Glyphs are painted with the
  // current fill color, so a shading pattern works for text just like
  // for shapes. Pattern space is anchored to the page, not to the text,
  // so the pattern matrix moves the gradient to the text origin.
  const shading = PDFShading.axial({
    coords: [0, 0, 0, (font.capHeight / 1000) * size], // vertical, baseline to cap height
    stops: [
      { offset: 0, color: rgb(0.9, 0.2, 0.2) },
      { offset: 1, color: rgb(0.2, 0.4, 0.9) },
    ],
  });
  const pattern = new PDFShadingPattern({ shading, matrix: [1, 0, 0, 1, x, baseline] });
  c.saveGraphicsState()
    .setFillPattern(pattern)
    .beginText()
    .setFontAndSize(font, size)
    .moveTextPosition(x, baseline)
    .showPositionedText(font.shapeText('Gradient'))
    .endText()
    .restoreGraphicsState();
}

// === Form XObjects ===

function drawFormXObjects(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Gradient star reused via form XObject');

  // The star is defined once in a form XObject and stamped several
  // times with different positions, scales, and rotations. Its content
  // is stored only once in the PDF.
  const r = 30;
  const points = 5;
  const shading = PDFShading.axial({
    coords: [-r, -r, r, r],
    stops: [
      { offset: 0, color: rgb(0.95, 0.6, 0.1) },
      { offset: 0.5, color: rgb(0.9, 0.2, 0.4) },
      { offset: 1, color: rgb(0.4, 0.1, 0.6) },
    ],
  });
  const starContent = new ContentStream();
  starContent.saveGraphicsState();
  for (let i = 0; i <= points; i++) {
    const angle = ((i * 2) % points) * ((2 * Math.PI) / points) - Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) starContent.moveTo(px, py);
    else starContent.lineTo(px, py);
  }
  starContent.closePath().clipEvenOdd().endPath().paintShading(shading).restoreGraphicsState();
  const star = new PDFFormXObject({ bbox: [-r, -r, r, r], contentStream: starContent });

  const stamps = [
    { tx: x + 35, ty: y - 60, scale: 1, angle: 0 },
    { tx: x + 105, ty: y - 65, scale: 1.3, angle: 20 },
    { tx: x + 185, ty: y - 55, scale: 0.8, angle: -15 },
    { tx: x + 240, ty: y - 70, scale: 0.5, angle: 35 },
  ];
  for (const { tx, ty, scale, angle } of stamps) {
    c.saveGraphicsState().translate(tx, ty).scale(scale, scale).rotate(angle).drawXObject(star).restoreGraphicsState();
  }
}

// === Spread methods ===

function drawSpreadMethods(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Spread methods: pad, repeat, reflect');

  const stops: ColorStop[] = [
    { offset: 0, color: rgb(0.2, 0.4, 0.8) },
    { offset: 1, color: rgb(0.95, 0.95, 1) },
  ];
  const spreads = ['pad', 'repeat', 'reflect'] as const;
  spreads.forEach((spread, i) => {
    const top = y - 20 - i * 45;
    // The gradient axis spans only 40 units in the middle of the bar,
    // the spread method determines how the rest of the bar is painted
    const shading = PDFShading.axial({
      coords: [x + 90, 0, x + 130, 0],
      stops,
      spread,
      bbox: [x, top - 30, x + 220, top],
    });
    // Clip to the bbox, since not all viewers honor the shading's bbox
    c.saveGraphicsState()
      .rect(x, top - 30, 220, 30)
      .clip()
      .endPath()
      .paintShading(shading)
      .restoreGraphicsState();
    drawSmallLabel(c, font, x, top - 39, spread);
  });
}

function drawRadialSpread(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Repeated and reflected radial gradients');

  const stops: ColorStop[] = [
    { offset: 0, color: rgb(0.95, 0.85, 0.3) },
    { offset: 1, color: rgb(0.7, 0.25, 0.1) },
  ];
  for (const [i, spread] of (['repeat', 'reflect'] as const).entries()) {
    const left = x + i * 120;
    const shading = PDFShading.radial({
      coords: [left + 50, y - 80, 0, left + 50, y - 80, 12],
      stops,
      spread,
      bbox: [left, y - 130, left + 100, y - 30],
    });
    c.saveGraphicsState()
      .rect(left, y - 130, 100, 100)
      .clip()
      .endPath()
      .paintShading(shading)
      .restoreGraphicsState();
    drawSmallLabel(c, font, left, y - 139, spread);
  }
}

// === Stop opacity ===

function drawStopOpacity(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Stop opacity over a checkerboard');

  drawCheckerboard(c, x, y - 80, 220, 60);
  const shading = PDFShading.axial({
    coords: [x, 0, x + 220, 0],
    stops: [
      { offset: 0, color: rgb(0.2, 0.4, 0.8) },
      { offset: 1, color: rgb(0.2, 0.4, 0.8), opacity: 0 },
    ],
    bbox: [x, y - 80, x + 220, y - 20],
  });
  // The soft mask applies the stop opacities to everything painted
  // while it is in effect
  c.saveGraphicsState()
    .rect(x, y - 80, 220, 60)
    .clip()
    .endPath()
    .setGraphicsState(shading.opacityMask!)
    .paintShading(shading)
    .restoreGraphicsState();
}

function drawOpacityPatternFill(c: ContentStream, font: PDFFont, x: number, y: number): void {
  drawLabel(c, font, x, y, 'Pattern fill with stop opacity');

  drawCheckerboard(c, x, y - 130, 220, 110);
  const shading = PDFShading.radial({
    coords: [x + 110, y - 75, 0, x + 110, y - 75, 55],
    stops: [
      { offset: 0, color: rgb(0.7, 0.25, 0.1) },
      { offset: 0.5, color: rgb(0.95, 0.6, 0.2), opacity: 0.8 },
      { offset: 1, color: rgb(0.95, 0.85, 0.3), opacity: 0 },
    ],
    bbox: [x, y - 130, x + 220, y - 20],
  });
  c.saveGraphicsState()
    .setGraphicsState(shading.opacityMask!)
    .setFillPattern(new PDFShadingPattern({ shading }))
    .rect(x, y - 130, 220, 110)
    .fill()
    .restoreGraphicsState();
}

function drawCheckerboard(c: ContentStream, x: number, y: number, width: number, height: number): void {
  const size = 10;
  c.saveGraphicsState().setFillGray(0.85);
  for (let row = 0; row < height / size; row++) {
    for (let col = row % 2; col < width / size; col += 2) {
      c.rect(x + col * size, y + row * size, size, size);
    }
  }
  c.fill().restoreGraphicsState();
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
