import { PDFArray } from '../core/pdf-array.ts';
import { PDFString } from '../core/pdf-string.ts';
import type { PDFFont, ShapedGlyph } from '../font/pdf-font.ts';
import { PDFStandardFont } from '../font/pdf-standard-font.ts';
import type { Color, DeviceColorSpace } from './colors.ts';
import { colorSpaceKey, verifyColor } from './colors.ts';
import type { ExtGState } from './ext-gstate.ts';
import type { PDFFormXObject } from './pdf-form-xobject.ts';
import type { PDFImage } from './pdf-image.ts';
import { PDFInstruction } from './pdf-instruction.ts';
import type { PDFShading } from './pdf-shading.ts';
import type { PDFShadingPattern } from './pdf-shading-pattern.ts';

export const LineCapStyle = {
  /** Butt cap */
  Butt: 0,
  /** Round cap */
  Round: 1,
  /** Projecting square cap */
  ProjectingSquare: 2,
} as const;

export type LineCapStyle = (typeof LineCapStyle)[keyof typeof LineCapStyle];

export const LineJoinStyle = {
  /** Miter join */
  Miter: 0,
  /** Round join */
  Round: 1,
  /** Bevel join */
  Bevel: 2,
} as const;

export type LineJoinStyle = (typeof LineJoinStyle)[keyof typeof LineJoinStyle];

export const TextRenderingMode = {
  /** Fill text */
  Fill: 0,
  /** Stroke text */
  Stroke: 1,
  /** Fill, then stroke text */
  FillThenStroke: 2,
  /** Neither fill nor stroke text (invisible) */
  Invisible: 3,
  /** Fill text and add to clipping path */
  FillAndClip: 4,
  /** Stroke text and add to clipping path */
  StrokeAndClip: 5,
  /** Fill, then stroke text and add to clipping path */
  FillThenStrokeAndClip: 6,
  /** Add text to clipping path */
  Clip: 7,
} as const;

export type TextRenderingMode = (typeof TextRenderingMode)[keyof typeof TextRenderingMode];

type GraphicsState = {
  strokeCSKey?: string;
  fillCSKey?: string;
};

/**
 * Represents a PDF content stream, which is a sequence of PDF
 * instructions that describe the graphical and textual content of a PDF
 * page or form XObject.
 */
export class ContentStream {
  private _instructions: PDFInstruction[] = [];
  private _currentFont: PDFFont | undefined;
  private _currentFontSize = 0;
  private _graphicsStateStack: GraphicsState[] = [{}];
  private _inTextObject = false;
  private _textObjectGraphicsStateDepth = 0;

  /**
   * The raw PDF instructions in this content stream.
   */
  get instructions(): readonly PDFInstruction[] {
    return this._instructions;
  }

  /**
   * Adds a raw PDF instruction to the content stream.
   *
   * @param instruction The PDF instruction to add.
   */
  addInstruction(instruction: PDFInstruction): this {
    this._instructions.push(instruction);
    return this;
  }

  // == Graphics state ==

  /**
   * Saves the current graphics state on the stack.
   *
   * Operator: `q`
   */
  saveGraphicsState(): this {
    const current = this._graphicsStateStack.at(-1)!;
    this._graphicsStateStack.push({ ...current });
    return this.addInstruction(new PDFInstruction('q'));
  }

  /**
   * Restores the most recently saved graphics state.
   *
   * Operator: `Q`
   */
  restoreGraphicsState(): this {
    if (this._graphicsStateStack.length <= 1) {
      throw new Error('restoreGraphicsState(): no matching saveGraphicsState()');
    }
    if (this._inTextObject && this._graphicsStateStack.length <= this._textObjectGraphicsStateDepth) {
      throw new Error(
        'restoreGraphicsState(): cannot restore graphics state saved before beginText() inside a text object',
      );
    }
    this._graphicsStateStack.pop();
    return this.addInstruction(new PDFInstruction('Q'));
  }

  /**
   * Multiplies the current transformation matrix by the given matrix,
   * specified as six numbers that represent the following 3x3 matrix:
   * ```
   * | a b 0 |
   * | c d 0 |
   * | e f 1 |
   * ```
   *
   * Operator: `cm`
   */
  applyTransformMatrix(a: number, b: number, c: number, d: number, e: number, f: number): this {
    return this.addInstruction(new PDFInstruction('cm', a, b, c, d, e, f));
  }

  // == Transformation shorthands ==

  /**
   * Translates the user coordinate system by the specified offsets,
   * multiplying the current transformation matrix.
   *
   * This is a shorthand for `applyTransformMatrix(1, 0, 0, 1, tx, ty)`.
   * @param tx The x-offset to translate by.
   * @param ty The y-offset to translate by.
   */
  translate(tx: number, ty: number): this {
    return this.addInstruction(new PDFInstruction('cm', 1, 0, 0, 1, tx, ty));
  }

  /**
   * Scales the user coordinate system by the specified factors,
   * multiplying the current transformation matrix.
   *
   * This is a shorthand for `applyTransformMatrix(sx, 0, 0, sy, 0, 0)`.
   * @param sx The x-scale factor.
   * @param sy The y-scale factor.
   */
  scale(sx: number, sy: number): this {
    return this.addInstruction(new PDFInstruction('cm', sx, 0, 0, sy, 0, 0));
  }

  /**
   * Rotates the user coordinate system by the specified angle,
   * multiplying the current transformation matrix. Rotation is
   * counterclockwise in user space.
   *
   * This is a shorthand for `applyTransformMatrix(cos(angle), sin(angle),
   * -sin(angle), cos(angle), 0, 0)`.
   * @param angle The angle to rotate by, in degrees.
   */
  rotate(angle: number): this {
    const angleInRadians = (angle * Math.PI) / 180;
    const cos = Math.cos(angleInRadians);
    const sin = Math.sin(angleInRadians);
    return this.addInstruction(new PDFInstruction('cm', cos, sin, -sin, cos, 0, 0));
  }

  /**
   * Skews the user coordinate system by the specified angles,
   * multiplying the current transformation matrix.
   *
   * This is a shorthand for `applyTransformMatrix(1, tan(angleY),
   * tan(angleX), 1, 0, 0)`.
   * @param angleX The angle to skew by along the x-axis, in degrees.
   * @param angleY The angle to skew by along the y-axis, in degrees.
   */
  skew(angleX: number, angleY: number): this {
    const angleXInRadians = (angleX * Math.PI) / 180;
    const angleYInRadians = (angleY * Math.PI) / 180;
    return this.addInstruction(
      new PDFInstruction('cm', 1, Math.tan(angleYInRadians), Math.tan(angleXInRadians), 1, 0, 0),
    );
  }

  // == Line and Stroke Parameters ==

  /**
   * Sets the stroke line width in user space units.
   *
   * Operator: `w`
   * @param width The line width to set, in user space units.
   */
  setLineWidth(width: number): this {
    return this.addInstruction(new PDFInstruction('w', width));
  }

  /**
   * Sets the line cap style for stroke endpoints.
   *
   * Operator: `J`
   * @param cap The line cap style to set.
   */
  setLineCap(cap: LineCapStyle): this {
    return this.addInstruction(new PDFInstruction('J', cap));
  }

  /**
   * Sets the line join style for stroke corners.
   *
   * Operator: `j`
   * @param join The line join style to set.
   */
  setLineJoin(join: LineJoinStyle): this {
    return this.addInstruction(new PDFInstruction('j', join));
  }

  /**
   * Sets the miter limit for joined stroke segments.
   *
   * Operator: `M`
   * @param limit The miter limit to set.
   */
  setMiterLimit(limit: number): this {
    return this.addInstruction(new PDFInstruction('M', limit));
  }

  /**
   * Sets the dash pattern for stroked paths.
   *
   * Operator: `d`
   * @param pattern An array of dash lengths, in user space units.
   * @param phase The phase to start the dash pattern at, in user space units.
   */
  setDashPattern(pattern: number[], phase: number): this {
    if (pattern.some((length) => length < 0)) {
      throw new TypeError('Dash pattern lengths must be non-negative');
    }
    if (pattern.every((length) => length === 0)) {
      throw new TypeError('All dash lengths are zero');
    }
    return this.addInstruction(new PDFInstruction('d', PDFArray.of(pattern), phase));
  }

  /**
   * Applies extended graphics state parameters such as opacity or blend mode.
   *
   * Operator: `gs`
   */
  setGraphicsState(graphicsState: ExtGState): this {
    return this.addInstruction(new PDFInstruction('gs', graphicsState));
  }

  // == Color and Color Spaces ==

  /**
   * Sets the stroke color in DeviceRGB.
   * This is a shorthand for `setStrokeColor({ colorSpace: 'DeviceRGB', components: [r, g, b] })`.
   *
   * Operator: `RG`
   */
  setStrokeRGB(r: number, g: number, b: number): this {
    return this.setStrokeColor({ colorSpace: 'DeviceRGB', components: [r, g, b] });
  }

  /**
   * Sets the fill color in DeviceRGB.
   * This is a shorthand for `setFillColor({ colorSpace: 'DeviceRGB', components: [r, g, b] })`.
   *
   * Operator: `rg`
   */
  setFillRGB(r: number, g: number, b: number): this {
    return this.setFillColor({ colorSpace: 'DeviceRGB', components: [r, g, b] });
  }

  /**
   * Sets the stroke color in DeviceGray.
   * This is a shorthand for `setStrokeColor({ colorSpace: 'DeviceGray', components: [gray] })`.
   *
   * Operator: `G`
   */
  setStrokeGray(gray: number): this {
    return this.setStrokeColor({ colorSpace: 'DeviceGray', components: [gray] });
  }

  /**
   * Sets the fill color in DeviceGray.
   * This is a shorthand for `setFillColor({ colorSpace: 'DeviceGray', components: [gray] })`.
   * Operator: `g`
   */
  setFillGray(gray: number): this {
    return this.setFillColor({ colorSpace: 'DeviceGray', components: [gray] });
  }

  /**
   * Sets the stroke color in DeviceCMYK.
   * This is a shorthand for `setStrokeColor({ colorSpace: 'DeviceCMYK', components: [c, m, y, k] })`.
   *
   * Operator: `K`
   */
  setStrokeCMYK(c: number, m: number, y: number, k: number): this {
    return this.setStrokeColor({ colorSpace: 'DeviceCMYK', components: [c, m, y, k] });
  }

  /**
   * Sets the fill color in DeviceCMYK.
   * This is a shorthand for `setFillColor({ colorSpace: 'DeviceCMYK', components: [c, m, y, k] })`.
   *
   * Operator: `k`
   */
  setFillCMYK(c: number, m: number, y: number, k: number): this {
    return this.setFillColor({ colorSpace: 'DeviceCMYK', components: [c, m, y, k] });
  }

  /**
   * Sets the stroke color using a `Color` object.
   *
   * Operator: `RG` for DeviceRGB, `G` for DeviceGray, `K` for
   * DeviceCMYK. For ICC-based color spaces, `CS` + `SC`, skipping `CS`
   * if the color space is unchanged.
   *
   * @param color The color to use.
   */
  setStrokeColor(color: Color): this {
    verifyColor(color);

    const key = colorSpaceKey(color.colorSpace);
    if (this._currentGState.strokeCSKey !== key && typeof color.colorSpace !== 'string') {
      this.addInstruction(new PDFInstruction('CS', color.colorSpace));
    }
    this._currentGState.strokeCSKey = key;
    const operator = typeof color.colorSpace === 'string' ? STROKE_OPERATOR[color.colorSpace] : 'SC';
    return this.addInstruction(new PDFInstruction(operator, ...color.components));
  }

  /**
   * Sets the fill color using a `Color` object.
   *
   * Operator: `rg` for DeviceRGB, `g` for DeviceGray, `k` for
   * DeviceCMYK. For ICC-based color spaces, `cs` + `sc`, skipping `cs`
   * if the color space is unchanged.
   *
   * @param color The color to use.
   */
  setFillColor(color: Color): this {
    verifyColor(color);
    const key = colorSpaceKey(color.colorSpace);
    if (this._currentGState.fillCSKey !== key && typeof color.colorSpace !== 'string') {
      this.addInstruction(new PDFInstruction('cs', color.colorSpace));
    }
    this._currentGState.fillCSKey = key;
    const operator = typeof color.colorSpace === 'string' ? FILL_OPERATOR[color.colorSpace] : 'sc';
    return this.addInstruction(new PDFInstruction(operator, ...color.components));
  }

  /**
   * Sets the stroke color to a shading pattern. The pattern resource
   * will be added to the page's resources if not already present.
   *
   * Operator: `CS` + `SCN`, skipping `CS` if the current stroke color
   * space is already the pattern color space.
   *
   * @param pattern The shading pattern to use.
   */
  setStrokePattern(pattern: PDFShadingPattern): this {
    if (this._currentGState.strokeCSKey !== 'Pattern') {
      this.addInstruction(new PDFInstruction('CS', 'Pattern'));
      this._currentGState.strokeCSKey = 'Pattern';
    }
    return this.addInstruction(new PDFInstruction('SCN', pattern));
  }

  /**
   * Sets the fill color to a shading pattern. The pattern resource
   * will be added to the page's resources if not already present.
   *
   * Operator: `cs` + `scn`, skipping `cs` if the current fill color
   * space is already the pattern color space.
   *
   * @param pattern The shading pattern to use.
   */
  setFillPattern(pattern: PDFShadingPattern): this {
    if (this._currentGState.fillCSKey !== 'Pattern') {
      this.addInstruction(new PDFInstruction('cs', 'Pattern'));
      this._currentGState.fillCSKey = 'Pattern';
    }
    return this.addInstruction(new PDFInstruction('scn', pattern));
  }

  // == Path construction ==

  /**
   * Moves the current point to a new position.
   *
   * Operator: `m`
   * @param x The x-coordinate of the new position.
   * @param y The y-coordinate of the new position.
   */
  moveTo(x: number, y: number): this {
    return this.addInstruction(new PDFInstruction('m', x, y));
  }

  /**
   * Adds a straight line segment to the current path.
   *
   * Operator: `l`
   * @param x The x-coordinate of the end point of the line.
   * @param y The y-coordinate of the end point of the line.
   */
  lineTo(x: number, y: number): this {
    return this.addInstruction(new PDFInstruction('l', x, y));
  }

  /**
   * Adds a cubic Bézier curve segment, extending from the current point
   * to the end point x3,y3 using the control points x1,y1 and x2,y2.
   *
   * Operator: `c`
   * @param x1 The x-coordinate of the first control point.
   * @param y1 The y-coordinate of the first control point.
   * @param x2 The x-coordinate of the second control point.
   * @param y2 The y-coordinate of the second control point.
   * @param x3 The x-coordinate of the end point of the curve.
   * @param y3 The y-coordinate of the end point of the curve.
   */
  curveTo(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): this {
    return this.addInstruction(new PDFInstruction('c', x1, y1, x2, y2, x3, y3));
  }

  /**
   * Adds a cubic Bézier curve using the current point as first control
   * point.
   *
   * Operator: `v`
   * @param x2 The x-coordinate of the second control point.
   * @param y2 The y-coordinate of the second control point.
   * @param x3 The x-coordinate of the end point of the curve.
   * @param y3 The y-coordinate of the end point of the curve.
   */
  smoothCurveToFinal(x2: number, y2: number, x3: number, y3: number): this {
    return this.addInstruction(new PDFInstruction('v', x2, y2, x3, y3));
  }

  /**
   * Adds a cubic Bézier curve using the endpoint as second control point.
   *
   * Operator: `y`
   * @param x1 The x-coordinate of the first control point.
   * @param y1 The y-coordinate of the first control point.
   * @param x3 The x-coordinate of the end point of the curve.
   * @param y3 The y-coordinate of the end point of the curve.
   */
  smoothCurveToInitial(x1: number, y1: number, x3: number, y3: number): this {
    return this.addInstruction(new PDFInstruction('y', x1, y1, x3, y3));
  }

  /**
   * Closes the current subpath.
   *
   * Operator: `h`
   */
  closePath(): this {
    return this.addInstruction(new PDFInstruction('h'));
  }

  /**
   * Appends a rectangle to the current path.
   *
   * Operator: `re`
   * @param x The x-coordinate of the lower-left corner of the rectangle.
   * @param y The y-coordinate of the lower-left corner of the rectangle.
   * @param width The width of the rectangle.
   * @param height The height of the rectangle.
   */
  rect(x: number, y: number, width: number, height: number): this {
    return this.addInstruction(new PDFInstruction('re', x, y, width, height));
  }

  // == Path Painting ==

  /**
   * Strokes the current path.
   *
   * Operator: `S`
   */
  stroke(): this {
    return this.addInstruction(new PDFInstruction('S'));
  }

  /**
   * Closes and strokes the current path.
   *
   * Operator: `s`
   */
  closeAndStroke(): this {
    return this.addInstruction(new PDFInstruction('s'));
  }

  /**
   * Fills the current path using the nonzero winding rule.
   *
   * Operator: `f`
   */
  fill(): this {
    return this.addInstruction(new PDFInstruction('f'));
  }

  /**
   * Fills the current path using the even-odd rule.
   *
   * Operator: `f*`
   */
  fillEvenOdd(): this {
    return this.addInstruction(new PDFInstruction('f*'));
  }

  /**
   * Fills and strokes using the nonzero rule.
   *
   * Operator: `B`
   */
  fillAndStroke(): this {
    return this.addInstruction(new PDFInstruction('B'));
  }

  /**
   * Fills and strokes using the even-odd rule.
   *
   * Operator: `B*`
   */
  fillAndStrokeEvenOdd(): this {
    return this.addInstruction(new PDFInstruction('B*'));
  }

  /**
   * Ends the current path without painting it.
   *
   * Operator: `n`
   */
  endPath(): this {
    return this.addInstruction(new PDFInstruction('n'));
  }

  // == Clipping Paths ==

  /**
   * Modifies the clipping path by intersecting it with the current path
   * using the nonzero rule.
   *
   * Operator: `W`
   */
  clip(): this {
    return this.addInstruction(new PDFInstruction('W'));
  }

  /**
   * Modifies the clipping path by intersecting it with the current path
   * using the even-odd rule.
   *
   * Operator: `W*`
   */
  clipEvenOdd(): this {
    return this.addInstruction(new PDFInstruction('W*'));
  }

  // == Shadings ==

  /**
   * Paints the given shading across the current clipping region. The
   * shading resource will be added to the page's resources if not
   * already present.
   *
   * To paint a gradient onto a specific shape, set the shape as
   * clipping path first, e.g. `saveGraphicsState()`, path construction,
   * `clip()`, `endPath()`, `paintShading()`, `restoreGraphicsState()`.
   *
   * Operator: `sh`
   * @param shading The shading to paint.
   */
  paintShading(shading: PDFShading): this {
    return this.addInstruction(new PDFInstruction('sh', shading));
  }

  // == Text Objects ==

  /**
   * Begins a text object, initializing the text matrix and text line
   * matrix. Note that text objects cannot be nested.
   *
   * Operator: `BT`
   */
  beginText(): this {
    if (this._inTextObject) {
      throw new Error('beginText(): text objects cannot be nested');
    }
    this._inTextObject = true;
    this._textObjectGraphicsStateDepth = this._graphicsStateStack.length;
    return this.addInstruction(new PDFInstruction('BT'));
  }

  /**
   * Ends a text object, discarding the text matrix and text line matrix.
   *
   * Operator: `ET`
   */
  endText(): this {
    if (!this._inTextObject) {
      throw new Error('endText(): no matching beginText()');
    }
    if (this._graphicsStateStack.length !== this._textObjectGraphicsStateDepth) {
      throw new Error(
        'endText(): graphics state is not balanced within the text object (q/Q must not interleave with BT/ET)',
      );
    }
    this._inTextObject = false;
    this._currentFont = undefined;
    this._currentFontSize = 0;
    return this.addInstruction(new PDFInstruction('ET'));
  }

  // == Text State ==

  /**
   * Sets spacing between characters.
   *
   * Operator: `Tc`
   * @param charSpace The character spacing to set, in text space units.
   */
  setCharacterSpacing(charSpace: number): this {
    this.requireTextObject('setCharacterSpacing');
    return this.addInstruction(new PDFInstruction('Tc', charSpace));
  }

  /**
   * Sets spacing between words.
   *
   * Operator: `Tw`
   * @param wordSpace The word spacing to set, in text space units.
   */
  setWordSpacing(wordSpace: number): this {
    this.requireTextObject('setWordSpacing');
    return this.addInstruction(new PDFInstruction('Tw', wordSpace));
  }

  /**
   * Sets horizontal text scaling, expressed as a percentage of normal
   * spacing.
   *
   * Operator: `Tz`
   * @param scale The horizontal scaling to set, as a percentage (e.g.,
   * 100 for normal size).
   */
  setHorizontalScaling(scale: number): this {
    this.requireTextObject('setHorizontalScaling');
    return this.addInstruction(new PDFInstruction('Tz', scale));
  }

  /**
   * Set the text leading, i.e., the distance between baselines of
   * consecutive lines of text.
   *
   * Operator: `TL`
   * @param leading The text leading to set, in text space units.
   */
  setTextLeading(leading: number): this {
    this.requireTextObject('setTextLeading');
    return this.addInstruction(new PDFInstruction('TL', leading));
  }

  /**
   * Sets the text font and size. The font will be added to the page's
   * resources if not already present.
   *
   * Operator: `Tf`
   * @param font The font to set.
   * @param fontSize The font size to set.
   */
  setFontAndSize(font: PDFFont, fontSize: number): this {
    this.requireTextObject('setFontAndSize');
    this._currentFont = font;
    this._currentFontSize = fontSize;
    return this.addInstruction(new PDFInstruction('Tf', font, fontSize));
  }

  /**
   * Sets how text is rendered or clipped.
   *
   * Operator: `Tr`
   * @param mode The text rendering mode to set.
   */
  setTextRenderingMode(mode: TextRenderingMode): this {
    this.requireTextObject('setTextRenderingMode');
    return this.addInstruction(new PDFInstruction('Tr', mode));
  }

  /**
   * Sets vertical text displacement. Positive values move text up in text
   * space.
   *
   * Operator: `Ts`
   * @param rise The text rise to set, in text space units.
   */
  setTextRise(rise: number): this {
    this.requireTextObject('setTextRise');
    return this.addInstruction(new PDFInstruction('Ts', rise));
  }

  // == Text positioning ==

  /**
   * Moves the text position to the specified offset, relative to the
   * start of the current line.
   *
   * Operator: `Td`
   * @param tx The x-offset to move to, in text space units.
   * @param ty The y-offset to move to, in text space units.
   */
  moveTextPosition(tx: number, ty: number): this {
    this.requireTextObject('moveTextPosition');
    return this.addInstruction(new PDFInstruction('Td', tx, ty));
  }

  /**
   * Moves the text position to the specified offset, relative to the
   * start of the current line, and updates the text leading.
   *
   * Operator: `TD`
   * @param tx The x-offset to move to, in text space units.
   * @param ty The y-offset to move to, in text space units.
   */
  moveTextPositionAndSetLeading(tx: number, ty: number): this {
    this.requireTextObject('moveTextPositionAndSetLeading');
    return this.addInstruction(new PDFInstruction('TD', tx, ty));
  }

  /**
   * Replaces the current text matrix and text line matrix with the specified matrix (Tm).
   * The matrix is specified as six numbers representing the following 3x3 matrix:
   * ```
   * | a b 0 |
   * | c d 0 |
   * | e f 1 |
   * ```
   *
   * Operator: `Tm`
   */
  setTextMatrix(a: number, b: number, c: number, d: number, e: number, f: number): this {
    this.requireTextObject('setTextMatrix');
    return this.addInstruction(new PDFInstruction('Tm', a, b, c, d, e, f));
  }

  /**
   * Moves to the next text line using current text leading.
   *
   * Operator: `T*`
   */
  nextLine(): this {
    this.requireTextObject('nextLine');
    return this.addInstruction(new PDFInstruction('T*'));
  }

  // == Text showing ==

  /**
   * Shows a text string at the current text position.
   * Requires a font to be set via `setFontAndSize` first.
   *
   * Operator: `Tj`
   * @param text The text string to show.
   */
  showText(text: string | PDFString): this {
    this.requireTextObject('showText');
    if (typeof text === 'string') {
      const font = this.requireCurrentFont('showText');
      const encoded = font instanceof PDFStandardFont ? encodeText(font, text) : PDFString.unicode(text);
      return this.addInstruction(new PDFInstruction('Tj', encoded));
    }
    return this.addInstruction(new PDFInstruction('Tj', text));
  }

  /**
   * Shows text with per-glyph positioning adjustments at the current text
   * position. Requires a font to be set via `setFontAndSize` first.
   *
   * Operator: `TJ`
   * @param glyphRun The glyph run to show with positioning adjustments.
   */
  showPositionedText(glyphRun: ShapedGlyph[]): this {
    this.requireTextObject('showPositionedText');
    const font = this.requireCurrentFont('showPositionedText');
    const singleByte = font instanceof PDFStandardFont;
    const fontSize = this._currentFontSize;
    let array = new PDFArray();
    let bytes: number[] = [];
    let currentRise = 0;

    const hasYOffset = glyphRun.some((g) => g.yOffset);

    for (const run of glyphRun) {
      const yOffset = run.yOffset ?? 0;
      if (hasYOffset && yOffset !== currentRise) {
        // Flush pending bytes and emit TJ before changing text rise
        if (bytes.length > 0) {
          array.push(PDFString.ofBytes(bytes));
          bytes = [];
        }
        if (array.size() > 0) {
          this.addInstruction(new PDFInstruction('TJ', array));
          array = new PDFArray();
        }
        this.addInstruction(new PDFInstruction('Ts', (yOffset * fontSize) / 1000));
        currentRise = yOffset;
      }

      if (run.xOffset) {
        if (bytes.length > 0) {
          array.push(PDFString.ofBytes(bytes));
          bytes = [];
        }
        // Shift right by xOffset before rendering the glyph
        array.push(-run.xOffset);
      }

      if (singleByte) {
        bytes.push(run.glyphId & 0xff);
      } else {
        bytes.push((run.glyphId >> 8) & 0xff);
        bytes.push(run.glyphId & 0xff);
      }

      // After the glyph, undo the xOffset shift and apply advanceAdjust
      const postAdjust = (run.xOffset ?? 0) - (run.advanceAdjust ?? 0);
      if (postAdjust) {
        array.push(PDFString.ofBytes(bytes));
        bytes = [];
        array.push(postAdjust);
      }
    }

    if (bytes.length > 0) {
      array.push(PDFString.ofBytes(bytes));
    }

    if (array.size() > 0) {
      this.addInstruction(new PDFInstruction('TJ', array));
    }

    // Reset text rise if it was changed
    if (currentRise !== 0) {
      this.addInstruction(new PDFInstruction('Ts', 0));
    }

    return this;
  }

  /**
   * Validates the content stream state. Throws if there are
   * unterminated text objects or unbalanced graphics state saves.
   */
  validate(): void {
    if (this._inTextObject) {
      throw new Error('Unterminated text object: missing endText()');
    }
    if (this._graphicsStateStack.length !== 1) {
      throw new Error(
        `Unbalanced graphics state: ${this._graphicsStateStack.length - 1} unclosed saveGraphicsState() call(s)`,
      );
    }
  }

  private get _currentGState() {
    return this._graphicsStateStack[this._graphicsStateStack.length - 1];
  }

  private requireTextObject(method: string): void {
    if (!this._inTextObject) {
      throw new Error(`${method}() requires an active text object (between beginText/endText)`);
    }
  }

  private requireCurrentFont(method: string): PDFFont {
    if (!this._currentFont) {
      throw new Error(`${method}() requires a font to be set via setFontAndSize()`);
    }
    return this._currentFont;
  }

  // == Images ==

  /**
   * Draws an image at the current position. The image resource will be
   * added to the page's resources if not already present.
   *
   * Operator: `Do`
   * @param image The image to draw.
   */
  drawImage(image: PDFImage): this {
    return this.addInstruction(new PDFInstruction('Do', image));
  }

  /**
   * Draws an image at the specified position and size. This is a
   * convenience function that wraps the image drawing in a graphics
   * state, applies the necessary transformation matrix, and paints the
   * image.
   *
   * @param image The image to draw.
   * @param x The x-coordinate of the lower-left corner where the image
   * will be placed.
   * @param y The y-coordinate of the lower-left corner where the image
   * will be placed.
   * @param width The width to draw the image at, in user space units.
   * @param height The height to draw the image at, in user space units.
   */
  drawImageAt(image: PDFImage, x: number, y: number, width: number, height: number): this {
    return this.saveGraphicsState()
      .applyTransformMatrix(width, 0, 0, height, x, y)
      .drawImage(image)
      .restoreGraphicsState();
  }

  // == Form XObjects ==

  /**
   * Draws a form XObject at the current position. The form resource
   * will be added to the page's resources if not already present.
   *
   * Operator: `Do`
   * @param xobject The form XObject to draw.
   */
  drawXObject(xobject: PDFFormXObject): this {
    return this.addInstruction(new PDFInstruction('Do', xobject));
  }
}

const STROKE_OPERATOR: Record<DeviceColorSpace, string> = {
  DeviceGray: 'G',
  DeviceRGB: 'RG',
  DeviceCMYK: 'K',
};

const FILL_OPERATOR: Record<DeviceColorSpace, string> = {
  DeviceGray: 'g',
  DeviceRGB: 'rg',
  DeviceCMYK: 'k',
};

function encodeText(font: PDFStandardFont, text: string): PDFString {
  const glyphs = font.shapeText(text);
  return PDFString.of(glyphs.map((glyph) => String.fromCharCode(glyph.glyphId)).join(''));
}
