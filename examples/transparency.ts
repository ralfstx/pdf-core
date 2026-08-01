/**
 * Transparency example: Demonstrates transparency groups and soft
 * masks.
 *
 * This example covers:
 * - Per-shape opacity vs. group opacity
 * - Isolated and knockout groups
 * - A luminosity soft mask that fades content out
 * - Masking with an arbitrary shape
 * - An alpha soft mask
 * - The backdrop color of a soft mask
 *
 * The samples are drawn over a striped backdrop, since transparency is
 * only visible against what lies behind it.
 *
 * Not all viewers render every detail correctly: some ignore knockout
 * groups, some render non-isolated groups as isolated, and some ignore
 * the backdrop color of a soft mask.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Color, PDFFont } from '../src/index.ts';
import {
  ContentStream,
  ExtGState,
  getTextWidth,
  PDFDocument,
  PDFEmbeddedFont,
  PDFFormXObject,
  PDFPage,
  PDFShading,
  PDFShadingPattern,
} from '../src/index.ts';

const exampleDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = join(exampleDir, 'out');

/** Distance between the two columns, and width of a striped backdrop. */
const columnWidth = 220;

/** Space between a sample and the edge of its backdrop. */
const padding = 10;

/** Width of a sample, leaving the backdrop visible on both sides. */
const sampleWidth = columnWidth - 2 * padding;

/** Radius of the circles in the opacity samples. */
const radius = 42;

export async function main(): Promise<void> {
  const font = new PDFEmbeddedFont(await readFile(join('fonts', 'opensans', 'OpenSans-Light.ttf')));
  const doc = new PDFDocument({ info: { title: 'Transparency Examples' } });

  const page = new PDFPage(595.28, 841.89); // A4 portrait
  const c = page.contentStream;

  // Title
  c.beginText()
    .setFontAndSize(font, 20)
    .moveTextPosition(50, page.height - 50)
    .showPositionedText(font.shapeText('Transparency Examples'))
    .endText();

  // The rows are spaced by the height of their samples, so that the gap
  // between two rows stays the same
  const [row1, row2, row3, row4] = [95, 280, 475, 645].map((offset) => page.height - offset);
  drawShapeOpacity(c, font, 50, row1);
  drawGroupOpacity(c, font, 310, row1);
  drawKnockoutGroup(c, font, 50, row2);
  drawIsolatedGroup(c, font, 310, row2);
  drawGradientMask(c, font, 50, row3);
  drawShapeMask(c, font, 310, row3);
  drawAlphaMask(c, font, 50, row4);
  drawBackdropColor(c, font, 310, row4);

  doc.addPage(page);

  const pdfData = doc.write();
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, 'transparency.pdf'), pdfData);
  console.log('PDF created at', join(outDir, 'transparency.pdf'));
}

function rgb(r: number, g: number, b: number): Color {
  return { colorSpace: 'DeviceRGB', components: [r, g, b] };
}

function gray(value: number): Color {
  return { colorSpace: 'DeviceGray', components: [value] };
}

// === Per-shape opacity ===

function drawShapeOpacity(c: ContentStream, font: PDFFont, x: number, y: number): void {
  const top = drawTitle(c, font, x, y, 'Opacity per shape', [
    'Each circle is 60% opaque, so they show through each other.',
  ]);

  // Each circle is painted with a fill opacity of its own, so where two
  // circles overlap, the one below shows through the one above.
  drawStripes(c, x + padding, top - padding - 2 * radius, sampleWidth, 2 * radius);
  c.saveGraphicsState().setGraphicsState(new ExtGState({ fillOpacity: 0.6 }));
  paintCircles(c, x + padding, top - padding - radius);
  c.restoreGraphicsState();
}

// === Group opacity ===

function drawGroupOpacity(c: ContentStream, font: PDFFont, x: number, y: number): void {
  const top = drawTitle(c, font, x, y, 'Opacity per group', ['The circles form a group, and the group is 60% opaque.']);

  // The same circles, but painted into a transparency group first. The
  // group is composited as a single unit, so the circles stay opaque
  // among themselves and only the result becomes translucent.
  const content = new ContentStream();
  paintCircles(content, 0, 0);
  const group = new PDFFormXObject({
    bbox: [0, -radius, sampleWidth, radius],
    group: { isolated: true },
    contentStream: content,
  });

  drawStripes(c, x + padding, top - padding - 2 * radius, sampleWidth, 2 * radius);
  c.saveGraphicsState()
    .setGraphicsState(new ExtGState({ fillOpacity: 0.6 }))
    .translate(x + padding, top - padding - radius)
    .drawXObject(group)
    .restoreGraphicsState();
}

// === Knockout group ===

function drawKnockoutGroup(c: ContentStream, font: PDFFont, x: number, y: number): void {
  const top = drawTitle(c, font, x, y, 'Knockout group', [
    'Each circle replaces the ones before it, at its own opacity.',
    'Some viewers ignore this and let the overlaps blend.',
  ]);

  // In a knockout group, each shape composites with the group's initial
  // backdrop instead of with the shapes painted before it. Later shapes
  // therefore replace earlier ones where they overlap, even though the
  // shapes are translucent. The opacities decrease from left to right,
  // which makes the effect obvious: where the almost transparent circle
  // covers the almost opaque one, the backdrop shows through.
  const content = new ContentStream();
  paintCircles(content, 0, 0, [0.85, 0.6, 0.35]);
  const group = new PDFFormXObject({
    bbox: [0, -radius, sampleWidth, radius],
    group: { isolated: true, knockout: true },
    contentStream: content,
  });

  drawStripes(c, x + padding, top - padding - 2 * radius, sampleWidth, 2 * radius);
  c.saveGraphicsState()
    .translate(x + padding, top - padding - radius)
    .drawXObject(group)
    .restoreGraphicsState();
}

// === Isolated vs. non-isolated group ===

function drawIsolatedGroup(c: ContentStream, font: PDFFont, x: number, y: number): void {
  const top = drawTitle(c, font, x, y, 'Isolated vs. non-isolated group', [
    'A non-isolated group blends with what is behind it.',
    'Viewers that ignore this show both boxes in blue.',
  ]);

  // The difference shows with a blend mode: the blue rectangle in the
  // non-isolated group multiplies with the yellow backdrop behind the
  // group, the one in the isolated group only with the group itself.
  const boxWidth = 95;
  const boxHeight = 70;
  const boxTop = top - padding;
  for (const [index, isolated] of [true, false].entries()) {
    const bx = x + padding + index * (sampleWidth - boxWidth);

    // Backdrop
    c.saveGraphicsState()
      .setFillColor(rgb(0.95, 0.85, 0.3))
      .rect(bx, boxTop - boxHeight, boxWidth, boxHeight)
      .fill()
      .restoreGraphicsState();

    const content = new ContentStream();
    content
      .setGraphicsState(new ExtGState({ blendMode: 'Multiply' }))
      .setFillColor(rgb(0.3, 0.5, 0.85))
      .rect(12, 12, boxWidth - 24, boxHeight - 24)
      .fill();
    const group = new PDFFormXObject({
      bbox: [0, 0, boxWidth, boxHeight],
      group: { isolated },
      contentStream: content,
    });

    c.saveGraphicsState()
      .translate(bx, boxTop - boxHeight)
      .drawXObject(group)
      .restoreGraphicsState();
    drawSmallLabel(c, font, bx, boxTop - boxHeight - 12, isolated ? 'isolated' : 'non-isolated');
  }
}

// === Luminosity soft mask from a gradient ===

function drawGradientMask(c: ContentStream, font: PDFFont, x: number, y: number): void {
  const top = drawTitle(c, font, x, y, 'Luminosity soft mask', [
    'In the mask, white keeps the fill and black hides it.',
    'This is how a gradient with varying opacity is made.',
  ]);

  // The mask group paints a grayscale gradient. Its luminosity becomes
  // the alpha of everything painted afterwards.
  const rampShading = PDFShading.axial({
    coords: [0, 0, sampleWidth, 0],
    stops: [
      { offset: 0, color: gray(1) },
      { offset: 1, color: gray(0) },
    ],
  });
  const rampContent = new ContentStream();
  rampContent
    .setFillPattern(new PDFShadingPattern({ shading: rampShading }))
    .rect(0, 0, sampleWidth, 60)
    .fill();
  const maskGroup = new PDFFormXObject({
    bbox: [0, 0, sampleWidth, 60],
    group: { isolated: true, colorSpace: 'DeviceGray' },
    contentStream: rampContent,
  });
  const mask = new ExtGState({ softMask: { type: 'Luminosity', group: maskGroup } });

  drawStripes(c, x + padding, top - padding - 60, sampleWidth, 60);
  c.saveGraphicsState()
    .translate(x + padding, top - padding - 60)
    .setGraphicsState(mask)
    .setFillColor(rgb(0.2, 0.4, 0.8))
    .rect(0, 0, sampleWidth, 60)
    .fill()
    .restoreGraphicsState();
}

// === Luminosity soft mask from a shape ===

function drawShapeMask(c: ContentStream, font: PDFFont, x: number, y: number): void {
  const top = drawTitle(c, font, x, y, 'Soft mask from a shape', [
    'The mask group can paint anything, here a soft spot.',
    'The fill shows only where the mask is light.',
  ]);

  // A mask group can paint anything. Here a radial ramp from white to
  // black leaves a soft-edged spot of the bar visible.
  const spotShading = PDFShading.radial({
    coords: [sampleWidth / 2, 30, 8, sampleWidth / 2, 30, 45],
    stops: [
      { offset: 0, color: gray(1) },
      { offset: 1, color: gray(0) },
    ],
  });
  const spotContent = new ContentStream();
  spotContent
    .setFillPattern(new PDFShadingPattern({ shading: spotShading }))
    .rect(0, 0, sampleWidth, 60)
    .fill();
  const maskGroup = new PDFFormXObject({
    bbox: [0, 0, sampleWidth, 60],
    group: { isolated: true, colorSpace: 'DeviceGray' },
    contentStream: spotContent,
  });
  const mask = new ExtGState({ softMask: { type: 'Luminosity', group: maskGroup } });

  drawStripes(c, x + padding, top - padding - 60, sampleWidth, 60);
  c.saveGraphicsState()
    .translate(x + padding, top - padding - 60)
    .setGraphicsState(mask)
    .setFillColor(rgb(0.85, 0.35, 0.2))
    .rect(0, 0, sampleWidth, 60)
    .fill()
    .restoreGraphicsState();
}

// === Backdrop color of a soft mask ===

function drawBackdropColor(c: ContentStream, font: PDFFont, x: number, y: number): void {
  const top = drawTitle(c, font, x, y, 'Backdrop color of a soft mask', [
    'Outside the box the backdrop color applies, here 25% gray,',
    'matching the mask. Some viewers hide everything outside.',
  ]);

  // The content of a mask can be any shape, but its box is always a
  // rectangle, here one in the middle of the bar. Outside of that box
  // the backdrop color determines the alpha. Setting it to the same
  // 25% gray that the mask paints around the circle continues the mask
  // seamlessly, so the box leaves no visible edge.
  const boxWidth = 100;
  const boxLeft = (sampleWidth - boxWidth) / 2;
  const maskContent = new ContentStream();
  maskContent.setFillGray(0.25).rect(boxLeft, 0, boxWidth, 60).fill().setFillGray(1);
  circlePath(maskContent, boxLeft + boxWidth / 2, 30, 22);
  maskContent.fill();
  const maskGroup = new PDFFormXObject({
    bbox: [boxLeft, 0, boxLeft + boxWidth, 60],
    group: { isolated: true, colorSpace: 'DeviceGray' },
    contentStream: maskContent,
  });
  const mask = new ExtGState({
    softMask: { type: 'Luminosity', group: maskGroup, backdrop: gray(0.25) },
  });

  const barBottom = top - padding - 60;
  drawStripes(c, x + padding, barBottom, sampleWidth, 60);
  c.saveGraphicsState()
    .translate(x + padding, barBottom)
    .setGraphicsState(mask)
    .setFillColor(rgb(0.85, 0.35, 0.2))
    .rect(0, 0, sampleWidth, 60)
    .fill()
    .restoreGraphicsState();
  drawBoxMarker(c, font, x + padding + boxLeft, barBottom, boxWidth, 'mask group box');
}

// === Alpha soft mask ===

function drawAlphaMask(c: ContentStream, font: PDFFont, x: number, y: number): void {
  const top = drawTitle(c, font, x, y, 'Alpha soft mask', [
    'The mask group paints three boxes of increasing opacity.',
    'Only their alpha counts, not the color they are painted in.',
  ]);

  // An alpha mask uses the group's alpha values instead of its
  // luminosity, so the color the group paints does not matter, only how
  // opaque it is. The three boxes therefore mask the solid green fill
  // into three steps.
  const gap = 6;
  const boxWidth = (sampleWidth - 2 * gap) / 3;
  const stepsContent = new ContentStream();
  for (let i = 0; i < 3; i++) {
    stepsContent
      .saveGraphicsState()
      .setGraphicsState(new ExtGState({ fillOpacity: 0.25 + i * 0.25 }))
      .setFillColor(rgb(0, 0.5, 1)) // any color works, only the alpha is used
      .rect(i * (boxWidth + gap), 0, boxWidth, 60)
      .fill()
      .restoreGraphicsState();
  }
  const maskGroup = new PDFFormXObject({
    bbox: [0, 0, sampleWidth, 60],
    group: { isolated: true },
    contentStream: stepsContent,
  });
  const mask = new ExtGState({ softMask: { type: 'Alpha', group: maskGroup } });

  drawStripes(c, x + padding, top - padding - 60, sampleWidth, 60);
  c.saveGraphicsState()
    .translate(x + padding, top - padding - 60)
    .setGraphicsState(mask)
    .setFillColor(rgb(0.2, 0.6, 0.35))
    .rect(0, 0, sampleWidth, 60)
    .fill()
    .restoreGraphicsState();
}

// === Helpers ===

/**
 * Three overlapping circles, spanning `sampleWidth` and centered on
 * `y`. When opacities are given, each circle is painted with its own
 * fill opacity, otherwise they are painted opaque.
 */
function paintCircles(c: ContentStream, x: number, y: number, opacities?: number[]): void {
  const colors = [rgb(0.9, 0.2, 0.2), rgb(0.2, 0.6, 0.3), rgb(0.2, 0.4, 0.9)];
  const distance = (sampleWidth - 2 * radius) / 2;
  for (const [index, color] of colors.entries()) {
    c.saveGraphicsState();
    if (opacities) {
      c.setGraphicsState(new ExtGState({ fillOpacity: opacities[index] }));
    }
    c.setFillColor(color);
    circlePath(c, x + radius + index * distance, y, radius);
    c.fill().restoreGraphicsState();
  }
}

/** Approximates a circle with four Bézier segments. */
function circlePath(c: ContentStream, cx: number, cy: number, r: number): void {
  const k = r * 0.5523; // distance of the control points from the axes
  c.moveTo(cx + r, cy)
    .curveTo(cx + r, cy + k, cx + k, cy + r, cx, cy + r)
    .curveTo(cx - k, cy + r, cx - r, cy + k, cx - r, cy)
    .curveTo(cx - r, cy - k, cx - k, cy - r, cx, cy - r)
    .curveTo(cx + k, cy - r, cx + r, cy - k, cx + r, cy)
    .closePath();
}

/**
 * A striped backdrop that makes the transparency of a sample visible.
 * Takes the bounds of the sample and extends them by the padding, so
 * that the stripes remain visible around it.
 */
function drawStripes(c: ContentStream, x: number, y: number, w: number, h: number): void {
  const count = 3;
  const pitch = 18;
  const thickness = 6;
  // Center the stripes vertically, whatever the height of the sample
  const offset = (h + 2 * padding - (count * pitch - (pitch - thickness))) / 2;

  c.saveGraphicsState().setFillGray(0.72);
  for (let i = 0; i < count; i++) {
    c.rect(x - padding, y - padding + offset + i * pitch, w + 2 * padding, thickness);
  }
  c.fill().restoreGraphicsState();
}

/**
 * Draws the title and description of a sample, and returns the y
 * coordinate at which the sample's backdrop starts.
 */
function drawTitle(c: ContentStream, font: PDFFont, x: number, y: number, title: string, lines: string[]): number {
  c.beginText()
    .setFontAndSize(font, 11)
    .setFillGray(0.2)
    .moveTextPosition(x, y)
    .showPositionedText(font.shapeText(title))
    .endText();
  c.setFillGray(0);
  const lastLine = y - 13 - (lines.length - 1) * 10;
  for (const [index, line] of lines.entries()) {
    drawSmallLabel(c, font, x, y - 13 - index * 10, line);
  }
  return lastLine - 16;
}

/**
 * Marks the extent of an area below a sample with a dimension line and
 * a centered label. Used where the area leaves no visible edge.
 */
function drawBoxMarker(c: ContentStream, font: PDFFont, x: number, y: number, w: number, text: string): void {
  const lineY = y - 6;
  c.saveGraphicsState()
    .setStrokeGray(0.55)
    .setLineWidth(0.75)
    .moveTo(x, lineY)
    .lineTo(x + w, lineY)
    .moveTo(x, lineY)
    .lineTo(x, lineY + 4)
    .moveTo(x + w, lineY)
    .lineTo(x + w, lineY + 4)
    .stroke()
    .restoreGraphicsState();
  const width = getTextWidth(font.shapeText(text), 8);
  drawSmallLabel(c, font, x + (w - width) / 2, lineY - 11, text);
}

function drawSmallLabel(c: ContentStream, font: PDFFont, x: number, y: number, text: string): void {
  c.beginText()
    .setFontAndSize(font, 8)
    .setFillGray(0.45)
    .moveTextPosition(x, y)
    .showPositionedText(font.shapeText(text))
    .endText();
  c.setFillGray(0);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
