import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import type { Color } from './colors.ts';
import { colorSpaceKey, verifyColor } from './colors.ts';
import type { LineCapStyle, LineJoinStyle } from './content-stream.ts';
import type { PDFContext } from './pdf-context.ts';
import type { PDFFormXObject } from './pdf-form-xobject.ts';
import { PDFResource } from './pdf-resource.ts';

/**
 * Blend mode names available in PDF.
 */
export type BlendMode =
  | 'Normal'
  | 'Multiply'
  | 'Screen'
  | 'Overlay'
  | 'Darken'
  | 'Lighten'
  | 'ColorDodge'
  | 'ColorBurn'
  | 'HardLight'
  | 'SoftLight'
  | 'Difference'
  | 'Exclusion'
  | 'Hue'
  | 'Saturation'
  | 'Color'
  | 'Luminosity';

/**
 * Rendering intent names available in PDF.
 */
export type RenderingIntent = 'AbsoluteColorimetric' | 'RelativeColorimetric' | 'Saturation' | 'Perceptual';

/**
 * Options for a soft mask, a mask that modulates the alpha of
 * everything painted while the graphics state is in effect.
 *
 * See PDF 1.7, Section 7.5.4
 */
export type SoftMaskOptions = {
  /**
   * How the mask values are derived from the group: `'Luminosity'`
   * uses the luminosity of the colors the group paints, `'Alpha'` uses
   * the group's alpha values.
   *
   * PDF key: `S`
   */
  type: 'Luminosity' | 'Alpha';

  /**
   * The form XObject whose rendering defines the mask. It must have
   * been created with the `group` option, and for a luminosity mask
   * that group must have a `colorSpace`. Areas outside the form's
   * bounding box are filled with the backdrop color.
   *
   * The group is placed in the coordinate system that is in effect
   * when the graphics state is set with `setGraphicsState()`, not when
   * the masked content is painted. Transformations applied afterwards
   * move the masked content, but not the mask.
   *
   * PDF key: `G`
   */
  group: PDFFormXObject;

  /**
   * The backdrop color the group is composited against, which
   * determines the mask value outside the group's bounding box. Must
   * be given in the color space of the group and is only used by
   * luminosity masks. Defaults to black, i.e. fully masked. Some
   * viewers ignore this and treat the area outside the group's
   * bounding box as fully transparent.
   *
   * PDF key: `BC`
   */
  backdrop?: Color;
};

/**
 * Options for creating an ExtGState (Graphics State Parameter
 * Dictionary). All properties are optional; only specified properties
 * will be included in the dictionary.
 */
export type ExtGStateOptions = {
  /**
   * Stroke opacity (alpha). Range: 0.0 (transparent) to 1.0 (opaque).
   *
   * PDF key: `CA`
   */
  strokeOpacity?: number;

  /**
   * Fill opacity (alpha). Range: 0.0 (transparent) to 1.0 (opaque).
   *
   * PDF key: `ca`
   */
  fillOpacity?: number;

  /**
   * Blend mode for transparency compositing.
   *
   * PDF key: `BM`
   */
  blendMode?: BlendMode;

  /**
   * Line width in user space units.
   *
   * PDF key: `LW`
   */
  lineWidth?: number;

  /**
   * Line cap style. Use values from `LineCapStyle` constant.
   *
   * PDF key: `LC`
   */
  lineCap?: LineCapStyle;

  /**
   * Line join style. Use values from `LineJoinStyle` constant.
   *
   * PDF key: `LJ`
   */
  lineJoin?: LineJoinStyle;

  /**
   * Miter limit for line joins.
   *
   * PDF key: `ML`
   */
  miterLimit?: number;

  /**
   * Dash pattern as [dashArray, dashPhase].
   *
   * PDF key: `D`
   */
  dashPattern?: [number[], number];

  /**
   * Rendering intent for color conversions.
   *
   * PDF key: `RI`
   */
  renderingIntent?: RenderingIntent;

  /**
   * Overprint mode for stroke operations.
   *
   * PDF key: `OP`
   */
  strokeOverprint?: boolean;

  /**
   * Overprint mode for fill operations.
   *
   * PDF key: `op`
   */
  fillOverprint?: boolean;

  /**
   * Overprint mode (0 or 1).
   *
   * PDF key: `OPM`
   */
  overprintMode?: 0 | 1;

  /**
   * Flatness tolerance for curve rendering.
   *
   * PDF key: `FL`
   */
  flatness?: number;

  /**
   * Smoothness tolerance for shading.
   *
   * PDF key: `SM`
   */
  smoothness?: number;

  /**
   * Stroke adjustment flag.
   *
   * PDF key: `SA`
   */
  strokeAdjustment?: boolean;

  /**
   * Alpha source flag (whether to use shape or opacity for alpha).
   *
   * PDF key: `AIS`
   */
  alphaIsShape?: boolean;

  /**
   * Text knockout flag.
   *
   * PDF key: `TK`
   */
  textKnockout?: boolean;

  /**
   * A soft mask that modulates the alpha of everything painted while
   * this graphics state is in effect, or `'none'` to remove a soft
   * mask set by a previous graphics state.
   *
   * PDF key: `SMask`
   */
  softMask?: SoftMaskOptions | 'none';
};

/**
 * Mapping from option keys to PDF dictionary keys. The soft mask is not
 * included since it maps to a dictionary instead of a simple value.
 */
const OPTION_TO_PDF_KEY: readonly (readonly [Exclude<keyof ExtGStateOptions, 'softMask'>, string])[] = [
  ['strokeOpacity', 'CA'],
  ['fillOpacity', 'ca'],
  ['blendMode', 'BM'],
  ['lineWidth', 'LW'],
  ['lineCap', 'LC'],
  ['lineJoin', 'LJ'],
  ['miterLimit', 'ML'],
  ['dashPattern', 'D'],
  ['renderingIntent', 'RI'],
  ['strokeOverprint', 'OP'],
  ['fillOverprint', 'op'],
  ['overprintMode', 'OPM'],
  ['flatness', 'FL'],
  ['smoothness', 'SM'],
  ['strokeAdjustment', 'SA'],
  ['alphaIsShape', 'AIS'],
  ['textKnockout', 'TK'],
];

/**
 * Represents an Extended Graphics State (ExtGState) resource within a PDF document.
 * ExtGState dictionaries allow setting graphics state parameters that cannot be
 * set directly with operators in the content stream.
 *
 * See PDF 1.7, Section 4.3.4
 */
export class ExtGState extends PDFResource {
  private readonly _options: ExtGStateOptions;
  private _key?: string;

  constructor(options: ExtGStateOptions) {
    super();
    if (typeof options.softMask === 'object') {
      verifySoftMask(options.softMask);
    }
    this._options = copyOptions(options);
  }

  /**
   * A copy of the options of this graphics state.
   */
  get options(): ExtGStateOptions {
    return copyOptions(this._options);
  }

  /**
   * A unique key that identifies the graphics state. For a state with a
   * soft mask, the key includes the key of the mask's group, which
   * serializes that form's content stream on first access.
   */
  override get key(): string {
    this._key ??= `gs:${this.computeKey()}`;
    return this._key;
  }

  override register(context: PDFContext): PDFRef {
    const dict = new PDFDict();
    dict.set('Type', 'ExtGState');

    for (const [optionKey, pdfKey] of OPTION_TO_PDF_KEY) {
      const value = this._options[optionKey];
      if (value === undefined) continue;

      if (Array.isArray(value)) {
        // Dash pattern has a nested array
        const pdfArray = PDFArray.of(value.map((elem) => (Array.isArray(elem) ? PDFArray.of(elem) : elem)));
        dict.set(pdfKey, pdfArray);
      } else {
        dict.set(pdfKey, value);
      }
    }

    const softMask = this._options.softMask;
    if (softMask !== undefined) {
      dict.set('SMask', softMask === 'none' ? 'None' : buildSoftMaskDict(softMask, context));
    }

    return context.addObject(dict);
  }

  /**
   * Computes a unique key based on the options for deduplication.
   */
  private computeKey(): string {
    const parts: string[] = [];

    for (const [optionKey, pdfKey] of OPTION_TO_PDF_KEY) {
      const value = this._options[optionKey];
      if (value === undefined) continue;

      if (Array.isArray(value)) {
        // Dash pattern has a nested array
        parts.push(`${pdfKey}:${JSON.stringify(value)}`);
      } else {
        parts.push(`${pdfKey}:${value}`);
      }
    }

    const softMask = this._options.softMask;
    if (softMask !== undefined) {
      parts.push(`SMask:${softMask === 'none' ? 'None' : softMaskKey(softMask)}`);
    }

    return parts.join(',');
  }
}

function verifySoftMask(softMask: SoftMaskOptions): void {
  const { type, group, backdrop } = softMask;
  const groupOptions = group.group;
  if (!groupOptions) {
    throw new TypeError('The group of a soft mask must be created with the `group` option');
  }
  if (type === 'Luminosity') {
    const { colorSpace } = groupOptions;
    if (!colorSpace) {
      throw new TypeError('The group of a luminosity soft mask must have a color space');
    }
    if (backdrop) {
      verifyColor(backdrop);
      if (colorSpaceKey(backdrop.colorSpace) !== colorSpaceKey(colorSpace)) {
        throw new TypeError('The backdrop color must be in the color space of the soft mask group');
      }
    }
  } else if (backdrop) {
    throw new TypeError('A backdrop color is only used by luminosity soft masks');
  }
}

/**
 * Copies the options and their nested values, so that mutating either
 * copy does not invalidate the cached key.
 */
function copyOptions(options: ExtGStateOptions): ExtGStateOptions {
  const copy = { ...options };
  if (options.dashPattern) {
    copy.dashPattern = [[...options.dashPattern[0]], options.dashPattern[1]];
  }
  if (typeof options.softMask === 'object') {
    const { backdrop } = options.softMask;
    copy.softMask = {
      ...options.softMask,
      ...(backdrop ? { backdrop: { ...backdrop, components: [...backdrop.components] } } : {}),
    };
  }
  return copy;
}

function buildSoftMaskDict(softMask: SoftMaskOptions, context: PDFContext): PDFDict {
  const dict = PDFDict.of({
    Type: 'Mask',
    S: softMask.type,
    G: context.registerResource(softMask.group),
  });
  if (softMask.backdrop) {
    dict.set('BC', PDFArray.of(softMask.backdrop.components));
  }
  return dict;
}

function softMaskKey(softMask: SoftMaskOptions): string {
  const backdrop = softMask.backdrop ? JSON.stringify(softMask.backdrop.components) : '';
  return `${softMask.type}-${softMask.group.key}-${backdrop}`;
}
