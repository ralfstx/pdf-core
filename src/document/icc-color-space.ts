import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { computeHash } from '../core/utils.ts';
import type { PDFContext } from './pdf-context.ts';
import { PDFResource } from './pdf-resource.ts';

export type ICCProfileOptions = {
  /** The raw ICC profile data. */
  data: Uint8Array;
  /** Number of color components: 1 (gray), 3 (RGB), or 4 (CMYK). */
  numComponents: 1 | 3 | 4;
  /** Range array [min1, max1, min2, max2, ...]. Defaults to [0, 1] per component. */
  range?: number[];
};

const DEFAULT_ALTERNATE: Record<number, string> = {
  1: 'DeviceGray',
  3: 'DeviceRGB',
  4: 'DeviceCMYK',
};

/**
 * Represents an ICC-based color space in a PDF document.
 */
export class ICCColorSpace extends PDFResource {
  override readonly key: string;

  private readonly _data: Uint8Array;

  /**
   * The number of color components in the ICC profile (1 for gray, 3
   * for RGB, 4 for CMYK).
   */
  readonly numComponents: 1 | 3 | 4;

  /**
   * Optional range array specifying the valid range for each color
   * component. Should have 2 * numComponents entries.
   */
  readonly range: number[] | undefined;

  static of(options: ICCProfileOptions): ICCColorSpace {
    return new ICCColorSpace(options);
  }

  private constructor(options: ICCProfileOptions) {
    super();
    if (options.numComponents !== 1 && options.numComponents !== 3 && options.numComponents !== 4) {
      throw new Error('numComponents must be 1, 3, or 4');
    }
    if (options.range && options.range.length !== 2 * options.numComponents) {
      throw new Error(`range must have ${2 * options.numComponents} entries for ${options.numComponents} components`);
    }
    this.numComponents = options.numComponents;
    this.range = options.range ? [...options.range] : undefined;
    this._data = new Uint8Array(options.data);
    const isDefaultRange = !this.range || this.range.every((value, i) => value === i % 2);
    const rangeKey = isDefaultRange ? '' : `-range:${this.range.join(',')}`;
    this.key = `icc:${this.numComponents}-${computeHash(this._data)}${rangeKey}`;
  }

  override register(context: PDFContext): PDFRef {
    const dict = new PDFDict();
    dict.set('N', this.numComponents);
    const alternate = DEFAULT_ALTERNATE[this.numComponents];
    if (alternate) {
      dict.set('Alternate', alternate);
    }
    if (this.range) {
      dict.set('Range', PDFArray.of(this.range));
    }
    const stream = PDFStream.compressed(this._data, dict);
    const streamRef = context.addObject(stream);
    const array = PDFArray.of(['ICCBased', streamRef]);
    return context.addObject(array);
  }
}
