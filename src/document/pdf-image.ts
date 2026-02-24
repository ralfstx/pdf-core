import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { computeHash } from '../core/utils.ts';
import type { ColorSpace } from './colors.ts';
import { deviceColorSpaceFrom } from './colors.ts';
import { ICCColorSpace } from './icc-color-space.ts';
import { parseJpeg } from './image-formats/jpeg.ts';
import { parsePng } from './image-formats/png.ts';
import type { PDFContext } from './pdf-context.ts';
import { PDFResource } from './pdf-resource.ts';

type PDFImageOptions = {
  data: Uint8Array;
  width: number;
  height: number;
  colorSpace: ColorSpace;
  bitsPerComponent: number;
  filter: 'DCTDecode' | 'FlateDecode';
  decodeParms?: PDFDict;
  sMask?: Uint8Array;
  invertCmyk?: boolean;
};

export type JpegOptions = {
  /** ICC color profile to use instead of the device color space. */
  colorSpace?: ICCColorSpace;
  /**
   * When `true`, any ICC color profile embedded in the JPEG data is
   * ignored and the device color space is used instead. Has no effect
   * when an explicit `colorSpace` is provided. Defaults to `false`.
   */
  ignoreEmbeddedProfile?: boolean;
  /**
   * CMYK JPEGs produced by Adobe Photoshop encode channel values using
   * an RGB-like numeric convention 0='off', 1='max'. Those images will
   * appear with inverted colors in PDF viewers, since PDF interprets
   * CMYK channel values as ink coverage (0='no ink', 1='full ink').
   *
   * Setting this option to `true` will invert CMYK color values to be
   * compatible with such JPEGs. This property is ignored for non-CMYK
   * images or when an ICC profile is provided. Defaults to `false`.
   */
  invertCmyk?: boolean;
};

export type PngOptions = {
  /** ICC color profile to use instead of the device color space. */
  colorSpace?: ICCColorSpace;
  /**
   * When `true`, any ICC color profile embedded in the PNG data is
   * ignored and the device color space is used instead. Has no effect
   * when an explicit `colorSpace` is provided. Defaults to `false`.
   */
  ignoreEmbeddedProfile?: boolean;
};

/**
 * Represents an image resource within a PDF document.
 */
export class PDFImage extends PDFResource {
  override readonly key: string;
  private readonly data: Uint8Array;
  private readonly _width: number;
  private readonly _height: number;
  private readonly _colorSpace: ColorSpace;
  private readonly _bitsPerComponent: number;
  private readonly _filter: 'DCTDecode' | 'FlateDecode';
  private readonly _decodeParms?: PDFDict;
  private readonly _sMask?: Uint8Array;
  private readonly _invertCmyk?: boolean;

  /**
   * Creates a PDFImage from JPEG data.
   * Automatically extracts dimensions and color space from the JPEG header.
   *
   * @param data The raw JPEG image data.
   * @returns A new PDFImage instance.
   * @throws Error if the data is not a valid JPEG or if required metadata cannot be extracted.
   */
  static fromJpeg(data: Uint8Array, options?: JpegOptions): PDFImage {
    const info = parseJpeg(data);
    if (options?.colorSpace) {
      validateICCComponents(options.colorSpace, info.numComponents);
    }
    const deviceColorSpace = deviceColorSpaceFrom(info.numComponents);
    const embeddedProfile = options?.ignoreEmbeddedProfile ? undefined : info.iccProfile;
    const colorSpace =
      options?.colorSpace ?? iccColorSpaceFrom(embeddedProfile, info.numComponents) ?? deviceColorSpace;
    return new PDFImage({
      data,
      width: info.width,
      height: info.height,
      colorSpace,
      bitsPerComponent: info.bitsPerComponent,
      filter: 'DCTDecode',
      invertCmyk: options?.invertCmyk,
    });
  }

  /**
   * Creates a PDFImage from PNG data.
   * Automatically extracts dimensions, color space, and alpha channel from the PNG.
   *
   * Supported PNG features:
   * - Color types: grayscale, RGB, palette, grayscale with alpha, RGBA
   * - Bit depths: 8 and 16 bits per component
   * - Transparency: alpha channels are extracted into a soft mask (SMask)
   *
   * Unsupported PNG features:
   * - Interlaced images (Adam7 interlacing)
   * - Ancillary chunks (tRNS for palette transparency, gAMA, cHRM, etc.)
   *
   * @param data The raw PNG image data.
   * @returns A new PDFImage instance.
   * @throws Error if the data is not a valid PNG, uses unsupported features,
   *   or if required metadata cannot be extracted.
   */
  static fromPng(data: Uint8Array, options?: PngOptions): PDFImage {
    const info = parsePng(data);
    if (options?.colorSpace) {
      validateICCComponents(options.colorSpace, info.numComponents);
    }
    const deviceCS = deviceColorSpaceFrom(info.numComponents);
    const embeddedProfile = options?.ignoreEmbeddedProfile ? undefined : info.iccProfile;
    const colorSpace = options?.colorSpace ?? iccColorSpaceFrom(embeddedProfile, info.numComponents) ?? deviceCS;
    return new PDFImage({
      data: info.imageData,
      width: info.width,
      height: info.height,
      colorSpace,
      bitsPerComponent: info.bitsPerComponent,
      filter: 'FlateDecode',
      decodeParms: PDFDict.of({
        Predictor: 15,
        Colors: info.numComponents,
        BitsPerComponent: info.bitsPerComponent,
        Columns: info.width,
      }),
      sMask: info.alphaData,
    });
  }

  private constructor(options: PDFImageOptions) {
    super();
    this.data = options.data;
    this._width = options.width;
    this._height = options.height;
    this._colorSpace = options.colorSpace;
    this._bitsPerComponent = options.bitsPerComponent;
    this._filter = options.filter;
    this._decodeParms = options.decodeParms;
    this._sMask = options.sMask;
    this._invertCmyk = options.invertCmyk;
    const csKey = typeof this._colorSpace === 'string' ? '' : `-${this._colorSpace.key}`;
    this.key = `image:${this._width}x${this._height}-${computeHash(this.data)}${csKey}`;
  }

  /**
   * The width of the image in pixels.
   */
  get width(): number {
    return this._width;
  }

  /**
   * The height of the image in pixels.
   */
  get height(): number {
    return this._height;
  }

  /**
   * The color space of the image.
   */
  get colorSpace(): ColorSpace {
    return this._colorSpace;
  }

  /**
   * The number of bits per color component.
   */
  get bitsPerComponent(): number {
    return this._bitsPerComponent;
  }

  override register(context: PDFContext): PDFRef {
    const dict = PDFDict.of({
      Type: 'XObject',
      Subtype: 'Image',
      Width: this._width,
      Height: this._height,
      BitsPerComponent: this._bitsPerComponent,
      Filter: this._filter,
    });

    if (typeof this._colorSpace === 'string') {
      dict.set('ColorSpace', this._colorSpace);
      if (this._colorSpace === 'DeviceCMYK' && this._invertCmyk) {
        dict.set('Decode', PDFArray.of([1, 0, 1, 0, 1, 0, 1, 0]));
      }
    } else {
      // register() returns a ref to the [/ICCBased <stream-ref>] array
      const arrayRef = context.registerResource(this._colorSpace);
      dict.set('ColorSpace', arrayRef);
    }

    if (this._decodeParms) {
      dict.set('DecodeParms', this._decodeParms);
    }

    if (this._sMask) {
      const sMaskDict = PDFDict.of({
        Type: 'XObject',
        Subtype: 'Image',
        Width: this._width,
        Height: this._height,
        ColorSpace: 'DeviceGray',
        BitsPerComponent: this._bitsPerComponent,
        Filter: 'FlateDecode',
        DecodeParms: PDFDict.of({
          Predictor: 15,
          Colors: 1,
          BitsPerComponent: this._bitsPerComponent,
          Columns: this._width,
        }),
      });
      const sMaskStream = PDFStream.of(this._sMask, sMaskDict);
      const sMaskRef = context.addObject(sMaskStream);
      dict.set('SMask', sMaskRef);
    }

    // Do not compress, since data is already compressed (JPEG DCT or PNG deflate)
    const stream = PDFStream.of(this.data, dict);
    return context.addObject(stream);
  }
}

function iccColorSpaceFrom(iccProfile: Uint8Array | undefined, numComponents: 1 | 3 | 4): ICCColorSpace | undefined {
  if (!iccProfile) return undefined;
  return ICCColorSpace.of({ data: iccProfile, numComponents });
}

function validateICCComponents(icc: ICCColorSpace, numComponents: 1 | 3 | 4): void {
  if (icc.numComponents !== numComponents) {
    throw new Error(`ICC profile has ${icc.numComponents} components, but image has ${numComponents}`);
  }
}
