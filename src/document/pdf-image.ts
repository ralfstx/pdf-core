import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import type { PDFContext } from './pdf-context.ts';
import { PDFResource } from './pdf-resource.ts';

export type ColorSpace = 'DeviceGray' | 'DeviceRGB' | 'DeviceCMYK';

type PDFImageOptions = {
  data: Uint8Array;
  width: number;
  height: number;
  colorSpace: ColorSpace;
  bitsPerComponent?: number;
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

  /**
   * Creates a PDFImage from JPEG data.
   * Automatically extracts dimensions and color space from the JPEG header.
   *
   * @param data The raw JPEG image data.
   * @returns A new PDFImage instance.
   * @throws Error if the data is not a valid JPEG or if required metadata cannot be extracted.
   */
  static fromJpeg(data: Uint8Array): PDFImage {
    const info = parseJpegInfo(data);
    return new PDFImage({
      data,
      width: info.width,
      height: info.height,
      colorSpace: info.colorSpace,
      bitsPerComponent: info.bitsPerComponent,
    });
  }

  private constructor(options: PDFImageOptions) {
    super();
    this.data = options.data;
    this._width = options.width;
    this._height = options.height;
    this._colorSpace = options.colorSpace;
    this._bitsPerComponent = options.bitsPerComponent ?? 8;
    this.key = `image:${this._width}x${this._height}-${computeHash(this.data)}`;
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
    // Do not compress, since JPEG data is already compressed
    const stream = PDFStream.of(
      this.data,
      PDFDict.of({
        Type: 'XObject',
        Subtype: 'Image',
        Width: this._width,
        Height: this._height,
        ColorSpace: this._colorSpace,
        BitsPerComponent: this._bitsPerComponent,
        Filter: 'DCTDecode',
      }),
    );
    return context.addObject(stream);
  }
}

/**
 * Information extracted from a JPEG header.
 */
type JpegInfo = {
  width: number;
  height: number;
  colorSpace: ColorSpace;
  bitsPerComponent: number;
};

/**
 * Parses JPEG header to extract image dimensions and color space.
 *
 * JPEG files consist of segments, each starting with 0xFF followed by a marker byte.
 * The SOF (Start of Frame) markers (0xC0-0xCF, excluding 0xC4, 0xC8, 0xCC) contain
 * the image dimensions and component information.
 */
function parseJpegInfo(data: Uint8Array): JpegInfo {
  if (data.length < 2 || data[0] !== 0xff || data[1] !== 0xd8) {
    throw new Error('Invalid JPEG: missing SOI marker');
  }

  let offset = 2;

  while (offset < data.length - 1) {
    // Find marker (0xFF followed by non-zero byte)
    if (data[offset] !== 0xff) {
      throw new Error(`Invalid JPEG: expected marker at offset ${offset}`);
    }

    // Skip any padding 0xFF bytes
    while (offset < data.length && data[offset] === 0xff) {
      offset++;
    }

    if (offset >= data.length) {
      throw new Error('Invalid JPEG: unexpected end of data');
    }

    const marker = data[offset];
    offset++;

    // SOI (0xD8) and EOI (0xD9) have no length
    if (marker === 0xd8 || marker === 0xd9) {
      continue;
    }

    // RST markers (0xD0-0xD7) have no length
    if (marker >= 0xd0 && marker <= 0xd7) {
      continue;
    }

    // Read segment length (big-endian, includes the 2 length bytes)
    if (offset + 2 > data.length) {
      throw new Error('Invalid JPEG: unexpected end of data while reading segment length');
    }

    const segmentLength = (data[offset] << 8) | data[offset + 1];

    // Check for SOF markers (Start of Frame)
    // SOF0 (0xC0) - Baseline DCT
    // SOF1 (0xC1) - Extended sequential DCT
    // SOF2 (0xC2) - Progressive DCT
    // SOF3 (0xC3) - Lossless (sequential)
    // SOF5-SOF7, SOF9-SOF11, SOF13-SOF15 are other frame types
    // Skip 0xC4 (DHT), 0xC8 (reserved), 0xCC (DAC)
    const isSOF =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSOF) {
      if (offset + 8 > data.length) {
        throw new Error('Invalid JPEG: SOF segment too short');
      }

      const bitsPerComponent = data[offset + 2];
      const height = (data[offset + 3] << 8) | data[offset + 4];
      const width = (data[offset + 5] << 8) | data[offset + 6];
      const numComponents = data[offset + 7];

      let colorSpace: ColorSpace;
      if (numComponents === 1) {
        colorSpace = 'DeviceGray';
      } else if (numComponents === 3) {
        colorSpace = 'DeviceRGB';
      } else if (numComponents === 4) {
        colorSpace = 'DeviceCMYK';
      } else {
        throw new Error(`Unsupported JPEG color components: ${numComponents}`);
      }

      return { width, height, colorSpace, bitsPerComponent };
    }

    // Skip to next segment
    offset += segmentLength;
  }

  throw new Error('Invalid JPEG: SOF marker not found');
}

/**
 * Computes a hash of the data for deduplication using the djb2
 * algorithm by Daniel J. Bernstein.
 */
function computeHash(data: Uint8Array): string {
  // 5381 is a prime that empirically produces good distribution.
  let hash = 5381;
  for (let i = 0; i < data.length; i++) {
    hash = ((hash << 5) + hash + data[i]) | 0;
  }
  // Convert to unsigned 32-bit and pad to 8 hex chars
  return (hash >>> 0).toString(16).padStart(8, '0');
}
